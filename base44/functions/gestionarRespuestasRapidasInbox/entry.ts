import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const ADMIN_ROLES = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const CHANNELS = new Set(["whatsapp", "instagram", "facebook"]);

function cleanArray(value: unknown, allowed?: Set<string>) {
  if (!Array.isArray(value)) return [];
  const values = [...new Set(value.map((item) => String(item || "").trim()).filter(Boolean))];
  return allowed ? values.filter((item) => allowed.has(item)) : values;
}

function fitsScope(record: any, membership: any, tenantId: string, platformAdmin: boolean) {
  if (String(record.tenant_id || "") !== tenantId) return false;
  if (platformAdmin) return true;
  if (membership.rol === "admin_empresa" && record.empresa_id && record.empresa_id !== membership.empresa_id) return false;
  if (membership.rol === "admin_sede") {
    if (record.empresa_id && record.empresa_id !== membership.empresa_id) return false;
    if (record.sede_id && record.sede_id !== membership.sede_id) return false;
  }
  return true;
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
      memberships = await db.UsuarioTenant.filter({ email: String(user.email).trim().toLowerCase() }, undefined, 100);
    }
    const allMemberships = memberships || [];
    const active = allMemberships.filter((item: any) => item.activo !== false);
    if (active.length > 1) {
      return Response.json({ error: "Hay varias membresías activas. Operación bloqueada." }, { status: 409 });
    }
    const platformAdmin = active.length === 0 && allMemberships.length === 0 && user.role === "admin";
    const membership = active[0] || null;
    if (!platformAdmin && !membership) {
      return Response.json({ error: "No existe una membresía activa." }, { status: 403 });
    }

    const tenantId = platformAdmin
      ? String(body.tenantId || "").trim()
      : String(membership.tenant_id || "");
    if (!tenantId) return Response.json({ error: "tenantId es obligatorio." }, { status: 400 });

    if (platformAdmin) {
      const tenants = await db.Tenant.filter({ id: tenantId }, undefined, 1);
      if (!tenants?.[0] || tenants[0].estado !== "Activo") {
        return Response.json({ error: "Tenant inexistente o inactivo." }, { status: 404 });
      }
    } else if (tenantId !== String(membership.tenant_id || "")) {
      return Response.json({ error: "Tenant fuera del ámbito autorizado." }, { status: 403 });
    }

    const assignedIds = cleanArray(user.assigned_roles);
    const assignedRoles = assignedIds.length
      ? await Promise.all(assignedIds.map(async (id: string) => {
          const found = await db.Role.filter({ id }, undefined, 1);
          return found?.[0] || null;
        }))
      : [];
    const rolePermissions = assignedRoles
      .filter((role: any) => role && role.activo !== false &&
        (!role.tenant_id || role.tenant_id === tenantId) &&
        (!role.empresa_id || role.empresa_id === membership?.empresa_id) &&
        (!role.sede_id || role.sede_id === membership?.sede_id))
      .flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []);
    const canManage = platformAdmin ||
      ADMIN_ROLES.has(String(membership?.rol || "")) ||
      rolePermissions.includes("marketing:automatizacion_ia") ||
      rolePermissions.includes("marketing:respuestas_rapidas");

    if (!["listar", "guardar", "desactivar", "activar"].includes(action)) {
      return Response.json({ error: "Acción no reconocida." }, { status: 400 });
    }

    // Se consulta por tenant y el filtro de alcance se aplica de forma explícita
    // para incluir respuestas compartidas sin cruzar ámbitos.
    const scopeFilter: Record<string, any> = { tenant_id: tenantId };

    if (action === "listar") {
      const records = await db.InboxRespuestaRapida.filter(scopeFilter, "orden", 500);
      const visible = (records || []).filter((record: any) => fitsScope(record, membership, tenantId, platformAdmin));
      return Response.json({ ok: true, respuestas: visible, puedeAdministrar: canManage });
    }

    if (!canManage) return Response.json({ error: "No tienes permiso para administrar respuestas rápidas." }, { status: 403 });

    const id = String(body.id || "").trim();
    if (action === "desactivar" || action === "activar") {
      if (!id) return Response.json({ error: "Falta el ID de la respuesta." }, { status: 400 });
      const found = await db.InboxRespuestaRapida.filter({ id }, undefined, 1);
      const record = found?.[0];
      if (!record || !fitsScope(record, membership, tenantId, platformAdmin)) {
        return Response.json({ error: "Respuesta no encontrada en el ámbito autorizado." }, { status: 404 });
      }
      const activar = action === "activar";
      const updated = await db.InboxRespuestaRapida.update(id, {
        activo: activar,
        modificado_por: user.id,
        fecha_modificacion: new Date().toISOString()
      });
      return Response.json({ ok: true, respuesta: updated, [activar ? "activada" : "desactivada"]: true });
    }

    const data = body.data && typeof body.data === "object" ? body.data : {};
    const nombre = String(data.nombre || "").trim();
    const texto = String(data.texto || "").trim();
    if (!nombre || !texto) return Response.json({ error: "Nombre y contenido son obligatorios." }, { status: 400 });
    if (nombre.length > 100 || texto.length > 4000) {
      return Response.json({ error: "El nombre admite 100 caracteres y el contenido 4.000." }, { status: 400 });
    }

    const payload: Record<string, any> = {
      nombre,
      texto,
      categoria: String(data.categoria || "General").trim().slice(0, 60) || "General",
      canales_aplicables: cleanArray(data.canales_aplicables, CHANNELS),
      variables: cleanArray(data.variables).filter((key: string) => /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)),
      activo: data.activo !== false,
      orden: Number.isFinite(Number(data.orden)) ? Number(data.orden) : 0,
      uso_agente_ia: data.uso_agente_ia === true,
      modificado_por: user.id,
      fecha_modificacion: new Date().toISOString()
    };

    if (id) {
      const found = await db.InboxRespuestaRapida.filter({ id }, undefined, 1);
      const existing = found?.[0];
      if (!existing || !fitsScope(existing, membership, tenantId, platformAdmin)) {
        return Response.json({ error: "Respuesta no encontrada en el ámbito autorizado." }, { status: 404 });
      }
      const updated = await db.InboxRespuestaRapida.update(id, payload);
      return Response.json({ ok: true, respuesta: updated });
    }

    payload.tenant_id = tenantId;
    payload.empresa_id = platformAdmin ? "" : String(membership.empresa_id || "");
    payload.sede_id = platformAdmin ? "" : String(membership.sede_id || "");
    payload.creado_por = user.id;
    payload.fecha_creacion = new Date().toISOString();
    const created = await db.InboxRespuestaRapida.create(payload);
    return Response.json({ ok: true, respuesta: created });
  } catch (error) {
    console.error("gestionarRespuestasRapidasInbox:", error);
    return Response.json({ error: "No fue posible administrar las respuestas rápidas." }, { status: 500 });
  }
});
