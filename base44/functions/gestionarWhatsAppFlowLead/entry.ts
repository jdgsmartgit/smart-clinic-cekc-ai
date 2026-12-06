import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { resolverTenantObjetivo, puedeAcceder } from "../../shared/tenantScope.ts";
import { zernioRequest } from "../../shared/zernioApi.ts";

const FLOW_NAME = "CEKC_Registro_Inicial_Lead";
const filas = (r: any): any[] => Array.isArray(r) ? r : (r?.items ?? []);
const txt = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const fail = (status: number, error: string, code: string) => Response.json({ success: false, error, code }, { status });

const FLOW_JSON = {
  version: "7.1",
  screens: [{
    id: "LEAD_FORM",
    title: "Completa tu registro",
    terminal: true,
    success: true,
    data: {},
    layout: {
      type: "SingleColumnLayout",
      children: [
        { type: "TextHeading", text: "Centro Estético Karo Cruz" },
        { type: "TextBody", text: "Comparte tus datos para que nuestro equipo pueda continuar atendiéndote." },
        {
          type: "Dropdown",
          name: "document_type",
          label: "Tipo de documento",
          required: true,
          "data-source": [
            { id: "CC", title: "Cédula de ciudadanía (CC)" },
            { id: "CE", title: "Cédula de extranjería (CE)" },
            { id: "TI", title: "Tarjeta de identidad (TI)" },
            { id: "PA", title: "Pasaporte (PA)" },
            { id: "RC", title: "Registro civil (RC)" }
          ]
        },
        { type: "TextInput", name: "document_number", label: "N.º de documento", "input-type": "text", required: true, "max-chars": 20 },
        { type: "TextInput", name: "first_name", label: "Nombres", "input-type": "text", required: true, "max-chars": 80 },
        { type: "TextInput", name: "last_name", label: "Apellidos", "input-type": "text", required: true, "max-chars": 80 },
        { type: "TextInput", name: "phone", label: "Celular", "input-type": "phone", required: true, "max-chars": 20 },
        { type: "TextInput", name: "email", label: "Correo electrónico", "input-type": "email", required: true, "max-chars": 100 },
        { type: "TextBody", text: "Autorizo de manera previa, expresa e informada a Centro Estético Karo Cruz para recolectar, almacenar y utilizar mis datos personales con la finalidad de gestionar esta solicitud y contactarme en relación con los servicios de mi interés. He sido informado sobre mis derechos como titular y sobre los canales para ejercerlos." },
        { type: "TextBody", markdown: true, text: "Consulta nuestra [Política de Privacidad y Tratamiento de Datos](https://www.karocruz.com/politica-de-privacidad)." },
        { type: "OptIn", name: "consent", label: "Autorizo el tratamiento de mis datos personales para gestionar mi solicitud.", required: true },
        {
          type: "Footer",
          label: "Enviar registro",
          "on-click-action": {
            name: "complete",
            payload: {
              document_type: "${form.document_type}",
              document_number: "${form.document_number}",
              first_name: "${form.first_name}",
              last_name: "${form.last_name}",
              phone: "${form.phone}",
              email: "${form.email}",
              consent: "${form.consent}"
            }
          }
        }
      ]
    }
  }]
};

async function zernioJson(path: string, apiKey: string, method = "GET", body?: unknown) {
  return await zernioRequest(path, apiKey, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

export default async function(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => e?.status === 401 ? null : Promise.reject(e));
    if (!user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");

    const body = await req.json().catch(() => ({}));
    const action = txt(body.action, 40);
    if (!["crear_borrador", "enviar_prueba"].includes(action)) return fail(400, "Acción no reconocida.", "ACTION_INVALID");

    const db = base44.asServiceRole.entities;
    const ctx = await resolverTenantObjetivo(db, user, txt(body.tenantId, 100));
    if (ctx.error) return Response.json(ctx.error.body, { status: ctx.error.status });

    const rolesAdmin = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
    let autorizado = Boolean(ctx.platformAdmin || rolesAdmin.has(ctx.membership?.rol));
    if (!autorizado) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles.filter((id: unknown) => typeof id === "string" && id) : [])];
      const roleRows = await Promise.all(roleIds.map((id: string) => db.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((role: any) => role?.activo !== false
        && (!role.tenant_id || role.tenant_id === ctx.tenantId)
        && (!role.empresa_id || role.empresa_id === ctx.membership?.empresa_id)
        && (!role.sede_id || role.sede_id === ctx.membership?.sede_id));
      autorizado = roles.some((role: any) => Array.isArray(role.permissions) && role.permissions.includes("marketing:mensajeria"));
    }
    if (!autorizado) return fail(403, "No tienes permiso para administrar WhatsApp Flows.", "PERMISSION_DENIED");

    const conversationId = txt(body.conversationId, 180);
    if (!conversationId) return fail(400, "conversationId es obligatorio.", "CONVERSATION_REQUIRED");
    // El CRM Inbox expone como conversacion.id el ID remoto de Zernio,
    // no el ID interno del registro Base44. Resolver por la clave compuesta.
    const candidates = filas(await db.ZernioConversacion.filter({
      tenant_id: ctx.tenantId,
      conversacion_id: conversationId,
    }, undefined, 20));
    const conversation = candidates.find((c: any) => String(c.conversacion_id) === conversationId);
    if (!conversation) return fail(404, "No se encontró la conversación en el tenant autorizado.", "CONVERSATION_NOT_FOUND");

    const scope = {
      tenant_id: ctx.tenantId,
      empresa_id: txt(conversation.empresa_id),
      sede_id: txt(conversation.sede_id)
    };
    if (!scope.empresa_id || !scope.sede_id || !puedeAcceder({ platformAdmin: ctx.platformAdmin, membership: ctx.membership }, scope)) {
      return fail(403, "No tienes acceso a la empresa y sede de esta conversación.", "SCOPE_DENIED");
    }
    if (txt(conversation.canal).toLowerCase() !== "whatsapp") return fail(400, "WhatsApp Flows solo está disponible para conversaciones de WhatsApp.", "CHANNEL_UNSUPPORTED");

    const accountId = txt(conversation.cuenta_id, 160);
    if (!accountId) return fail(409, "La conversación no tiene una cuenta de WhatsApp vinculada.", "ACCOUNT_REQUIRED");
    const apiKey = secrets.get("ZERNIO_API_KEY") || "";
    if (!apiKey) return fail(503, "Falta configurar ZERNIO_API_KEY.", "ZERNIO_API_KEY_MISSING");

    const listed = await zernioJson(`/v1/whatsapp/flows?accountId=${encodeURIComponent(accountId)}`, apiKey);
    const remoteFlows = Array.isArray(listed?.flows) ? listed.flows : Array.isArray(listed?.data?.flows) ? listed.data.flows : [];
    const draft = remoteFlows.find((f: any) => f?.name === FLOW_NAME && f?.status === "DRAFT");
    const published = remoteFlows.find((f: any) => f?.name === FLOW_NAME && f?.status === "PUBLISHED");

    if (action === "enviar_prueba") {
      const recipient = txt(body.to, 20).replace(/[\s()-]/g, "");
      if (!/^\+[1-9][0-9]{7,14}$/.test(recipient)) return fail(400, "El destinatario debe estar en formato internacional E.164.", "RECIPIENT_INVALID");
      const flowIdToSend = txt(body.flowId || draft?.id, 120);
      if (!flowIdToSend || !draft || String(draft.id) !== flowIdToSend) return fail(409, "No se encontró el borrador vigente de CEKC para esta cuenta. Genera nuevamente el borrador.", "DRAFT_NOT_FOUND");
      const sent = await zernioJson("/v1/whatsapp/flows/send", apiKey, "POST", {
        accountId,
        to: recipient,
        flow_id: flowIdToSend,
        flow_cta: "Completar registro",
        flow_action: "navigate",
        flow_action_payload: { screen: "LEAD_FORM" },
        body: "Centro Estético Karo Cruz: completa este formulario para que nuestro equipo pueda continuar atendiéndote.",
        draft: true
      });
      const messageId = txt(sent?.messageId || sent?.data?.messageId, 180);
      if (sent?.success !== true && !messageId) return fail(502, "Zernio no confirmó el envío de prueba.", "FLOW_TEST_SEND_UNCONFIRMED");
      return Response.json({ success: true, status: "DRAFT_SENT", flow_id: flowIdToSend, message_id: messageId, recipient: `${recipient.slice(0, 5)}••••${recipient.slice(-2)}`, draft: true });
    }

    let flowId = txt(draft?.id, 120);
    let created = false;
    if (!flowId) {
      const createBody: any = {
        accountId,
        name: FLOW_NAME,
        categories: ["LEAD_GENERATION"]
      };
      if (published?.id) {
        createBody.cloneFlowId = String(published.id);
        createBody.asVersion = true;
      }
      const createdResponse = await zernioJson("/v1/whatsapp/flows", apiKey, "POST", createBody);
      flowId = txt(createdResponse?.flow?.id || createdResponse?.data?.flow?.id, 120);
      created = true;
    }
    if (!flowId) return fail(502, "Zernio no devolvió el identificador del borrador.", "FLOW_ID_MISSING");

    const uploaded = await zernioJson(`/v1/whatsapp/flows/${encodeURIComponent(flowId)}/json`, apiKey, "PUT", {
      accountId,
      flow_json: FLOW_JSON
    });
    const validationErrors = Array.isArray(uploaded?.validation_errors) ? uploaded.validation_errors : [];
    if (validationErrors.length) {
      return Response.json({
        success: false,
        code: "FLOW_VALIDATION_FAILED",
        error: "Meta devolvió errores de validación para el JSON del Flow.",
        flow_id: flowId,
        status: "DRAFT",
        validation_errors: validationErrors
      }, { status: 422 });
    }

    const preview = await zernioJson(
      `/v1/whatsapp/flows/${encodeURIComponent(flowId)}/preview?accountId=${encodeURIComponent(accountId)}`,
      apiKey
    );
    const previewUrl = txt(preview?.preview_url || preview?.data?.preview_url, 2000);
    let interactivePreviewUrl = "";
    if (/^https:\/\//i.test(previewUrl)) {
      const url = new URL(previewUrl);
      url.searchParams.set("interactive", "true");
      url.searchParams.set("flow_action", "navigate");
      url.searchParams.set("flow_action_payload", JSON.stringify({ screen: "LEAD_FORM" }));
      url.searchParams.set("debug", "true");
      interactivePreviewUrl = url.toString();
    }
    return Response.json({
      success: true,
      flow_id: flowId,
      flow_name: FLOW_NAME,
      status: "DRAFT",
      created,
      validation_errors: [],
      preview_url: interactivePreviewUrl,
      preview_mode: "interactive",
      preview_debug: true,
      message: "Borrador creado y JSON cargado. El Flow no está publicado ni se ha enviado a ningún contacto."
    });
  } catch (error: any) {
    console.error("[gestionarWhatsAppFlowLead]", error?.status || "", error?.code || "", error?.message || "error");
    return Response.json({
      success: false,
      error: "No fue posible crear o actualizar el borrador de WhatsApp Flow.",
      code: error?.code || "WHATSAPP_FLOW_DRAFT_FAILED",
      provider_status: Number(error?.status) || undefined
    }, { status: Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500 });
  }
}
