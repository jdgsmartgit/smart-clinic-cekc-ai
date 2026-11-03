import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const ADMIN_ROLES = ["admin_tenant", "superadmin", "admin_empresa", "admin_sede"];
const DENIED_TEMPLATE_PERMISSIONS = new Set(["configuracion:roles", "ventas:factura:eliminar"]);

function roleFitsScope(role: any, membership: any) {
  if (!role.tenant_id) {
    // Global role templates may be read and assigned only if they do not
    // carry platform/role-administration privileges.
    return !role.empresa_id && !role.sede_id;
  }
  if (role.tenant_id !== membership.tenant_id) return false;
  if (membership.rol === "admin_empresa" && role.empresa_id && role.empresa_id !== membership.empresa_id) return false;
  if (membership.rol === "admin_sede") {
    if (role.empresa_id !== membership.empresa_id || role.sede_id !== membership.sede_id) return false;
  }
  return true;
}

function canManageRole(role: any, membership: any) {
  return Boolean(role.tenant_id) && roleFitsScope(role, membership);
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const db = base44.asServiceRole.entities;

    let memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    if ((!memberships || memberships.length === 0) && user.email) {
      memberships = await db.UsuarioTenant.filter({ email: user.email }, undefined, 100);
    }
    const activeMemberships = (memberships || []).filter((m: any) => m.activo !== false);
    const platformAdmin = activeMemberships.length === 0 && (!memberships || memberships.length === 0) && user.role === "admin";
    if (activeMemberships.length > 1) {
      return Response.json({ error: "Hay varias membresías activas. Operación bloqueada." }, { status: 409 });
    }
    const membership = activeMemberships[0] || null;
    if (!platformAdmin && (!membership || !ADMIN_ROLES.includes(membership.rol))) {
      return Response.json({ error: "No tienes autorización para administrar roles y usuarios." }, { status: 403 });
    }

    if (action === "listar") {
      const allRoles = await db.Role.list("-created_date", 500);
      const roles = platformAdmin
        ? allRoles
        : allRoles.filter((r: any) => roleFitsScope(r, membership));
      const membershipsInScope = platformAdmin
        ? (await db.UsuarioTenant.list("-created_date", 500)).filter((m: any) => m.activo !== false)
        : (await db.UsuarioTenant.filter({ tenant_id: membership.tenant_id }, "-created_date", 500))
            .filter((m: any) => {
              if (m.activo === false) return false;
              if (membership.rol === "admin_empresa") return m.empresa_id === membership.empresa_id;
              if (membership.rol === "admin_sede") return m.sede_id === membership.sede_id;
              return true;
            });
      const usuarios = [];
      for (const item of membershipsInScope || []) {
        if (!item.user_id) continue;
        const found = await db.User.filter({ id: item.user_id }, undefined, 1);
        const target = found?.[0];
        if (target) usuarios.push({
          id: target.id,
          email: target.email || item.email || "",
          full_name: target.full_name || item.nombre || "",
          assigned_roles: target.assigned_roles || [],
          usuario_tenant_id: item.id,
          tenant_id: item.tenant_id,
          empresa_id: item.empresa_id,
          sede_id: item.sede_id,
          membership_role: item.rol,
          activo: item.activo !== false
        });
      }
      return Response.json({ ok: true, roles, usuarios });
    }

    if (action === "guardar_rol") {
      const data = body.data && typeof body.data === "object" ? body.data : {};
      const nombre = String(data.nombre || "").trim();
      if (!nombre) return Response.json({ error: "El nombre del rol es obligatorio." }, { status: 400 });
      const permissions = Array.isArray(data.permissions)
        ? [...new Set(data.permissions.map((p: unknown) => String(p).trim()).filter(Boolean))]
        : [];
      const payload = {
        nombre,
        descripcion: String(data.descripcion || "").trim(),
        permissions,
        activo: data.activo !== false,
        tenant_id: platformAdmin ? null : membership.tenant_id,
        empresa_id: platformAdmin ? null : membership.rol === "admin_tenant" || membership.rol === "superadmin" ? null : membership.empresa_id,
        sede_id: platformAdmin ? null : membership.rol === "admin_tenant" || membership.rol === "admin_empresa" || membership.rol === "superadmin" ? null : membership.sede_id
      };
      const id = String(body.id || "");
      if (id) {
        const existing = await db.Role.filter({ id }, undefined, 1);
        const editable = existing?.[0] && (platformAdmin ? !existing[0].tenant_id : canManageRole(existing[0], membership));
        if (!editable) {
          return Response.json({ error: "Rol fuera del ámbito autorizado o no editable." }, { status: 404 });
        }
        const updated = await db.Role.update(id, payload);
        return Response.json({ ok: true, role: updated });
      }
      const created = await db.Role.create(payload);
      return Response.json({ ok: true, role: created });
    }

    if (action === "eliminar_rol") {
      const id = String(body.id || "");
      const found = await db.Role.filter({ id }, undefined, 1);
      const role = found?.[0];
      const editable = role && (platformAdmin ? !role.tenant_id : canManageRole(role, membership));
      if (!editable) {
        return Response.json({ error: "Rol fuera del ámbito autorizado o no editable." }, { status: 404 });
      }
      // Desactivar conserva referencias históricas y evita romper asignaciones.
      const updated = await db.Role.update(id, { activo: false });
      return Response.json({ ok: true, role: updated, deactivated: true });
    }

    if (action === "asignar_roles") {
      const targetUserId = String(body.user_id || "");
      const selected: string[] = Array.isArray(body.role_ids) ? [...new Set((body.role_ids as unknown[]).map(String))] : [];
      if (!targetUserId) return Response.json({ error: "Falta user_id." }, { status: 400 });
      const targetMemberships = await db.UsuarioTenant.filter({ user_id: targetUserId }, undefined, 100);
      const targetMembership = (targetMemberships || []).find((m: any) =>
        m.activo !== false &&
        (platformAdmin || (
          m.tenant_id === membership.tenant_id &&
          (membership.rol !== "admin_empresa" || m.empresa_id === membership.empresa_id) &&
          (membership.rol !== "admin_sede" || m.sede_id === membership.sede_id)
        ))
      );
      if (!targetMembership) return Response.json({ error: "El usuario no pertenece al ámbito que administras." }, { status: 404 });

      const allRoles = await db.Role.list("-created_date", 500);
      const allowedRoles = platformAdmin ? allRoles : allRoles.filter((r: any) => {
        if (!roleFitsScope(r, membership)) return false;
        if (!r.tenant_id) {
          const perms = Array.isArray(r.permissions) ? r.permissions : [];
          return !perms.some((p: string) => DENIED_TEMPLATE_PERMISSIONS.has(p));
        }
        return true;
      });

      const targetUsers = await db.User.filter({ id: targetUserId }, undefined, 1);
      const target = targetUsers?.[0];
      if (!target) return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
      const currentIds: string[] = Array.isArray(target.assigned_roles) ? target.assigned_roles : [];
      const allowedIds = new Set(allowedRoles.map((r: any) => r.id));
      if (selected.some((id: string) => !allowedIds.has(id) && !currentIds.includes(id))) {
        return Response.json({ error: "La selección contiene roles fuera del ámbito o plantillas privilegiadas." }, { status: 403 });
      }
      // Los roles globales ya asignados pueden mantenerse o retirarse,
      // pero no añadirse si contienen privilegios reservados.
      const manageableExistingGlobalIds = platformAdmin ? [] : allRoles
        .filter((r: any) => !r.tenant_id && roleFitsScope(r, membership) && currentIds.includes(r.id))
        .map((r: any) => r.id);
      const eligibleIds = new Set([...allowedRoles.map((r: any) => r.id), ...manageableExistingGlobalIds]);
      const preserved = currentIds.filter((id: string) => !eligibleIds.has(id));
      const updated = await db.User.update(targetUserId, { assigned_roles: [...new Set([...preserved, ...selected])] });
      return Response.json({ ok: true, assigned_roles: updated.assigned_roles || [] });
    }

    return Response.json({ error: "Acción no reconocida." }, { status: 400 });
  } catch (error) {
    console.error("gestionarRolesTenant:", error);
    return Response.json({ error: "No fue posible completar la administración de roles." }, { status: 500 });
  }
});
