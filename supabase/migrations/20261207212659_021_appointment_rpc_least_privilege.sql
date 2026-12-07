-- FASE 001.8.6.3 — least-privilege RPC grants.
revoke all on function public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text) from public,anon,service_role;
grant execute on function public.gestionar_cita_transaccional(text,uuid,uuid,uuid,uuid,jsonb,text) to authenticated;
