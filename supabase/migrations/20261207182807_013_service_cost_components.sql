-- FASE 001.8.4.6 — Service cost components, including virtual product session buckets.
-- ComponenteSesion.sesion_id may reference a SesionServicio record or the
-- virtual product bucket "prod_<legacy Servicio id>". Preserve that legacy key.
create table public.componentes_sesion (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  tenant_id uuid not null,
  empresa_id uuid,
  sede_id uuid,
  sesion_id_legacy text not null check (length(btrim(sesion_id_legacy)) > 0),
  sesion_servicio_id uuid,
  servicio_id uuid,
  tipo_componente text check (tipo_componente is null or tipo_componente in ('Recurso','Equipo','Insumo','Otro')),
  tipo_costo_directo text check (tipo_costo_directo is null or tipo_costo_directo in
    ('INSUMO','PRODUCTO_CONSUMIDO','MANO_OBRA_DIRECTA','EQUIPO','RECURSO_CABINA','OTRO_DIRECTO')),
  nombre_componente text not null check (length(btrim(nombre_componente)) > 0),
  cantidad numeric(12,3),
  valor_unitario numeric(14,2),
  costo_total numeric(14,2),
  tiempo_minutos numeric(10,2),
  activo_fijo_legacy_id text,
  activo_fijo_nombre_snapshot text,
  activo_fijo_codigo_snapshot text,
  costo_minuto_snapshot numeric(14,4) check (costo_minuto_snapshot is null or costo_minuto_snapshot >= 0),
  cogs numeric(14,2) check (cogs is null or cogs >= 0),
  created_by_legacy text,
  updated_by_legacy text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, legacy_id),
  foreign key (sesion_servicio_id, tenant_id) references public.sesiones_servicio(id, tenant_id) on delete restrict,
  foreign key (servicio_id, tenant_id) references public.servicios(id, tenant_id) on delete restrict,
  foreign key (empresa_id, tenant_id) references public.empresas(id, tenant_id) on delete restrict,
  foreign key (sede_id, tenant_id, empresa_id) references public.sedes(id, tenant_id, empresa_id) on delete restrict,
  check (sede_id is null or empresa_id is not null),
  check (cantidad is null or cantidad >= 0),
  check (valor_unitario is null or valor_unitario >= 0),
  check (costo_total is null or costo_total >= 0),
  check (tiempo_minutos is null or tiempo_minutos >= 0),
  check (sesion_servicio_id is null or servicio_id is not null)
);
create index componentes_sesion_legacy_bucket_idx on public.componentes_sesion(tenant_id, sesion_id_legacy);
create index componentes_sesion_service_idx on public.componentes_sesion(tenant_id, servicio_id) where servicio_id is not null;
create index componentes_sesion_session_idx on public.componentes_sesion(tenant_id, sesion_servicio_id) where sesion_servicio_id is not null;

create or replace function private.validate_componentes_sesion_parent()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare parent_service_id uuid;
begin
  if new.sesion_servicio_id is not null then
    select ss.servicio_id into parent_service_id from public.sesiones_servicio ss
    where ss.id = new.sesion_servicio_id and ss.tenant_id = new.tenant_id;
    if not found then raise exception 'SERVICE_SESSION_NOT_FOUND_IN_TENANT' using errcode = '23503'; end if;
    if new.servicio_id is null then new.servicio_id := parent_service_id;
    elsif new.servicio_id is distinct from parent_service_id then
      raise exception 'SERVICE_SESSION_PARENT_MISMATCH' using errcode = '23514';
    end if;
  elsif new.sesion_id_legacy like 'prod\_%' escape '\' and new.servicio_id is null then
    raise exception 'VIRTUAL_PRODUCT_BUCKET_REQUIRES_SERVICE' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger componentes_sesion_parent_guard
before insert or update of sesion_servicio_id, servicio_id, sesion_id_legacy, tenant_id
on public.componentes_sesion for each row execute function private.validate_componentes_sesion_parent();

create trigger componentes_sesion_set_updated_at before update on public.componentes_sesion
for each row execute function private.set_updated_at();

alter table public.componentes_sesion enable row level security;
revoke all privileges on table public.componentes_sesion from public, anon, authenticated;
grant select on table public.componentes_sesion to authenticated;
grant all privileges on table public.componentes_sesion to service_role;

insert into public.permisos(codigo,modulo,accion,descripcion) values
 ('service.cost.read','service.cost','read','Consultar componentes y snapshots de costo de servicios'),
 ('service.cost.write','service.cost','write','Administrar componentes y costos de servicios mediante backend')
on conflict (codigo) do nothing;

create policy componentes_sesion_read_scoped on public.componentes_sesion for select to authenticated using (
  (select private.can_access_operational_scope(tenant_id,empresa_id,sede_id))
  and (select private.has_tenant_permission(tenant_id,'service.cost.read'))
);

comment on table public.componentes_sesion is 'Service cost components. sesion_id_legacy preserves both SesionServicio IDs and virtual prod_<Servicio ID> product buckets.';
comment on column public.componentes_sesion.cogs is 'Optional manually supplied COGS fallback; does not replace the calculated component cost.';
comment on column public.componentes_sesion.costo_minuto_snapshot is 'Immutable-at-capture cost-per-minute snapshot for equipment components.';
comment on column public.componentes_sesion.activo_fijo_legacy_id is 'Legacy asset identifier retained until the fixed-asset schema is migrated.';
