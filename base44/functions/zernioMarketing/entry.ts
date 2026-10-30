import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const ZERNIO_BASE = "https://zernio.com/api";
const ALLOWED_ROLES = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];
const PLATAFORMAS_CONEXION = [
  "instagram", "facebook", "tiktok", "youtube", "linkedin",
  "twitter", "threads", "pinterest", "googlebusiness", "telegram", "whatsapp",
];

const json = (data, status = 200) => Response.json(data, { status });

function fechaHoraRegional(zona) {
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

async function zernioRequest(path, apiKey, options = {}) {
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

function getRows(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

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

async function cargarContexto(base44) {
  const configs = await base44.asServiceRole.entities.ConfiguracionRegional.list("created_date", 1);
  return configs?.[0] || {};
}

export default async function (req) {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return json({ error: "Autenticación requerida" }, 401);

    const memberships = await base44.asServiceRole.entities.UsuarioTenant.filter({
      user_id: user.id,
      activo: true,
    });
    const membership = memberships?.[0];
    if (!membership || !ALLOWED_ROLES.includes(membership.rol)) {
      return json({ error: "No tienes permisos de administración para gestionar Marketing." }, 403);
    }
    if (!membership.tenant_id) return json({ error: "El usuario no tiene un tenant asignado." }, 403);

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
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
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
      const data = await zernioRequest(
        `/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`,
        apiKey,
      );
      return json({ data });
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
        const data = await zernioRequest(`/v1/inbox/conversations/${encodeURIComponent(conversationId)}/messages`, apiKey);
        return json({ data, conversation });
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