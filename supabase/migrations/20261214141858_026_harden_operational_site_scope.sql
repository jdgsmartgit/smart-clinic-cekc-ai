-- FASE 001.8.7.5 — Strict operational site scope.
-- A tenant membership without an explicit site assignment must not inherit access to every site.
create or replace function private.can_access_operational_scope(
  p_tenant_id uuid,
  p_empresa_id uuid,
  p_sede_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.usuario_tenant ut
    where ut.user_id = auth.uid()
      and ut.tenant_id = p_tenant_id
      and ut.activo = true
      and (
        ut.empresa_id is null
        or (p_empresa_id is not null and ut.empresa_id = p_empresa_id)
      )
      and (
        (
          p_sede_id is null
          and ut.sede_id is null
        )
        or (
          p_sede_id is not null
          and (
            ut.sede_id = p_sede_id
            or exists (
              select 1
              from public.usuario_tenant_sede uts
              where uts.usuario_tenant_id = ut.id
                and uts.tenant_id = ut.tenant_id
                and uts.sede_id = p_sede_id
                and uts.activo = true
            )
          )
        )
      )
  );
$$;

comment on function private.can_access_operational_scope(uuid, uuid, uuid) is
  'Strict operational scope: requires exact membership site or an active explicit usuario_tenant_sede assignment. Tenant-wide membership does not grant implicit access to every site.';
