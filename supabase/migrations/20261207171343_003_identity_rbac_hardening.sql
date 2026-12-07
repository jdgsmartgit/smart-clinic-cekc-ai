-- FASE 001.8.2 hardening — platform administrators and safe revocation.
-- Platform administrators are separate from tenant-scoped RBAC roles.

create table public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  activo boolean not null default true,
  motivo text not null check (length(btrim(motivo)) > 0),
  created_by uuid references auth.users(id) on delete set null,
  revoked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((activo and revoked_at is null) or (not activo and revoked_at is not null))
);

alter table public.platform_admins enable row level security;
revoke all privileges on table public.platform_admins from public, anon, authenticated;
grant all privileges on table public.platform_admins to service_role;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = auth.uid() and pa.activo = true
  );
$$;
revoke all on function private.is_platform_admin() from public, anon;
grant execute on function private.is_platform_admin() to authenticated, service_role;

create or replace function private.validate_usuario_tenant_rol()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  membership_record record;
  role_record record;
begin
  select ut.empresa_id, ut.activo into membership_record
  from public.usuario_tenant ut
  where ut.id = new.usuario_tenant_id
    and ut.tenant_id = new.tenant_id;
  if not found then
    raise exception 'MEMBERSHIP_NOT_FOUND' using errcode = '23514';
  end if;

  select r.empresa_id, r.sede_id, r.activo into role_record
  from public.roles r
  where r.id = new.role_id and r.tenant_id = new.tenant_id;
  if not found then
    raise exception 'ROLE_NOT_FOUND' using errcode = '23514';
  end if;

  if new.activo is true and membership_record.activo is not true then
    raise exception 'ACTIVE_MEMBERSHIP_REQUIRED' using errcode = '23514';
  end if;
  if new.activo is true and role_record.activo is not true then
    raise exception 'ACTIVE_ROLE_REQUIRED' using errcode = '23514';
  end if;
  if new.activo is true and role_record.empresa_id is not null
     and membership_record.empresa_id is distinct from role_record.empresa_id then
    raise exception 'ROLE_OUTSIDE_MEMBERSHIP_COMPANY' using errcode = '23514';
  end if;
  if new.activo is true and role_record.sede_id is not null
     and not exists (
       select 1 from public.usuario_tenant_sede uts
       where uts.usuario_tenant_id = new.usuario_tenant_id
         and uts.tenant_id = new.tenant_id
         and uts.sede_id = role_record.sede_id
         and uts.activo = true
     ) then
    raise exception 'ROLE_SITE_NOT_ASSIGNED_TO_MEMBERSHIP' using errcode = '23514';
  end if;

  if new.activo = false and new.revoked_at is null then
    new.revoked_at := now();
  elsif new.activo = true then
    new.revoked_at := null;
  end if;
  return new;
end;
$$;

create trigger platform_admins_set_updated_at
before update on public.platform_admins
for each row execute function private.set_updated_at();

comment on table public.platform_admins is
  'Explicit platform-level administrators, separate from tenant-scoped roles.';
comment on function private.is_platform_admin() is
  'Trusted platform-admin predicate based on auth.uid() and a backend-managed allowlist.';
