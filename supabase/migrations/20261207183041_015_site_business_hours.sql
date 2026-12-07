-- FASE 001.8.4.8 — Branch business hours, weekly schedule and date exceptions.
-- Source entity: base44/entities/HorarioAtencion.jsonc.
-- Keep nested weekly/pause/exception payloads losslessly as JSONB; validate their contract.
create table public.horarios_atencion (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid not null,
  sede_id uuid not null,
  zona_horaria text not null,
  horario_semanal jsonb not null,
  excepciones jsonb not null default '[]'::jsonb,
  activo boolean not null default true,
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
  check (jsonb_typeof(horario_semanal) = 'object'),
  check (jsonb_typeof(excepciones) = 'array')
);
create unique index horarios_atencion_one_active_per_site on public.horarios_atencion(tenant_id,sede_id) where activo = true;
create index horarios_atencion_scope_idx on public.horarios_atencion(tenant_id,empresa_id,sede_id,activo);

create or replace function private.validate_horario_atencion()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare day_key text;
declare day_value jsonb;
declare exception_item jsonb;
declare exception_type text;
declare exception_date text;
begin
  if not exists (select 1 from pg_timezone_names z where z.name = new.zona_horaria) then
    raise exception 'INVALID_IANA_TIMEZONE' using errcode = '22023';
  end if;
  if jsonb_typeof(new.horario_semanal) <> 'object' then
    raise exception 'WEEKLY_SCHEDULE_MUST_BE_OBJECT' using errcode = '23514';
  end if;
  foreach day_key in array array['lunes','martes','miercoles','jueves','viernes','sabado','domingo'] loop
    day_value := new.horario_semanal -> day_key;
    if day_value is not null and jsonb_typeof(day_value) <> 'object' then
      raise exception 'WEEKLY_DAY_MUST_BE_OBJECT: %', day_key using errcode = '23514';
    end if;
    if day_value is not null and day_value ? 'activo' and jsonb_typeof(day_value -> 'activo') <> 'boolean' then
      raise exception 'WEEKLY_DAY_ACTIVE_MUST_BE_BOOLEAN: %', day_key using errcode = '23514';
    end if;
    if day_value is not null and day_value ? 'pausas' and jsonb_typeof(day_value -> 'pausas') <> 'array' then
      raise exception 'WEEKLY_DAY_BREAKS_MUST_BE_ARRAY: %', day_key using errcode = '23514';
    end if;
  end loop;
  if jsonb_typeof(new.excepciones) <> 'array' then
    raise exception 'SCHEDULE_EXCEPTIONS_MUST_BE_ARRAY' using errcode = '23514';
  end if;
  for exception_item in select value from jsonb_array_elements(new.excepciones) loop
    if jsonb_typeof(exception_item) <> 'object' then
      raise exception 'SCHEDULE_EXCEPTION_MUST_BE_OBJECT' using errcode = '23514';
    end if;
    exception_type := exception_item ->> 'tipo';
    exception_date := exception_item ->> 'fecha';
    if exception_type not in ('CERRADO','HORARIO_ESPECIAL') or exception_date is null
       or exception_date !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'INVALID_SCHEDULE_EXCEPTION' using errcode = '23514';
    end if;
    begin
      perform exception_date::date;
    exception when others then
      raise exception 'INVALID_SCHEDULE_EXCEPTION_DATE' using errcode = '23514';
    end;
    if exception_type = 'HORARIO_ESPECIAL'
       and (coalesce(exception_item ->> 'apertura','') = '' or coalesce(exception_item ->> 'cierre','') = '') then
      raise exception 'SPECIAL_HOURS_REQUIRE_OPEN_AND_CLOSE' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
create trigger horarios_atencion_validate before insert or update of zona_horaria,horario_semanal,excepciones
on public.horarios_atencion for each row execute function private.validate_horario_atencion();
create trigger horarios_atencion_set_updated_at before update on public.horarios_atencion
for each row execute function private.set_updated_at();

alter table public.horarios_atencion enable row level security;
revoke all privileges on table public.horarios_atencion from public,anon,authenticated;
grant select on table public.horarios_atencion to authenticated;
grant all privileges on table public.horarios_atencion to service_role;

insert into public.permisos(codigo,modulo,accion,descripcion) values
 ('schedule.hours.read','schedule.hours','read','Consultar horario semanal y excepciones de una sede'),
 ('schedule.hours.write','schedule.hours','write','Administrar horario semanal y excepciones mediante backend')
on conflict (codigo) do nothing;

create policy horarios_atencion_read_scoped on public.horarios_atencion for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'schedule.hours.read'))
);

comment on table public.horarios_atencion is 'Branch weekly business hours and date exceptions, scoped to one tenant/company/site and an explicit IANA timezone.';
comment on column public.horarios_atencion.horario_semanal is 'Lossless weekly JSONB from HorarioAtencion; days are lunes through domingo with active/open/close/breaks properties.';
comment on column public.horarios_atencion.excepciones is 'Lossless date exception array; supported types are CERRADO and HORARIO_ESPECIAL.';
