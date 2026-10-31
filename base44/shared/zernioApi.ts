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

export function normalizarConversacion(fila) {
  return {
    id: String(fila?.id || fila?._id || fila?.conversationId || ""),
    canal: String(fila?.platform || "").toLowerCase(),
    cuenta_id: String(fila?.accountId || ""),
    cuenta_nombre: fila?.accountUsername || "",
    contacto_nombre: String(fila?.participantName || fila?.whatsappUsername || fila?.participantId || "Contacto"),
    contacto_avatar: fila?.participantPicture || "",
    ultimo_mensaje: String(fila?.lastMessage || ""),
    ultima_actividad: fila?.updatedTime || fila?.lastMessageAt || "",
    es_grupo: Boolean(fila?.isGroup),
  };
}

export function normalizarMensaje(mensaje) {
  return {
    id: String(mensaje?.id || mensaje?._id || ""),
    texto: String(mensaje?.message || mensaje?.text || ""),
    propio: mensaje?.direction === "outgoing",
    autor: mensaje?.senderName || "",
    fecha: mensaje?.createdAt || mensaje?.sentAt || "",
    adjuntos: (Array.isArray(mensaje?.attachments) ? mensaje.attachments : [])
      .map((a) => ({ url: a?.url || a?.previewUrl || "", tipo: a?.type || "file" }))
      .filter((a) => /^https:\/\//i.test(a.url)),
  };
}

export async function permisosDeUsuario(base44, user) {
  const ids = Array.isArray(user.assigned_roles) ? user.assigned_roles.filter(Boolean) : [];
  if (!ids.length) return [];
  const roles = await base44.asServiceRole.entities.Role.filter({ id: { $in: ids } }, null, 50);
  return [...new Set((roles || []).flatMap((rol) => rol?.permissions || []))];
}