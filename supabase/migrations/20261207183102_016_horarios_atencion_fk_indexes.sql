-- FASE 001.8.4.9 — Index HorarioAtencion foreign keys.
create index if not exists horarios_atencion_empresa_tenant_fk_idx on public.horarios_atencion(empresa_id,tenant_id);
create index if not exists horarios_atencion_sede_tenant_empresa_fk_idx on public.horarios_atencion(sede_id,tenant_id,empresa_id);
create index if not exists horarios_atencion_created_by_idx on public.horarios_atencion(created_by) where created_by is not null;
create index if not exists horarios_atencion_updated_by_idx on public.horarios_atencion(updated_by) where updated_by is not null;
