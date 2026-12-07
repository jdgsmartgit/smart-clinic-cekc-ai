-- FASE 001.8.6.1 — harden appointment lifecycle idempotency and input contract.
do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef(
    'public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text)'::regprocedure
  ) into v_def;

  v_old := E'  select * into v_existing_event\n';
  v_new := E'  perform pg_advisory_xact_lock(hashtextextended(\n    ''appointment-idempotency:''||p_tenant_id::text||'':''||v_key,0\n  ));\n\n  select * into v_existing_event\n';
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_IDEMPOTENCY_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old := E'    v_provider_id := nullif(v_data->>''profesional_id'','''')::uuid;\n';
  v_new := v_old||E'    if v_provider_id is null then\n      raise exception ''PROVIDER_PROFILE_ID_REQUIRED'' using errcode=''22023'';\n    end if;\n';
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_PROVIDER_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old := E'    if v_provider.professional_user_id is null then\n';
  v_new := E'    if coalesce(nullif(v_data->>''estado'',''''),''Pendiente'') not in (''Pendiente'',''Confirmada'') then\n      raise exception ''INVALID_INITIAL_APPOINTMENT_STATE'' using errcode=''22023'';\n    end if;\n    if coalesce(nullif(btrim(v_data->>''paciente_nombre''),''''),v_patient.full_name) is null then\n      raise exception ''PATIENT_NAME_REQUIRED'' using errcode=''22023'';\n    end if;\n\n'||v_old;
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_CREATE_VALIDATION_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old := E'    v_event_type:=case when v_action=''REPROGRAMAR'' then ''REPROGRAMADA''\n      when v_changed_schedule then ''REPROGRAMADA'' else ''EDITADA'' end;\n';
  v_new := E'    v_event_type:=case when v_action=''REPROGRAMAR'' then ''REPROGRAMADA'' else ''EDITADA'' end;\n';
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_EVENT_TYPE_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end $$;
