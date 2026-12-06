export const ZERNIO_BASE = "https://zernio.com/api";

export const json = (data, status = 200) => Response.json(data, { status });

export function fechaHoraRegional(zona) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona || "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).replace("T", " ").slice(0, 16);
}

export function getRows(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

export async function zernioRequest(path, apiKey, options = {}) {
  const response = await fetch(`${ZERNIO_BASE}${path}`, {
    ...options,
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const raw = await response.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { message: raw };
  }
  if (!response.ok) {
    const error = new Error(data?.error || data?.message || `Zernio respondió HTTP ${response.status}`);
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

export function normalizarAtribucionMeta(fila) {
  const metadata = fila?.metadata && typeof fila.metadata === "object" ? fila.metadata : {};
  const attribution = fila?.adAttribution && typeof fila.adAttribution === "object" ? fila.adAttribution : {};

  const safeUrl = (value) => {
    const url = String(value || "");
    return /^https:\/\//i.test(url) ? url.slice(0, 2000) : "";
  };
  const safeText = (value, max = 500) => String(value ?? "").trim().slice(0, max);

  const result = {
    meta_ad_id: safeText(metadata.meta_ad_id || attribution.adId, 200),
    meta_ad_title: safeText(metadata.meta_ad_title || attribution.name, 500),
    meta_ad_source: safeText(metadata.meta_ad_source, 100),
    meta_ad_type: safeText(metadata.meta_ad_type, 100),
    meta_ad_post_id: safeText(metadata.meta_ad_post_id || attribution.platformPostId, 200),
    meta_ad_video_url: safeUrl(metadata.meta_ad_video_url),
    meta_ad_captured_at: safeText(metadata.meta_ad_captured_at, 100),
    meta_ad_campaign_id: safeText(attribution.campaignId, 200),
    meta_ad_campaign_name: safeText(attribution.campaignName, 500),
    meta_ad_adset_id: safeText(attribution.adSetId, 200),
    meta_ad_adset_name: safeText(attribution.adSetName, 500),
    meta_ad_account_id: safeText(attribution.adAccountId, 200),
    meta_ad_account_name: safeText(attribution.adAccountName, 500),
    meta_ad_synced: typeof attribution.synced === "boolean" ? attribution.synced : undefined,
    meta_ad_is_external: typeof attribution.isExternal === "boolean" ? attribution.isExternal : undefined,
  };

  const tieneDatos = Boolean(
    result.meta_ad_id || result.meta_ad_title || result.meta_ad_post_id ||
    result.meta_ad_source || result.meta_ad_type || result.meta_ad_video_url || result.meta_ad_captured_at
  );
  if (!tieneDatos) return null;

  result.meta_ad_attribution_json = JSON.stringify({
    metadata: {
      meta_ad_id: result.meta_ad_id,
      meta_ad_title: result.meta_ad_title,
      meta_ad_source: result.meta_ad_source,
      meta_ad_type: result.meta_ad_type,
      meta_ad_post_id: result.meta_ad_post_id,
      meta_ad_video_url: result.meta_ad_video_url,
      meta_ad_captured_at: result.meta_ad_captured_at,
    },
    adAttribution: {
      adId: result.meta_ad_id,
      name: result.meta_ad_title,
      campaignId: result.meta_ad_campaign_id,
      campaignName: result.meta_ad_campaign_name,
      adSetId: result.meta_ad_adset_id,
      adSetName: result.meta_ad_adset_name,
      adAccountId: result.meta_ad_account_id,
      adAccountName: result.meta_ad_account_name,
      platformPostId: result.meta_ad_post_id,
      synced: result.meta_ad_synced ?? null,
      isExternal: result.meta_ad_is_external ?? null,
    },
  });
  return result;
}

export function normalizarConversacion(fila) {
  const conteoNoLeidos = fila?.unreadCount ?? fila?.unread_count ?? fila?.unreadMessagesCount;
  const canalNormalizado = ["messenger", "facebook_messenger", "fb_messenger"].includes(String(fila?.platform || "").toLowerCase())
    ? "facebook"
    : String(fila?.platform || "").toLowerCase();
  const rawParticipantId = String(fila?.participantId || fila?.participant_id || "").trim();
  const phoneDirecto = String(
    fila?.participantPhone || fila?.participant_phone ||
    fila?.phone || fila?.phoneNumber || fila?.phone_number ||
    fila?.whatsappNumber || fila?.whatsapp_number ||
    fila?.contact?.phone || fila?.contact?.phone_number ||
    (canalNormalizado === "whatsapp" && /^\+?\d{7,16}$/.test(rawParticipantId) ? rawParticipantId : "") || ""
  ).trim();
  const emailDirecto = String(
    fila?.participantEmail || fila?.participant_email ||
    fila?.email || fila?.contact?.email || ""
  ).trim().toLowerCase();

  return {
    id: String(fila?.id || fila?._id || fila?.conversationId || ""),
    canal: canalNormalizado,
    cuenta_id: String(fila?.accountId || ""),
    cuenta_nombre: fila?.accountUsername || "",
    contacto_nombre: String(fila?.participantName || fila?.whatsappUsername || fila?.participantId || "Contacto"),
    // Zernio puede exponer el avatar con distintos nombres según el objeto de Inbox.
    // Se aceptan únicamente URLs HTTPS; nunca se interpreta texto arbitrario como imagen.
    contacto_avatar: (() => {
      const candidatos = [
        fila?.participantPicture, fila?.participantPictureUrl,
        fila?.participant_picture, fila?.participant_picture_url,
        fila?.avatarUrl, fila?.avatar, fila?.profilePictureUrl, fila?.profile_picture_url,
        fila?.contact?.participantPicture, fila?.contact?.avatarUrl, fila?.contact?.profilePictureUrl,
      ];
      const valor = candidatos.find((item) => typeof item === "string" && /^https:\/\//i.test(item.trim()));
      return valor ? valor.trim().slice(0, 2000) : "";
    })(),
    contacto_telefono: phoneDirecto,
    contacto_email: emailDirecto,
    ultimo_mensaje: String(fila?.lastMessage || ""),
    // Se conserva el timestamp original de Zernio; el formato regional es de presentación.
    ultima_actividad: fila?.updatedTime || fila?.lastMessageAt || "",
    es_grupo: Boolean(fila?.isGroup),
    // null = el proveedor no informó el estado de lectura (no se asume leído).
    no_leidos: conteoNoLeidos == null ? null : Number(conteoNoLeidos) || 0,
    atribucion_meta: normalizarAtribucionMeta(fila),
  };
}

export function normalizarMensaje(mensaje) {
  // El id REST se conserva como clave de consulta, pero no se tipa sin contrato explícito.
  // Solo campos nombrados específicamente pueden poblar los IDs internos/de plataforma.
  const id = String(mensaje?.id || mensaje?._id || "");
  const zernioMessageId = String(mensaje?.zernioMessageId || mensaje?.zernio_message_id || "");
  const platformMessageId = String(mensaje?.platformMessageId || mensaje?.platform_message_id || "");
  return {
    id,
    zernioMessageId,
    platformMessageId,
    texto: String(mensaje?.message || mensaje?.text || ""),
    propio: mensaje?.direction === "outgoing",
    autor: mensaje?.senderName || "",
    fecha: mensaje?.createdAt || mensaje?.sentAt || "",
    interaccion: {
      interactiveType: mensaje?.metadata?.interactiveType || mensaje?.metadata?.interactive?.type || "",
      interactiveId: mensaje?.metadata?.interactiveId || mensaje?.metadata?.interactive?.id || "",
      quickReplyPayload: mensaje?.metadata?.quickReplyPayload || "",
      postbackPayload: mensaje?.metadata?.postbackPayload || "",
      flowResponseData: mensaje?.metadata?.flowResponseData || mensaje?.metadata?.flowResponseJson || null,
      contacts: mensaje?.metadata?.contacts || null,
      location: mensaje?.metadata?.location || null,
      order: mensaje?.metadata?.order || null,
    },
    adjuntos: (Array.isArray(mensaje?.attachments) ? mensaje.attachments : [])
      .map((a) => ({
        url: a?.url || a?.previewUrl || "",
        refreshUrl: a?.refreshUrl || "",
        tipo: a?.type || "file",
        mimeType: a?.mimeType || "",
        nombre: a?.name || a?.filename || "",
        mediaId: a?.mediaId || "",
        caption: a?.caption || "",
        size: Number(a?.size || a?.fileSize || 0) || 0,
      }))
      .filter((a) => /^https:\/\//i.test(a.url) || /^https:\/\//i.test(a.refreshUrl) || a.mediaId),
  };
}

export async function permisosDeUsuario(base44, user) {
  const ids = Array.isArray(user.assigned_roles) ? user.assigned_roles.filter(Boolean) : [];
  if (!ids.length) return [];
  const roles = await base44.asServiceRole.entities.Role.filter({ id: { $in: ids } }, null, 50);
  return [...new Set((roles || []).flatMap((rol) => rol?.permissions || []))];
}