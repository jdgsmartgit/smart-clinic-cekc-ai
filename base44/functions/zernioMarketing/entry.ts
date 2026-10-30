import { createClientFromRequest } from "npm:@base44/sdk@0.8.31";

const ZERNIO_BASE = "https://zernio.com/api";
const ALLOWED_ROLES = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];

function json(data, status = 200) {
  return Response.json(data, { status });
}

async function zernioRequest(path, apiKey, options = {}) {
  const response = await fetch(`${ZERNIO_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `Zernio respondió HTTP ${response.status}`);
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

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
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

    const apiKey = Deno.env.get("ZERNIO_API_KEY");
    if (!apiKey) return json({
      configured: false,
      error: "Falta configurar el secreto ZERNIO_API_KEY en Base44.",
      setupRequired: true,
    }, 424);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const tenantId = membership.tenant_id;
    const service = base44.asServiceRole.entities.ZernioWorkspace;
    const workspaces = await service.filter({ tenant_id: tenantId });
    let workspace = workspaces?.[0] || null;

    if (action === "initialize") {
      if (!workspace) {
        const profileName = String(body.profileName || "SmartClinik - " + tenantId).slice(0, 100);
        const created = await zernioRequest("/v1/profiles", apiKey, {
          method: "POST",
          body: JSON.stringify({ name: profileName }),
        });
        const profile = created.profile || created.data?.profile || created;
        const profileId = profile._id || profile.id || profile.profileId;
        if (!profileId) return json({ error: "Zernio no devolvió un identificador de perfil reconocible." }, 502);
        workspace = await service.create({
          tenant_id: tenantId,
          empresa_id: membership.empresa_id || "",
          sede_id: membership.sede_id || "",
          profile_id: profileId,
          profile_name: profile.name || profileName,
          estado: "activo",
          fecha_conexion: new Date().toISOString(),
          plataformas_conectadas: [],
        });
      }
      const [accounts, conversations] = await Promise.all([
        zernioRequest(`/v1/accounts?profileId=${encodeURIComponent(workspace.profile_id)}`, apiKey),
        zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey).catch(() => ({ conversations: [] })),
      ]);
      const accountRows = getRows(accounts, "accounts");
      const connected = [...new Set(accountRows.map((a) => a.platform).filter(Boolean))];
      await service.update(workspace.id, {
        plataformas_conectadas: connected,
        ultima_sincronizacion: new Date().toISOString(),
      });
      return json({ configured: true, workspace: { ...workspace, plataformas_conectadas: connected }, accounts, conversations });
    }

    if (!workspace) return json({ error: "El perfil de Zernio todavía no está inicializado. Ejecuta initialize." }, 409);

    if (action === "accounts.list") {
      const data = await zernioRequest(`/v1/accounts?profileId=${encodeURIComponent(workspace.profile_id)}`, apiKey);
      const accountRows = getRows(data, "accounts");
      const connected = [...new Set(accountRows.map((a) => a.platform).filter(Boolean))];
      await service.update(workspace.id, {
        plataformas_conectadas: connected,
        ultima_sincronizacion: new Date().toISOString(),
      });
      return json({ workspace, data });
    }

    if (action === "connect.url") {
      const platform = String(body.platform || "").toLowerCase();
      const allowed = ["instagram", "facebook", "tiktok", "youtube", "linkedin", "twitter", "threads", "pinterest", "googlebusiness", "telegram", "whatsapp"];
      if (!allowed.includes(platform)) return json({ error: "Plataforma no admitida." }, 400);
      const callback = String(body.redirectUrl || "");
      if (!callback.startsWith("https://")) return json({ error: "Se requiere una URL de retorno HTTPS válida." }, 400);
      const params = new URLSearchParams({ profileId: workspace.profile_id, redirect_url: callback });
      const data = await zernioRequest(`/v1/connect/${platform}?${params.toString()}`, apiKey);
      if (!data.authUrl) return json({ error: "Zernio no devolvió una URL de autorización.", details: data }, 502);
      return json(data);
    }

    if (action === "inbox.list") {
      const data = await zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey);
      return json({ data });
    }

    if (action === "inbox.messages" || action === "inbox.send") {
      const conversationId = String(body.conversationId || "");
      if (!conversationId) return json({ error: "Selecciona una conversación." }, 400);
      const inbox = await zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=100`, apiKey);
      const conversations = getRows(inbox, "conversations");
      const conversation = conversations.find((item) => String(item._id || item.id || item.conversationId) === conversationId);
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
});