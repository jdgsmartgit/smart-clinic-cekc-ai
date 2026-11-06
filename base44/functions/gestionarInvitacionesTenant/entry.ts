import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const ALLOWED_INVITER_ROLES = ["admin_tenant", "admin_empresa", "admin_sede"];
const ALLOWED_MEMBER_ROLES = ["admin_empresa", "admin_sede", "operador"];
const DAY_MS = 24 * 60 * 60 * 1000;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const normalizeEmail = (value: unknown) => String(value || "").trim().toLowerCase();
const nowIso = () => new Date().toISOString();

async function auditEvent(db: any, actor: any, event: string, invitation: any, result = "OK", details = "") {
  try {
    await db.EventoAuditoriaTenant.create({
      evento: event,
      actor_user_id: actor?.id || "",
      actor_email: normalizeEmail(actor?.email),
      target_email: invitation?.email || "",
      tenant_id: invitation?.tenant_id || "",
      empresa_id: invitation?.empresa_id || "",
      sede_id: invitation?.sede_id || "",
      invitacion_id: invitation?.id || "",
      resultado: result,
      detalles: details,
      fecha_evento: nowIso()
    });
  } catch (error) {
    console.error("No fue posible registrar el evento de auditoría de invitaciones:", error);
  }
}

function canAccessInvitation(invitation: any, membership: any) {
  if (invitation.tenant_id !== membership.tenant_id) return false;
  if (membership.rol === "admin_empresa" && invitation.empresa_id !== membership.empresa_id) return false;
  if (membership.rol === "admin_sede" && invitation.sede_id !== membership.sede_id) return false;
  return true;
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "Método no permitido." }, 405);

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id || !user.email) return json({ ok: false, error: "Sesión no autenticada." }, 401);
    if (user.email_verified === false) return json({ ok: false, error: "Debes verificar tu correo antes de gestionar invitaciones." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const db = base44.asServiceRole.entities;

    const [membershipsByUser, membershipsByEmail] = await Promise.all([
      db.UsuarioTenant.filter({ user_id: user.id }, undefined, 100),
      db.UsuarioTenant.filter({ email: normalizeEmail(user.email) }, undefined, 100)
    ]);
    const membershipMap = new Map<string, any>();
    for (const item of [...(membershipsByUser || []), ...(membershipsByEmail || [])]) membershipMap.set(item.id, item);
    const memberships = Array.from(membershipMap.values());
    const activeMemberships = memberships.filter((item: any) => item.activo !== false);
    const membership = activeMemberships.length === 1 ? activeMemberships[0] : null;

    if (action === "aceptar_pendiente") {
      if (user.role === "admin") return json({ ok: true, accepted: false, reason: "PLATFORM_ADMIN" });
      if (activeMemberships.length > 1) return json({ ok: false, error: "El usuario tiene varias membresías activas; aceptación bloqueada." }, 409);
      if (membership) return json({ ok: true, accepted: false, reason: "EXISTING_MEMBERSHIP" });

      const email = normalizeEmail(user.email);
      const pending = await db.InvitacionTenant.filter({ email }, "-created_date", 100);
      const now = Date.now();
      const valid = [];
      for (const invitation of pending || []) {
        if (!["PENDIENTE", "ENVIADA"].includes(invitation.estado)) continue;
        const expiry = invitation.fecha_expiracion ? new Date(invitation.fecha_expiracion).getTime() : 0;
        if (!expiry || expiry <= now) {
          const expired = await db.InvitacionTenant.update(invitation.id, { estado: "EXPIRADA", motivo_estado: "La invitación superó su fecha de expiración." });
          await auditEvent(db, user, "INVITACION_EXPIRADA", expired, "OK", "Vencimiento detectado durante la aceptación.");
          continue;
        }
        valid.push(invitation);
      }
      if (valid.length === 0) return json({ ok: true, accepted: false, reason: "NO_PENDING_INVITATION" });
      if (valid.length > 1) return json({ ok: false, error: "Hay varias invitaciones pendientes para este correo. Solicita al administrador que deje activa una sola." }, 409);

      const invitation = valid[0];
      const priorAcceptedMemberships = await db.UsuarioTenant.filter({ invitacion_id: invitation.id }, undefined, 1);
      if (priorAcceptedMemberships?.[0]) {
        const priorMembership = priorAcceptedMemberships[0];
        if (priorMembership.user_id !== user.id || normalizeEmail(priorMembership.email) !== email) {
          return json({ ok: false, error: "La invitación ya fue vinculada a otra identidad. Se bloqueó la aceptación." }, 409);
        }
        await db.InvitacionTenant.update(invitation.id, {
          estado: "ACEPTADA",
          user_id: user.id,
          fecha_aceptacion: invitation.fecha_aceptacion || nowIso()
        });
        return json({ ok: true, accepted: true, membership: priorMembership, idempotent: true });
      }

      const [tenantRows, companyRows, siteRows] = await Promise.all([
        db.Tenant.filter({ id: invitation.tenant_id }, undefined, 1),
        db.Empresa.filter({ id: invitation.empresa_id, tenant_id: invitation.tenant_id }, undefined, 1),
        invitation.sede_id
          ? db.Sede.filter({ id: invitation.sede_id, empresa_id: invitation.empresa_id, tenant_id: invitation.tenant_id }, undefined, 1)
          : Promise.resolve([])
      ]);
      const tenant = tenantRows?.[0];
      const empresa = companyRows?.[0];
      const sede = siteRows?.[0] || null;
      if (!tenant || tenant.estado !== "Activo" || !empresa || empresa.estado !== "Activa" || (invitation.sede_id && (!sede || sede.estado !== "Activa"))) {
        return json({ ok: false, error: "El ámbito de la invitación ya no está activo o contiene referencias inválidas." }, 409);
      }

      const duplicate = await db.UsuarioTenant.filter({ email, tenant_id: invitation.tenant_id }, undefined, 20);
      if ((duplicate || []).some((item: any) => item.activo !== false)) {
        return json({ ok: false, error: "Ya existe una membresía activa para este correo en el Tenant." }, 409);
      }
      if ((memberships || []).some((item: any) => item.activo !== false)) {
        return json({ ok: false, error: "El usuario ya pertenece a otro Tenant. No se permite activar una segunda membresía." }, 409);
      }

      const membershipData = {
        user_id: user.id,
        nombre: invitation.nombre || user.full_name || user.email,
        email,
        tenant_id: invitation.tenant_id,
        empresa_id: invitation.empresa_id,
        sede_id: invitation.sede_id || "",
        rol: invitation.rol,
        activo: true,
        invitacion_id: invitation.id
      };
      const previousMembership = (duplicate || []).find((item: any) => item.activo === false);
      const createdMembership = previousMembership
        ? await db.UsuarioTenant.update(previousMembership.id, membershipData)
        : await db.UsuarioTenant.create(membershipData);
      const acceptedInvitation = await db.InvitacionTenant.update(invitation.id, {
        estado: "ACEPTADA",
        user_id: user.id,
        fecha_aceptacion: nowIso(),
        motivo_estado: "Membresía creada al autenticar el usuario invitado."
      });
      await auditEvent(db, user, "INVITACION_ACEPTADA", acceptedInvitation, "OK", "Membresía UsuarioTenant creada o reactivada.");
      return json({ ok: true, accepted: true, membership: createdMembership });
    }

    if (!membership || !ALLOWED_INVITER_ROLES.includes(membership.rol)) {
      return json({ ok: false, error: "No tienes autorización para gestionar invitaciones de Tenant." }, 403);
    }
    if (activeMemberships.length !== 1) return json({ ok: false, error: "El contexto de membresía es ambiguo. Operación bloqueada." }, 409);

    if (action === "crear") {
      const email = normalizeEmail(body.email);
      const nombre = String(body.nombre || "").trim();
      const rol = String(body.rol || "");
      const requestId = String(body.request_id || "").trim();
      const empresaId = String(body.empresa_id || membership.empresa_id || "");
      const sedeId = String(body.sede_id || "") || null;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "Correo electrónico inválido." }, 400);
      if (!requestId || requestId.length > 128) return json({ ok: false, error: "Falta una clave de solicitud válida." }, 400);
      if (!ALLOWED_MEMBER_ROLES.includes(rol)) return json({ ok: false, error: "El rol solicitado no está permitido para invitaciones." }, 400);
      if (email === normalizeEmail(user.email)) return json({ ok: false, error: "No puedes invitar tu propio correo." }, 400);

      const byRequest = await db.InvitacionTenant.filter({ request_id: requestId }, undefined, 1);
      if (byRequest?.[0]) {
        if (!canAccessInvitation(byRequest[0], membership)) return json({ ok: false, error: "Solicitud no encontrada dentro de tu ámbito." }, 404);
        return json({ ok: true, invitation: byRequest[0], idempotent: true });
      }

      if (membership.rol === "admin_sede" && (rol !== "operador" || empresaId !== membership.empresa_id || sedeId !== membership.sede_id)) {
        return json({ ok: false, error: "Un administrador de sede solo puede invitar operadores a su propia sede." }, 403);
      }
      if (membership.rol === "admin_empresa" && (empresaId !== membership.empresa_id || rol === "admin_empresa")) {
        return json({ ok: false, error: "Un administrador de empresa solo puede invitar usuarios dentro de su empresa y no puede delegar su propio nivel." }, 403);
      }
      if (membership.rol === "admin_tenant" && rol === "admin_empresa" && sedeId) {
        return json({ ok: false, error: "Una membresía admin_empresa debe tener alcance a toda la empresa, sin sede específica." }, 400);
      }
      if (rol === "admin_sede" && !sedeId) return json({ ok: false, error: "Selecciona una sede para el rol administrador de sede." }, 400);
      if (rol === "admin_empresa" && sedeId) return json({ ok: false, error: "El rol administrador de empresa no debe limitarse a una sede." }, 400);

      const [tenantRows, companyRows, siteRows] = await Promise.all([
        db.Tenant.filter({ id: membership.tenant_id }, undefined, 1),
        db.Empresa.filter({ id: empresaId, tenant_id: membership.tenant_id }, undefined, 1),
        sedeId ? db.Sede.filter({ id: sedeId, empresa_id: empresaId, tenant_id: membership.tenant_id }, undefined, 1) : Promise.resolve([])
      ]);
      if (!tenantRows?.[0] || tenantRows[0].estado !== "Activo") return json({ ok: false, error: "El Tenant no está activo." }, 403);
      if (!companyRows?.[0] || companyRows[0].estado !== "Activa") return json({ ok: false, error: "La empresa no existe, no pertenece al Tenant o está inactiva." }, 400);
      if (sedeId && (!siteRows?.[0] || siteRows[0].estado !== "Activa")) return json({ ok: false, error: "La sede no existe, no pertenece a la empresa o está inactiva." }, 400);

      const existingMemberships = await db.UsuarioTenant.filter({ email, tenant_id: membership.tenant_id }, undefined, 50);
      if ((existingMemberships || []).some((item: any) => item.activo !== false)) return json({ ok: false, error: "Este correo ya tiene una membresía activa en el Tenant." }, 409);
      const existingInvitations = await db.InvitacionTenant.filter({ email, tenant_id: membership.tenant_id }, "-created_date", 50);
      const activeInvitation = (existingInvitations || []).find((item: any) => ["PENDIENTE", "ENVIADA"].includes(item.estado) && new Date(item.fecha_expiracion || 0).getTime() > Date.now());
      if (activeInvitation) return json({ ok: false, error: "Ya existe una invitación vigente para este correo en el Tenant.", invitation_id: activeInvitation.id }, 409);

      const existingUsers = await db.User.filter({ email }, undefined, 1);
      const userAlreadyInApp = Boolean(existingUsers?.[0]);
      const created = await db.InvitacionTenant.create({
        request_id: requestId,
        email,
        nombre: nombre || email.split("@")[0],
        tenant_id: membership.tenant_id,
        empresa_id: empresaId,
        ...(sedeId ? { sede_id: sedeId } : {}),
        rol,
        estado: "PENDIENTE",
        invitado_por_user_id: user.id,
        invitado_por_email: normalizeEmail(user.email),
        fecha_invitacion: nowIso(),
        fecha_expiracion: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        notificacion_enviada: false,
        motivo_estado: userAlreadyInApp ? "El usuario ya existe en la aplicación; la vinculación se resolverá al iniciar sesión." : "",
        version: 1
      });
      await auditEvent(db, user, "INVITACION_CREADA", created, "OK", userAlreadyInApp ? "El correo ya corresponde a un usuario registrado en la aplicación." : "Registro de invitación creado.");

      if (!userAlreadyInApp) {
        try {
          await (base44 as any).users.inviteUser(email, "user");
          const updated = await db.InvitacionTenant.update(created.id, {
            estado: "ENVIADA",
            notificacion_enviada: true,
            motivo_estado: ""
          });
          await auditEvent(db, user, "INVITACION_ENVIADA", updated, "OK", "Correo enviado mediante la invitación nativa de Base44.");
          return json({ ok: true, invitation: updated, notification_sent: true });
        } catch (error) {
          const failedInvitation = await db.InvitacionTenant.update(created.id, {
            estado: "ERROR_ENVIO",
            motivo_estado: String((error as Error)?.message || "No fue posible enviar la invitación nativa.")
          });
          await auditEvent(db, user, "INVITACION_ERROR_ENVIO", failedInvitation, "ERROR", failedInvitation.motivo_estado || "Error de envío.");
          return json({ ok: false, error: "La invitación quedó registrada, pero Base44 no pudo enviar el correo. Puedes reintentar el envío.", invitation_id: created.id, code: "INVITE_EMAIL_FAILED" }, 502);
        }
      }

      return json({ ok: true, invitation: created, notification_sent: false, existing_app_user: true });
    }

    if (action === "listar") {
      const rows = await db.InvitacionTenant.filter({ tenant_id: membership.tenant_id }, "-created_date", 200);
      const visible = (rows || []).filter((item: any) => canAccessInvitation(item, membership));
      return json({ ok: true, invitations: visible });
    }

    if (action === "cancelar") {
      const invitationId = String(body.invitation_id || "");
      if (!invitationId) return json({ ok: false, error: "Falta invitation_id." }, 400);
      const found = await db.InvitacionTenant.filter({ id: invitationId, tenant_id: membership.tenant_id }, undefined, 1);
      const invitation = found?.[0];
      if (!invitation || !canAccessInvitation(invitation, membership)) return json({ ok: false, error: "Invitación no encontrada dentro de tu ámbito." }, 404);
      if (!["PENDIENTE", "ENVIADA", "ERROR_ENVIO"].includes(invitation.estado)) return json({ ok: false, error: "Esta invitación ya no se puede cancelar." }, 409);
      const updated = await db.InvitacionTenant.update(invitation.id, { estado: "CANCELADA", motivo_estado: "Cancelada por el administrador.", version: Number(invitation.version || 1) + 1 });
      await auditEvent(db, user, "INVITACION_CANCELADA", updated, "OK", "Cancelada por el administrador.");
      return json({ ok: true, invitation: updated });
    }

    if (action === "reenviar") {
      const invitationId = String(body.invitation_id || "");
      const found = await db.InvitacionTenant.filter({ id: invitationId, tenant_id: membership.tenant_id }, undefined, 1);
      const invitation = found?.[0];
      if (!invitation || !canAccessInvitation(invitation, membership)) return json({ ok: false, error: "Invitación no encontrada dentro de tu ámbito." }, 404);
      if (!["PENDIENTE", "ERROR_ENVIO", "EXPIRADA"].includes(invitation.estado)) return json({ ok: false, error: "El estado actual no permite reenviar esta invitación." }, 409);
      const existingUsers = await db.User.filter({ email: invitation.email }, undefined, 1);
      if (existingUsers?.[0]) return json({ ok: false, error: "El usuario ya está registrado en la aplicación. Debe iniciar sesión para completar la vinculación." }, 409);
      await db.InvitacionTenant.update(invitation.id, {
        estado: "PENDIENTE",
        fecha_invitacion: nowIso(),
        fecha_expiracion: new Date(Date.now() + 7 * DAY_MS).toISOString(),
        notificacion_enviada: false,
        motivo_estado: "",
        version: Number(invitation.version || 1) + 1
      });
      try {
        await (base44 as any).users.inviteUser(invitation.email, "user");
        const updated = await db.InvitacionTenant.update(invitation.id, { estado: "ENVIADA", notificacion_enviada: true });
        await auditEvent(db, user, "INVITACION_REENVIADA", updated, "OK", "Correo reenviado mediante Base44.");
        return json({ ok: true, invitation: updated, notification_sent: true });
      } catch (error) {
        const failedInvitation = await db.InvitacionTenant.update(invitation.id, { estado: "ERROR_ENVIO", motivo_estado: String((error as Error)?.message || "Error al reenviar.") });
        await auditEvent(db, user, "INVITACION_ERROR_ENVIO", failedInvitation, "ERROR", failedInvitation.motivo_estado || "Error al reenviar.");
        return json({ ok: false, error: "No fue posible reenviar el correo de invitación." }, 502);
      }
    }

    return json({ ok: false, error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("gestionarInvitacionesTenant:", error);
    return json({ ok: false, error: "Error interno al gestionar la invitación." }, 500);
  }
});
