import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
import {
  json,
  zernioRequest,
  getRows,
  normalizarConversacion,
  normalizarMensaje,
  permisosDeUsuario,
  fechaHoraRegional,
} from "../../shared/zernioApi.ts";

const ALLOWED_ROLES = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];
const PERMISO_MENSAJERIA = "marketing:mensajeria";
const ESTADOS_SEGUIMIENTO = ["Pendiente", "Resuelta"];
const PLATAFORMAS_CONEXION = [
  "instagram", "facebook", "tiktok", "youtube", "linkedin",
  "twitter", "threads", "pinterest", "googlebusiness", "telegram", "whatsapp",
];

function normalizarCuenta(fila) {
  return {
    id: String(fila?._id || fila?.id || fila?.accountId || ""),
    platform: String(fila?.platform || "").toLowerCase(),
    nombre: fila?.name || fila?.username || fila?.displayName || fila?.handle || "",
    avatar: fila?.avatarUrl || fila?.avatar || fila?.profilePictureUrl || "",
    estado: fila?.status || fila?.estado || "activo",
    profile_id: String(fila?.profileId || fila?.profile_id || ""),
  };
}

async function cargarEquipo(base44, tenantId) {
  const miembros = await base44.asServiceRole.entities.UsuarioTenant.filter(
    { tenant_id: tenantId, activo: true },
    "nombre",
    500,
  );
  const mapa = new Map();
  for (const miembro of miembros || []) {
    const id = String(miembro.user_id || miembro.id);
    if (mapa.has(id)) continue;
    mapa.set(id, {
      user_id: id,
      nombre: miembro.nombre || miembro.email || "Miembro del equipo",
      email: miembro.email || "",
      rol: miembro.rol || "operador",
    });
  }
  return [...mapa.values()];
}

async function cargarContexto(base44) {
  const configs = await base44.asServiceRole.entities.ConfiguracionRegional.list("created_date", 1);
  return configs?.[0] || {};
}

async function sincronizarAnuncioDesdeInbox(base44, { tenantId, membership, conversacion, actor, zonaHoraria }) {
  const atribucion = conversacion?.atribucion_meta;
  const adId = String(atribucion?.meta_ad_id || "").trim();
  if (!adId) return null;

  const entidad = base44.asServiceRole.entities.AnuncioMarketing;
  const encontrados = await entidad.filter({ tenant_id: tenantId, anuncio_id_externo: adId }, null, 1);
  const fecha = fechaHoraRegional(zonaHoraria);
  const datos = {
    plataforma: ["instagram", "facebook"].includes(conversacion.canal) ? conversacion.canal : "instagram",
    origen_registro: encontrados?.[0]?.origen_registro || "INBOX",
    anuncio_id_externo: adId,
    nombre: atribucion.meta_ad_title || encontrados?.[0]?.nombre || "Anuncio sin nombre",
    publicacion_id: atribucion.meta_ad_post_id || encontrados?.[0]?.publicacion_id || "",
    contenido_url: atribucion.meta_ad_video_url || encontrados?.[0]?.contenido_url || "",
    campana_id: atribucion.meta_ad_campaign_id || encontrados?.[0]?.campana_id || "",
    campana_nombre: atribucion.meta_ad_campaign_name || encontrados?.[0]?.campana_nombre || "",
    conjunto_id: atribucion.meta_ad_adset_id || encontrados?.[0]?.conjunto_id || "",
    conjunto_nombre: atribucion.meta_ad_adset_name || encontrados?.[0]?.conjunto_nombre || "",
    cuenta_publicitaria_id: atribucion.meta_ad_account_id || encontrados?.[0]?.cuenta_publicitaria_id || "",
    cuenta_publicitaria_nombre: atribucion.meta_ad_account_name || encontrados?.[0]?.cuenta_publicitaria_nombre || "",
    modificado_por: actor,
    fecha_modificacion: fecha,
  };
  if (encontrados?.[0]) return entidad.update(encontrados[0].id, datos);
  return entidad.create({
    ...datos,
    estado_asociacion: "PENDIENTE",
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

async function asegurarRegistroLead(base44, { tenantId, membership, workspace, conversacionId, apiKey, actor, zonaHoraria }) {
  const inbox = await zernioRequest(
    `/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=100`,
    apiKey,
  );
  const raw = getRows(inbox, "conversations").find(
    (item) => String(item?._id || item?.id || item?.conversationId || "") === conversacionId,
  );
  if (!raw) return { error: "La conversación no pertenece al perfil de Zernio de este tenant." };
  const conversacion = normalizarConversacion(raw);
  await sincronizarResumenConversacion(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria });
  await guardarAtribucionMeta(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria });
  const entidad = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await entidad.filter({ tenant_id: tenantId, conversacion_id: conversacionId }, null, 1);
  if (existentes?.[0]) return { conversacion, seguimiento: existentes[0] };
  const fecha = fechaHoraRegional(zonaHoraria);
  const seguimiento = await entidad.create({
    conversacion_id: conversacionId,
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    contacto_nombre: conversacion.contacto_nombre,
    contacto_avatar: conversacion.contacto_avatar,
    ultimo_mensaje: conversacion.ultimo_mensaje,
    ultima_actividad: conversacion.ultima_actividad,
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    origen_lead_tipo: "NO_IDENTIFICADO",
    origen_lead_subtipo: "NO_IDENTIFICADO",
    origen_lead_confirmado: false,
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
    modificado_por: actor,
    fecha_modificacion: fecha,
  });
  return { conversacion, seguimiento };
}

async function sincronizarResumenConversacion(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria }) {
  if (!conversacion?.id) return null;

  const entidad = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await entidad.filter(
    { tenant_id: tenantId, conversacion_id: conversacion.id },
    null,
    1,
  );
  const existente = existentes?.[0] || null;
  const fecha = fechaHoraRegional(zonaHoraria);
  const datos = {
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    modificado_por: actor,
    fecha_modificacion: fecha,
  };

  if (conversacion.contacto_nombre) datos.contacto_nombre = conversacion.contacto_nombre;
  if (conversacion.contacto_avatar) datos.contacto_avatar = conversacion.contacto_avatar;
  if (conversacion.ultimo_mensaje) datos.ultimo_mensaje = conversacion.ultimo_mensaje;
  if (conversacion.ultima_actividad) datos.ultima_actividad = conversacion.ultima_actividad;

  if (existente) {
    const cambios = Object.fromEntries(
      Object.entries(datos).filter(([campo, valor]) => existente[campo] !== valor),
    );
    if (!Object.keys(cambios).length) return existente;
    return entidad.update(existente.id, cambios);
  }

  return entidad.create({
    ...datos,
    conversacion_id: conversacion.id,
    contacto_nombre: conversacion.contacto_nombre || "Contacto",
    contacto_avatar: conversacion.contacto_avatar || "",
    ultimo_mensaje: conversacion.ultimo_mensaje || "",
    ultima_actividad: conversacion.ultima_actividad || "",
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    origen_lead_tipo: "NO_IDENTIFICADO",
    origen_lead_subtipo: "NO_IDENTIFICADO",
    origen_lead_confirmado: false,
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

async function guardarAtribucionMeta(base44, { tenantId, membership, workspace, conversacion, actor, zonaHoraria }) {
  const atribucion = conversacion?.atribucion_meta;
  if (!atribucion || !(atribucion.meta_ad_id || atribucion.meta_ad_title || atribucion.meta_ad_post_id)) {
    return null;
  }

  const servicio = base44.asServiceRole.entities.ZernioConversacion;
  const existentes = await servicio.filter(
    { tenant_id: tenantId, conversacion_id: conversacion.id },
    null,
    1,
  );
  const existente = existentes?.[0] || null;
  const camposTexto = [
    "meta_ad_id", "meta_ad_title", "meta_ad_source", "meta_ad_type", "meta_ad_post_id",
    "meta_ad_video_url", "meta_ad_captured_at", "meta_ad_campaign_id", "meta_ad_campaign_name",
    "meta_ad_adset_id", "meta_ad_adset_name", "meta_ad_account_id", "meta_ad_account_name",
  ];
  const datosAtribucion = {};
  for (const campo of camposTexto) {
    datosAtribucion[campo] = atribucion[campo] || existente?.[campo] || "";
  }
  const synced = atribucion.meta_ad_synced ?? existente?.meta_ad_synced;
  const isExternal = atribucion.meta_ad_is_external ?? existente?.meta_ad_is_external;
  if (typeof synced === "boolean") datosAtribucion.meta_ad_synced = synced;
  if (typeof isExternal === "boolean") datosAtribucion.meta_ad_is_external = isExternal;
  datosAtribucion.meta_ad_attribution_json = atribucion.meta_ad_attribution_json || existente?.meta_ad_attribution_json || "";

  const fecha = fechaHoraRegional(zonaHoraria);
  const auditoria = {
    ...datosAtribucion,
    profile_id: workspace.profile_id,
    canal: conversacion.canal,
    cuenta_id: conversacion.cuenta_id,
    modificado_por: actor,
    fecha_modificacion: fecha,
  };

  if (existente) {
    return servicio.update(existente.id, auditoria);
  }

  return servicio.create({
    ...auditoria,
    conversacion_id: conversacion.id,
    contacto_nombre: conversacion.contacto_nombre,
    contacto_avatar: conversacion.contacto_avatar,
    ultimo_mensaje: conversacion.ultimo_mensaje,
    ultima_actividad: conversacion.ultima_actividad,
    estado_seguimiento: "Pendiente",
    asignado_user_id: "",
    asignado_nombre: "",
    tenant_id: tenantId,
    empresa_id: membership.empresa_id || "",
    sede_id: membership.sede_id || "",
    creado_por: actor,
    fecha_creacion: fecha,
  });
}

export default async function (req) {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return json({ error: "Autenticación requerida" }, 401);

    let memberships = await base44.asServiceRole.entities.UsuarioTenant.filter({
      user_id: user.id,
    }, undefined, 100);
    if ((!memberships || memberships.length === 0) && user.email) {
      memberships = await base44.asServiceRole.entities.UsuarioTenant.filter({ email: user.email }, undefined, 100);
    }
    const activeMemberships = (memberships || []).filter((item) => item.activo !== false);
    if (activeMemberships.length !== 1) {
      return json({
        error: activeMemberships.length > 1
          ? "El usuario tiene más de una membresía activa. El acceso se bloqueó por seguridad."
          : "El usuario no tiene una membresía activa con tenant asignado.",
      }, activeMemberships.length > 1 ? 409 : 403);
    }
    const membership = activeMemberships[0];
    if (!membership.tenant_id) {
      return json({ error: "La membresía no tiene un tenant asignado." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Los privilegios del módulo proceden exclusivamente de UsuarioTenant.
    // El rol nativo admin no debe elevar a un usuario que ya pertenece a un tenant.
    const esAdmin = ALLOWED_ROLES.includes(membership.rol);
    const puedeMensajeria = esAdmin || (await permisosDeUsuario(base44, user)).includes(PERMISO_MENSAJERIA);
    const accionEquipo = action.startsWith("inbox.") || action === "accounts.list" || action.startsWith("lead.") || action === "ads.catalog.list";
    if (!esAdmin && !(accionEquipo && puedeMensajeria)) {
      return json({ error: "No tienes permisos de administración para gestionar Marketing." }, 403);
    }

    const apiKey = secrets.get("ZERNIO_API_KEY");
    if (!apiKey) {
      return json({
        configured: false,
        error: "Falta configurar el secreto ZERNIO_API_KEY.",
        setupRequired: true,
      }, 424);
    }

    const configRegional = await cargarContexto(base44);
    const zonaHoraria = configRegional?.zona_horaria || "America/Bogota";
    const tenantId = membership.tenant_id;
    const service = base44.asServiceRole.entities.ZernioWorkspace;
    const workspaces = await service.filter({ tenant_id: tenantId });
    let workspace = workspaces?.[0] || null;

    const datosCuentas = async () => {
      const data = await zernioRequest(
        `/v1/accounts?profileId=${encodeURIComponent(workspace.profile_id)}`,
        apiKey,
      );
      return getRows(data, "accounts").map(normalizarCuenta).filter((a) => a.id);
    };

    if (action === "initialize") {
      if (!workspace) {
        const profileName = String(body.profileName || `SmartClinik - ${tenantId}`).slice(0, 100);
        const created = await zernioRequest("/v1/profiles", apiKey, {
          method: "POST",
          body: JSON.stringify({ name: profileName }),
        });
        const profile = created.profile || created.data?.profile || created;
        const profileId = profile._id || profile.id || profile.profileId;
        if (!profileId) return json({ error: "Zernio no devolvió un identificador de perfil reconocible." }, 502);
        const fecha = fechaHoraRegional(zonaHoraria);
        workspace = await service.create({
          tenant_id: tenantId,
          empresa_id: membership.empresa_id || "",
          sede_id: membership.sede_id || "",
          profile_id: profileId,
          profile_name: profile.name || profileName,
          estado: "activo",
          fecha_conexion: new Date().toISOString(),
          plataformas_conectadas: [],
          creado_por: user.email || user.id,
          fecha_creacion: fecha,
          modificado_por: user.email || user.id,
          fecha_modificacion: fecha,
        });
      }
      const [cuentas, conversaciones] = await Promise.all([
        datosCuentas(),
        zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey)
          .catch(() => ({ conversations: [] })),
      ]);
      const conectadas = [...new Set(cuentas.map((a) => a.platform).filter(Boolean))];
      await service.update(workspace.id, {
        plataformas_conectadas: conectadas,
        ultima_sincronizacion: new Date().toISOString(),
        modificado_por: user.email || user.id,
        fecha_modificacion: fechaHoraRegional(zonaHoraria),
      });
      return json({
        configured: true,
        workspace: { ...workspace, plataformas_conectadas: conectadas },
        accounts: cuentas,
        conversations: conversaciones,
        zona_horaria: zonaHoraria,
      });
    }

    if (!workspace) {
      return json({ error: "El perfil de Zernio todavía no está inicializado. Ejecuta initialize." }, 409);
    }

    if (action === "inbox.audit_attribution") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const pendientes = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId,
        profile_id: workspace.profile_id,
        canal: "instagram",
        origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const idsSolicitados = Array.isArray(body.conversationIds)
        ? new Set(body.conversationIds.map((id) => String(id || "").trim()).filter(Boolean))
        : null;
      const elegiblesBase = (pendientes || []).filter((r) =>
        r.conversacion_id && r.profile_id === workspace.profile_id && r.canal === "instagram"
      );
      const elegibles = idsSolicitados
        ? elegiblesBase.filter((r) => idsSolicitados.has(String(r.conversacion_id)))
        : elegiblesBase;
      const results = [];
      const errors = [];
      for (let i = 0; i < elegibles.length; i++) {
        const r = elegibles[i];
        try {
          const accountId = String(r.cuenta_id || "").trim();
          if (!accountId) {
            errors.push({ conversation_id: r.conversacion_id, error_code: "MISSING_ACCOUNT_ID" });
            continue;
          }
          const detailPath = `/v1/inbox/conversations/${encodeURIComponent(r.conversacion_id)}?accountId=${encodeURIComponent(accountId)}`;
          let detail;
          for (let intento = 0; intento < 2; intento++) {
            try {
              detail = await zernioRequest(detailPath, apiKey);
              break;
            } catch (error) {
              if (Number(error?.status) !== 429 || intento === 1) throw error;
              const mensajeEspera = String(error?.message || "");
              const esperaIndicada = Number(
                error?.details?.details?.retryAfterSeconds ||
                mensajeEspera.match(/retry after\s+(\d+)/i)?.[1] ||
                5
              );
              const esperaSegundos = Math.min(Math.max(esperaIndicada, 1), 120);
              await new Promise((resolve) => setTimeout(resolve, esperaSegundos * 1000));
            }
          }
          const conversation = detail?.conversation || detail?.data?.conversation || detail?.data || detail;
          const metadata = conversation?.metadata && typeof conversation.metadata === "object" ? conversation.metadata : {};
          const attribution = conversation?.adAttribution && typeof conversation.adAttribution === "object" ? conversation.adAttribution : {};
          const referral = conversation?.referral || metadata.referral || detail?.referral || {};
          const adId = String(metadata.meta_ad_id || attribution.adId || referral.ad_id || referral.ads_context_data?.ad_id || "").trim();
          const ref = String(metadata.meta_ad_ref || referral.ref || metadata.ref || "").trim();
          const source = String(metadata.meta_ad_source || referral.source || "").trim().slice(0, 100);
          results.push({
            conversation_id: r.conversacion_id,
            has_ad_id: Boolean(adId),
            has_meta_ad_ref: Boolean(ref),
            has_referral: Boolean(referral && Object.keys(referral).length),
            source,
            classification: adId ? "PAGADO_CANDIDATO" : ref ? "REFERENCIA_ENLACE_CANDIDATA" : "SIN_ATRIBUCION_EN_DETALLE",
          });
        } catch (error) {
          const mensaje = String(error?.message || "Error de consulta")
            .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
            .slice(0, 180);
          errors.push({
            conversation_id: r.conversacion_id,
            http_status: Number(error?.status || 0) || null,
            error_message: mensaje,
          });
        }
        if (i < elegibles.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 1100));
        }
      }

      return json({
        read_only: true,
        summary: {
          tenant_id: tenantId,
          profile_id: workspace.profile_id,
          eligible: elegibles.length,
          consulted: results.length,
          errors: errors.length,
          paid_candidates: results.filter((r) => r.classification === "PAGADO_CANDIDATO").length,
          link_candidates: results.filter((r) => r.classification === "REFERENCIA_ENLACE_CANDIDATA").length,
          no_attribution_in_detail: results.filter((r) => r.classification === "SIN_ATRIBUCION_EN_DETALLE").length,
        },
        results,
        errors,
      });
    }

    if (action === "inbox.audit_message_attribution_next_page") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const pages = Array.isArray(body.pages) ? body.pages.slice(0, 5) : [];
      if (!pages.length) return json({ error: "Envía páginas con conversationId y cursor." }, 400);
      const elegibles = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId, profile_id: workspace.profile_id, canal: "instagram", origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const porId = new Map((elegibles || []).map((r) => [String(r.conversacion_id), r]));
      const results = [];
      const errors = [];
      for (let i = 0; i < pages.length; i++) {
        const conversationId = String(pages[i]?.conversationId || "").trim();
        const cursor = String(pages[i]?.cursor || "").trim();
        const row = porId.get(conversationId);
        if (!row || !cursor) {
          errors.push({ conversation_id: conversationId, error_code: !row ? "NOT_ELIGIBLE_FOR_TENANT" : "MISSING_CURSOR" });
          continue;
        }
        try {
          const accountId = String(row.cuenta_id || "").trim();
          if (!accountId) throw Object.assign(new Error("La conversación no tiene cuenta vinculada."), { code: "MISSING_ACCOUNT_ID" });
          const params = new URLSearchParams({ accountId, limit: "100", sortOrder: "asc", cursor });
          const data = await zernioRequest(
            `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`, apiKey,
          );
          const messages = getRows(data, "messages");
          const referrals = [];
          const attachments = [];
          let inbound = 0;
          let outbound = 0;
          for (const msg of messages) {
            const direction = String(msg?.direction || "").toLowerCase();
            if (direction === "incoming") inbound++;
            if (direction === "outgoing") outbound++;
            const metadata = msg?.metadata && typeof msg.metadata === "object" ? msg.metadata : {};
            const referral = msg?.referral || metadata.referral || {};
            const adId = String(referral.ad_id || referral.ads_context_data?.ad_id || metadata.meta_ad_id || "").trim();
            const ref = String(referral.ref || metadata.meta_ad_ref || "").trim();
            const source = String(referral.source || metadata.meta_ad_source || "").trim().slice(0, 100);
            const type = String(referral.type || metadata.meta_ad_type || "").trim().slice(0, 100);
            const attachmentTypes = (Array.isArray(msg?.attachments) ? msg.attachments : [])
              .map((a) => String(a?.type || a?.mimeType || a?.mediaType || "unknown").toLowerCase().slice(0, 40));
            if (adId || ref || source || type || Object.keys(referral || {}).length) {
              referrals.push({ message_id: String(msg?.id || msg?._id || "").slice(0, 120), direction,
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                ad_id: adId.slice(0, 100), ref: ref.slice(0, 200), source, type,
                referral_keys: Object.keys(referral || {}).slice(0, 30), attachment_types: attachmentTypes.slice(0, 10) });
            }
            if (direction === "incoming" && attachmentTypes.some((t) => /share|ig_post|post/.test(t))) {
              attachments.push({ message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_text: Boolean(String(msg?.message || msg?.text || "").trim()),
                attachment_types: attachmentTypes.slice(0, 10),
                metadata_keys: Object.keys(metadata).slice(0, 30),
                has_referral: Boolean(Object.keys(referral || {}).length || adId || ref || source || type) });
            }
          }
          results.push({ conversation_id: conversationId, message_count: messages.length, inbound_count: inbound,
            outbound_count: outbound, referrals, attachment_samples: attachments.slice(0, 10),
            has_more: Boolean(data?.pagination?.hasMore), next_cursor: String(data?.pagination?.nextCursor || "").slice(0, 200) });
        } catch (error) {
          errors.push({ conversation_id: conversationId, http_status: Number(error?.status || 0) || null,
            error_code: String(error?.code || ""), error_message: String(error?.message || "Error de consulta")
              .replace(/Bearer\\s+\\S+/gi, "Bearer [redacted]").slice(0, 160) });
        }
        if (i < pages.length - 1) await new Promise((resolve) => setTimeout(resolve, 1100));
      }
      return json({ read_only: true, summary: { requested: pages.length, consulted: results.length, errors: errors.length,
        messages: results.reduce((n, r) => n + r.message_count, 0),
        inbound: results.reduce((n, r) => n + r.inbound_count, 0),
        outbound: results.reduce((n, r) => n + r.outbound_count, 0),
        referral_messages: results.reduce((n, r) => n + r.referrals.length, 0),
        attachment_samples: results.reduce((n, r) => n + r.attachment_samples.length, 0),
        conversations_with_more_messages: results.filter((r) => r.has_more).length }, results, errors });
    }

    if (action === "inbox.audit_webhooks") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const accountId = String(body.accountId || "").trim();
      if (!accountId) return json({ error: "Falta accountId de Instagram." }, 400);
      const [settingsData, logsData] = await Promise.all([
        zernioRequest("/v1/webhooks/settings", apiKey),
        zernioRequest("/v1/webhooks/logs?limit=100&skip=0&event=referral.received", apiKey),
      ]);
      const settings = getRows(settingsData, "webhooks");
      const logs = getRows(logsData, "logs");
      const relevantSettings = settings.map((item) => ({
        webhook_id: String(item?._id || item?.id || "").slice(0, 120),
        name: String(item?.name || "").slice(0, 100),
        is_active: Boolean(item?.isActive),
        subscribes_referral_received: Array.isArray(item?.events) && item.events.includes("referral.received"),
        subscribes_message_received: Array.isArray(item?.events) && item.events.includes("message.received"),
        failure_count: Number(item?.failureCount || 0),
        last_fired_at: String(item?.lastFiredAt || "").slice(0, 50),
        has_profile_scope: Array.isArray(item?.profileIds) && item.profileIds.length > 0,
        profile_scope_count: Array.isArray(item?.profileIds) ? item.profileIds.length : 0,
        has_account_scope: Array.isArray(item?.accountIds) && item.accountIds.length > 0,
        account_scope_count: Array.isArray(item?.accountIds) ? item.accountIds.length : 0,
        includes_cekc_account: Array.isArray(item?.accountIds) && item.accountIds.includes(accountId),
      }));
      const relevantLogs = logs.filter((item) => {
        const logAccountId = String(item?.accountId || item?.account?.id || item?.data?.account?.id || "");
        const platform = String(item?.platform || item?.account?.platform || item?.data?.account?.platform || "").toLowerCase();
        return logAccountId === accountId && (!platform || platform === "instagram");
      }).map((item) => ({
        event: String(item?.event || item?.eventType || "referral.received").slice(0, 80),
        status: String(item?.status || "").slice(0, 40),
        status_code: Number(item?.statusCode || item?.status_code || 0) || null,
        timestamp: String(item?.createdAt || item?.timestamp || item?.created_at || "").slice(0, 50),
        webhook_id: String(item?.webhookId || item?.webhook_id || "").slice(0, 120),
        event_id: String(item?.eventId || item?.event_id || "").slice(0, 120),
        account_id: String(item?.accountId || item?.account?.id || item?.data?.account?.id || "").slice(0, 120),
        platform: String(item?.platform || item?.account?.platform || item?.data?.account?.platform || "").slice(0, 40),
        referral: (() => {
          const payload = item?.payload || item?.body || item?.data || {};
          const referral = payload?.referral || payload?.data?.referral || {};
          return { has_ad_id: Boolean(referral.ad_id || referral.ads_context_data?.ad_id),
            has_ref: Boolean(referral.ref), source: String(referral.source || "").slice(0, 80),
            type: String(referral.type || "").slice(0, 80), keys: Object.keys(referral).slice(0, 20) };
        })(),
      }));
      return json({ read_only: true, retention_days: 30,
        summary: { settings_consulted: settings.length,
          active_webhooks: relevantSettings.filter((x) => x.is_active).length,
          referral_subscriptions: relevantSettings.filter((x) => x.subscribes_referral_received).length,
          message_subscriptions: relevantSettings.filter((x) => x.subscribes_message_received).length,
          referral_logs_returned: logs.length, instagram_account_logs: relevantLogs.length,
          logs_filtered_or_unmatched: logs.length - relevantLogs.length },
        settings: relevantSettings, logs: relevantLogs });
    }

    if (action === "inbox.audit_message_attribution") {
      if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
      const idsSolicitados = Array.isArray(body.conversationIds)
        ? [...new Set(body.conversationIds.map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 10)
        : [];
      if (!idsSolicitados.length) return json({ error: "Envía hasta 10 conversationIds por lote." }, 400);
      const elegibles = await base44.asServiceRole.entities.ZernioConversacion.filter({
        tenant_id: tenantId,
        profile_id: workspace.profile_id,
        canal: "instagram",
        origen_lead_tipo: "NO_IDENTIFICADO",
      }, null, 100);
      const porId = new Map((elegibles || []).map((r) => [String(r.conversacion_id), r]));
      const resultados = [];
      const errores = [];
      for (let i = 0; i < idsSolicitados.length; i++) {
        const conversationId = idsSolicitados[i];
        const row = porId.get(conversationId);
        if (!row) {
          errores.push({ conversation_id: conversationId, error_code: "NOT_ELIGIBLE_FOR_TENANT" });
          continue;
        }
        try {
          const accountId = String(row.cuenta_id || "").trim();
          if (!accountId) throw Object.assign(new Error("La conversación no tiene cuenta vinculada."), { code: "MISSING_ACCOUNT_ID" });
          const params = new URLSearchParams({ accountId, limit: "100", sortOrder: "asc" });
          const data = await zernioRequest(
            `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
            apiKey,
          );
          const mensajes = getRows(data, "messages");
          const referralMessages = [];
          const attachmentSamples = [];
          let inbound = 0;
          let outbound = 0;
          let attachmentOnlyShare = 0;
          for (const msg of mensajes) {
            const direction = String(msg?.direction || "").toLowerCase();
            if (direction === "incoming") inbound++;
            if (direction === "outgoing") outbound++;
            const metadata = msg?.metadata && typeof msg.metadata === "object" ? msg.metadata : {};
            const referral = msg?.referral || metadata.referral || {};
            const adId = String(referral.ad_id || referral.ads_context_data?.ad_id || metadata.meta_ad_id || "").trim();
            const ref = String(referral.ref || metadata.meta_ad_ref || "").trim();
            const source = String(referral.source || metadata.meta_ad_source || "").trim().slice(0, 100);
            const type = String(referral.type || metadata.meta_ad_type || "").trim().slice(0, 100);
            const attachments = Array.isArray(msg?.attachments) ? msg.attachments : [];
            const attachmentTypes = attachments.map((a) => String(a?.type || a?.mimeType || a?.mediaType || "unknown").toLowerCase().slice(0, 40));
            const shareAttachment = attachmentTypes.some((t) => /share|ig_post|post/.test(t));
            if (direction === "incoming" && !String(msg?.message || msg?.text || "").trim() && shareAttachment) attachmentOnlyShare++;
            if (direction === "incoming" && shareAttachment) {
              attachmentSamples.push({
                message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_text: Boolean(String(msg?.message || msg?.text || "").trim()),
                attachment_types: attachmentTypes.slice(0, 10),
                metadata_keys: Object.keys(metadata).slice(0, 30),
                has_referral: Boolean(Object.keys(referral || {}).length || adId || ref || source || type),
              });
            }
            if (adId || ref || source || type || Object.keys(referral || {}).length) {
              referralMessages.push({
                message_id: String(msg?.id || msg?._id || "").slice(0, 120),
                direction,
                created_at: String(msg?.createdAt || msg?.sentAt || "").slice(0, 50),
                has_ad_id: Boolean(adId),
                ad_id: adId.slice(0, 100),
                has_ref: Boolean(ref),
                ref: ref.slice(0, 200),
                source,
                type,
                referral_keys: Object.keys(referral || {}).slice(0, 30),
                attachment_types: attachmentTypes.slice(0, 10),
              });
            }
          }
          resultados.push({
            conversation_id: conversationId,
            message_count: mensajes.length,
            inbound_count: inbound,
            outbound_count: outbound,
            attachment_only_share_count: attachmentOnlyShare,
            referral_message_count: referralMessages.length,
            referrals: referralMessages.slice(0, 10),
            attachment_samples: attachmentSamples.slice(0, 10),
            has_more: Boolean(data?.pagination?.hasMore),
            next_cursor: String(data?.pagination?.nextCursor || "").slice(0, 200),
          });
        } catch (error) {
          errores.push({
            conversation_id: conversationId,
            http_status: Number(error?.status || 0) || null,
            error_code: String(error?.code || ""),
            error_message: String(error?.message || "Error de consulta").replace(/Bearer\\s+\\S+/gi, "Bearer [redacted]").slice(0, 160),
          });
        }
        if (i < idsSolicitados.length - 1) await new Promise((resolve) => setTimeout(resolve, 1100));
      }
      return json({
        read_only: true,
        summary: {
          requested: idsSolicitados.length,
          consulted: resultados.length,
          errors: errores.length,
          messages: resultados.reduce((n, r) => n + r.message_count, 0),
          inbound: resultados.reduce((n, r) => n + r.inbound_count, 0),
          outbound: resultados.reduce((n, r) => n + r.outbound_count, 0),
          conversations_with_referral: resultados.filter((r) => r.referral_message_count > 0).length,
          referral_messages: resultados.reduce((n, r) => n + r.referral_message_count, 0),
          attachment_only_share: resultados.reduce((n, r) => n + r.attachment_only_share_count, 0),
          conversations_with_more_messages: resultados.filter((r) => r.has_more).length,
        },
        results: resultados,
        errors: errores,
      });
    }

    if (action === "ads.catalog.list") {
      const [anuncios, relaciones, servicios] = await Promise.all([
        base44.asServiceRole.entities.AnuncioMarketing.filter({ tenant_id: tenantId }, "-fecha_modificacion", 500),
        base44.asServiceRole.entities.AnuncioMarketingServicio.filter({ tenant_id: tenantId }, null, 1000),
        base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
      ]);
      return json({
        anuncios: anuncios || [],
        relaciones: relaciones || [],
        servicios: (servicios || []).filter((s) => s.estado_comercial ? s.estado_comercial === "ACTIVO" : s.activo !== false),
      });
    }

    if (action === "ads.catalog.save") {
      const id = String(body.id || "");
      const nombre = String(body.nombre || "").trim().slice(0, 250);
      const adId = String(body.anuncio_id_externo || "").trim().slice(0, 200);
      const plataforma = String(body.plataforma || "instagram").toLowerCase();
      if (!nombre) return json({ error: "El nombre del anuncio es obligatorio." }, 400);
      if (!["instagram", "facebook"].includes(plataforma)) return json({ error: "Plataforma no válida." }, 400);
      const entidad = base44.asServiceRole.entities.AnuncioMarketing;
      let existente = null;
      if (id) {
        const rows = await entidad.filter({ id, tenant_id: tenantId }, null, 1);
        existente = rows?.[0] || null;
        if (!existente) return json({ error: "El anuncio no existe en este tenant." }, 404);
      }
      if (adId) {
        const duplicados = await entidad.filter({ tenant_id: tenantId, anuncio_id_externo: adId }, null, 5);
        if ((duplicados || []).some((x) => x.id !== id)) return json({ error: "Ya existe un anuncio con ese ID externo." }, 409);
      }
      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      const datos = {
        plataforma,
        origen_registro: existente?.origen_registro || "MANUAL",
        anuncio_id_externo: adId,
        nombre,
        campana_nombre: String(body.campana_nombre || "").slice(0, 250),
        conjunto_nombre: String(body.conjunto_nombre || "").slice(0, 250),
        publicacion_id: String(body.publicacion_id || "").slice(0, 200),
        contenido_url: /^https:\/\//i.test(String(body.contenido_url || "")) ? String(body.contenido_url).slice(0, 2000) : "",
        notas: String(body.notas || "").slice(0, 2000),
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      const anuncio = existente
        ? await entidad.update(existente.id, datos)
        : await entidad.create({
            ...datos,
            estado_asociacion: "PENDIENTE",
            tenant_id: tenantId,
            empresa_id: membership.empresa_id || "",
            sede_id: membership.sede_id || "",
            creado_por: actor,
            fecha_creacion: fecha,
          });

      const serviciosIds = [...new Set((Array.isArray(body.servicios_ids) ? body.servicios_ids : []).map(String).filter(Boolean))];
      const serviciosValidos = serviciosIds.length
        ? await base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId, id: { $in: serviciosIds } }, null, 100)
        : [];
      if (serviciosValidos.length !== serviciosIds.length) return json({ error: "Uno o más servicios seleccionados no pertenecen al tenant o no están disponibles." }, 400);

      const promociones = Array.isArray(body.promociones) ? body.promociones : [];
      const asociacionEntidad = base44.asServiceRole.entities.AnuncioMarketingServicio;
      const actuales = await asociacionEntidad.filter({ tenant_id: tenantId, anuncio_id: anuncio.id }, null, 100);
      for (const relacion of actuales || []) await asociacionEntidad.delete(relacion.id);
      const relacionesNuevas = [
        ...serviciosValidos.map((s) => ({
          anuncio_id: anuncio.id, destino_tipo: "SERVICIO", servicio_id: s.id, servicio_nombre: s.nombre,
          tenant_id: tenantId, empresa_id: membership.empresa_id || "", sede_id: membership.sede_id || "",
          confirmado_por: actor, fecha_confirmacion: fecha,
        })),
        ...promociones.map((p) => String(p || "").trim()).filter(Boolean).slice(0, 10).map((nombrePromo) => ({
          anuncio_id: anuncio.id, destino_tipo: "PROMOCION", promocion_nombre: nombrePromo.slice(0, 200),
          tenant_id: tenantId, empresa_id: membership.empresa_id || "", sede_id: membership.sede_id || "",
          confirmado_por: actor, fecha_confirmacion: fecha,
        })),
      ];
      for (const relacion of relacionesNuevas) await asociacionEntidad.create(relacion);
      const estadoAsociacion = relacionesNuevas.length ? "CONFIRMADA" : "PENDIENTE";
      const actualizado = await entidad.update(anuncio.id, { estado_asociacion: estadoAsociacion, modificado_por: actor, fecha_modificacion: fecha });
      return json({ anuncio: actualizado, relaciones: relacionesNuevas }, existente ? 200 : 201);
    }

    if (action === "lead.interes.update") {
      const conversacionId = String(body.conversationId || "");
      const servicioId = String(body.servicioId || "");
      if (!conversacionId) return json({ error: "Conversación no válida." }, 400);
      const entidad = base44.asServiceRole.entities.ZernioConversacion;
      const validacionLead = await asegurarRegistroLead(base44, {
        tenantId, membership, workspace, conversacionId, apiKey,
        actor: user.email || user.id, zonaHoraria,
      });
      if (validacionLead.error) return json({ error: validacionLead.error }, 403);
      const lead = validacionLead.seguimiento;
      let servicio = null;
      if (servicioId) {
        const servicios = await base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId, id: servicioId }, null, 1);
        servicio = servicios?.[0] || null;
        if (!servicio) return json({ error: "El servicio seleccionado no pertenece al tenant." }, 400);
      }
      const anteriorId = lead.servicio_interes_actual_id || "";
      const anteriorNombre = lead.servicio_interes_actual_nombre || "";
      const nuevoId = servicio?.id || "";
      const nuevoNombre = servicio?.nombre || "";
      if (anteriorId === nuevoId) return json({ seguimiento: lead, sin_cambios: true });
      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      const cambios = {
        servicio_interes_actual_id: nuevoId,
        servicio_interes_actual_nombre: nuevoNombre,
        servicio_interes_actualizado_por: actor,
        servicio_interes_actualizado_at: fecha,
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      const actualizado = await entidad.update(lead.id, cambios);
      await base44.asServiceRole.entities.HistorialInteresLead.create({
        conversacion_id: conversacionId,
        servicio_anterior_id: anteriorId,
        servicio_anterior_nombre: anteriorNombre,
        servicio_nuevo_id: nuevoId,
        servicio_nuevo_nombre: nuevoNombre,
        motivo_cambio: String(body.motivo || "").slice(0, 500),
        tenant_id: tenantId,
        empresa_id: membership.empresa_id || "",
        sede_id: membership.sede_id || "",
        cambiado_por: actor,
        fecha_cambio: fecha,
      });
      return json({ seguimiento: actualizado });
    }

    if (action === "lead.interes.history") {
      const conversacionId = String(body.conversationId || "");
      if (!conversacionId) return json({ error: "Conversación no válida." }, 400);
      const historial = await base44.asServiceRole.entities.HistorialInteresLead.filter(
        { tenant_id: tenantId, conversacion_id: conversacionId }, "-fecha_cambio", 100,
      );
      return json({ historial: historial || [] });
    }

    if (action === "lead.origen.update") {
      const conversacionId = String(body.conversationId || "");
      const tipo = String(body.tipo || "");
      const subtipo = String(body.subtipo || "NO_IDENTIFICADO");
      const tipos = ["PAGADO", "ORGANICO", "REFERIDO", "DIRECTO", "OTRO", "NO_IDENTIFICADO"];
      const subtipos = ["ANUNCIO", "HISTORIA", "PUBLICACION", "PERFIL", "MENSAJE_DIRECTO", "WHATSAPP", "LLAMADA", "REFERIDO", "VISITA", "OTRO", "NO_IDENTIFICADO"];
      if (!tipos.includes(tipo) || !subtipos.includes(subtipo)) return json({ error: "Clasificación de origen no válida." }, 400);
      const entidad = base44.asServiceRole.entities.ZernioConversacion;
      const validacionLead = await asegurarRegistroLead(base44, {
        tenantId, membership, workspace, conversacionId, apiKey,
        actor: user.email || user.id, zonaHoraria,
      });
      if (validacionLead.error) return json({ error: validacionLead.error }, 403);
      const lead = validacionLead.seguimiento;
      if (lead.meta_ad_id && tipo !== "PAGADO") return json({ error: "El origen publicitario recibido desde Zernio no puede sobrescribirse como orgánico. Conserva la atribución original." }, 409);
      const fecha = fechaHoraRegional(zonaHoraria);
      const actualizado = await entidad.update(lead.id, {
        origen_lead_tipo: tipo, origen_lead_subtipo: subtipo,
        origen_lead_confirmado: true,
        origen_lead_notas: String(body.notas || "").slice(0, 1000),
        modificado_por: user.email || user.id, fecha_modificacion: fecha,
      });
      return json({ seguimiento: actualizado });
    }

    if (action === "accounts.list") {
      const cuentas = await datosCuentas();
      const conectadas = [...new Set(cuentas.map((a) => a.platform).filter(Boolean))];
      await service.update(workspace.id, {
        plataformas_conectadas: conectadas,
        ultima_sincronizacion: new Date().toISOString(),
        modificado_por: user.email || user.id,
        fecha_modificacion: fechaHoraRegional(zonaHoraria),
      });
      return json({ workspace, accounts: cuentas, zona_horaria: zonaHoraria });
    }

    if (action === "connect.url") {
      const platform = String(body.platform || "").toLowerCase();
      if (!PLATAFORMAS_CONEXION.includes(platform)) return json({ error: "Plataforma no admitida." }, 400);
      const callback = String(body.redirectUrl || "");
      if (!callback.startsWith("https://")) return json({ error: "Se requiere una URL de retorno HTTPS válida." }, 400);
      const params = new URLSearchParams({ profileId: workspace.profile_id, redirect_url: callback });
      const data = await zernioRequest(`/v1/connect/${platform}?${params.toString()}`, apiKey);
      if (!data.authUrl) return json({ error: "Zernio no devolvió una URL de autorización.", details: data }, 502);
      return json(data);
    }

    if (action === "posts.list") {
      const limit = Math.min(Math.max(Number(body.limit) || 20, 1), 50);
      const params = new URLSearchParams({
        profileId: workspace.profile_id,
        limit: String(limit),
        sortBy: "createdAt:desc",
      });
      if (body.page) params.set("page", String(Math.max(Number(body.page) || 1, 1)));
      if (body.status) params.set("status", String(body.status));
      const data = await zernioRequest(`/v1/posts?${params.toString()}`, apiKey).catch(async (error) => {
        if (error.status !== 400) throw error;
        params.delete("sortBy");
        return zernioRequest(`/v1/posts?${params.toString()}`, apiKey);
      });
      return json({
        posts: getRows(data, "posts"),
        pagination: data.pagination || null,
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "posts.create") {
      const cuentas = await datosCuentas();
      const porId = new Map(cuentas.map((a) => [a.id, a.platform]));
      const solicitadas = Array.isArray(body.platforms) ? body.platforms : [];
      const plataformas = [];
      const usadas = new Set();
      for (const entrada of solicitadas) {
        const accountId = String(entrada?.accountId || "");
        const platform = porId.get(accountId);
        if (!platform || usadas.has(accountId)) continue;
        usadas.add(accountId);
        plataformas.push({ platform, accountId });
      }
      if (!plataformas.length) {
        return json({ error: "Selecciona al menos una cuenta conectada de este tenant." }, 400);
      }

      const content = String(body.content || "").trim();
      if (content.length > 20000) return json({ error: "El contenido supera el límite de 20.000 caracteres." }, 400);

      const mediaItems = (Array.isArray(body.mediaItems) ? body.mediaItems : [])
        .filter((item) => /^https:\/\//i.test(String(item?.url || "")))
        .slice(0, 10)
        .map((item) => ({ url: String(item.url), type: item.type === "video" ? "video" : "image" }));

      if (!content && !mediaItems.length) {
        return json({ error: "Escribe el contenido o adjunta una imagen." }, 400);
      }

      const payload = { content, platforms: plataformas, timezone: zonaHoraria };
      if (mediaItems.length) payload.mediaItems = mediaItems;

      if (body.isDraft) {
        payload.isDraft = true;
      } else if (body.publishNow) {
        payload.publishNow = true;
      } else {
        const cuando = String(body.scheduledFor || "").trim();
        if (!cuando) return json({ error: "Indica la fecha y hora de publicación." }, 400);
        if (Number.isNaN(new Date(cuando).getTime())) return json({ error: "La fecha de publicación no es válida." }, 400);
        payload.scheduledFor = cuando;
      }

      const headers = {};
      if (body.idempotencyKey) headers["Idempotency-Key"] = String(body.idempotencyKey).slice(0, 255);

      const data = await zernioRequest("/v1/posts", apiKey, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      return json({ post: data.post || data, zona_horaria: zonaHoraria }, 201);
    }

    if (action === "posts.delete") {
      const postId = String(body.postId || "");
      if (!/^[a-f0-9]{24}$/i.test(postId)) return json({ error: "Identificador de publicación inválido." }, 400);

      const publicacion = await zernioRequest(`/v1/posts/${postId}`, apiKey)
        .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!publicacion) return json({ error: "La publicación no existe en Zernio." }, 404);

      const post = publicacion.post || publicacion;
      const cuentas = await datosCuentas();
      const propias = new Set(cuentas.map((a) => a.id));
      const destinos = Array.isArray(post.platforms) ? post.platforms : [];
      if (destinos.length && !destinos.every((d) => propias.has(String(d.accountId || d.account?._id)))) {
        return json({ error: "La publicación no pertenece al perfil de este tenant." }, 403);
      }

      await zernioRequest(`/v1/posts/${postId}`, apiKey, { method: "DELETE" });
      return json({ success: true });
    }

    if (action === "inbox.list") {
      const params = new URLSearchParams({
        profileId: workspace.profile_id,
        limit: "100",
        sortOrder: "desc",
        status: "active",
      });
      const canal = String(body.canal || "").toLowerCase();
      if (canal) params.set("platform", canal);
      const cursor = String(body.cursor || "");
      if (cursor) params.set("cursor", cursor);

      const data = await zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey).catch((error) => {
        if (error.status !== 400 || !canal) throw error;
        params.delete("platform");
        return zernioRequest(`/v1/inbox/conversations?${params.toString()}`, apiKey);
      });

      const pagina = getRows(data, "conversations").map(normalizarConversacion).filter((c) => c.id);
      const actorAtribucion = user.email || user.id;
      const entidadSeguimiento = base44.asServiceRole.entities.ZernioConversacion;
      const entidadAnuncios = base44.asServiceRole.entities.AnuncioMarketing;

      // Una lectura por tenant y entidad: evita N búsquedas entity_list por conversación.
      const [seguimientosIniciales, anunciosIniciales, relacionesAnuncio, equipo, servicios] = await Promise.all([
        entidadSeguimiento.filter({ tenant_id: tenantId }, "-created_date", 500),
        entidadAnuncios.filter({ tenant_id: tenantId }, null, 500),
        base44.asServiceRole.entities.AnuncioMarketingServicio.filter({ tenant_id: tenantId }, null, 1000),
        cargarEquipo(base44, tenantId),
        base44.asServiceRole.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
      ]);

      const mapa = new Map((seguimientosIniciales || []).map((registro) => [registro.conversacion_id, registro]));
      const anunciosPorId = new Map((anunciosIniciales || []).map((a) => [a.anuncio_id_externo, a]));
      const fechaSync = fechaHoraRegional(zonaHoraria);
      let atribucionesPersistidas = 0;
      let erroresAtribucion = 0;

      // Crear seguimientos faltantes y completar atribuciones solo cuando aún no existen.
      for (const conversacion of pagina) {
        const atribucion = conversacion.atribucion_meta;
        const tieneAtribucion = Boolean(atribucion?.meta_ad_id || atribucion?.meta_ad_title || atribucion?.meta_ad_post_id);
        let seguimiento = mapa.get(conversacion.id);

        if (!seguimiento) {
          const datosAtribucion = {};
          if (tieneAtribucion) {
            for (const campo of [
              "meta_ad_id", "meta_ad_title", "meta_ad_source", "meta_ad_type", "meta_ad_post_id",
              "meta_ad_video_url", "meta_ad_captured_at", "meta_ad_campaign_id", "meta_ad_campaign_name",
              "meta_ad_adset_id", "meta_ad_adset_name", "meta_ad_account_id", "meta_ad_account_name",
              "meta_ad_attribution_json", "meta_ad_synced", "meta_ad_is_external",
            ]) {
              if (atribucion[campo] !== undefined && atribucion[campo] !== null) datosAtribucion[campo] = atribucion[campo];
            }
          }
          try {
            seguimiento = await entidadSeguimiento.create({
              conversacion_id: conversacion.id,
              profile_id: workspace.profile_id,
              canal: conversacion.canal,
              cuenta_id: conversacion.cuenta_id,
              contacto_nombre: conversacion.contacto_nombre || "Contacto",
              contacto_avatar: conversacion.contacto_avatar || "",
              ultimo_mensaje: conversacion.ultimo_mensaje || "",
              ultima_actividad: conversacion.ultima_actividad || "",
              estado_seguimiento: "Pendiente",
              asignado_user_id: "",
              asignado_nombre: "",
              origen_lead_tipo: tieneAtribucion ? "PAGADO" : "NO_IDENTIFICADO",
              origen_lead_subtipo: tieneAtribucion ? "ANUNCIO" : "NO_IDENTIFICADO",
              origen_lead_confirmado: tieneAtribucion,
              ...datosAtribucion,
              tenant_id: tenantId,
              empresa_id: membership.empresa_id || "",
              sede_id: membership.sede_id || "",
              creado_por: actorAtribucion,
              fecha_creacion: fechaSync,
              modificado_por: actorAtribucion,
              fecha_modificacion: fechaSync,
            });
            mapa.set(conversacion.id, seguimiento);
            if (tieneAtribucion) atribucionesPersistidas++;
          } catch (error) {
            console.error("Zernio: no se pudo crear seguimiento de Inbox", conversacion.id, error);
            if (tieneAtribucion) erroresAtribucion++;
          }
        } else if (tieneAtribucion && !seguimiento.meta_ad_id && !seguimiento.meta_ad_title && !seguimiento.meta_ad_post_id) {
          const datosAtribucion = {};
          for (const campo of [
            "meta_ad_id", "meta_ad_title", "meta_ad_source", "meta_ad_type", "meta_ad_post_id",
            "meta_ad_video_url", "meta_ad_captured_at", "meta_ad_campaign_id", "meta_ad_campaign_name",
            "meta_ad_adset_id", "meta_ad_adset_name", "meta_ad_account_id", "meta_ad_account_name",
            "meta_ad_attribution_json", "meta_ad_synced", "meta_ad_is_external",
          ]) {
            if (atribucion[campo] !== undefined && atribucion[campo] !== null) datosAtribucion[campo] = atribucion[campo];
          }
          try {
            seguimiento = await entidadSeguimiento.update(seguimiento.id, {
              ...datosAtribucion,
              profile_id: workspace.profile_id,
              canal: conversacion.canal,
              cuenta_id: conversacion.cuenta_id,
              modificado_por: actorAtribucion,
              fecha_modificacion: fechaSync,
            });
            mapa.set(conversacion.id, seguimiento);
            atribucionesPersistidas++;
          } catch (error) {
            console.error("Zernio: no se pudo completar atribución de Inbox", conversacion.id, error);
            erroresAtribucion++;
          }
        }

        if (tieneAtribucion) {
          const adId = String(atribucion.meta_ad_id || "").trim();
          if (adId && !anunciosPorId.has(adId)) {
            try {
              const anuncio = await entidadAnuncios.create({
                plataforma: ["instagram", "facebook"].includes(conversacion.canal) ? conversacion.canal : "instagram",
                origen_registro: "INBOX",
                anuncio_id_externo: adId,
                nombre: atribucion.meta_ad_title || "Anuncio sin nombre",
                publicacion_id: atribucion.meta_ad_post_id || "",
                contenido_url: atribucion.meta_ad_video_url || "",
                campana_id: atribucion.meta_ad_campaign_id || "",
                campana_nombre: atribucion.meta_ad_campaign_name || "",
                conjunto_id: atribucion.meta_ad_adset_id || "",
                conjunto_nombre: atribucion.meta_ad_adset_name || "",
                cuenta_publicitaria_id: atribucion.meta_ad_account_id || "",
                cuenta_publicitaria_nombre: atribucion.meta_ad_account_name || "",
                estado_asociacion: "PENDIENTE",
                tenant_id: tenantId,
                empresa_id: membership.empresa_id || "",
                sede_id: membership.sede_id || "",
                creado_por: actorAtribucion,
                fecha_creacion: fechaSync,
                modificado_por: actorAtribucion,
                fecha_modificacion: fechaSync,
              });
              anunciosPorId.set(adId, anuncio);
            } catch (error) {
              console.error("Zernio: no se pudo registrar anuncio detectado", adId, error);
            }
          }
        }
      }

      const anuncios = [...anunciosPorId.values()];
      const relacionesPorAnuncio = new Map();
      for (const relacion of relacionesAnuncio || []) {
        if (!relacionesPorAnuncio.has(relacion.anuncio_id)) relacionesPorAnuncio.set(relacion.anuncio_id, []);
        relacionesPorAnuncio.get(relacion.anuncio_id).push(relacion);
      }

      let conversaciones = await Promise.all(pagina.map(async (conversacion) => {
        const seguimiento = mapa.get(conversacion.id);
        const anuncio = conversacion.atribucion_meta?.meta_ad_id
          ? anunciosPorId.get(conversacion.atribucion_meta.meta_ad_id)
          : null;
        const relacionesConfirmadas = anuncio?.estado_asociacion === "CONFIRMADA"
          ? (relacionesPorAnuncio.get(anuncio.id) || [])
          : [];
        const servicioInicial = relacionesConfirmadas.find((r) => r.destino_tipo === "SERVICIO");
        if (seguimiento && anuncio && (!seguimiento.anuncio_marketing_id || (servicioInicial && !seguimiento.servicio_interes_inicial_id))) {
          await base44.asServiceRole.entities.ZernioConversacion.update(seguimiento.id, {
            anuncio_marketing_id: anuncio.id,
            origen_lead_tipo: "PAGADO",
            origen_lead_subtipo: "ANUNCIO",
            origen_lead_confirmado: true,
            ...(servicioInicial && !seguimiento.servicio_interes_inicial_id ? {
              servicio_interes_inicial_id: servicioInicial.servicio_id,
              servicio_interes_inicial_nombre: servicioInicial.servicio_nombre,
              ...(!seguimiento.servicio_interes_actual_id ? {
                servicio_interes_actual_id: servicioInicial.servicio_id,
                servicio_interes_actual_nombre: servicioInicial.servicio_nombre,
              } : {}),
            } : {}),
          }).catch((error) => console.error("No se pudo enlazar el anuncio al lead:", error));
        }
        const atribucionGuardada = seguimiento?.meta_ad_id || seguimiento?.meta_ad_title || seguimiento?.meta_ad_post_id
          ? {
              meta_ad_id: seguimiento.meta_ad_id || "",
              meta_ad_title: seguimiento.meta_ad_title || "",
              meta_ad_source: seguimiento.meta_ad_source || "",
              meta_ad_type: seguimiento.meta_ad_type || "",
              meta_ad_post_id: seguimiento.meta_ad_post_id || "",
              meta_ad_video_url: seguimiento.meta_ad_video_url || "",
              meta_ad_captured_at: seguimiento.meta_ad_captured_at || "",
              meta_ad_campaign_id: seguimiento.meta_ad_campaign_id || "",
              meta_ad_campaign_name: seguimiento.meta_ad_campaign_name || "",
              meta_ad_adset_id: seguimiento.meta_ad_adset_id || "",
              meta_ad_adset_name: seguimiento.meta_ad_adset_name || "",
              meta_ad_synced: seguimiento.meta_ad_synced,
              meta_ad_is_external: seguimiento.meta_ad_is_external,
            }
          : null;
        return {
          ...conversacion,
          atribucion_meta: conversacion.atribucion_meta || atribucionGuardada,
          estado_seguimiento: seguimiento?.estado_seguimiento || "Pendiente",
          asignado_user_id: seguimiento?.asignado_user_id || "",
          asignado_nombre: seguimiento?.asignado_nombre || "",
          origen_lead_tipo: seguimiento?.origen_lead_tipo || (conversacion.atribucion_meta ? "PAGADO" : "NO_IDENTIFICADO"),
          origen_lead_subtipo: seguimiento?.origen_lead_subtipo || (conversacion.atribucion_meta ? "ANUNCIO" : "NO_IDENTIFICADO"),
          origen_lead_confirmado: Boolean(seguimiento?.origen_lead_confirmado || conversacion.atribucion_meta),
          anuncio_marketing_id: seguimiento?.anuncio_marketing_id || anuncio?.id || "",
          servicio_interes_inicial_id: seguimiento?.servicio_interes_inicial_id || servicioInicial?.servicio_id || "",
          servicio_interes_inicial_nombre: seguimiento?.servicio_interes_inicial_nombre || servicioInicial?.servicio_nombre || "",
          servicio_interes_actual_id: seguimiento?.servicio_interes_actual_id || servicioInicial?.servicio_id || "",
          servicio_interes_actual_nombre: seguimiento?.servicio_interes_actual_nombre || servicioInicial?.servicio_nombre || "",
          servicios_anuncio_confirmados: relacionesConfirmadas.filter((r) => r.destino_tipo === "SERVICIO"),
          promociones_anuncio_confirmadas: relacionesConfirmadas.filter((r) => r.destino_tipo === "PROMOCION"),
        };
      }));

      const estado = String(body.estado || "");
      if (estado && estado !== "Todas") {
        conversaciones = conversaciones.filter((c) => c.estado_seguimiento === estado);
      }
      const responsable = String(body.responsable || "");
      if (responsable) {
        conversaciones = conversaciones.filter((c) =>
          responsable === "sin_asignar" ? !c.asignado_user_id : c.asignado_user_id === responsable,
        );
      }

      const canales = [...new Set([
        ...(workspace.plataformas_conectadas || []),
        ...pagina.map((c) => c.canal).filter(Boolean),
      ])];

      return json({
        conversations: conversaciones,
        equipo,
        servicios: (servicios || []).filter((s) => s.estado_comercial ? s.estado_comercial === "ACTIVO" : s.activo !== false),
        canales,
        has_more: Boolean(data?.pagination?.hasMore),
        next_cursor: data?.pagination?.nextCursor || "",
        atribucion_meta_persistida: atribucionesPersistidas,
        errores_persistencia_atribucion: erroresAtribucion,
        zona_horaria: zonaHoraria,
      });
    }

    if (action === "inbox.seguimiento") {
      const conversacionId = String(body.conversationId || "");
      if (!conversacionId) return json({ error: "Selecciona una conversación." }, 400);

      const estado = body.estado === undefined ? null : String(body.estado);
      if (estado !== null && !ESTADOS_SEGUIMIENTO.includes(estado)) {
        return json({ error: "Estado de seguimiento no válido." }, 400);
      }

      const inbox = await zernioRequest(
        `/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=100`,
        apiKey,
      );
      const conversacionRaw = getRows(inbox, "conversations").find(
        (item) => String(item?._id || item?.id || item?.conversationId || "") === conversacionId,
      );
      const conversacion = conversacionRaw ? normalizarConversacion(conversacionRaw) : null;
      if (!conversacion) {
        return json({ error: "La conversación no pertenece al perfil de marketing de este tenant." }, 403);
      }

      let asignado = null;
      if (body.asignadoUserId !== undefined) {
        const asignadoId = String(body.asignadoUserId || "");
        if (!asignadoId) {
          asignado = { user_id: "", nombre: "" };
        } else {
          const equipo = await cargarEquipo(base44, tenantId);
          const miembro = equipo.find((item) => item.user_id === asignadoId);
          if (!miembro) {
            return json({ error: "El responsable debe ser un miembro activo de este tenant." }, 400);
          }
          asignado = { user_id: miembro.user_id, nombre: miembro.nombre };
        }
      }

      const fecha = fechaHoraRegional(zonaHoraria);
      const actor = user.email || user.id;
      await guardarAtribucionMeta(base44, {
        tenantId,
        membership,
        workspace,
        conversacion,
        actor,
        zonaHoraria,
      });
      const servicio = base44.asServiceRole.entities.ZernioConversacion;
      const existentes = await servicio.filter({ tenant_id: tenantId, conversacion_id: conversacionId }, null, 1);

      const cambios: Record<string, unknown> = {
        conversacion_id: conversacionId,
        profile_id: workspace.profile_id,
        canal: conversacion.canal,
        cuenta_id: conversacion.cuenta_id,
        contacto_nombre: conversacion.contacto_nombre,
        contacto_avatar: conversacion.contacto_avatar,
        ultimo_mensaje: conversacion.ultimo_mensaje,
        ultima_actividad: conversacion.ultima_actividad,
        modificado_por: actor,
        fecha_modificacion: fecha,
      };
      if (estado !== null) cambios.estado_seguimiento = estado;
      if (asignado) {
        cambios.asignado_user_id = asignado.user_id;
        cambios.asignado_nombre = asignado.nombre;
      }

      const seguimiento = existentes?.length
        ? await servicio.update(existentes[0].id, cambios)
        : await servicio.create({
            ...cambios,
            estado_seguimiento: cambios.estado_seguimiento || "Pendiente",
            tenant_id: tenantId,
            empresa_id: membership.empresa_id || "",
            sede_id: membership.sede_id || "",
            creado_por: actor,
            fecha_creacion: fecha,
          });

      return json({ seguimiento });
    }

    if (action === "inbox.messages" || action === "inbox.send") {
      const conversationId = String(body.conversationId || "");
      if (!conversationId) return json({ error: "Selecciona una conversación." }, 400);
      const inbox = await zernioRequest(
        `/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=100`,
        apiKey,
      );
      const conversations = getRows(inbox, "conversations");
      const conversation = conversations.find(
        (item) => String(item._id || item.id || item.conversationId) === conversationId,
      );
      if (!conversation) return json({ error: "La conversación no pertenece al perfil de este tenant." }, 403);

      if (action === "inbox.messages") {
        // La lectura de mensajes no sincroniza ni escribe seguimiento/atribución.
        // La conversación ya fue validada contra el profile_id del tenant.
        const accountId = String(conversation.accountId || conversation.account_id || "");
        if (!accountId) {
          return json({ error: "No se pudo identificar la cuenta vinculada a esta conversación." }, 422);
        }
        const params = new URLSearchParams({ accountId, limit: "100", sortOrder: "asc" });
        const data = await zernioRequest(
          `/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
          apiKey,
        );
        return json({
          messages: getRows(data, "messages").map(normalizarMensaje),
          conversation,
          zona_horaria: zonaHoraria,
        });
      }

      const message = String(body.message || "").trim();
      if (!message) return json({ error: "El mensaje no puede estar vacío." }, 400);
      if (message.length > 6000) return json({ error: "El mensaje supera el límite de 6.000 caracteres." }, 400);
      const accountId = conversation.accountId || conversation.account_id;
      if (!accountId) return json({ error: "No se pudo identificar la cuenta vinculada a esta conversación." }, 422);
      const data = await zernioRequest(`/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages`, apiKey, {
        method: "POST",
        body: JSON.stringify({ accountId, message }),
      });
      return json({ data });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("zernioMarketing:", error);
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    return json({
      error: error.message || "Error de integración con Zernio.",
      details: error.details || undefined,
    }, status);
  }
}