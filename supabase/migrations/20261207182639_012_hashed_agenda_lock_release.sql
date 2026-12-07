-- FASE 001.8.4.5 — Enforce hashed agenda tokens and support safe release.
alter table public.bloqueos_agenda
  add constraint bloqueos_agenda_token_sha256_check
  check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$');

create or replace function private.claim_agenda_lock(
  p_tenant_id uuid, p_empresa_id uuid, p_sede_id uuid,
  p_lock_key text, p_token_hash text, p_expires_at timestamptz
)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare claimed_id uuid;
begin
  if p_tenant_id is null or p_empresa_id is null
     or length(btrim(coalesce(p_lock_key,''))) = 0
     or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expires_at is null or p_expires_at <= now() then
    raise exception 'INVALID_AGENDA_LOCK_ARGUMENTS' using errcode = '22023';
  end if;
  insert into public.bloqueos_agenda(tenant_id,empresa_id,sede_id,lock_key,estado,token_hash,expira_en,actualizado_en)
  values(p_tenant_id,p_empresa_id,p_sede_id,p_lock_key,'OCUPADO',p_token_hash,p_expires_at,now())
  on conflict(tenant_id,empresa_id,lock_key) do update
    set sede_id=excluded.sede_id,estado='OCUPADO',token_hash=excluded.token_hash,
        expira_en=excluded.expira_en,actualizado_en=now()
    where public.bloqueos_agenda.estado='LIBRE' or public.bloqueos_agenda.expira_en<=now()
  returning id into claimed_id;
  if claimed_id is null then raise exception 'AGENDA_LOCK_UNAVAILABLE' using errcode='55P03'; end if;
  return claimed_id;
end;
$$;

create or replace function private.release_agenda_lock(
  p_tenant_id uuid,p_empresa_id uuid,p_lock_key text,p_token_hash text
)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare released_count integer;
begin
  if p_tenant_id is null or p_empresa_id is null
     or length(btrim(coalesce(p_lock_key,'')))=0
     or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_AGENDA_LOCK_ARGUMENTS' using errcode='22023';
  end if;
  update public.bloqueos_agenda
  set estado='LIBRE',token_hash=null,expira_en=null,actualizado_en=now()
  where tenant_id=p_tenant_id and empresa_id=p_empresa_id and lock_key=p_lock_key
    and estado='OCUPADO' and token_hash=p_token_hash;
  get diagnostics released_count = row_count;
  return released_count=1;
end;
$$;
revoke all on function private.claim_agenda_lock(uuid,uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
revoke all on function private.release_agenda_lock(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function private.claim_agenda_lock(uuid,uuid,uuid,text,text,timestamptz) to service_role;
grant execute on function private.release_agenda_lock(uuid,uuid,text,text) to service_role;
