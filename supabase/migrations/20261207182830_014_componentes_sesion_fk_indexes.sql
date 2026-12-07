-- FASE 001.8.4.7 — Index ComponentesSesion foreign keys.
create index if not exists componentes_sesion_service_tenant_fk_idx on public.componentes_sesion(servicio_id,tenant_id) where servicio_id is not null;
create index if not exists componentes_sesion_session_service_tenant_fk_idx on public.componentes_sesion(sesion_servicio_id,tenant_id) where sesion_servicio_id is not null;
create index if not exists componentes_sesion_empresa_tenant_fk_idx on public.componentes_sesion(empresa_id,tenant_id) where empresa_id is not null;
create index if not exists componentes_sesion_sede_tenant_empresa_fk_idx on public.componentes_sesion(sede_id,tenant_id,empresa_id) where sede_id is not null;
create index if not exists componentes_sesion_created_by_idx on public.componentes_sesion(created_by) where created_by is not null;
create index if not exists componentes_sesion_updated_by_idx on public.componentes_sesion(updated_by) where updated_by is not null;
