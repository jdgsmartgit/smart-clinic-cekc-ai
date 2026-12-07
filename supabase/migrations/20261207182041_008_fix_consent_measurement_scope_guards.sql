-- FASE 001.8.4.1 — Split consent and measurement parent validation.
-- Consent has no session_evolution_id field; BodyMeasurement does.
create or replace function private.validate_consent_patient_plan()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare plan_patient_id uuid;
begin
  if new.treatment_plan_id is not null then
    select tp.patient_id into plan_patient_id
    from public.treatment_plans tp
    where tp.id = new.treatment_plan_id and tp.tenant_id = new.tenant_id;
    if not found or plan_patient_id is distinct from new.patient_id then
      raise exception 'TREATMENT_PLAN_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.validate_measurement_patient_plan()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare plan_patient_id uuid;
declare evolution_patient_id uuid;
begin
  if new.treatment_plan_id is not null then
    select tp.patient_id into plan_patient_id
    from public.treatment_plans tp
    where tp.id = new.treatment_plan_id and tp.tenant_id = new.tenant_id;
    if not found or plan_patient_id is distinct from new.patient_id then
      raise exception 'TREATMENT_PLAN_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  if new.session_evolution_id is not null then
    select se.patient_id into evolution_patient_id
    from public.session_evolutions se
    where se.id = new.session_evolution_id and se.tenant_id = new.tenant_id;
    if not found or evolution_patient_id is distinct from new.patient_id then
      raise exception 'SESSION_EVOLUTION_PATIENT_MISMATCH' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists consents_patient_plan_guard on public.consents;
drop trigger if exists body_measurements_patient_plan_guard on public.body_measurements;
create trigger consents_patient_plan_guard
before insert or update of patient_id, treatment_plan_id, tenant_id on public.consents
for each row execute function private.validate_consent_patient_plan();
create trigger body_measurements_patient_plan_guard
before insert or update of patient_id, treatment_plan_id, session_evolution_id, tenant_id on public.body_measurements
for each row execute function private.validate_measurement_patient_plan();
