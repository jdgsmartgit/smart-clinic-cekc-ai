-- FASE 001.8.2 — Identity & RBAC
-- Supabase Auth is the identity source; user-editable metadata is never authoritative.
-- Authenticated users can read only their own memberships and site assignments.
-- Writes and RBAC administration remain backend/service-role only at this stage.

alter table public.sedes
  add constraint sedes_id_tenant_unique unique (id, tenant_id);

create table public.usuario_tenant (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  user_id uuid not null references auth.users(id) on delete restrict,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  empresa_id uuid,
  sede_id uuid,
  nombre text,
  email text,
  telefono text,
  rol_legacy text,
  activo boolean not null default true,
  invitacion_id text,
  fecha_aceptacion timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (id, tenant_id, empresa_id),
  unique (tenant_id, legacy_id),
  foreign key (empresa_id, tenant_id)
    references public.empresas (id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id)
    references public.sedes (id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null),
  check (rol_legacy is null or rol_legacy in
    ('superadmin', 'admin_tenant', 'admin_empresa', 'admin_sede', 'operador'))
);
create unique index usuario_tenant_identity_scope_unique
  on public.usuario_tenant (
    tenant_id, user_id,
    coalesce(empresa_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index usuario_tenant_user_active_idx
  on public.usuario_tenant (user_id, activo, tenant_id);

create table public.usuario_tenant_sede (
  id uuid primary key default gen_random_uuid(),
  usuario_tenant_id uuid not null,
  tenant_id uuid not null,
  sede_id uuid not null,
  activo boolean not null default true,
  notas text,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (usuario_tenant_id, sede_id),
  foreign key (usuario_tenant_id, tenant_id)
    references public.usuario_tenant (id, tenant_id) on delete cascade,
  foreign key (sede_id, tenant_id)
    references public.sedes (id, tenant_id) on delete restrict
);
create index usuario_tenant_sede_membership_idx
  on public.usuario_tenant_sede (usuario_tenant_id, activo);
create index usuario_tenant_sede_site_idx
  on public.usuario_tenant_sede (sede_id, activo);

create or replace function private.validate_usuario_tenant_sede()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare membership_empresa uuid;
begin
  select ut.empresa_id into membership_empresa
  from public.usuario_tenant ut
  where ut.id = new.usuario_tenant_id
    and ut.tenant_id = new.tenant_id
    and ut.activo = true;
  if not found then
    raise exception 'ACTIVE_MEMBERSHIP_REQUIRED' using errcode = '23514';
  end if;
  if membership_empresa is not null
     and not exists (
       select 1 from public.sedes s
       where s.id = new.sede_id
         and s.tenant_id = new.tenant_id
         and s.empresa_id = membership_empresa
     ) then
    raise exception 'SITE_OUTSIDE_MEMBERSHIP_COMPANY' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger usuario_tenant_sede_validate
before insert or update of usuario_tenant_id, tenant_id, sede_id
on public.usuario_tenant_sede
for each row execute function private.validate_usuario_tenant_sede();

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  empresa_id uuid,
  sede_id uuid,
  nombre text not null check (length(btrim(nombre)) > 0),
  descripcion text,
  activo boolean not null default true,
  es_sistema boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (empresa_id, tenant_id)
    references public.empresas (id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id)
    references public.sedes (id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null)
);
create unique index roles_name_scope_unique
  on public.roles (
    tenant_id,
    coalesce(empresa_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(sede_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(nombre)
  );

create table public.permisos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (length(btrim(codigo)) > 0),
  modulo text not null,
  accion text not null,
  descripcion text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, codigo)
);

create table public.rol_permiso (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  role_id uuid not null,
  permiso_id uuid not null references public.permisos(id) on delete restrict,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (role_id, permiso_id),
  foreign key (role_id, tenant_id)
    references public.roles (id, tenant_id) on delete cascade
);
create index rol_permiso_permission_idx on public.rol_permiso (permiso_id);

create table public.usuario_tenant_rol (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  usuario_tenant_id uuid not null,
  role_id uuid not null,
  activo boolean not null default true,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (usuario_tenant_id, role_id),
  foreign key (usuario_tenant_id, tenant_id)
    references public.usuario_tenant (id, tenant_id) on delete cascade,
  foreign key (role_id, tenant_id)
    references public.roles (id, tenant_id) on delete restrict,
  check ((activo and revoked_at is null) or (not activo and revoked_at is not null))
);
create index usuario_tenant_rol_membership_active_idx
  on public.usuario_tenant_rol (usuario_tenant_id, activo);
create index usuario_tenant_rol_role_active_idx
  on public.usuario_tenant_rol (role_id, activo);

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
  if not found or membership_record.activo is not true then
    raise exception 'ACTIVE_MEMBERSHIP_REQUIRED' using errcode = '23514';
  end if;

  select r.empresa_id, r.sede_id, r.activo into role_record
  from public.roles r
  where r.id = new.role_id and r.tenant_id = new.tenant_id;
  if not found then
    raise exception 'ROLE_NOT_FOUND' using errcode = '23514';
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
create trigger usuario_tenant_rol_validate
before insert or update of tenant_id, usuario_tenant_id, role_id, activo
on public.usuario_tenant_rol
for each row execute function private.validate_usuario_tenant_rol();

create or replace function private.has_tenant_permission(
  p_tenant_id uuid, p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.usuario_tenant ut
    join public.usuario_tenant_rol utr
      on utr.usuario_tenant_id = ut.id
     and utr.tenant_id = ut.tenant_id
     and utr.activo = true
    join public.roles r
      on r.id = utr.role_id
     and r.tenant_id = utr.tenant_id
     and r.activo = true
    join public.rol_permiso rp
      on rp.role_id = r.id and rp.tenant_id = r.tenant_id
    join public.permisos p
      on p.id = rp.permiso_id and p.activo = true
    where ut.user_id = auth.uid()
      and ut.tenant_id = p_tenant_id
      and ut.activo = true
      and p.codigo = p_permission_code
      and (r.empresa_id is null or r.empresa_id = ut.empresa_id)
      and (
        r.sede_id is null
        or exists (
          select 1 from public.usuario_tenant_sede uts
          where uts.usuario_tenant_id = ut.id
            and uts.tenant_id = ut.tenant_id
            and uts.sede_id = r.sede_id
            and uts.activo = true
        )
      )
  );
$$;
revoke all on function private.has_tenant_permission(uuid, text) from public, anon;
grant usage on schema private to authenticated, service_role;
grant execute on function private.has_tenant_permission(uuid, text) to authenticated, service_role;

create trigger usuario_tenant_set_updated_at
before update on public.usuario_tenant
for each row execute function private.set_updated_at();
create trigger usuario_tenant_sede_set_updated_at
before update on public.usuario_tenant_sede
for each row execute function private.set_updated_at();
create trigger roles_set_updated_at
before update on public.roles
for each row execute function private.set_updated_at();
create trigger permisos_set_updated_at
before update on public.permisos
for each row execute function private.set_updated_at();

alter table public.usuario_tenant enable row level security;
alter table public.usuario_tenant_sede enable row level security;
alter table public.roles enable row level security;
alter table public.permisos enable row level security;
alter table public.rol_permiso enable row level security;
alter table public.usuario_tenant_rol enable row level security;

create policy usuario_tenant_read_self
  on public.usuario_tenant for select to authenticated
  using (user_id = (select auth.uid()));
create policy usuario_tenant_sede_read_self
  on public.usuario_tenant_sede for select to authenticated
  using (
    exists (
      select 1 from public.usuario_tenant ut
      where ut.id = usuario_tenant_sede.usuario_tenant_id
        and ut.tenant_id = usuario_tenant_sede.tenant_id
        and ut.user_id = (select auth.uid())
    )
  );
create policy usuario_tenant_rol_read_self
  on public.usuario_tenant_rol for select to authenticated
  using (
    exists (
      select 1 from public.usuario_tenant ut
      where ut.id = usuario_tenant_rol.usuario_tenant_id
        and ut.tenant_id = usuario_tenant_rol.tenant_id
        and ut.user_id = (select auth.uid())
    )
  );

revoke all privileges on table
  public.usuario_tenant, public.usuario_tenant_sede, public.roles,
  public.permisos, public.rol_permiso, public.usuario_tenant_rol
from public, anon, authenticated;
grant select on table
  public.usuario_tenant, public.usuario_tenant_sede, public.usuario_tenant_rol
to authenticated;
grant all privileges on table
  public.usuario_tenant, public.usuario_tenant_sede, public.roles,
  public.permisos, public.rol_permiso, public.usuario_tenant_rol
to service_role;

comment on table public.usuario_tenant is
  'Tenant membership linking a Supabase Auth identity to one tenant and optional company/site context.';
comment on table public.usuario_tenant_sede is
  'Explicit site assignments for a tenant membership.';
comment on table public.roles is
  'Tenant-scoped role definitions; company/site scope is optional and enforced on assignment.';
comment on table public.permisos is
  'Normalized permission catalog using stable module.action codes.';
comment on table public.rol_permiso is
  'Normalized role-to-permission assignments; replaces mutable permissions arrays.';
comment on table public.usuario_tenant_rol is
  'Role assignments for memberships; assignment writes are backend-only.';
comment on function private.has_tenant_permission(uuid, text) is
  'Trusted authorization predicate resolving auth.uid() against active membership and normalized RBAC assignments.';
