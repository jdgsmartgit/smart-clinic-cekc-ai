import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import {
  puedeAcceder,
  resolverTenantObjetivo,
} from "../../shared/tenantScope.ts";
import { sendZernioMessage } from "../../shared/zernioMessageEngine.ts";

const filas = (r: any): any[] => Array.isArray(r) ? r : (r?.items ?? []);
const ROLES_ADMIN = new Set([
  "superadmin",
  "admin_tenant",
  "admin_empresa",
  "admin_sede",
]);
const PERMISO_MENSAJERIA = "marketing:mensajeria";
const txt = (v: unknown) => String(v ?? "").trim();
const fail = (status: number, error: string, code: string) =>
  Response.json({ error, code }, { status });
const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function tituloOpcion(opcion: any): string {
  const fecha = txt(opcion?.fecha);
  const hora = txt(opcion?.hora);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) {
    throw new Error("La oferta contiene una fecha u hora inválida.");
  }
  const dia = fecha.slice(8, 10);
  const mes = MESES[Number(fecha.slice(5, 7)) - 1];
  const [hh, mm] = hora.split(":").map(Number);
  if (!mes || hh > 23 || mm > 59) {
    throw new Error("La oferta contiene una fecha u hora inválida.");
  }
  const sufijo = hh < 12 ? "a" : "p";
  const hora12 = hh % 12 || 12;
  return `${dia} ${mes} ${hora12}:${String(mm).padStart(2, "0")}${sufijo}`;
}

function construirPayload(canal: string, oferta: any, opciones: any[]) {
  const payloads = opciones.map((opcion) => {
    const opcionId = txt(opcion?.opcion_id);
    if (!opcionId) {
      throw new Error("La oferta contiene una opción sin identificador.");
    }
    return {
      opcion_id: opcionId,
      title: tituloOpcion(opcion),
      payload: `HORARIO:${oferta.id}:${opcionId}`,
      fecha: txt(opcion.fecha),
      hora: txt(opcion.hora),
    };
  });
  const mensaje = txt(oferta.creada_por_user_id).startsWith("workflow:")
    ? "Estos son los horarios disponibles para tu valoración. Elige el que prefieras y lo reservamos para ti."
    : "Estos son algunos horarios disponibles para tu servicio. Selecciona una opción para indicarnos cuál prefieres. Esta selección no reserva la cita.";
  if (canal === "whatsapp") {
    return {
      payload: {
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: mensaje },
          action: {
            button: "Ver horarios",
            sections: [{
              title: "Horarios disponibles",
              rows: payloads.map((p) => ({
                id: p.payload,
                title: p.title,
                description: "Horario sujeto a confirmación",
              })),
            }],
          },
        },
      },
      payloads,
      messageText: mensaje,
    };
  }
  return {
    payload: {
      type: "interactive",
      text: mensaje,
      quickReplies: payloads.map((p) => ({
        title: p.title,
        payload: p.payload,
      })),
    },
    payloads,
    messageText: mensaje,
  };
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");
  }
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const suppliedWorkflowToken = txt(body.workflow_token);
    const requestedTenantId = txt(body.tenantId);
    const expectedWorkflowToken = secrets.get("AUTO_REPLY_WORKFLOW_TOKEN") || "";
    const expectedWorkflowTenantId = secrets.get("AUTO_REPLY_WORKFLOW_TENANT_ID") || "";
    const trustedWorkflow = Boolean(expectedWorkflowToken && suppliedWorkflowToken === expectedWorkflowToken
      && expectedWorkflowTenantId && requestedTenantId === expectedWorkflowTenantId);
    const user = trustedWorkflow ? null : await base44.auth.me().catch((e: any) =>
      e?.status === 401 ? null : Promise.reject(e)
    );
    if (!trustedWorkflow && !user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");

    const ofertaId = txt(body.ofertaId);
    if (!ofertaId) {
      return fail(400, "ofertaId es obligatorio.", "OFFER_REQUIRED");
    }

    const ctx = await resolverTenantObjetivo(
      base44.asServiceRole.entities,
      user,
      requestedTenantId,
      trustedWorkflow ? expectedWorkflowTenantId : "",
    );
    if (ctx.error) {
      return Response.json(ctx.error.body, { status: ctx.error.status });
    }
    const tenantId = ctx.tenantId;
    const acceso = {
      platformAdmin: ctx.platformAdmin,
      membership: ctx.membership,
    };
    const esAdmin = ctx.platformAdmin || ROLES_ADMIN.has(ctx.membership?.rol);
    if (!trustedWorkflow && !esAdmin) {
      const roleIds = [
        ...new Set(
          Array.isArray(user.assigned_roles)
            ? user.assigned_roles.filter((id: unknown) =>
              typeof id === "string" && id
            )
            : [],
        ),
      ];
      const roleRows = await Promise.all(
        roleIds.map((id: string) =>
          base44.asServiceRole.entities.Role.filter({ id }, undefined, 1)
        ),
      );
      const roles = roleRows.flat().filter((role: any) =>
        role?.activo !== false &&
        (!role.tenant_id || role.tenant_id === tenantId) &&
        (!role.empresa_id || role.empresa_id === ctx.membership?.empresa_id) &&
        (!role.sede_id || role.sede_id === ctx.membership?.sede_id)
      );
      const permisos = new Set(
        roles.flatMap((role: any) =>
          Array.isArray(role.permissions) ? role.permissions : []
        ),
      );
      if (!permisos.has(PERMISO_MENSAJERIA)) {
        return fail(
          403,
          "No tienes permisos para enviar ofertas de horarios.",
          "PERMISSION_DENIED",
        );
      }
    }

    const ofertas = filas(
      await base44.asServiceRole.entities.ZernioOfertaHorarios.filter(
        {
          id: ofertaId,
          tenant_id: tenantId,
        },
        undefined,
        1,
      ),
    );
    const oferta = ofertas[0];
    if (!oferta) {
      return fail(
        404,
        "La oferta no existe en el tenant autorizado.",
        "OFFER_NOT_FOUND",
      );
    }
    const scope = {
      tenant_id: tenantId,
      empresa_id: oferta.empresa_id,
      sede_id: oferta.sede_id,
    };
    if (!scope.empresa_id || !scope.sede_id || !puedeAcceder(acceso, scope)) {
      return fail(
        403,
        "No tienes acceso a la empresa y sede de esta oferta.",
        "SCOPE_DENIED",
      );
    }
    if (oferta.estado === "ENVIADA" && oferta.message_id) {
      return Response.json({
        success: true,
        duplicate: true,
        estado: "ENVIADA",
        oferta_id: oferta.id,
        message_id: oferta.message_id,
      });
    }
    if (oferta.estado !== "BORRADOR") {
      return fail(
        409,
        "Solo se pueden enviar ofertas en estado BORRADOR.",
        "OFFER_NOT_SENDABLE",
      );
    }
    if (oferta.vence_at && Date.parse(oferta.vence_at) <= Date.now()) {
      return fail(
        409,
        "La oferta venció. Consulta nuevamente la disponibilidad.",
        "OFFER_EXPIRED",
      );
    }

    const conversaciones = filas(
      await base44.asServiceRole.entities.ZernioConversacion.filter(
        {
          tenant_id: tenantId,
          conversacion_id: oferta.conversation_id,
        },
        undefined,
        2,
      ),
    );
    const conversacion = conversaciones.find((row: any) =>
      row.profile_id === oferta.profile_id &&
      row.cuenta_id === oferta.account_id &&
      row.canal === oferta.canal &&
      row.empresa_id === oferta.empresa_id &&
      row.sede_id === oferta.sede_id
    );
    if (!conversacion) {
      return fail(
        409,
        "La conversación ya no coincide con el contexto de la oferta.",
        "OFFER_CONVERSATION_MISMATCH",
      );
    }

    let opciones: any[];
    try {
      opciones = JSON.parse(String(oferta.opciones_json || "[]"));
    } catch {
      return fail(
        409,
        "Las opciones de la oferta no tienen un formato válido.",
        "OFFER_OPTIONS_INVALID",
      );
    }
    if (
      !Array.isArray(opciones) || opciones.length < 1 || opciones.length > 5
    ) {
      return fail(
        409,
        "La oferta debe contener entre 1 y 5 opciones.",
        "OFFER_OPTIONS_INVALID",
      );
    }
    const apiKey = secrets.get("ZERNIO_API_KEY") || "";
    if (!apiKey) {
      return fail(
        424,
        "Falta configurar el secreto ZERNIO_API_KEY.",
        "ZERNIO_API_KEY_MISSING",
      );
    }

    const built = construirPayload(
      txt(oferta.canal).toLowerCase(),
      oferta,
      opciones,
    );
    const resultado = await sendZernioMessage({
      db: base44.asServiceRole.entities,
      apiKey,
      tenant: {
        tenant_id: tenantId,
        profile_id: oferta.profile_id,
        empresa_id: oferta.empresa_id,
        sede_id: oferta.sede_id,
      },
      conversation: {
        id: oferta.conversation_id,
        account_id: oferta.account_id,
        canal: oferta.canal,
      },
      actor: { id: user?.id || "workflow:automatizacionBandeja", label: user?.full_name || user?.email || (trustedWorkflow ? "Agente IA" : "Asesor") },
      origin: trustedWorkflow ? "AI" : "HUMAN",
      payload: built.payload,
      idempotencyKey: `oferta-horarios:${oferta.id}`,
      requireOpenWindow: true,
      requireMessageId: true,
      blockUnknownRetry: true,
      blockPendingRetry: true,
    });

    const messageId = txt(resultado.record?.platform_message_id) ||
      txt(resultado.record?.zernio_message_id);
    if (!resultado.success || !["SENT", "DELIVERED", "READ"].includes(String(resultado.record?.status || "")) || !messageId) {
      return fail(
        502,
        "Zernio no confirmó el envío con un identificador verificable. La oferta permanece sin marcar como enviada.",
        "OFFER_SEND_NOT_CONFIRMED",
      );
    }
    const now = new Date().toISOString();
    const sentAt = txt(resultado.record?.sent_at) || now;
    let historial: any[] = [];
    try {
      const parsed = JSON.parse(String(oferta.historial_json || "[]"));
      historial = Array.isArray(parsed) ? parsed : [];
    } catch {
      historial = [];
    }
    const actualizado = await base44.asServiceRole.entities.ZernioOfertaHorarios
      .update(oferta.id, {
        estado: "ENVIADA",
        mensaje_enviado: built.messageText,
        message_id: messageId,
        enviada_at: sentAt,
        opciones_payload_json: JSON.stringify(built.payloads),
        historial_json: JSON.stringify([...historial, {
          evento: "OFERTA_ENVIADA",
          at: now,
          actor_id: user?.id || "workflow:automatizacionBandeja",
          message_id: messageId,
          idempotency_key: `oferta-horarios:${oferta.id}`,
        }]),
      });
    return Response.json({
      success: true,
      duplicate: Boolean(resultado.duplicate),
      estado: "ENVIADA",
      oferta_id: oferta.id,
      message_id: messageId,
      canal: oferta.canal,
      opciones_enviadas: built.payloads.length,
      oferta: actualizado,
    });
  } catch (error: any) {
    console.error("[enviarOfertaHorarios]", error);
    const status = Number(error?.status) >= 400 && Number(error?.status) < 500
      ? Number(error.status)
      : 500;
    return fail(
      status,
      String(error?.message || "No fue posible enviar la oferta."),
      String(error?.code || "OFFER_SEND_FAILED"),
    );
  }
}