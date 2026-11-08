import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const ROLES_TENANT = ["admin_tenant", "admin_empresa", "admin_sede", "operador"];

Deno.serve(async (req: Request) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
    if (req.method !== "POST") return Response.json({ error: "Método no permitido." }, { status: 405 });

    const db = base44.asServiceRole.entities;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const data = body.data && typeof body.data === "object" ? body.data : {};
    const id = String(body.id || "");
    const tenantIdRequested = String(body.tenant_id || "");

    let memberships = await db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100);
    if ((!memberships || memberships.length === 0) && user.email) {
      memberships = await db.UsuarioTenant.filter({ email: user.email }, undefined, 100);
    }
    const active = (memberships || []).filter((m: any) => m.activo !== false);
    // Mantiene el mismo criterio de plataforma que resolverContextoTenant:
    // un usuario nativo admin sin membresías, o con una membresía superadmin activa,
    // conserva administración global y no queda limitado al tenant de esa membresía.
    const platformAdmin = user.role === "admin" && (
      !memberships || memberships.length === 0 || active.some((m: any) => m.rol === "superadmin")
    );
    if (active.length > 1 && !platformAdmin) {
      return Response.json({ error: "El usuario tiene varias membresías activas. Acceso bloqueado." }, { status: 409 });
    }

    const membership = active[0] || null;
    const tenantAdmin = membership?.rol === "admin_tenant" || membership?.rol === "superadmin";

    if (!platformAdmin && !tenantAdmin) {
      return Response.json({ error: "No tienes permisos para administrar la estructura del tenant." }, { status: 403 });
    }

    const tenantId = platformAdmin ? tenantIdRequested : membership.tenant_id;
    if (!tenantId) return Response.json({ error: "Falta tenant_id." }, { status: 400 });
    if (!platformAdmin && tenantId !== membership.tenant_id) {
      return Response.json({ error: "No puedes operar sobre otro tenant." }, { status: 403 });
    }

    const [tenants] = await Promise.all([
      db.Tenant.filter({ id: tenantId }, undefined, 1)
    ]);
    const tenant = tenants?.[0];
    if (!tenant || tenant.estado !== "Activo") {
      return Response.json({ error: "El tenant no existe o no está activo." }, { status: 404 });
    }

    if (action === "actualizar_tenant") {
      if (!platformAdmin && membership?.rol !== "admin_tenant") {
        return Response.json({ error: "Solo el administrador del Tenant puede actualizar sus datos generales." }, { status: 403 });
      }
      const allowedFields = ["nombre_clinica", "nit", "ciudad", "telefono", "whatsapp", "email_contacto", "logo_url"];
      const changes: Record<string, unknown> = {};
      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(data, field)) changes[field] = data[field];
      }
      if (typeof changes.nombre_clinica === "string") changes.nombre_clinica = changes.nombre_clinica.trim();
      if (Object.prototype.hasOwnProperty.call(changes, "nombre_clinica") && !changes.nombre_clinica) {
        return Response.json({ error: "El nombre del Tenant es obligatorio." }, { status: 400 });
      }
      if (Object.keys(changes).length === 0) {
        return Response.json({ error: "No hay campos permitidos para actualizar." }, { status: 400 });
      }
      const updated = await db.Tenant.update(tenantId, changes);
      return Response.json({ ok: true, tenant: updated });
    }

    if (action === "listar_usuarios") {
      const usuarios = await db.UsuarioTenant.filter({ tenant_id: tenantId }, "-created_date", 5000);
      return Response.json({ ok: true, usuarios: usuarios || [] });
    }

    if (action === "crear_empresa") {
      const nombre = String(data.nombre || "").trim();
      if (!nombre) return Response.json({ error: "El nombre de la empresa es obligatorio." }, { status: 400 });
      const created = await db.Empresa.create({ ...data, nombre, tenant_id: tenantId });
      return Response.json({ ok: true, empresa: created });
    }

    if (action === "actualizar_empresa") {
      if (!id) return Response.json({ error: "Falta el ID de la empresa." }, { status: 400 });
      const rows = await db.Empresa.filter({ id, tenant_id: tenantId }, undefined, 1);
      if (!rows?.[0]) return Response.json({ error: "Empresa no encontrada en el tenant autorizado." }, { status: 404 });
      const changes = { ...data };
      delete changes.id; delete changes.tenant_id;
      const updated = await db.Empresa.update(id, changes);
      return Response.json({ ok: true, empresa: updated });
    }

    if (action === "crear_sede") {
      const empresaId = String(data.empresa_id || "");
      const empresas = await db.Empresa.filter({ id: empresaId, tenant_id: tenantId }, undefined, 1);
      if (!empresas?.[0]) return Response.json({ error: "La empresa no pertenece al tenant autorizado." }, { status: 403 });
      if (!String(data.nombre || "").trim()) return Response.json({ error: "El nombre de la sede es obligatorio." }, { status: 400 });
      const created = await db.Sede.create({ ...data, tenant_id: tenantId, empresa_id: empresaId });
      return Response.json({ ok: true, sede: created });
    }

    if (action === "actualizar_sede") {
      if (!id) return Response.json({ error: "Falta el ID de la sede." }, { status: 400 });
      const rows = await db.Sede.filter({ id, tenant_id: tenantId }, undefined, 1);
      if (!rows?.[0]) return Response.json({ error: "Sede no encontrada en el tenant autorizado." }, { status: 404 });
      const changes = { ...data };
      delete changes.id; delete changes.tenant_id;
      if (changes.empresa_id && changes.empresa_id !== rows[0].empresa_id) {
        return Response.json({ error: "No se permite mover una sede a otra empresa mediante esta operación." }, { status: 403 });
      }
      const updated = await db.Sede.update(id, changes);
      return Response.json({ ok: true, sede: updated });
    }

    if (action === "crear_usuario") {
      const email = String(data.email || "").trim().toLowerCase();
      const nombre = String(data.nombre || "").trim();
      const rol = String(data.rol || "operador");
      if (!email || !nombre) return Response.json({ error: "Nombre y email son obligatorios." }, { status: 400 });
      if (!ROLES_TENANT.includes(rol)) return Response.json({ error: "Rol no permitido." }, { status: 400 });
      const duplicate = await db.UsuarioTenant.filter({ tenant_id: tenantId, email }, undefined, 1);
      if (duplicate?.length) return Response.json({ error: "Ya existe una membresía con ese email en este tenant." }, { status: 409 });
      const created = await db.UsuarioTenant.create({
        ...data, email, nombre, rol, tenant_id: tenantId,
        activo: data.activo !== false
      });
      return Response.json({ ok: true, usuario: created });
    }

    if (action === "actualizar_usuario") {
      if (!id) return Response.json({ error: "Falta el ID de la membresía." }, { status: 400 });
      const rows = await db.UsuarioTenant.filter({ id, tenant_id: tenantId }, undefined, 1);
      if (!rows?.[0]) return Response.json({ error: "Membresía no encontrada en el tenant autorizado." }, { status: 404 });
      const changes = { ...data };
      delete changes.id; delete changes.tenant_id; delete changes.user_id;
      if (changes.rol && !ROLES_TENANT.includes(String(changes.rol))) {
        return Response.json({ error: "Rol no permitido." }, { status: 400 });
      }
      const targetIsAdmin = ["admin_tenant", "superadmin"].includes(rows[0].rol);
      const removesAdmin = changes.rol && !["admin_tenant", "superadmin"].includes(String(changes.rol));
      if (targetIsAdmin && removesAdmin) {
        const activeAdmins = (await db.UsuarioTenant.filter({ tenant_id: tenantId, activo: true }, undefined, 100))
          .filter((m: any) => ["admin_tenant", "superadmin"].includes(m.rol));
        if (activeAdmins.length <= 1) {
          return Response.json({ error: "No puedes retirar el último administrador activo del tenant." }, { status: 409 });
        }
      }
      const updated = await db.UsuarioTenant.update(id, changes);
      return Response.json({ ok: true, usuario: updated });
    }

    if (action === "desactivar_usuario") {
      if (!id) return Response.json({ error: "Falta el ID de la membresía." }, { status: 400 });
      const rows = await db.UsuarioTenant.filter({ id, tenant_id: tenantId }, undefined, 1);
      if (!rows?.[0]) return Response.json({ error: "Membresía no encontrada en el tenant autorizado." }, { status: 404 });
      if (rows[0].user_id === user.id) return Response.json({ error: "No puedes desactivar tu propia membresía." }, { status: 409 });
      if (["admin_tenant", "superadmin"].includes(rows[0].rol)) {
        const activeAdmins = (await db.UsuarioTenant.filter({ tenant_id: tenantId, activo: true }, undefined, 100))
          .filter((m: any) => ["admin_tenant", "superadmin"].includes(m.rol));
        if (activeAdmins.length <= 1) {
          return Response.json({ error: "No puedes desactivar el último administrador activo del tenant." }, { status: 409 });
        }
      }
      const updated = await db.UsuarioTenant.update(id, { activo: false });
      return Response.json({ ok: true, usuario: updated });
    }

    if (action === "activar_usuario") {
      if (!id) return Response.json({ error: "Falta el ID de la membresía." }, { status: 400 });
      const rows = await db.UsuarioTenant.filter({ id, tenant_id: tenantId }, undefined, 1);
      if (!rows?.[0]) return Response.json({ error: "Membresía no encontrada en el tenant autorizado." }, { status: 404 });
      const otrasActivas = (await db.UsuarioTenant.filter({ email: rows[0].email, activo: true }, undefined, 10))
        .filter((m: any) => m.id !== id);
      if (otrasActivas.length > 0) {
        return Response.json({ error: "El usuario ya tiene otra membresía activa. Desactívala antes de activar esta." }, { status: 409 });
      }
      const updated = await db.UsuarioTenant.update(id, { activo: true });
      return Response.json({ ok: true, usuario: updated });
    }

    return Response.json({ error: "Acción no reconocida." }, { status: 400 });
  } catch (error) {
    console.error("gestionarEstructuraTenant:", error);
    return Response.json({ error: "No fue posible completar la operación de administración." }, { status: 500 });
  }
});