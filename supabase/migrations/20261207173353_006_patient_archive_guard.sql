-- FASE 001.8.3.2 — Preserve archived patient identity; prohibit physical deletion.
create or replace function private.enforce_patient_archive_state()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, auth
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'PATIENT_PHYSICAL_DELETE_PROHIBITED'
      using errcode = '23514';
  end if;

  if new.status = 'Archivado' and new.archived_at is null then
    new.archived_at := now();
    if new.archived_by is null then
      new.archived_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;

create trigger patients_archive_state_guard
before insert or update or delete on public.patients
for each row execute function private.enforce_patient_archive_state();

revoke delete on table public.patients from service_role;
