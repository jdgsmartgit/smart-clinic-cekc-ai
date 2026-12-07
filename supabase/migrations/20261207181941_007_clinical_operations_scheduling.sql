-- FASE 001.8.4 — Clinical operations, treatment plans and scheduling.
-- Source mappings: Servicio, SesionServicio, ComponenteServicio, TreatmentPlan,
-- SessionEvolution, Cita, Consent, BodyMeasurement, BloqueoAgenda.
-- No production data is imported in this migration.

create or replace function private.can_access_operational_scope(
  p_tenant_id uuid, p_empresa_id uuid, p_sede_id uuid
)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.usuario_tenant ut
    where ut.user_id = auth.uid()
      and ut.tenant_id = p_tenant_id
      and ut.activo = true
      and (ut.empresa_id is null or p_empresa_id is null or ut.empresa_id = p_empresa_id)
      and (
        p_sede_id is null
        or ut.sede_id = p_sede_id
        or (ut.empresa_id is null and ut.sede_id is null)
        or exists (
          select 1 from public.usuario_tenant_sede uts
          where uts.usuario_tenant_id = ut.id
            and uts.tenant_id = ut.tenant_id
            and uts.sede_id = p_sede_id
            and uts.activo = true
        )
      )
  );
$$;
revoke all on function private.can_access_operational_scope(uuid,uuid,uuid) from public, anon;
grant execute on function private.can_access_operational_scope(uuid,uuid,uuid) to authenticated, service_role;

create table public.servicios (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  empresa_id uuid,
  sede_id uuid,
  nombre text not null check (length(btrim(nombre)) > 0),
  descripcion text,
  tipo_servicio text not null,
  precio numeric(14,2) check (precio is null or precio >= 0),
  tipo_precio text not null default 'POR_DEFINIR' check (tipo_precio in ('FIJO','GRATUITO','POR_DEFINIR')),
  duracion_minutos integer check (duracion_minutos is null or duracion_minutos >= 0),
  numero_sesiones numeric(8,2) check (numero_sesiones is null or numero_sesiones >= 0),
  sesiones_regalo numeric(8,2) not null default 0 check (sesiones_regalo >= 0),
  is_invasive boolean not null default false,
  disponible_online boolean not null default false,
  estado_comercial text not null default 'ACTIVO' check (estado_comercial in ('ACTIVO','INACTIVO','DESCONTINUADO')),
  archivado boolean not null default false,
  fecha_archivado timestamptz,
  tipo_servicio_especial text not null default 'NINGUNO' check (tipo_servicio_especial in ('NINGUNO','COMODIN_AGENDA')),
  alcance_sedes text not null default 'SIN_DEFINIR' check (alcance_sedes in ('SIN_DEFINIR','SEDE_LOCAL','SEDES_SELECCIONADAS','EMPRESA_COMPLETA')),
  total_costo_servicio numeric(14,2) check (total_costo_servicio is null or total_costo_servicio >= 0),
  total_costo_servicio_m numeric(14,2) check (total_costo_servicio_m is null or total_costo_servicio_m >= 0),
  costo_directo_venta numeric(14,2) check (costo_directo_venta is null or costo_directo_venta >= 0),
  tipo_costeo text not null default 'NO_CONFIGURADO' check (tipo_costeo in ('CALCULADO','MANUAL','NO_CONFIGURADO')),
  version_costeo numeric(12,2),
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index servicios_scope_status_idx on public.servicios(tenant_id, empresa_id, sede_id, estado_comercial);
create index servicios_name_idx on public.servicios(tenant_id, lower(nombre));

create table public.sesiones_servicio (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  servicio_id uuid not null,
  numero_sesion integer not null check (numero_sesion > 0),
  nombre_sesion text,
  duracion_minutos integer check (duracion_minutos is null or duracion_minutos >= 0),
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  unique (tenant_id, servicio_id, numero_sesion),
  foreign key (servicio_id, tenant_id) references public.servicios(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index sesiones_servicio_parent_idx on public.sesiones_servicio(tenant_id, servicio_id);

create table public.componentes_servicio (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  sesion_id uuid not null,
  servicio_id uuid not null,
  numero_sesion integer not null check (numero_sesion > 0),
  enfoque text,
  procedimiento text not null,
  recurso_cabina text,
  equipo text,
  tiempo_minutos numeric(10,2) check (tiempo_minutos is null or tiempo_minutos >= 0),
  valor_unitario numeric(14,2) check (valor_unitario is null or valor_unitario >= 0),
  cantidad numeric(12,3) not null default 1 check (cantidad >= 0),
  costo_total numeric(14,2) check (costo_total is null or costo_total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (sesion_id, tenant_id) references public.sesiones_servicio(id, tenant_id) on delete restrict,
  foreign key (servicio_id, tenant_id) references public.servicios(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index componentes_servicio_session_idx on public.componentes_servicio(tenant_id, sesion_id);
create index componentes_servicio_service_idx on public.componentes_servicio(tenant_id, servicio_id);

create table public.treatment_plans (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  patient_id uuid not null,
  treatment_name text not null check (length(btrim(treatment_name)) > 0),
  treatment_type text not null check (treatment_type in ('Facial','Corporal','Sueroterapia','Médico-estético','Combinado')),
  is_invasive boolean not null default false,
  objective text,
  total_sessions numeric(8,2) check (total_sessions is null or total_sessions >= 0),
  frequency text,
  equipment_used text[] not null default '{}',
  products_used text[] not null default '{}',
  home_recommendations text,
  start_date date,
  end_date date,
  responsible_professional text,
  status text not null default 'Activo' check (status in ('Activo','Completado','Pausado','Cancelado')),
  completed_sessions numeric(8,2) not null default 0 check (completed_sessions >= 0),
  origen text not null default 'Manual' check (origen in ('Manual','Venta')),
  factura_id text,
  linea_orden_id text,
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (patient_id, tenant_id) references public.patients(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create unique index treatment_plans_order_line_unique on public.treatment_plans(tenant_id, linea_orden_id) where linea_orden_id is not null;
create index treatment_plans_patient_status_idx on public.treatment_plans(tenant_id, patient_id, status);

create table public.citas (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  paciente_id uuid,
  paciente_nombre text not null check (length(btrim(paciente_nombre)) > 0),
  servicio text,
  servicio_id uuid,
  treatment_plan_id uuid,
  session_evolution_id uuid,
  fecha date not null,
  hora time without time zone not null,
  duracion text,
  duracion_minutos integer,
  timezone text,
  start_at timestamptz,
  end_at timestamptz,
  profesional text,
  professional_user_id uuid references auth.users(id) on delete set null,
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Confirmada','Completada','Cancelada','Inasistencia','Reprogramada')),
  estado_previo_sincronizacion text,
  numero_sesion numeric(8,2),
  notas text,
  cita_realizada boolean not null default false,
  conversacion_id text,
  idempotency_key text,
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (paciente_id, tenant_id) references public.patients(id, tenant_id) on delete restrict,
  foreign key (servicio_id, tenant_id) references public.servicios(id, tenant_id) on delete restrict,
  foreign key (treatment_plan_id, tenant_id) references public.treatment_plans(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null),
  check (duracion_minutos is null or duracion_minutos > 0),
  check (estado not in ('Pendiente','Confirmada') or duracion_minutos is not null),
  check (not cita_realizada or (estado = 'Completada' and session_evolution_id is not null))
);
create unique index citas_idempotency_unique on public.citas(tenant_id, idempotency_key) where idempotency_key is not null;
create index citas_calendar_idx on public.citas(tenant_id, sede_id, fecha, hora);
create index citas_patient_idx on public.citas(tenant_id, paciente_id, fecha desc) where paciente_id is not null;
create index citas_professional_idx on public.citas(tenant_id, sede_id, lower(btrim(profesional)), fecha, hora) where profesional is not null;

create table public.session_evolutions (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  patient_id uuid not null,
  treatment_plan_id uuid,
  cita_id uuid,
  session_date date not null,
  session_number integer not null check (session_number > 0),
  procedure_performed text,
  equipment_used text[] not null default '{}',
  products_used text[] not null default '{}',
  patient_reaction text,
  observed_changes text,
  post_session_recommendations text,
  professional_name text,
  professional_signature boolean not null default false,
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  unique (tenant_id, treatment_plan_id, session_number),
  foreign key (patient_id, tenant_id) references public.patients(id, tenant_id) on delete restrict,
  foreign key (treatment_plan_id, tenant_id) references public.treatment_plans(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index session_evolutions_patient_date_idx on public.session_evolutions(tenant_id, patient_id, session_date desc);
create index session_evolutions_plan_idx on public.session_evolutions(tenant_id, treatment_plan_id, session_number) where treatment_plan_id is not null;

alter table public.citas add constraint citas_session_evolution_fk
  foreign key (session_evolution_id, tenant_id) references public.session_evolutions(id, tenant_id) on delete restrict;
alter table public.session_evolutions add constraint session_evolutions_cita_fk
  foreign key (cita_id, tenant_id) references public.citas(id, tenant_id) on delete restrict;
create unique index session_evolutions_cita_unique on public.session_evolutions(tenant_id, cita_id) where cita_id is not null;

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  patient_id uuid not null,
  treatment_plan_id uuid,
  consent_type text not null check (consent_type in ('General','Tratamiento facial','Tratamiento corporal','Sueroterapia','Médico-estético','Uso de imagen')),
  consent_date date not null,
  digital_acceptance boolean not null default false,
  signature_name text,
  document_url text,
  notes text,
  revoked_at timestamptz,
  revocation_reason text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (patient_id, tenant_id) references public.patients(id, tenant_id) on delete restrict,
  foreign key (treatment_plan_id, tenant_id) references public.treatment_plans(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index consents_patient_date_idx on public.consents(tenant_id, patient_id, consent_date desc);

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  patient_id uuid not null,
  treatment_plan_id uuid,
  session_evolution_id uuid,
  measurement_date date not null,
  weight numeric(8,3),
  height numeric(8,3),
  body_fat_percentage numeric(7,3),
  clasificacion_grasa text,
  muscle_mass_percentage numeric(7,3),
  clasificacion_musculo text,
  water_percentage numeric(7,3),
  clasificacion_agua text,
  abdomen_high numeric(8,2),
  abdomen_mid numeric(8,2),
  abdomen_low numeric(8,2),
  hip numeric(8,2),
  busto numeric(8,2),
  neck numeric(8,2),
  perimetro_muneca numeric(8,2),
  arm_right numeric(8,2),
  arm_left numeric(8,2),
  thigh_right numeric(8,2),
  thigh_left numeric(8,2),
  observations text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (patient_id, tenant_id) references public.patients(id, tenant_id) on delete restrict,
  foreign key (treatment_plan_id, tenant_id) references public.treatment_plans(id, tenant_id) on delete restrict,
  foreign key (session_evolution_id, tenant_id) references public.session_evolutions(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create index body_measurements_patient_date_idx on public.body_measurements(tenant_id, patient_id, measurement_date desc);

create table public.bloqueos_agenda (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  empresa_id uuid not null,
  sede_id uuid,
  lock_key text not null check (length(btrim(lock_key)) > 0),
  estado text not null default 'LIBRE' check (estado in ('LIBRE','OCUPADO')),
  token_hash text,
  expira_en timestamptz,
  actualizado_en timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tenant_id, empresa_id, lock_key),
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null),
  check ((estado = 'LIBRE' and token_hash is null) or (estado = 'OCUPADO' and token_hash is not null and expira_en is not null))
);
create index bloqueos_agenda_expiry_idx on public.bloqueos_agenda(tenant_id, expira_en) where estado = 'OCUPADO';

create or replace function private.validate_service_component_parent()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare parent_service_id uuid;
begin
  select ss.servicio_id into parent_service_id from public.sesiones_servicio ss
  where ss.id = new.sesion_id and ss.tenant_id = new.tenant_id;
  if not found or parent_service_id is distinct from new.servicio_id then
    raise exception 'SERVICE_SESSION_PARENT_MISMATCH' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger componentes_servicio_parent_guard before insert or update of sesion_id, servicio_id, tenant_id
on public.componentes_servicio for each row execute function private.validate_service_component_parent();

create or replace function private.validate_treatment_plan_patient()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if not exists (select 1 from public.patients p where p.id = new.patient_id and p.tenant_id = new.tenant_id) then
    raise exception 'PATIENT_NOT_FOUND_IN_TENANT' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger treatment_plans_patient_guard before insert or update of patient_id, tenant_id
on public.treatment_plans for each row execute function private.validate_treatment_plan_patient();

create or replace function private.validate_session_evolution_parent()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare plan_patient_id uuid;
declare appointment_patient_id uuid;
begin
  if not exists (select 1 from public.patients p where p.id = new.patient_id and p.tenant_id = new.tenant_id) then
    raise exception 'PATIENT_NOT_FOUND_IN_TENANT' using errcode = '23503';
  end if;
  if new.treatment_plan_id is not null then
    select tp.patient_id into plan_patient_id from public.treatment_plans tp where tp.id = new.treatment_plan_id and tp.tenant_id = new.tenant_id;
    if not found or plan_patient_id is distinct from new.patient_id then
      raise exception 'TREATMENT_PLAN_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.cita_id is not null then
    select c.paciente_id into appointment_patient_id from public.citas c where c.id = new.cita_id and c.tenant_id = new.tenant_id;
    if not found or (appointment_patient_id is not null and appointment_patient_id is distinct from new.patient_id) then
      raise exception 'APPOINTMENT_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger session_evolutions_parent_guard before insert or update of patient_id, treatment_plan_id, cita_id, tenant_id
on public.session_evolutions for each row execute function private.validate_session_evolution_parent();

create or replace function private.validate_appointment_parent()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare plan_patient_id uuid;
declare evolution_patient_id uuid;
begin
  if new.paciente_id is not null and not exists (select 1 from public.patients p where p.id = new.paciente_id and p.tenant_id = new.tenant_id) then
    raise exception 'PATIENT_NOT_FOUND_IN_TENANT' using errcode = '23503';
  end if;
  if new.treatment_plan_id is not null then
    select tp.patient_id into plan_patient_id from public.treatment_plans tp where tp.id = new.treatment_plan_id and tp.tenant_id = new.tenant_id;
    if not found or (new.paciente_id is not null and plan_patient_id is distinct from new.paciente_id) then
      raise exception 'TREATMENT_PLAN_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.session_evolution_id is not null then
    select se.patient_id into evolution_patient_id from public.session_evolutions se where se.id = new.session_evolution_id and se.tenant_id = new.tenant_id;
    if not found or (new.paciente_id is not null and evolution_patient_id is distinct from new.paciente_id) then
      raise exception 'SESSION_EVOLUTION_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger citas_parent_guard before insert or update of paciente_id, treatment_plan_id, session_evolution_id, tenant_id
on public.citas for each row execute function private.validate_appointment_parent();

create or replace function private.validate_patient_plan_child()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare plan_patient_id uuid;
declare evolution_patient_id uuid;
begin
  if new.treatment_plan_id is not null then
    select tp.patient_id into plan_patient_id from public.treatment_plans tp where tp.id = new.treatment_plan_id and tp.tenant_id = new.tenant_id;
    if not found or plan_patient_id is distinct from new.patient_id then
      raise exception 'TREATMENT_PLAN_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.session_evolution_id is not null then
    select se.patient_id into evolution_patient_id from public.session_evolutions se where se.id = new.session_evolution_id and se.tenant_id = new.tenant_id;
    if not found or evolution_patient_id is distinct from new.patient_id then
      raise exception 'SESSION_EVOLUTION_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger consents_patient_plan_guard before insert or update of patient_id, treatment_plan_id, tenant_id
on public.consents for each row execute function private.validate_patient_plan_child();
create trigger body_measurements_patient_plan_guard before insert or update of patient_id, treatment_plan_id, session_evolution_id, tenant_id
on public.body_measurements for each row execute function private.validate_patient_plan_child();

create or replace function private.enforce_appointment_booking()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare tenant_timezone text;
declare professional_key text;
begin
  select coalesce(nullif(t.timezone, ''), 'America/Bogota') into tenant_timezone from public.tenants t where t.id = new.tenant_id;
  if not found then raise exception 'TENANT_NOT_FOUND' using errcode = '23503'; end if;
  new.timezone := coalesce(nullif(new.timezone, ''), tenant_timezone, 'America/Bogota');
  if not exists (select 1 from pg_timezone_names z where z.name = new.timezone) then
    raise exception 'INVALID_IANA_TIMEZONE' using errcode = '22023';
  end if;
  if new.estado in ('Pendiente','Confirmada') and (new.duracion_minutos is null or new.duracion_minutos <= 0) then
    raise exception 'ACTIVE_APPOINTMENT_REQUIRES_DURATION_MINUTES' using errcode = '23514';
  end if;
  new.start_at := (new.fecha + new.hora) at time zone new.timezone;
  if new.duracion_minutos is not null then new.end_at := new.start_at + make_interval(mins => new.duracion_minutos);
  else new.end_at := null; end if;
  if new.estado not in ('Pendiente','Confirmada') then return new; end if;
  professional_key := lower(btrim(coalesce(new.profesional, '')));
  if professional_key <> '' then
    perform pg_advisory_xact_lock(hashtextextended('appointment-professional:' || new.tenant_id::text || ':' || coalesce(new.sede_id::text, 'no-site') || ':' || professional_key, 0));
    if exists (select 1 from public.citas c where c.id <> new.id and c.tenant_id = new.tenant_id
      and c.sede_id is not distinct from new.sede_id and lower(btrim(coalesce(c.profesional, ''))) = professional_key
      and c.estado in ('Pendiente','Confirmada') and c.start_at < new.end_at and c.end_at > new.start_at) then
      raise exception 'APPOINTMENT_PROFESSIONAL_OVERLAP' using errcode = '23P01';
    end if;
  end if;
  if new.paciente_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('appointment-patient:' || new.tenant_id::text || ':' || new.paciente_id::text, 0));
    if exists (select 1 from public.citas c where c.id <> new.id and c.tenant_id = new.tenant_id and c.paciente_id = new.paciente_id
      and c.estado in ('Pendiente','Confirmada') and c.start_at < new.end_at and c.end_at > new.start_at) then
      raise exception 'APPOINTMENT_PATIENT_OVERLAP' using errcode = '23P01';
    end if;
  end if;
  return new;
end;
$$;
create trigger citas_booking_guard before insert or update of tenant_id, sede_id, paciente_id, fecha, hora, duracion_minutos, timezone, profesional, estado
on public.citas for each row execute function private.enforce_appointment_booking();

create or replace function private.claim_agenda_lock(
  p_tenant_id uuid, p_empresa_id uuid, p_sede_id uuid, p_lock_key text, p_token_hash text, p_expires_at timestamptz
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare claimed_id uuid;
begin
  if p_tenant_id is null or p_empresa_id is null or length(btrim(coalesce(p_lock_key,''))) = 0
     or length(btrim(coalesce(p_token_hash,''))) = 0 or p_expires_at <= now() then
    raise exception 'INVALID_AGENDA_LOCK_ARGUMENTS' using errcode = '22023';
  end if;
  insert into public.bloqueos_agenda(tenant_id, empresa_id, sede_id, lock_key, estado, token_hash, expira_en, actualizado_en)
  values (p_tenant_id,p_empresa_id,p_sede_id,p_lock_key,'OCUPADO',p_token_hash,p_expires_at,now())
  on conflict (tenant_id,empresa_id,lock_key) do update
    set sede_id = excluded.sede_id, estado = 'OCUPADO', token_hash = excluded.token_hash,
        expira_en = excluded.expira_en, actualizado_en = now()
    where public.bloqueos_agenda.estado = 'LIBRE' or public.bloqueos_agenda.expira_en <= now()
  returning id into claimed_id;
  if claimed_id is null then raise exception 'AGENDA_LOCK_UNAVAILABLE' using errcode = '55P03'; end if;
  return claimed_id;
end;
$$;
revoke all on function private.claim_agenda_lock(uuid,uuid,uuid,text,text,timestamptz) from public, anon, authenticated;
grant execute on function private.claim_agenda_lock(uuid,uuid,uuid,text,text,timestamptz) to service_role;

create trigger servicios_set_updated_at before update on public.servicios for each row execute function private.set_updated_at();
create trigger sesiones_servicio_set_updated_at before update on public.sesiones_servicio for each row execute function private.set_updated_at();
create trigger componentes_servicio_set_updated_at before update on public.componentes_servicio for each row execute function private.set_updated_at();
create trigger treatment_plans_set_updated_at before update on public.treatment_plans for each row execute function private.set_updated_at();
create trigger citas_set_updated_at before update on public.citas for each row execute function private.set_updated_at();
create trigger session_evolutions_set_updated_at before update on public.session_evolutions for each row execute function private.set_updated_at();
create trigger consents_set_updated_at before update on public.consents for each row execute function private.set_updated_at();
create trigger body_measurements_set_updated_at before update on public.body_measurements for each row execute function private.set_updated_at();

insert into public.permisos(codigo,modulo,accion,descripcion) values
 ('service.catalog.read','service.catalog','read','Consultar catálogo de servicios y estructura de sesiones'),
 ('service.catalog.write','service.catalog','write','Administrar catálogo de servicios mediante backend'),
 ('treatment_plan.read','treatment_plan','read','Consultar planes de tratamiento'),
 ('treatment_plan.write','treatment_plan','write','Crear y actualizar planes de tratamiento mediante backend'),
 ('session_evolution.read','session_evolution','read','Consultar evolución clínica por sesión'),
 ('session_evolution.write','session_evolution','write','Registrar evolución clínica mediante backend'),
 ('appointment.read','appointment','read','Consultar agenda dentro del ámbito autorizado'),
 ('appointment.write','appointment','write','Crear, modificar y cancelar citas mediante backend'),
 ('consent.read','consent','read','Consultar consentimientos informados'),
 ('consent.write','consent','write','Registrar y actualizar consentimientos mediante backend'),
 ('body_measurement.read','body_measurement','read','Consultar mediciones corporales'),
 ('body_measurement.write','body_measurement','write','Registrar mediciones corporales mediante backend')
on conflict (codigo) do nothing;

alter table public.servicios enable row level security;
alter table public.sesiones_servicio enable row level security;
alter table public.componentes_servicio enable row level security;
alter table public.treatment_plans enable row level security;
alter table public.citas enable row level security;
alter table public.session_evolutions enable row level security;
alter table public.consents enable row level security;
alter table public.body_measurements enable row level security;
alter table public.bloqueos_agenda enable row level security;

revoke all privileges on table public.servicios, public.sesiones_servicio, public.componentes_servicio,
  public.treatment_plans, public.citas, public.session_evolutions, public.consents,
  public.body_measurements, public.bloqueos_agenda from public, anon, authenticated;
grant select on table public.servicios, public.sesiones_servicio, public.componentes_servicio,
  public.treatment_plans, public.citas, public.session_evolutions, public.consents,
  public.body_measurements to authenticated;
grant all privileges on table public.servicios, public.sesiones_servicio, public.componentes_servicio,
  public.treatment_plans, public.citas, public.session_evolutions, public.consents,
  public.body_measurements, public.bloqueos_agenda to service_role;

create policy servicios_read_scoped on public.servicios for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'service.catalog.read'))
);
create policy sesiones_servicio_read_scoped on public.sesiones_servicio for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'service.catalog.read'))
);
create policy componentes_servicio_read_scoped on public.componentes_servicio for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'service.catalog.read'))
);
create policy treatment_plans_read_scoped on public.treatment_plans for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'treatment_plan.read'))
);
create policy citas_read_scoped on public.citas for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'appointment.read'))
);
create policy session_evolutions_read_scoped on public.session_evolutions for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'session_evolution.read'))
);
create policy consents_read_scoped on public.consents for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'consent.read'))
);
create policy body_measurements_read_scoped on public.body_measurements for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'body_measurement.read'))
);

comment on table public.citas is 'Appointment calendar with tenant-local date/time, BCE timezone capture, idempotency key and serialized overlap protection.';
comment on column public.citas.start_at is 'Derived absolute instant from fecha + hora + captured IANA timezone.';
comment on column public.citas.duracion_minutos is 'Required for active appointments so overlapping reservations can be prevented transactionally.';
comment on table public.bloqueos_agenda is 'Short-lived agenda locks. token_hash stores only a digest, never the raw reservation token.';
comment on table public.treatment_plans is 'Treatment plans linked to patients; line_order_id is an idempotency key for sale-originated plans.';
comment on table public.session_evolutions is 'Clinical evolution for each performed treatment session; appointment linkage is tenant-scoped.';
comment on table public.consents is 'Informed consent records with explicit revocation metadata.';
comment on table public.body_measurements is 'Longitudinal body measurement records linked to the patient and optional treatment/session.';
