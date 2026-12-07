-- FASE 001.8.7.3 — Explicit legacy identity linking registry.
-- No automatic email-based linking. Writes are backend/service-role only.
create table public.legacy_identity_links (
  id uuid primary key default gen_random_uuid(),
  source_system text not null check (source_system in ('BASE44')),
  legacy_user_id text not null check (length(btrim(legacy_user_id)) between 1 and 255),
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  link_method text not null check (link_method in ('ADMIN_VERIFIED','SELF_SERVICE_VERIFIED','MIGRATION_IMPORT')),
  verified_at timestamptz not null,
  linked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  revocation_reason text,
  created_at timestamptz not null default now(),
  check ((revoked_at is null and revoked_by is null and revocation_reason is null) or (revoked_at is not null and length(btrim(coalesce(revocation_reason,''))) > 0))
);
create unique index legacy_identity_links_active_legacy_uidx on public.legacy_identity_links(source_system,legacy_user_id) where revoked_at is null;
create unique index legacy_identity_links_active_auth_uidx on public.legacy_identity_links(source_system,auth_user_id) where revoked_at is null;
create index legacy_identity_links_auth_history_idx on public.legacy_identity_links(auth_user_id,created_at desc);
create table public.legacy_identity_link_events (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.legacy_identity_links(id) on delete restrict,
  source_system text not null check (source_system in ('BASE44')),
  legacy_user_id text not null,
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('LINKED','REVOKED')),
  actor_user_id uuid references auth.users(id) on delete set null,
  event_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index legacy_identity_link_events_history_idx on public.legacy_identity_link_events(link_id,created_at desc);
create or replace function private.prevent_legacy_identity_event_mutation() returns trigger language plpgsql set search_path=pg_catalog,public,private as $$ begin raise exception 'LEGACY_IDENTITY_EVENTS_ARE_IMMUTABLE' using errcode='42501'; end; $$;
create trigger legacy_identity_link_events_immutable before update or delete on public.legacy_identity_link_events for each row execute function private.prevent_legacy_identity_event_mutation();
alter table public.legacy_identity_links enable row level security;
alter table public.legacy_identity_link_events enable row level security;
revoke all on public.legacy_identity_links,public.legacy_identity_link_events from public,anon,authenticated;
grant all on public.legacy_identity_links,public.legacy_identity_link_events to service_role;
comment on table public.legacy_identity_links is 'Privileged registry linking a legacy Base44 user ID to a Supabase Auth UUID. Never link by email alone; require a verified, approved process. No authenticated client access.';
comment on table public.legacy_identity_link_events is 'Append-only audit history for explicit legacy identity link and revocation operations.';
