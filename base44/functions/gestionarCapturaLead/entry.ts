import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { resolverTenantObjetivo, puedeAcceder } from "../../shared/tenantScope.ts";

const filas = (r: any): any[] => Array.isArray(r) ? r : (r?.items ?? []);
const txt = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const fail = (status: number, error: string, code: string) => Response.json({ error, code }, { status });
const CONSENT_VERSION = "CEKC-LEAD-2026-12-04";
const CONSENT_TEXT = "Autorizo de manera previa, expresa e informada a Centro Estético Karo Cruz para recolectar, almacenar y utilizar mis datos personales con la finalidad de gestionar mi solicitud, contactarme y dar seguimiento comercial a los servicios de mi interés. Conozco que puedo consultar la política de tratamiento de datos y ejercer mis derechos a través de los canales allí indicados.";

async function hashToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function nombreCompleto(nombres: string, apellidos: string) {
  return [nombres, apellidos].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

export default async function(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");
  try {
    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;
    const body = await req.json().catch(() => ({}));
    const action = txt(body.action, 40);

    if (action === "crear") {
      const user = await base44.auth.me().catch((e: any) => e?.status === 401 ? null : Promise.reject(e));
      if (!user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");
      const tenantIdSolicitado = txt(body.tenantId, 100);
      const ctx = await resolverTenantObjetivo(db, user, tenantIdSolicitado);
      if (ctx.error) return Response.json(ctx.error.body, { status: ctx.error.status });
      const rolesAdmin = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
      if (!ctx.platformAdmin && !rolesAdmin.has(ctx.membership?.rol)) {
        const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles.filter((id: unknown) => typeof id === "string" && id) : [])];
        const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
        const roles = roleRows.flat().filter((role: any) => role?.activo !== false
          && (!role.tenant_id || role.tenant_id === ctx.tenantId)
          && (!role.empresa_id || role.empresa_id === ctx.membership?.empresa_id)
          && (!role.sede_id || role.sede_id === ctx.membership?.sede_id));
        const permissions = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
        if (!permissions.has("marketing:mensajeria")) return fail(403, "No tienes permiso para solicitar datos desde el CRM Inbox.", "PERMISSION_DENIED");
      }
      const conversationId = txt(body.conversationId, 180);
      if (!conversationId) return fail(400, "conversationId es obligatorio.", "CONVERSATION_REQUIRED");
      const conversaciones = filas(await db.ZernioConversacion.filter(
        { tenant_id: ctx.tenantId, conversacion_id: conversationId }, undefined, 10
      ));
      const conversation = conversaciones.find((c: any) => String(c.conversacion_id) === conversationId);
      if (!conversation) return fail(404, "No se encontró la conversación en el tenant.", "CONVERSATION_NOT_FOUND");
      const scope = { tenant_id: ctx.tenantId, empresa_id: conversation.empresa_id, sede_id: conversation.sede_id };
      if (!scope.empresa_id || !scope.sede_id || !puedeAcceder({ platformAdmin: ctx.platformAdmin, membership: ctx.membership }, scope)) {
        return fail(403, "No tienes acceso a esta conversación.", "SCOPE_DENIED");
      }
      const canal = txt(conversation.canal).toLowerCase();
      if (!["whatsapp", "instagram", "facebook"].includes(canal)) return fail(400, "Canal no soportado.", "CHANNEL_UNSUPPORTED");
      if (!conversation.profile_id || !conversation.cuenta_id) return fail(409, "La conversación no tiene perfil o cuenta vinculados.", "CONVERSATION_INCOMPLETE");

      const token = `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
      const tokenHash = await hashToken(token);
      const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      const session = await db.LeadCaptureSession.create({
        tenant_id: ctx.tenantId,
        empresa_id: scope.empresa_id,
        sede_id: scope.sede_id,
        conversation_record_id: conversation.id,
        conversation_id: conversation.conversacion_id,
        profile_id: conversation.profile_id,
        account_id: conversation.cuenta_id,
        canal,
        token_hash: tokenHash,
        estado: "PENDIENTE",
        expires_at: expiresAt,
        consent_version: CONSENT_VERSION,
        consent_text: CONSENT_TEXT,
        created_by_user_id: user.id,
      });
      // Los enlaces se comparten por canales externos (WhatsApp/Instagram/FB).
      // Nunca usar X-Base44-App-Url: en Preview puede apuntar al editor y exigir autenticación.
      // Dominio publicado verificado de Smart Clinik CEKC.
      const appUrl = "https://smartclinik.base44.app";
      const url = new URL("/RegistroLead", appUrl);
      url.searchParams.set("token", token);
      return Response.json({ success: true, url: url.toString(), expires_at: expiresAt, session_id: session.id });
    }

    if (action === "enviar") {
      const token = txt(body.token, 120);
      if (token.length < 48) return fail(400, "Enlace inválido o incompleto.", "TOKEN_INVALID");
      const tokenHash = await hashToken(token);
      const sessions = filas(await db.LeadCaptureSession.filter({ token_hash: tokenHash }, undefined, 2));
      const session = sessions.length === 1 ? sessions[0] : null;
      if (!session) return fail(404, "El enlace no existe o ya no está disponible.", "SESSION_NOT_FOUND");
      if (session.estado === "COMPLETADA") return Response.json({ success: true, already_completed: true });
      if (session.estado !== "PENDIENTE") return fail(409, "Este formulario ya no admite respuestas.", "SESSION_NOT_PENDING");
      if (Date.parse(session.expires_at || "") <= Date.now()) {
        await db.LeadCaptureSession.update(session.id, { estado: "VENCIDA" });
        return fail(410, "El enlace ha vencido. Solicita uno nuevo al asesor.", "SESSION_EXPIRED");
      }

      const documentType = txt(body.document_type, 8).toUpperCase();
      const documentNumber = txt(body.document_number, 30).replace(/[.\s-]/g, "");
      const firstName = txt(body.first_name, 100);
      const lastName = txt(body.last_name, 100);
      const phone = txt(body.phone, 30).replace(/[\s()-]/g, "");
      const email = txt(body.email, 180).toLowerCase();
      if (!["CC", "CE", "TI", "PA", "RC"].includes(documentType)) return fail(400, "Selecciona un tipo de documento válido.", "DOCUMENT_TYPE_INVALID");
      if (!/^[A-Za-z0-9]{5,20}$/.test(documentNumber)) return fail(400, "Verifica el número de identificación.", "DOCUMENT_NUMBER_INVALID");
      if (firstName.length < 2 || lastName.length < 2) return fail(400, "Ingresa nombres y apellidos completos.", "NAME_REQUIRED");
      if (!/^\+?[0-9]{7,15}$/.test(phone)) return fail(400, "Verifica el número de celular, incluyendo indicativo si corresponde.", "PHONE_INVALID");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, "Ingresa un correo electrónico válido.", "EMAIL_INVALID");
      if (body.consent !== true) return fail(400, "Debes aceptar la autorización de tratamiento de datos para continuar.", "CONSENT_REQUIRED");

      const convRows = filas(await db.ZernioConversacion.filter({
        id: session.conversation_record_id,
        tenant_id: session.tenant_id,
        conversacion_id: session.conversation_id,
      }, undefined, 2));
      const conversation = convRows.find((c: any) => c.empresa_id === session.empresa_id && c.sede_id === session.sede_id);
      if (!conversation) return fail(409, "No fue posible vincular el registro con la conversación original. Contacta al asesor.", "CONVERSATION_LINK_MISSING");

      // Claim de mejor esfuerzo: bloquear un segundo envío desde la misma sesión.
      await db.LeadCaptureSession.update(session.id, { estado: "PROCESANDO" });
      const fullName = nombreCompleto(firstName, lastName);
      const matches = filas(await db.Patient.filter({
        tenant_id: session.tenant_id,
        empresa_id: session.empresa_id,
        document_type: documentType,
        document_number: documentNumber,
      }, undefined, 5));
      let patient = matches.find((p: any) => p.tenant_id === session.tenant_id);
      const patientData = {
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        document_type: documentType,
        document_number: documentNumber,
        phone,
        whatsapp: phone,
        email,
        status: "Activo",
        tenant_id: session.tenant_id,
        empresa_id: session.empresa_id,
        sede_id: session.sede_id,
      };
      if (patient) {
        patient = await db.Patient.update(patient.id, {
          ...patientData,
          estado_relacion: patient.estado_relacion === "PACIENTE" ? "PACIENTE" : "LEAD",
        });
      } else {
        patient = await db.Patient.create({ ...patientData, estado_relacion: "LEAD" });
      }
      await db.ZernioConversacion.update(conversation.id, { patient_id: patient.id });
      await db.LeadCaptureSession.update(session.id, {
        estado: "COMPLETADA",
        submitted_at: new Date().toISOString(),
        patient_id: patient.id,
        error_code: "",
      });
      // Notifica al CRM abierto para que reconcilie el vínculo Patient sin esperar
      // una recarga manual. Es una señal informativa: no entra al procesamiento IA.
      try {
        await db.ZernioInboxSignal.create({
          tenant_id: session.tenant_id,
          empresa_id: session.empresa_id,
          sede_id: session.sede_id,
          evento_id: `lead-registrado-${session.id}`,
          conversation_record_id: conversation.id,
          conversacion_id: conversation.conversacion_id,
          canal,
          tipo_evento: "LEAD_REGISTRADO",
          occurred_at: new Date().toISOString(),
          processing_status: "SKIPPED",
          last_error: "Actualización informativa del vínculo Patient para CRM.",
        });
      } catch (signalError) {
        console.warn("No fue posible emitir la señal LEAD_REGISTRADO para CRM:", signalError);
      }
      return Response.json({ success: true, message: "Tus datos fueron registrados correctamente." });
    }

    return fail(400, "Acción no reconocida.", "ACTION_INVALID");
  } catch (error: any) {
    console.error("gestionarCapturaLead:", error);
    const status = Number(error?.status);
    return Response.json({ error: error?.message || "No fue posible procesar el formulario." }, {
      status: status >= 400 && status < 600 ? status : 500,
    });
  }
}
