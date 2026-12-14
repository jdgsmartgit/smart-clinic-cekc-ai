-- FASE 001.8.7.4 — Correct active site status in identity context.
-- Reconciles the resolver with the canonical active status values in sedes/empresas.
create or replace function public.resolver_contexto_identidad()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth
as $$
declare
  v_actor uuid := auth.uid();
  v_memberships jsonb;
  v_is_platform_admin boolean := false;
begin
  if v_actor is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode='42501';
  end if;

  v_is_platform_admin := private.is_platform_admin();

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'membership_id', ut.id,
        'tenant_id', t.id,
        'tenant', jsonb_build_object(
          'id', t.id,
          'name', t.nombre_clinica,
          'slug', t.slug,
          'timezone', t.timezone,
          'status', t.estado
        ),
        'company_id', e.id,
        'company', case when e.id is null then null else jsonb_build_object(
          'id', e.id,
          'name', e.nombre,
          'status', e.estado
        ) end,
        'sites', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'assignment_id', uts.id,
              'id', s.id,
              'name', s.nombre,
              'status', s.estado,
              'is_primary', s.es_principal
            ) order by s.es_principal desc, s.nombre
          )
          from public.usuario_tenant_sede uts
          join public.sedes s
            on s.id = uts.sede_id
           and s.tenant_id = uts.tenant_id
           and s.empresa_id = ut.empresa_id
          where uts.usuario_tenant_id = ut.id
            and uts.tenant_id = ut.tenant_id
            and uts.activo = true
            and s.estado = 'Activa'
        ), '[]'::jsonb),
        'roles', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', r.id,
              'name', r.nombre,
              'permissions', coalesce((
                select jsonb_agg(distinct p.codigo order by p.codigo)
                from public.rol_permiso rp
                join public.permisos p
                  on p.id = rp.permiso_id and p.activo = true
                where rp.role_id = r.id
                  and rp.tenant_id = ut.tenant_id
              ), '[]'::jsonb)
            ) order by r.nombre
          )
          from public.usuario_tenant_rol utr
          join public.roles r
            on r.id = utr.role_id
           and r.tenant_id = utr.tenant_id
          where utr.usuario_tenant_id = ut.id
            and utr.tenant_id = ut.tenant_id
            and utr.activo = true
            and r.activo = true
        ), '[]'::jsonb)
      ) order by t.nombre_clinica, e.nombre, ut.created_at
    ),
    '[]'::jsonb
  )
  into v_memberships
  from public.usuario_tenant ut
  join public.tenants t on t.id = ut.tenant_id
  left join public.empresas e
    on e.id = ut.empresa_id
   and e.tenant_id = ut.tenant_id
  where ut.user_id = v_actor
    and ut.activo = true
    and t.estado = 'Activo'
    and (ut.empresa_id is null or e.estado = 'Activa');

  return jsonb_build_object(
    'user_id', v_actor,
    'is_platform_admin', v_is_platform_admin,
    'membership_count', jsonb_array_length(v_memberships),
    'memberships', v_memberships
  );
end;
$$;

revoke all on function public.resolver_contexto_identidad() from public, anon, service_role;
grant execute on function public.resolver_contexto_identidad() to authenticated;
comment on function public.resolver_contexto_identidad() is
  'Returns all active memberships, company context, explicit active site assignments, roles and permissions for auth.uid(). Never auto-selects a membership or site; downstream RPCs revalidate scope.';
