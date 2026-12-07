-- FASE 001.8.7.1: treatment plan linkage in appointment lifecycle RPC.
CREATE OR REPLACE FUNCTION public.gestionar_cita_transaccional(p_accion text, p_tenant_id uuid, p_empresa_id uuid, p_sede_id uuid, p_cita_id uuid DEFAULT NULL::uuid, p_datos jsonb DEFAULT '{}'::jsonb, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
declare
  v_actor uuid := auth.uid();
  v_action text := upper(btrim(coalesce(p_accion,'')));
  v_data jsonb := coalesce(p_datos,'{}'::jsonb);
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_hash text;
  v_existing_event public.appointment_events%rowtype;
  v_cita public.citas%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_provider public.profesionales_agenda%rowtype;
  v_service public.servicios%rowtype;
  v_patient public.patients%rowtype;
  v_plan public.treatment_plans%rowtype;
  v_plan_id uuid;
  v_session_number numeric;
  v_effective_patient_id uuid;
  v_provider_id uuid;
  v_patient_id uuid;
  v_service_id uuid;
  v_fecha date;
  v_hora time;
  v_duration integer;
  v_timezone text;
  v_disponibilidad jsonb;
  v_slot jsonb;
  v_professionals jsonb;
  v_event_type text;
  v_state text;
  v_changed_schedule boolean := false;
begin
  if v_actor is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode='42501';
  end if;
  if v_action not in ('CREAR','EDITAR','CANCELAR','REPROGRAMAR') then
    raise exception 'UNSUPPORTED_APPOINTMENT_ACTION' using errcode='22023';
  end if;
  if p_tenant_id is null or p_empresa_id is null or p_sede_id is null
     or v_key='' or length(v_key)>180 or jsonb_typeof(v_data)<>'object' then
    raise exception 'INVALID_APPOINTMENT_ARGUMENTS' using errcode='22023';
  end if;
  if not private.can_access_operational_scope(p_tenant_id,p_empresa_id,p_sede_id)
     or not private.has_tenant_permission(p_tenant_id,'appointment.write') then
    raise exception 'AUTHORIZATION_DENIED' using errcode='42501';
  end if;

  v_hash := md5(jsonb_build_object(
    'action',v_action,'tenant_id',p_tenant_id,'empresa_id',p_empresa_id,
    'sede_id',p_sede_id,'cita_id',p_cita_id,'data',v_data
  )::text);

  perform pg_advisory_xact_lock(hashtextextended(
    'appointment-idempotency:'||p_tenant_id::text||':'||v_key,0
  ));

  select * into v_existing_event
  from public.appointment_events
  where tenant_id=p_tenant_id and idempotency_key=v_key;
  if found then
    if v_existing_event.request_hash<>v_hash then
      raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD' using errcode='22023';
    end if;
    return jsonb_build_object('success',true,'idempotent_replay',true,
      'event_type',v_existing_event.event_type,'cita',v_existing_event.after_snapshot);
  end if;

  if v_action='CREAR' then
    if p_cita_id is not null then raise exception 'CREATE_MUST_NOT_INCLUDE_CITA_ID' using errcode='22023'; end if;

    select * into v_cita from public.citas
    where tenant_id=p_tenant_id and idempotency_key=v_key;
    if found then
      if v_cita.idempotency_payload_hash is distinct from v_hash then
        raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD' using errcode='22023';
      end if;
      return jsonb_build_object('success',true,'idempotent_replay',true,'cita',to_jsonb(v_cita));
    end if;

    if coalesce(v_data->>'fecha','') !~ '^\d{4}-\d{2}-\d{2}$'
       or coalesce(v_data->>'hora','') !~ '^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$' then
      raise exception 'INVALID_APPOINTMENT_DATE_OR_TIME' using errcode='22023';
    end if;
    v_fecha := (v_data->>'fecha')::date;
    v_hora := (v_data->>'hora')::time;
    v_duration := nullif(v_data->>'duracion_minutos','')::integer;
    v_service_id := nullif(v_data->>'servicio_id','')::uuid;
    v_patient_id := nullif(v_data->>'paciente_id','')::uuid;
    v_provider_id := nullif(v_data->>'profesional_id','')::uuid;
    if v_provider_id is null then
      raise exception 'PROVIDER_PROFILE_ID_REQUIRED' using errcode='22023';
    end if;

    if v_service_id is not null then
      select * into v_service from public.servicios
      where id=v_service_id and tenant_id=p_tenant_id
        and (empresa_id is null or empresa_id=p_empresa_id)
        and (sede_id is null or sede_id=p_sede_id)
        and archivado=false and estado_comercial not in ('INACTIVO','ARCHIVADO');
      if not found then raise exception 'SERVICE_NOT_AVAILABLE_IN_SCOPE' using errcode='23503'; end if;
      v_duration := coalesce(v_duration,v_service.duracion_minutos);
    end if;
    if v_duration is null or v_duration<=0 or v_duration>720 then
      raise exception 'ACTIVE_APPOINTMENT_REQUIRES_VALID_DURATION' using errcode='23514';
    end if;

    if v_patient_id is not null then
      select * into v_patient from public.patients
      where id=v_patient_id and tenant_id=p_tenant_id and archived_at is null;
      if not found then raise exception 'PATIENT_NOT_FOUND_IN_TENANT' using errcode='23503'; end if;
    end if;
    v_plan_id := nullif(v_data->>'treatment_plan_id','')::uuid;
    v_session_number := nullif(v_data->>'numero_sesion','')::numeric;
    if v_plan_id is not null then
      if v_patient_id is null then raise exception 'PATIENT_ID_REQUIRED_FOR_TREATMENT_PLAN' using errcode='22023'; end if;
      select * into v_plan from public.treatment_plans
      where id=v_plan_id and tenant_id=p_tenant_id and patient_id=v_patient_id
        and (empresa_id is null or empresa_id=p_empresa_id) and (sede_id is null or sede_id=p_sede_id);
      if not found then raise exception 'TREATMENT_PLAN_NOT_FOUND_FOR_PATIENT_SCOPE' using errcode='23503'; end if;
      if v_session_number is not null and (v_session_number<=0 or (v_plan.total_sessions is not null and v_session_number>v_plan.total_sessions)) then
        raise exception 'INVALID_TREATMENT_SESSION_NUMBER' using errcode='23514';
      end if;
    elsif v_session_number is not null and v_session_number<=0 then
      raise exception 'INVALID_TREATMENT_SESSION_NUMBER' using errcode='23514';
    end if;

    if v_provider_id is not null then
      select * into v_provider from public.profesionales_agenda
      where id=v_provider_id and tenant_id=p_tenant_id and empresa_id=p_empresa_id
        and sede_id=p_sede_id and estado='Activo';
    else
      select * into v_provider from public.profesionales_agenda
      where tenant_id=p_tenant_id and empresa_id=p_empresa_id and sede_id=p_sede_id
        and estado='Activo'
        and lower(btrim(nombre||case when apellido='' then '' else ' '||apellido end))=
            lower(btrim(coalesce(v_data->>'profesional','')))
      limit 2;
    end if;
    if not found or v_provider.id is null then
      raise exception 'ACTIVE_PROVIDER_PROFILE_REQUIRED' using errcode='23503';
    end if;
    if coalesce(nullif(v_data->>'estado',''),'Pendiente') not in ('Pendiente','Confirmada') then
      raise exception 'INVALID_INITIAL_APPOINTMENT_STATE' using errcode='22023';
    end if;
    if coalesce(nullif(btrim(v_data->>'paciente_nombre'),''),v_patient.full_name) is null then
      raise exception 'PATIENT_NAME_REQUIRED' using errcode='22023';
    end if;

    if v_provider.professional_user_id is null then
      raise exception 'PROVIDER_AUTH_ID_NOT_MAPPED' using errcode='23514';
    end if;

    v_disponibilidad := public.consultar_disponibilidad_profesionales(
      p_tenant_id,p_empresa_id,p_sede_id,v_fecha,v_duration,1,v_provider.id
    );
    if v_disponibilidad->>'estado'<>'CONSULTADO' then
      raise exception 'APPOINTMENT_SLOT_NOT_AVAILABLE: %',coalesce(v_disponibilidad->>'estado','UNKNOWN') using errcode='23P01';
    end if;
    select h.value into v_slot
    from jsonb_array_elements(v_disponibilidad->'horarios') h(value)
    where h.value->>'hora'=to_char(v_hora,'HH24:MI')
      and exists (
        select 1 from jsonb_array_elements(h.value->'profesionales') pp(value)
        where pp.value->>'profesional_id'=v_provider.id::text
      ) limit 1;
    if v_slot is null then
      raise exception 'APPOINTMENT_SLOT_NOT_AVAILABLE' using errcode='23P01';
    end if;

    v_timezone := v_disponibilidad->>'zona_horaria';
    insert into public.citas(
      tenant_id,empresa_id,sede_id,paciente_id,paciente_nombre,servicio,servicio_id,
      treatment_plan_id,numero_sesion,fecha,hora,duracion,duracion_minutos,timezone,profesional,professional_user_id,
      estado,notas,conversacion_id,idempotency_key,idempotency_payload_hash,
      created_by,updated_by
    ) values (
      p_tenant_id,p_empresa_id,p_sede_id,v_patient_id,
      coalesce(nullif(btrim(v_data->>'paciente_nombre'),''),v_patient.full_name),
      coalesce(nullif(btrim(v_data->>'servicio'),''),v_service.nombre),
      v_service_id,v_plan_id,v_session_number,v_fecha,v_hora,v_duration::text,v_duration,v_timezone,
      v_provider.nombre||case when v_provider.apellido='' then '' else ' '||v_provider.apellido end,
      v_provider.professional_user_id,
      coalesce(nullif(v_data->>'estado',''),'Pendiente'),
      nullif(v_data->>'notas',''),nullif(v_data->>'conversacion_id',''),
      v_key,v_hash,v_actor,v_actor
    ) returning * into v_cita;

    v_after:=to_jsonb(v_cita);
    insert into public.appointment_events(
      tenant_id,cita_id,event_type,actor_user_id,idempotency_key,request_hash,after_snapshot
    ) values (p_tenant_id,v_cita.id,'CREADA',v_actor,v_key,v_hash,v_after);
    return jsonb_build_object('success',true,'idempotent_replay',false,'event_type','CREADA','cita',v_after);
  end if;

  if p_cita_id is null then raise exception 'CITA_ID_REQUIRED' using errcode='22023'; end if;
  select * into v_cita from public.citas
  where id=p_cita_id and tenant_id=p_tenant_id
    and empresa_id=p_empresa_id and sede_id=p_sede_id
  for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND_IN_SCOPE' using errcode='P0002'; end if;
  v_before:=to_jsonb(v_cita);

  if v_action='CANCELAR' then
    if v_cita.estado='Completada' or v_cita.cita_realizada or v_cita.session_evolution_id is not null then
      raise exception 'COMPLETED_CLINICAL_APPOINTMENT_CANNOT_BE_CANCELLED' using errcode='23514';
    end if;
    if v_cita.estado='Cancelada' then
      v_after:=to_jsonb(v_cita);
      v_event_type:='CANCELADA';
    else
      update public.citas set estado='Cancelada',updated_by=v_actor,notas=
        case when nullif(v_data->>'motivo','') is null then notas
          else concat_ws(E'\n',notas,'Cancelación: '||left(v_data->>'motivo',500)) end
      where id=v_cita.id returning * into v_cita;
      v_after:=to_jsonb(v_cita);
      v_event_type:='CANCELADA';
    end if;
  else
    if v_cita.estado in ('Cancelada','Completada','Inasistencia','Reprogramada') then
      raise exception 'APPOINTMENT_STATE_NOT_EDITABLE' using errcode='23514';
    end if;
    if v_action='EDITAR' then
      if v_data ? 'estado' or v_data ? 'tenant_id' or v_data ? 'empresa_id' or v_data ? 'sede_id'
         or v_data ? 'session_evolution_id' or v_data ? 'cita_realizada' then
        raise exception 'PROTECTED_APPOINTMENT_FIELDS' using errcode='22023';
      end if;
    end if;

    if v_data ? 'expected_updated_at'
       and (v_data->>'expected_updated_at')::timestamptz<>v_cita.updated_at then
      raise exception 'APPOINTMENT_CONCURRENT_MODIFICATION' using errcode='40001';
    end if;

    v_fecha:=coalesce(nullif(v_data->>'fecha','')::date,v_cita.fecha);
    v_hora:=coalesce(nullif(v_data->>'hora','')::time,v_cita.hora);
    v_duration:=coalesce(nullif(v_data->>'duracion_minutos','')::integer,v_cita.duracion_minutos);
    v_provider_id:=nullif(v_data->>'profesional_id','')::uuid;
    v_changed_schedule := v_fecha<>v_cita.fecha or v_hora<>v_cita.hora
      or v_duration is distinct from v_cita.duracion_minutos
      or v_provider_id is not null;

    if v_action='REPROGRAMAR' and v_fecha=v_cita.fecha and v_hora=v_cita.hora then
      raise exception 'RESCHEDULE_REQUIRES_NEW_DATE_OR_TIME' using errcode='22023';
    end if;

    if v_changed_schedule then
      if v_provider_id is not null then
        select * into v_provider from public.profesionales_agenda
        where id=v_provider_id and tenant_id=p_tenant_id and empresa_id=p_empresa_id
          and sede_id=p_sede_id and estado='Activo';
      elsif v_cita.professional_user_id is not null then
        select * into v_provider from public.profesionales_agenda
        where professional_user_id=v_cita.professional_user_id and tenant_id=p_tenant_id
          and empresa_id=p_empresa_id and sede_id=p_sede_id and estado='Activo';
      else
        select * into v_provider from public.profesionales_agenda
        where tenant_id=p_tenant_id and empresa_id=p_empresa_id and sede_id=p_sede_id
          and estado='Activo'
          and lower(btrim(nombre||case when apellido='' then '' else ' '||apellido end))=
              lower(btrim(coalesce(v_cita.profesional,'')))
        limit 2;
      end if;
      if not found or v_provider.id is null or v_provider.professional_user_id is null then
        raise exception 'ACTIVE_PROVIDER_PROFILE_REQUIRED' using errcode='23514';
      end if;
      if v_duration is null or v_duration<=0 or v_duration>720 then
        raise exception 'ACTIVE_APPOINTMENT_REQUIRES_VALID_DURATION' using errcode='23514';
      end if;
      -- Temporarily release the current appointment from availability calculation.
      -- The row lock is held; final UPDATE re-runs overlap guards before commit.
      update public.citas set estado='Reprogramada' where id=v_cita.id;
      v_disponibilidad:=public.consultar_disponibilidad_profesionales(
        p_tenant_id,p_empresa_id,p_sede_id,v_fecha,v_duration,1,v_provider.id
      );
      if v_disponibilidad->>'estado'<>'CONSULTADO' then
        raise exception 'APPOINTMENT_SLOT_NOT_AVAILABLE' using errcode='23P01';
      end if;
      select h.value into v_slot
      from jsonb_array_elements(v_disponibilidad->'horarios') h(value)
      where h.value->>'hora'=to_char(v_hora,'HH24:MI')
        and exists (
          select 1 from jsonb_array_elements(h.value->'profesionales') pp(value)
          where pp.value->>'profesional_id'=v_provider.id::text
        ) limit 1;
      if v_slot is null then raise exception 'APPOINTMENT_SLOT_NOT_AVAILABLE' using errcode='23P01'; end if;
      v_timezone:=v_disponibilidad->>'zona_horaria';
    end if;
    v_effective_patient_id := v_cita.paciente_id;
    v_plan_id := case when v_data ? 'treatment_plan_id' then nullif(v_data->>'treatment_plan_id','')::uuid else v_cita.treatment_plan_id end;
    v_session_number := case when v_data ? 'numero_sesion' then nullif(v_data->>'numero_sesion','')::numeric else v_cita.numero_sesion end;
    if v_plan_id is not null then
      if v_effective_patient_id is null then raise exception 'PATIENT_ID_REQUIRED_FOR_TREATMENT_PLAN' using errcode='22023'; end if;
      select * into v_plan from public.treatment_plans
      where id=v_plan_id and tenant_id=p_tenant_id and patient_id=v_effective_patient_id
        and (empresa_id is null or empresa_id=p_empresa_id) and (sede_id is null or sede_id=p_sede_id);
      if not found then raise exception 'TREATMENT_PLAN_NOT_FOUND_FOR_PATIENT_SCOPE' using errcode='23503'; end if;
      if v_session_number is not null and (v_session_number<=0 or (v_plan.total_sessions is not null and v_session_number>v_plan.total_sessions)) then
        raise exception 'INVALID_TREATMENT_SESSION_NUMBER' using errcode='23514';
      end if;
    elsif v_session_number is not null and v_session_number<=0 then
      raise exception 'INVALID_TREATMENT_SESSION_NUMBER' using errcode='23514';
    end if;
    update public.citas set
      paciente_nombre=coalesce(nullif(btrim(v_data->>'paciente_nombre'),''),paciente_nombre),
      notas=case when v_data ? 'notas' then nullif(v_data->>'notas','') else notas end,
      treatment_plan_id=v_plan_id,
      numero_sesion=v_session_number,
      conversacion_id=case when v_data ? 'conversacion_id' then nullif(v_data->>'conversacion_id','') else conversacion_id end,
      fecha=case when v_changed_schedule then v_fecha else fecha end,
      hora=case when v_changed_schedule then v_hora else hora end,
      duracion=case when v_changed_schedule then v_duration::text else duracion end,
      duracion_minutos=case when v_changed_schedule then v_duration else duracion_minutos end,
      profesional=case when v_changed_schedule then v_provider.nombre||case when v_provider.apellido='' then '' else ' '||v_provider.apellido end else profesional end,
      professional_user_id=case when v_changed_schedule then v_provider.professional_user_id else professional_user_id end,
      timezone=case when v_changed_schedule then v_timezone else timezone end,
      estado=case when v_changed_schedule or v_action='REPROGRAMAR' then 'Confirmada' else estado end,
      updated_by=v_actor
    where id=v_cita.id returning * into v_cita;
    v_after:=to_jsonb(v_cita);
    v_event_type:=case when v_action='REPROGRAMAR' then 'REPROGRAMADA' else 'EDITADA' end;
  end if;

  insert into public.appointment_events(
    tenant_id,cita_id,event_type,actor_user_id,idempotency_key,request_hash,before_snapshot,after_snapshot
  ) values (p_tenant_id,v_cita.id,v_event_type,v_actor,v_key,v_hash,v_before,v_after);
  return jsonb_build_object('success',true,'idempotent_replay',false,'event_type',v_event_type,'cita',v_after);
end;
$function$
;
revoke all on function public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text) from public,anon;
grant execute on function public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text) to authenticated;
comment on function public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text) is 'Atomic appointment lifecycle. Persists treatment_plan_id and numero_sesion; validates plan tenant, patient, company and site scope; preserves authentication, RBAC, availability, idempotency and immutable event controls.';