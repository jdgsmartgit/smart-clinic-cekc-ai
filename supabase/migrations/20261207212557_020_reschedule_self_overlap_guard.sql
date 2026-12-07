-- FASE 001.8.6.2 — allow rescheduling into an interval overlapping the appointment's old slot.
-- The temporary state change is in the same transaction; any failed validation rolls it back.
create or replace function private.prevent_appointment_event_mutation()
returns trigger
language plpgsql
set search_path=pg_catalog
as $$
begin
  raise exception 'APPOINTMENT_EVENT_IS_IMMUTABLE' using errcode='55000';
end;
$$;
create trigger appointment_events_immutable
before update or delete on public.appointment_events
for each row execute function private.prevent_appointment_event_mutation();

do $$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef(
    'public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text)'::regprocedure
  ) into v_def;

  v_old := E'      v_disponibilidad:=public.consultar_disponibilidad_profesionales(\n';
  v_new := E'      -- Temporarily release the current appointment from availability calculation.\n      -- The row lock is held; final UPDATE re-runs overlap guards before commit.\n      update public.citas set estado=''Reprogramada'' where id=v_cita.id;\n      v_disponibilidad:=public.consultar_disponibilidad_profesionales(\n';
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_RESCHEDULE_AVAILABILITY_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  v_old := E'      estado=case when v_action=''REPROGRAMAR'' then ''Confirmada'' else estado end,\n';
  v_new := E'      estado=case when v_changed_schedule or v_action=''REPROGRAMAR'' then ''Confirmada'' else estado end,\n';
  if position(v_old in v_def)=0 then raise exception 'PATCH_ANCHOR_RESCHEDULE_STATE_NOT_FOUND'; end if;
  v_def:=replace(v_def,v_old,v_new);

  execute v_def;
end $$;
