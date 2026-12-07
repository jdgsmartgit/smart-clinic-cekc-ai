import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import { resolverTenantObjetivo, puedeAcceder } from "../../shared/tenantScope.ts";
import { calcularDisponibilidadProfesionales, consultarJornadaSede } from "../../shared/availabilityEngine.ts";
import { resolverDuracionOferta } from "../../shared/duracionOferta.ts";
import { evaluarElegibilidadAgente, evaluarScopeServicio } from "../../shared/elegibilidadServicio.ts";

const filas = (r: any): any[] => Array.isArray(r) ? r : (r?.items ?? []);
const ROLES_ADMIN = new Set(["superadmin", "admin_tenant", "admin_empresa", "admin_sede"]);
const PERMISO_MENSAJERIA = "marketing:mensajeria";
const txt = (v: unknown) => String(v ?? "").trim();
const fail = (status: number, error: string, code: string) => Response.json({ error, code }, { status });
function fechaHoraRegionalLocal(zona: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date()).replace(" ", "T").slice(0, 16);
}

function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias, 12));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function fechaValida(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function horaEnFranja(hora: string, franja: string): boolean {
  const h = Number(hora.slice(0, 2));
  if (franja === "MANANA") return h >= 6 && h < 12;
  if (franja === "TARDE") return h >= 12 && h < 18;
  if (franja === "NOCHE") return h >= 18 && h < 24;
  return true;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const tenantIdSolicitado = txt(body.tenantId);
    const suppliedWorkflowToken = txt(body.workflow_token);
    const expectedWorkflowToken = secrets.get("AUTO_REPLY_WORKFLOW_TOKEN") || "";
    const expectedWorkflowTenantId = secrets.get("AUTO_REPLY_WORKFLOW_TENANT_ID") || "";
    const trustedWorkflow = Boolean(expectedWorkflowToken && suppliedWorkflowToken === expectedWorkflowToken
      && expectedWorkflowTenantId && tenantIdSolicitado === expectedWorkflowTenantId);
    const user = trustedWorkflow ? null : await base44.auth.me().catch((e: any) => e?.status === 401 ? null : Promise.reject(e));
    if (!trustedWorkflow && !user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");

    const ctx = await resolverTenantObjetivo(base44.asServiceRole.entities, user, tenantIdSolicitado, trustedWorkflow ? expectedWorkflowTenantId : "");
    if (ctx.error) return Response.json(ctx.error.body, { status: ctx.error.status });
    const tenantId = ctx.tenantId;
    const acceso = { platformAdmin: ctx.platformAdmin, membership: ctx.membership };
    const esAdmin = ctx.platformAdmin || ROLES_ADMIN.has(ctx.membership?.rol);
    if (!trustedWorkflow && !esAdmin) {
      const roleIds = [...new Set(Array.isArray(user.assigned_roles) ? user.assigned_roles.filter((id: unknown) => typeof id === "string" && id) : [])];
      const roleRows = await Promise.all(roleIds.map((id: string) => base44.asServiceRole.entities.Role.filter({ id }, undefined, 1)));
      const roles = roleRows.flat().filter((role: any) => role?.activo !== false
        && (!role.tenant_id || role.tenant_id === tenantId)
        && (!role.empresa_id || role.empresa_id === ctx.membership?.empresa_id)
        && (!role.sede_id || role.sede_id === ctx.membership?.sede_id));
      const permisos = new Set(roles.flatMap((role: any) => Array.isArray(role.permissions) ? role.permissions : []));
      if (!permisos.has(PERMISO_MENSAJERIA)) {
        return fail(403, "No tienes permisos para gestionar la bandeja compartida.", "PERMISSION_DENIED");
      }
    }

    // La bandeja identifica conversaciones por el ID remoto de Zernio, no por el ID
    // interno del registro Base44. Resolver con la clave compuesta dentro del tenant.
    const conversacionId = txt(body.conversationId);
    if (!conversacionId) return fail(400, "conversationId es obligatorio.", "CONVERSATION_REQUIRED");
    // inbox.list entrega `conversacion.id` como ID remoto de Zernio. Perfil,
    // cuenta, canal, empresa y sede se recuperan del registro local confiable.
    const conversaciones = filas(await base44.asServiceRole.entities.ZernioConversacion.filter(
      { tenant_id: tenantId, conversacion_id: conversacionId }, undefined, 20,
    ));
    const conversacion = conversaciones.find((item: any) =>
      String(item?.conversacion_id || "") === conversacionId
    ) || null;
    if (!conversacion) return fail(404, "La conversación no existe en el tenant autorizado.", "CONVERSATION_NOT_FOUND");
    const scope = { tenant_id: tenantId, empresa_id: conversacion.empresa_id, sede_id: conversacion.sede_id };
    if (!scope.empresa_id || !scope.sede_id || !puedeAcceder(acceso, scope)) {
      return fail(403, "No tienes acceso a la empresa y sede de esta conversación.", "SCOPE_DENIED");
    }
    const canal = txt(conversacion.canal).toLowerCase();
    if (!["whatsapp", "instagram", "facebook"].includes(canal)) {
      return fail(400, "Canal no admitido para ofertas de horarios.", "CHANNEL_UNSUPPORTED");
    }
    if (!conversacion.profile_id || !conversacion.cuenta_id || !conversacion.conversacion_id) {
      return fail(409, "La conversación no tiene los identificadores de cuenta y perfil requeridos.", "CONVERSATION_INCOMPLETE");
    }

    const regionalRows = filas(await base44.asServiceRole.entities.ConfiguracionRegional.filter({ tenant_id: tenantId }, undefined, 1));
    const zonaRegional = txt(regionalRows[0]?.zona_horaria) || "America/Bogota";
    try { new Intl.DateTimeFormat("en-US", { timeZone: zonaRegional }).format(new Date()); }
    catch { return fail(409, "La zona horaria regional del tenant no es válida.", "TIMEZONE_INVALID"); }

    const dias = Number(body.dias ?? 7);
    if (![3, 7, 15, 30].includes(dias)) return fail(400, "El rango debe ser de 3, 7, 15 o 30 días.", "RANGE_INVALID");
    const fechaInicio = txt(body.fechaInicio) || fechaHoraRegionalLocal(zonaRegional).slice(0, 10);
    if (!fechaValida(fechaInicio)) {
      return fail(400, "La fecha inicial debe ser una fecha válida en formato YYYY-MM-DD.", "START_DATE_INVALID");
    }
    const fechaFin = sumarDias(fechaInicio, dias - 1);
    const franja = txt(body.franja || "CUALQUIERA").toUpperCase();
    if (!["MANANA", "TARDE", "NOCHE", "CUALQUIERA"].includes(franja)) {
      return fail(400, "Franja horaria inválida.", "TIME_BAND_INVALID");
    }
    const maxOpciones = Math.min(5, Math.max(1, Number(body.maxOpciones) || 5));

    // El servicio seleccionado se recibe explícitamente desde el diálogo. El fallback
    // mantiene compatibilidad con clientes anteriores que solo envían la conversación.
    const servicioId = txt(body.servicioId) || txt(conversacion.servicio_interes_actual_id);
    if (!servicioId) return fail(409, "Selecciona un servicio antes de consultar horarios.", "SERVICE_NOT_IDENTIFIED");
    // Base44 puede rechazar filtros directos por `id` en algunas entidades.
    // Se consulta dentro del scope autorizado y se resuelve el ID en memoria.
    const servicios = filas(await base44.asServiceRole.entities.Servicio.filter({
      tenant_id: tenantId, empresa_id: scope.empresa_id,
    }, "nombre", 500));
    const servicio = servicios.find((item: any) => String(item?.id || "") === servicioId) || null;
    // El alcance de sede debe ser explícito: un servicio sin sede no se considera
    // compartido entre sedes. La elegibilidad comercial (estado, archivo, comodín,
    // disponibilidad global e invasivos) se delega al motor central del agente.
    const configServiciosRows = filas(await base44.asServiceRole.entities.ConfiguracionServicios.filter(
      { tenant_id: tenantId }, "-fecha_modificacion", 1,
    ));
    const scopeServicio = evaluarScopeServicio(servicio, scope);
    const elegibilidadServicio = evaluarElegibilidadAgente(servicio, configServiciosRows[0] || {});
    if (!servicio || !scopeServicio.en_scope || !elegibilidadServicio.elegible) {
      return fail(409, "El servicio de interés no está activo o no está habilitado para esta sede.", "SERVICE_NOT_ELIGIBLE");
    }

    const sesionSolicitada = body.numeroSesion == null || body.numeroSesion === "" ? null : Number(body.numeroSesion);
    let sesion = null;
    if (sesionSolicitada != null) {
      if (!Number.isInteger(sesionSolicitada) || sesionSolicitada <= 0) return fail(400, "Número de sesión inválido.", "SESSION_INVALID");
      const sesiones = filas(await base44.asServiceRole.entities.SesionServicio.filter({
        servicio_id: servicio.id, tenant_id: tenantId,
      }, undefined, 100));
      sesion = sesiones.find((item: any) => Number(item.numero_sesion) === sesionSolicitada) || null;
    }

    let serviciosValoracion = null;
    if (String(servicio.tipo_servicio || "").toLowerCase() === "valoracion" && sesionSolicitada == null) {
      serviciosValoracion = filas(await base44.asServiceRole.entities.Servicio.filter({
        tenant_id: tenantId, empresa_id: scope.empresa_id, sede_id: scope.sede_id,
        tipo_servicio: "Valoracion", estado_comercial: "ACTIVO",
      }, "nombre", 100));
    }
    const resolucion = resolverDuracionOferta({
      servicio, sesion, sesionSolicitada, serviciosValoracion,
    });
    if (!resolucion.ok) {
      return fail(409, "No se puede calcular la duración efectiva. Revisa la configuración del servicio o de la sesión.", resolucion.code);
    }

    const [horariosRows, profesionalesRows] = await Promise.all([
      base44.asServiceRole.entities.HorarioAtencion.filter({
        tenant_id: tenantId, empresa_id: scope.empresa_id, sede_id: scope.sede_id, activo: true,
      }, "-fecha_modificacion", 1),
      base44.asServiceRole.entities.Empleado.filter({
        tenant_id: tenantId, empresa_id: scope.empresa_id, sede_id: scope.sede_id, estado: "Activo",
      }, "nombre", 200),
    ]);
    const horario = filas(horariosRows)[0];
    const profesionales = filas(profesionalesRows);
    if (!horario?.horario_semanal) return fail(409, "La sede no tiene un horario de atención activo configurado.", "LOCATION_SCHEDULE_MISSING");
    const zona = txt(horario.zona_horaria) || zonaRegional;
    try { new Intl.DateTimeFormat("en-US", { timeZone: zona }).format(new Date()); }
    catch { return fail(409, "La zona horaria del horario de sede no es válida.", "TIMEZONE_INVALID"); }
    const hoySede = fechaHoraRegionalLocal(zona).slice(0, 10);
    if (fechaInicio < hoySede) return fail(400, "La fecha inicial no puede ser anterior al día actual de la sede.", "START_DATE_INVALID");
    if (!profesionales.length) return fail(409, "No hay profesionales activos configurados para esta sede.", "NO_ACTIVE_PROFESSIONALS");

    const opciones: any[] = [];
    const diagnosticos: any[] = [];
    for (let offset = 0; offset < dias && opciones.length < maxOpciones; offset++) {
      const fecha = sumarDias(fechaInicio, offset);
      const [citasRows, bloqueosRows] = await Promise.all([
        base44.asServiceRole.entities.Cita.filter({
          tenant_id: tenantId, empresa_id: scope.empresa_id, sede_id: scope.sede_id, fecha,
        }, "hora", 500),
        base44.asServiceRole.entities.BloqueoDisponibilidad.filter({
          tenant_id: tenantId, empresa_id: scope.empresa_id, sede_id: scope.sede_id, estado: "ACTIVO",
          fecha_inicio: { $lte: `${fecha} 23:59` },
          fecha_fin: { $gte: `${fecha} 00:00` },
        }, "fecha_inicio", 500),
      ]);
      const jornada = consultarJornadaSede({ horario, fecha });
      if (jornada.estado !== "ABIERTO") {
        diagnosticos.push({ fecha, estado: jornada.estado });
        continue;
      }
      const resultado = calcularDisponibilidadProfesionales({
        horario,
        citas: filas(citasRows).filter((c: any) => !["Cancelada", "Reprogramada", "Inasistencia"].includes(c.estado)),
        bloqueos: filas(bloqueosRows),
        profesionales,
        fecha,
        duracion: Number(resolucion.duracion_minutos),
        zonaHoraria: zona,
      });
      if (resultado.estado !== "CONSULTADO") {
        diagnosticos.push({ fecha, estado: resultado.estado });
        continue;
      }
      for (const slot of resultado.horarios || []) {
        if (!horaEnFranja(String(slot.hora || ""), franja)) continue;
        opciones.push({
          opcion_id: crypto.randomUUID(),
          fecha,
          hora: slot.hora,
          duracion_minutos: resolucion.duracion_minutos,
          profesionales_disponibles: (slot.profesionales || []).map((p: any) => ({
            profesional_id: p.profesional_id || "",
            profesional_nombre: p.profesional || "",
          })),
        });
        if (opciones.length >= maxOpciones) break;
      }
    }

    if (!opciones.length) {
      return Response.json({
        success: true, estado: "SIN_DISPONIBILIDAD", opciones: [],
        rango: { fecha_inicio: fechaInicio, fecha_fin: fechaFin, dias, franja },
        duracion_minutos: resolucion.duracion_minutos,
        diagnosticos: diagnosticos.slice(0, 10),
      });
    }

    const idempotencyKey = txt(body.idempotencyKey).slice(0, 180) || crypto.randomUUID();
    const ofertasPrevias = filas(await base44.asServiceRole.entities.ZernioOfertaHorarios.filter({
      tenant_id: tenantId,
      idempotency_key: idempotencyKey,
    }, "-created_date", 2));
    const ofertaPrevia = ofertasPrevias.find((item: any) =>
      item.conversation_id === conversacion.conversacion_id
      && item.account_id === conversacion.cuenta_id
      && item.canal === canal
      && item.empresa_id === scope.empresa_id
      && item.sede_id === scope.sede_id
      && ["BORRADOR", "ENVIADA"].includes(item.estado)
      && (!item.vence_at || Date.parse(item.vence_at) > Date.now())
    );
    if (ofertaPrevia) {
      let opcionesPrevias: any[] = [];
      try { opcionesPrevias = JSON.parse(String(ofertaPrevia.opciones_json || "[]")); } catch { opcionesPrevias = []; }
      return Response.json({
        success: true,
        duplicate: true,
        estado: ofertaPrevia.estado,
        oferta_id: ofertaPrevia.id,
        opciones: opcionesPrevias,
        duracion_minutos: ofertaPrevia.duracion_minutos,
        vence_at: ofertaPrevia.vence_at,
      });
    }

    const ahora = new Date().toISOString();
    const vence = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const oferta = await base44.asServiceRole.entities.ZernioOfertaHorarios.create({
      tenant_id: tenantId,
      empresa_id: scope.empresa_id,
      sede_id: scope.sede_id,
      profile_id: conversacion.profile_id,
      account_id: conversacion.cuenta_id,
      conversation_id: conversacion.conversacion_id,
      canal,
      estado: "BORRADOR",
      fecha_inicio_busqueda: fechaInicio,
      fecha_fin_busqueda: fechaFin,
      franja,
      duracion_minutos: resolucion.duracion_minutos,
      zona_horaria: zona,
      opciones_json: JSON.stringify(opciones),
      opciones_payload_json: JSON.stringify(opciones.map((o: any) => ({ id: o.opcion_id, title: `${o.fecha} ${o.hora}` }))),
      idempotency_key: idempotencyKey,
      creada_por_user_id: user?.id || "workflow:automatizacionBandeja",
      vence_at: vence,
      ultima_verificacion_at: ahora,
      disponibilidad_vigente: true,
      historial_json: JSON.stringify([{ evento: "BORRADOR_CREADO", at: ahora, actor_id: user?.id || "workflow:automatizacionBandeja" }]),
    });

    return Response.json({
      success: true, estado: "BORRADOR", oferta_id: oferta.id,
      opciones, rango: { fecha_inicio: fechaInicio, fecha_fin: fechaFin, dias, franja },
      duracion_minutos: resolucion.duracion_minutos, vence_at: vence,
    });
  } catch (error: any) {
    console.error("[gestionarOfertasHorarios]", error);
    return fail(500, "No fue posible generar la oferta de horarios.", "OFFER_GENERATION_FAILED");
  }
}