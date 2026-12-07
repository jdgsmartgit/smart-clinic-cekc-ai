-- FASE 001.8.5 — Provider availability normalization and read-only slot engine.
-- Source mapping: Empleado.horario_semanal / pausas_agenda and BloqueoDisponibilidad.
-- No production data is imported. Legacy employee rows are intentionally not fabricated.

create table public.profesionales_agenda (
  id uuid primary key default gen_random_uuid(),
  legacy_id text not null,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  empresa_id uuid not null,
  sede_id uuid not null,
  professional_user_id uuid references auth.users(id) on delete set null,
  nombre text not null check (length(btrim(nombre)) > 0),
  apellido text not null default '',
  estado text not null default 'Activo' check (estado in ('Activo','Inactivo','Vacaciones')),
  horario_semanal jsonb not null default '{}'::jsonb,
  pausas_agenda jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,tenant_id),
  unique (tenant_id,legacy_id),
  foreign key (empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
  foreign key (sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
  check (jsonb_typeof(horario_semanal)='object'),
  check (jsonb_typeof(pausas_agenda)='array')
);
create index profesionales_agenda_scope_status_idx
  on public.profesionales_agenda(tenant_id,empresa_id,sede_id,estado);
create index profesionales_agenda_auth_user_idx
  on public.profesionales_agenda(tenant_id,professional_user_id)
  where professional_user_id is not null;
create unique index profesionales_agenda_auth_user_site_unique
  on public.profesionales_agenda(tenant_id,sede_id,professional_user_id)
  where professional_user_id is not null;

create table public.bloqueos_disponibilidad (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid not null,
  sede_id uuid not null,
  profesional_agenda_id uuid not null,
  inicio_at timestamptz not null,
  fin_at timestamptz not null,
  motivo text not null check (motivo in ('PERMISO','INCAPACIDAD','VACACIONES','AUSENCIA','CAPACITACION','OTRO')),
  observaciones text,
  estado text not null default 'ACTIVO' check (estado in ('ACTIVO','CANCELADO')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,tenant_id),
  unique (tenant_id,legacy_id),
  foreign key (empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
  foreign key (sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
  foreign key (profesional_agenda_id,tenant_id) references public.profesionales_agenda(id,tenant_id) on delete restrict,
  check (fin_at > inicio_at)
);
create index bloqueos_disponibilidad_provider_window_idx
  on public.bloqueos_disponibilidad(tenant_id,profesional_agenda_id,inicio_at,fin_at)
  where estado='ACTIVO';
create index bloqueos_disponibilidad_scope_idx
  on public.bloqueos_disponibilidad(tenant_id,empresa_id,sede_id,inicio_at)
  where estado='ACTIVO';

create or replace function private.validate_professional_schedule()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare day_key text; day_value jsonb; pause_item jsonb;
begin
  foreach day_key in array array['lunes','martes','miercoles','jueves','viernes','sabado','domingo'] loop
    day_value := new.horario_semanal -> day_key;
    if day_value is not null and jsonb_typeof(day_value)<>'object' then
      raise exception 'PROFESSIONAL_DAY_MUST_BE_OBJECT: %',day_key using errcode='23514';
    end if;
    if day_value is not null and day_value ? 'activo'
       and jsonb_typeof(day_value->'activo')<>'boolean' then
      raise exception 'PROFESSIONAL_DAY_ACTIVE_MUST_BE_BOOLEAN: %',day_key using errcode='23514';
    end if;
  end loop;
  for pause_item in select value from jsonb_array_elements(new.pausas_agenda) loop
    if jsonb_typeof(pause_item)<>'object'
       or coalesce(pause_item->>'dia','') not in ('lunes','martes','miercoles','jueves','viernes','sabado','domingo')
       or coalesce(pause_item->>'inicio','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(pause_item->>'fin','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or (pause_item->>'fin')::time <= (pause_item->>'inicio')::time then
      raise exception 'INVALID_PROFESSIONAL_BREAK' using errcode='23514';
    end if;
  end loop;
  return new;
end;
$$;
create trigger profesionales_agenda_validate
before insert or update of horario_semanal,pausas_agenda
on public.profesionales_agenda for each row
execute function private.validate_professional_schedule();

create or replace function private.set_updated_at_professional_availability()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin new.updated_at=now(); return new; end;
$$;
create trigger profesionales_agenda_updated_at before update on public.profesionales_agenda
for each row execute function private.set_updated_at_professional_availability();
create trigger bloqueos_disponibilidad_updated_at before update on public.bloqueos_disponibilidad
for each row execute function private.set_updated_at_professional_availability();

alter table public.profesionales_agenda enable row level security;
alter table public.bloqueos_disponibilidad enable row level security;
revoke all on public.profesionales_agenda,public.bloqueos_disponibilidad from public,anon,authenticated;
grant select on public.profesionales_agenda,public.bloqueos_disponibilidad to authenticated;
grant all on public.profesionales_agenda,public.bloqueos_disponibilidad to service_role;

insert into public.permisos(codigo,modulo,accion,descripcion) values
 ('schedule.availability.read','schedule.availability','read','Consultar disponibilidad de profesionales y espacios de agenda'),
 ('schedule.availability.write','schedule.availability','write','Administrar jornadas individuales y bloqueos de disponibilidad')
on conflict(codigo) do nothing;

create policy profesionales_agenda_read_scoped on public.profesionales_agenda
for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'schedule.availability.read'))
);
create policy bloqueos_disponibilidad_read_scoped on public.bloqueos_disponibilidad
for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'schedule.availability.read'))
);

create or replace function public.consultar_disponibilidad_profesionales(
  p_tenant_id uuid,
  p_empresa_id uuid,
  p_sede_id uuid,
  p_fecha date,
  p_duracion_minutos integer,
  p_paso_minutos integer default 30,
  p_profesional_id uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path=pg_catalog,public,private,auth
as $$
declare
  v_horario public.horarios_atencion%rowtype;
  v_dia_key text;
  v_dia jsonb;
  v_excepcion jsonb;
  v_apertura time;
  v_cierre time;
  v_pausa_inicio time;
  v_pausa_fin time;
  v_zona text;
  v_inicio_local timestamp;
  v_fin_local timestamp;
  v_slots jsonb;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED' using errcode='42501'; end if;
  if p_tenant_id is null or p_empresa_id is null or p_sede_id is null or p_fecha is null
     or p_duracion_minutos is null or p_duracion_minutos<=0 or p_duracion_minutos>720
     or p_paso_minutos is null or p_paso_minutos<=0 or p_paso_minutos>240 then
    raise exception 'INVALID_AVAILABILITY_ARGUMENTS' using errcode='22023';
  end if;
  if not private.can_access_operational_scope(p_tenant_id,p_empresa_id,p_sede_id)
     or not private.has_tenant_permission(p_tenant_id,'appointment.read') then
    raise exception 'AUTHORIZATION_DENIED' using errcode='42501';
  end if;

  select * into v_horario
  from public.horarios_atencion h
  where h.tenant_id=p_tenant_id and h.empresa_id=p_empresa_id
    and h.sede_id=p_sede_id and h.activo=true
  limit 1;
  if not found then
    return jsonb_build_object('estado','SIN_HORARIO_CONFIGURADO','horarios','[]'::jsonb,'profesionales_consultados',0);
  end if;

  v_zona:=v_horario.zona_horaria;
  v_dia_key:=case extract(isodow from p_fecha)::integer
    when 1 then 'lunes' when 2 then 'martes' when 3 then 'miercoles'
    when 4 then 'jueves' when 5 then 'viernes' when 6 then 'sabado' else 'domingo' end;
  select e.value into v_excepcion
  from jsonb_array_elements(v_horario.excepciones) e(value)
  where e.value->>'fecha'=p_fecha::text limit 1;
  if v_excepcion->>'tipo'='CERRADO' then
    return jsonb_build_object('estado','CERRADO','motivo',coalesce(v_excepcion->>'motivo',''),'horarios','[]'::jsonb,'profesionales_consultados',0);
  end if;

  v_dia:=v_horario.horario_semanal->v_dia_key;
  if v_excepcion->>'tipo'='HORARIO_ESPECIAL' then
    v_apertura:=(v_excepcion->>'apertura')::time;
    v_cierre:=(v_excepcion->>'cierre')::time;
  else
    if coalesce(v_dia->>'activo','false')<>'true' then
      return jsonb_build_object('estado','CERRADO_O_SIN_HORARIO','horarios','[]'::jsonb,'profesionales_consultados',0);
    end if;
    v_apertura:=(v_dia->>'apertura')::time;
    v_cierre:=(v_dia->>'cierre')::time;
  end if;
  if v_apertura is null or v_cierre is null or v_cierre<=v_apertura then
    return jsonb_build_object('estado','HORARIO_SEDE_INVALIDO','horarios','[]'::jsonb,'profesionales_consultados',0);
  end if;
  v_pausa_inicio:=nullif(v_dia->>'pausa_inicio','')::time;
  v_pausa_fin:=nullif(v_dia->>'pausa_fin','')::time;
  v_inicio_local:=p_fecha+v_apertura;
  v_fin_local:=p_fecha+v_cierre;

  with profesionales as (
    select p.*,
      p.horario_semanal->v_dia_key as jornada,
      greatest(v_apertura,(p.horario_semanal->v_dia_key->>'apertura')::time) as apertura_efectiva,
      least(v_cierre,(p.horario_semanal->v_dia_key->>'cierre')::time) as cierre_efectivo
    from public.profesionales_agenda p
    where p.tenant_id=p_tenant_id and p.empresa_id=p_empresa_id and p.sede_id=p_sede_id
      and p.estado='Activo'
      and (p_profesional_id is null or p.id=p_profesional_id)
      and coalesce(p.horario_semanal->v_dia_key->>'activo','false')='true'
      and (p.horario_semanal->v_dia_key->>'apertura') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and (p.horario_semanal->v_dia_key->>'cierre') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ), slots as (
    select gs.local_start,
      (gs.local_start at time zone v_zona) as start_at,
      ((gs.local_start+make_interval(mins=>p_duracion_minutos)) at time zone v_zona) as end_at,
      prof.id as profesional_id,
      prof.nombre||case when prof.apellido='' then '' else ' '||prof.apellido end as profesional,
      prof.professional_user_id
    from profesionales prof
    cross join lateral generate_series(
      p_fecha+prof.apertura_efectiva,
      p_fecha+prof.cierre_efectivo-make_interval(mins=>p_duracion_minutos),
      make_interval(mins=>p_paso_minutos)
    ) gs(local_start)
    where prof.cierre_efectivo>prof.apertura_efectiva
      and gs.local_start>=v_inicio_local
      and gs.local_start+make_interval(mins=>p_duracion_minutos)<=v_fin_local
      and (v_pausa_inicio is null or v_pausa_fin is null
        or gs.local_start+make_interval(mins=>p_duracion_minutos)<=p_fecha+v_pausa_inicio
        or gs.local_start>=p_fecha+v_pausa_fin)
      and not exists (
        select 1 from jsonb_array_elements(prof.pausas_agenda) b(value)
        where b.value->>'dia'=v_dia_key
          and gs.local_start < p_fecha+(b.value->>'fin')::time
          and gs.local_start+make_interval(mins=>p_duracion_minutos)>p_fecha+(b.value->>'inicio')::time
      )
      and ((gs.local_start at time zone v_zona) at time zone v_zona)=gs.local_start
      and (p_fecha<> (now() at time zone v_zona)::date
        or gs.local_start > (now() at time zone v_zona))
      and not exists (
        select 1 from public.citas c
        where c.tenant_id=p_tenant_id
          and c.estado not in ('Cancelada','Reprogramada','Inasistencia')
          and (
            (prof.professional_user_id is not null and c.professional_user_id=prof.professional_user_id)
            or (c.professional_user_id is null and lower(regexp_replace(btrim(coalesce(c.profesional,'')),'\s+',' ','g'))=
              lower(regexp_replace(btrim(prof.nombre||case when prof.apellido='' then '' else ' '||prof.apellido end),'\s+',' ','g')))
          )
          and coalesce(c.start_at,(c.fecha+c.hora) at time zone coalesce(c.timezone,v_zona))
              < ((gs.local_start+make_interval(mins=>p_duracion_minutos)) at time zone v_zona)
          and coalesce(c.end_at,(c.fecha+c.hora+make_interval(mins=>coalesce(c.duracion_minutos,p_duracion_minutos))) at time zone coalesce(c.timezone,v_zona))
              > (gs.local_start at time zone v_zona)
      )
      and not exists (
        select 1 from public.bloqueos_disponibilidad b
        where b.tenant_id=p_tenant_id and b.profesional_agenda_id=prof.id
          and b.estado='ACTIVO'
          and b.inicio_at < ((gs.local_start+make_interval(mins=>p_duracion_minutos)) at time zone v_zona)
          and b.fin_at > (gs.local_start at time zone v_zona)
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'hora',to_char(local_start,'HH24:MI'),
    'start_at',start_at,
    'end_at',end_at,
    'profesionales',jsonb_build_array(jsonb_build_object('profesional_id',profesional_id,'profesional',profesional))
  ) order by local_start,profesional),'[]'::jsonb),count(*)
  into v_slots,v_count from slots;

  return jsonb_build_object(
    'estado','CONSULTADO',
    'fecha',p_fecha,
    'zona_horaria',v_zona,
    'duracion_minutos',p_duracion_minutos,
    'profesionales_consultados',(select count(*) from public.profesionales_agenda p
      where p.tenant_id=p_tenant_id and p.empresa_id=p_empresa_id and p.sede_id=p_sede_id
        and p.estado='Activo' and (p_profesional_id is null or p.id=p_profesional_id)),
    'total_asignaciones_disponibles',v_count,
    'horarios',v_slots
  );
end;
$$;

revoke all on function public.consultar_disponibilidad_profesionales(uuid,uuid,uuid,date,integer,integer,uuid) from public,anon;
grant execute on function public.consultar_disponibilidad_profesionales(uuid,uuid,uuid,date,integer,integer,uuid) to authenticated;

comment on table public.profesionales_agenda is 'Normalized provider agenda profile mapped from Base44 Empleado.horario_semanal and pausas_agenda. No implicit schedule defaults.';
comment on table public.bloqueos_disponibilidad is 'Provider absence and unavailability intervals normalized from Base44 BloqueoDisponibilidad.';
comment on function public.consultar_disponibilidad_profesionales(uuid,uuid,uuid,date,integer,integer,uuid) is 'Read-only slot calculation using branch hours, provider weekly schedule, breaks, exceptions, appointments and provider blocks. Does not reserve or confirm appointments.';
