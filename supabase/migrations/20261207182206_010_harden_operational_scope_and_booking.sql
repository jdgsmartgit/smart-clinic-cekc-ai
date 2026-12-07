-- FASE 001.8.4.3 — Tighten company scope and provider-level concurrency.
create or replace function private.can_access_operational_scope(
  p_tenant_id uuid, p_empresa_id uuid, p_sede_id uuid
)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and exists (
    select 1 from public.usuario_tenant ut
    where ut.user_id = auth.uid()
      and ut.tenant_id = p_tenant_id
      and ut.activo = true
      and (ut.empresa_id is null or (p_empresa_id is not null and ut.empresa_id = p_empresa_id))
      and (
        (p_sede_id is null and (ut.sede_id is null or (p_empresa_id is not null and ut.empresa_id = p_empresa_id)))
        or (p_sede_id is not null and (
          ut.sede_id = p_sede_id
          or (ut.sede_id is null and (ut.empresa_id is null or ut.empresa_id = p_empresa_id))
          or exists (
            select 1 from public.usuario_tenant_sede uts
            where uts.usuario_tenant_id = ut.id and uts.tenant_id = ut.tenant_id
              and uts.sede_id = p_sede_id and uts.activo = true
          )
        ))
      )
  );
$$;
revoke all on function private.can_access_operational_scope(uuid,uuid,uuid) from public, anon;
grant execute on function private.can_access_operational_scope(uuid,uuid,uuid) to authenticated, service_role;

create or replace function private.enforce_appointment_booking()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare tenant_timezone text;
declare professional_key text;
begin
  select coalesce(nullif(t.timezone, ''), 'America/Bogota') into tenant_timezone
  from public.tenants t where t.id = new.tenant_id;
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

  if new.professional_user_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('appointment-professional-user:' || new.tenant_id::text || ':' || new.professional_user_id::text, 0));
    if exists (select 1 from public.citas c where c.id <> new.id and c.tenant_id = new.tenant_id
      and c.professional_user_id = new.professional_user_id and c.estado in ('Pendiente','Confirmada')
      and c.start_at < new.end_at and c.end_at > new.start_at) then
      raise exception 'APPOINTMENT_PROFESSIONAL_OVERLAP' using errcode = '23P01';
    end if;
  end if;

  professional_key := lower(btrim(coalesce(new.profesional, '')));
  if professional_key <> '' then
    perform pg_advisory_xact_lock(hashtextextended('appointment-professional-name:' || new.tenant_id::text || ':' || professional_key, 0));
    if exists (select 1 from public.citas c where c.id <> new.id and c.tenant_id = new.tenant_id
      and lower(btrim(coalesce(c.profesional, ''))) = professional_key
      and c.estado in ('Pendiente','Confirmada') and c.start_at < new.end_at and c.end_at > new.start_at) then
      raise exception 'APPOINTMENT_PROFESSIONAL_OVERLAP' using errcode = '23P01';
    end if;
  end if;

  if new.paciente_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('appointment-patient:' || new.tenant_id::text || ':' || new.paciente_id::text, 0));
    if exists (select 1 from public.citas c where c.id <> new.id and c.tenant_id = new.tenant_id
      and c.paciente_id = new.paciente_id and c.estado in ('Pendiente','Confirmada')
      and c.start_at < new.end_at and c.end_at > new.start_at) then
      raise exception 'APPOINTMENT_PATIENT_OVERLAP' using errcode = '23P01';
    end if;
  end if;
  return new;
end;
$$;
