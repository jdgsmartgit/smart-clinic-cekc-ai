-- FASE 001.8.1 — Foundation: tenant, empresa, sede and private utilities.
-- Deliberately grants no direct table access to anon/authenticated.
-- RLS is enabled with no policies until the identity/RBAC phase is implemented.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;
grant execute on function private.set_updated_at() to service_role;

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  nombre_clinica text not null check (length(btrim(nombre_clinica)) > 0),
  slug text unique check (slug is null or length(btrim(slug)) > 0),
  ciudad text,
  timezone text not null default 'America/Bogota',
  estado text not null default 'Activo'
    check (estado in ('Activo', 'Inactivo', 'Suspendido')),
  plan text not null default 'Trial'
    check (plan in ('Trial', 'Básico', 'Profesional', 'Empresarial')),
  telefono text,
  whatsapp text,
  email_contacto text,
  logo_url text,
  nit text,
  trial_inicio date,
  trial_fin date,
  onboarding_completado boolean not null default false,
  notas text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trial_fin is null or trial_inicio is null or trial_fin >= trial_inicio)
);

create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  nombre text not null check (length(btrim(nombre)) > 0),
  nit text,
  ciudad text,
  direccion text,
  telefono text,
  email text,
  logo_url text,
  estado text not null default 'Activa'
    check (estado in ('Activa', 'Inactiva')),
  notas text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id)
);

create unique index empresas_tenant_nit_unique
  on public.empresas (tenant_id, nit)
  where nit is not null and length(btrim(nit)) > 0;

create table public.sedes (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid not null,
  nombre text not null check (length(btrim(nombre)) > 0),
  direccion text,
  ciudad text,
  telefono text,
  email text,
  estado text not null default 'Activa'
    check (estado in ('Activa', 'Inactiva')),
  es_principal boolean not null default false,
  latitud numeric(10,7),
  longitud numeric(10,7),
  url_google_maps text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id, empresa_id),
  unique (tenant_id, empresa_id, legacy_id),
  foreign key (empresa_id, tenant_id)
    references public.empresas (id, tenant_id) on delete restrict,
  check (latitud is null or latitud between -90 and 90),
  check (longitud is null or longitud between -180 and 180)
);

create index empresas_tenant_id_idx on public.empresas (tenant_id);
create index sedes_tenant_empresa_idx on public.sedes (tenant_id, empresa_id);
create index sedes_empresa_estado_idx on public.sedes (empresa_id, estado);

create trigger tenants_set_updated_at
before update on public.tenants
for each row execute function private.set_updated_at();

create trigger empresas_set_updated_at
before update on public.empresas
for each row execute function private.set_updated_at();

create trigger sedes_set_updated_at
before update on public.sedes
for each row execute function private.set_updated_at();

alter table public.tenants enable row level security;
alter table public.empresas enable row level security;
alter table public.sedes enable row level security;

revoke all privileges on table public.tenants, public.empresas, public.sedes
  from public, anon, authenticated;
grant all privileges on table public.tenants, public.empresas, public.sedes
  to service_role;

comment on schema private is
  'Internal database utilities; not exposed through the Supabase Data API.';
comment on table public.tenants is
  'Root tenant boundary for the multi-tenant Smart Clinik platform.';
comment on table public.empresas is
  'Legal/business entities belonging to exactly one tenant.';
comment on table public.sedes is
  'Operational sites belonging to exactly one empresa and tenant.';
comment on column public.tenants.legacy_id is
  'Original Base44 entity identifier retained for controlled migration mapping.';
comment on column public.empresas.legacy_id is
  'Original Base44 entity identifier, unique within its tenant.';
comment on column public.sedes.legacy_id is
  'Original Base44 entity identifier, unique within its empresa and tenant.';
