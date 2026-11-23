import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

Deno.serve(async (req: Request) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });

    const db = base44.asServiceRole.entities;

    const limpiarClaimsTenant = async (demoteAdmin = false) => {
      const claims: Record<string, any> = {
        tenant_id: null,
        empresa_id: null,
        sede_id: null,
        usuario_tenant_id: null,
        usuario_tenant_rol: null,
        tenant_access_active: false,
        ...(demoteAdmin ? { role: "user" } : {}),
      };
      try {
        await db.User.update(user.id, claims);
      } catch (error) {
        // El propietario de la app no puede cambiar su rol nativo desde la plataforma.
        if (!demoteAdmin) throw error;
        delete claims.role;
        await db.User.update(user.id, claims);
      }
    };

    const [membershipsByUser, membershipsByEmail] = await Promise.all([
      db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100),
      user.email
        ? db.UsuarioTenant.filter({ email: String(user.email).trim().toLowerCase() }, undefined, 100)
        : Promise.resolve([])
    ]);
    const membershipMap = new Map<string, any>();
    for (const item of [...(membershipsByUser || []), ...(membershipsByEmail || [])]) membershipMap.set(item.id, item);
    const memberships = Array.from(membershipMap.values());

    // Administrador global designado: rol nativo admin + membresía activa con rol superadmin.
    // Conserva sus privilegios globales sin quedar limitado al tenant de su membresía ni
    // perder el rol nativo. Un admin con membresía de otro rol sigue validándose por tenant.
    const superadminMembership = (memberships || []).find(
      (item: any) => item.rol === "superadmin" && item.activo !== false
    );
    if (superadminMembership && user.role === "admin") {
      if (user.tenant_id || user.empresa_id || user.sede_id || user.usuario_tenant_id || user.tenant_access_active) {
        await limpiarClaimsTenant(false);
      }
      return Response.json({ ok: true, isSuperAdmin: true, hasMembership: false });
    }

    if (!memberships || memberships.length === 0) {
      // Solo un usuario nativo admin sin ninguna membresía puede conservar acceso de plataforma.
      if (user.role === "admin") {
        if (user.tenant_id || user.empresa_id || user.sede_id || user.tenant_access_active) {
          await limpiarClaimsTenant(false);
        }
        return Response.json({ ok: true, isSuperAdmin: true, hasMembership: false });
      }
      await limpiarClaimsTenant(false);
      return Response.json({
        error: "Tu usuario no tiene una membresía activa en CEKC. Solicita al administrador que revise tu acceso.",
        code: "MEMBERSHIP_NOT_FOUND"
      }, { status: 403 });
    }

    const activeMemberships = memberships.filter((item: any) => item.activo !== false);
    if (activeMemberships.length !== 1) {
      // Revoca claims residuales y elimina privilegio global si existe cualquier membresía registrada.
      await limpiarClaimsTenant(user.role === "admin");
      return Response.json({
        error: activeMemberships.length === 0
          ? "Tu usuario tiene una membresía registrada, pero ninguna está activa."
          : "Tu usuario tiene más de una membresía activa. El acceso se bloqueó para evitar asignar un tenant incorrecto.",
        code: activeMemberships.length === 0 ? "MEMBERSHIP_INACTIVE" : "MULTIPLE_ACTIVE_MEMBERSHIPS"
      }, { status: 409 });
    }

    const membership = activeMemberships[0];
    const [tenants, empresas, sedes] = await Promise.all([
      db.Tenant.filter({ id: membership.tenant_id }, undefined, 1),
      db.Empresa.filter({ id: membership.empresa_id, tenant_id: membership.tenant_id }, undefined, 1),
      membership.sede_id
        ? db.Sede.filter({ id: membership.sede_id, tenant_id: membership.tenant_id, empresa_id: membership.empresa_id }, undefined, 1)
        : Promise.resolve([])
    ]);

    const tenant = tenants?.[0] || null;
    const empresa = empresas?.[0] || null;
    const sede = sedes?.[0] || null;

    if (!tenant || !empresa || (membership.sede_id && !sede)) {
      return Response.json({
        error: "La membresía tiene referencias de tenant, empresa o sede inconsistentes. El acceso se bloqueó por seguridad.",
        code: "INVALID_MEMBERSHIP_SCOPE"
      }, { status: 409 });
    }
    if (tenant.estado !== "Activo" || empresa.estado !== "Activa" || (sede && sede.estado !== "Activa")) {
      return Response.json({
        error: "El tenant, empresa o sede asignados no están activos. Contacta al administrador.",
        code: "INACTIVE_SCOPE"
      }, { status: 403 });
    }

    if (membership.user_id !== user.id) {
      await db.UsuarioTenant.update(membership.id, { user_id: user.id });
      membership.user_id = user.id;
    }

    const userClaims = {
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      sede_id: sede?.id || null,
      usuario_tenant_id: membership.id,
      usuario_tenant_rol: membership.rol || "operador",
      tenant_access_active: true
    };

    const claimsChanged = Object.entries(userClaims).some(([key, value]) => user[key] !== value);
    const roleMustBeDemoted = user.role === "admin";

    if (claimsChanged || roleMustBeDemoted) {
      const claimsToApply: Record<string, any> = { ...userClaims };
      if (roleMustBeDemoted) claimsToApply.role = "user";
      try {
        await db.User.update(user.id, claimsToApply);
      } catch (error) {
        // La plataforma impide modificar el rol del propietario de la app. En ese caso
        // se conserva su rol nativo y solo se persisten los claims de tenant.
        if (!roleMustBeDemoted) throw error;
        delete claimsToApply.role;
        await db.User.update(user.id, claimsToApply);
      }
    }

    return Response.json({
      ok: true,
      isSuperAdmin: false,
      hasMembership: true,
      usuarioTenant: membership,
      tenant,
      empresa,
      sede
    });
  } catch (error) {
    console.error("resolverContextoTenant:", error);
    return Response.json({
      error: "No fue posible validar la membresía. El acceso queda bloqueado por seguridad.",
      code: "TENANT_CONTEXT_ERROR"
    }, { status: 500 });
  }
});