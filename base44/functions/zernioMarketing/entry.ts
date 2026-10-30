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
    const { action } = body;
    const tenantId = membership.tenant_id;
    const workspaces = await base44.asServiceRole.entities.ZernioWorkspace.filter({ tenant_id: tenantId });
    let workspace = workspaces?.[0] || null;

    if (action === "initialize") {
      if (!workspace) {
        const profileName = String(body.profileName || "SmartClinik - " + tenantId).slice(0, 100);
        const created = await zernioRequest("/v1/profiles", apiKey, {
          method: "POST",
          body: JSON.stringify({ name: profileName }),
        });
        const profile = created.profile || created.data?.profile || created;
        const profileId = profile.id || profile._id || profile.profileId;
        if (!profileId) return json({ error: "Zernio creó una respuesta sin profileId reconocible.", details: created }, 502);
        workspace = await base44.asServiceRole.entities.ZernioWorkspace.create({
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
      const [accounts, posts] = await Promise.all([
        zernioRequest(`/v1/accounts?profileId=${encodeURIComponent(workspace.profile_id)}`, apiKey),
        zernioRequest(`/v1/posts?profileId=${encodeURIComponent(workspace.profile_id)}&limit=10`, apiKey).catch(() => ({ posts: [] })),
      ]);
      return json({ configured: true, workspace, accounts, posts });
    }

    if (!workspace) return json({ error: "El perfil de Zernio todavía no está inicializado. Ejecuta initialize." }, 409);

    if (action === "accounts.list") {
      const data = await zernioRequest(`/v1/accounts?profileId=${encodeURIComponent(workspace.profile_id)}`, apiKey);
      return json({ workspace, data });
    }

    if (action === "connect.url") {
      const platform = String(body.platform || "").toLowerCase();
      const allowed = ["instagram", "facebook", "tiktok", "youtube", "linkedin", "twitter", "threads", "pinterest", "googlebusiness", "telegram", "whatsapp"];
      if (!allowed.includes(platform)) return json({ error: "Plataforma no admitida." }, 400);
      const redirectUrl = new URL(req.url);
      const callback = String(body.redirectUrl || "");
      if (!callback || !callback.startsWith("https://")) return json({ error: "Se requiere una URL de retorno HTTPS válida." }, 400);
      const params = new URLSearchParams({ profileId: workspace.profile_id, redirect_url: callback });
      const data = await zernioRequest(`/v1/connect/${platform}?${params.toString()}`, apiKey);
      return json(data);
    }

    if (action === "posts.list") {
      const data = await zernioRequest(`/v1/posts?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey);
      return json({ data });
    }

    if (action === "posts.create") {
      const content = String(body.content || "").trim();
      const platforms = Array.isArray(body.platforms) ? body.platforms : [];
      if (!content || !platforms.length) return json({ error: "El contenido y al menos una cuenta son obligatorios." }, 400);
      if (content.length > 10000) return json({ error: "El contenido excede el límite permitido por esta integración." }, 400);
      const payload = { content, platforms };
      if (body.scheduledFor) {
        const scheduled = new Date(body.scheduledFor);
        if (Number.isNaN(scheduled.getTime()) || scheduled <= new Date()) return json({ error: "La fecha programada debe ser futura y válida." }, 400);
        payload.scheduledFor = body.scheduledFor;
        payload.timezone = String(body.timezone || "America/Bogota");
      } else {
        payload.publishNow = true;
      }
      const data = await zernioRequest("/v1/posts", apiKey, {
        method: "POST",
        headers: body.idempotencyKey ? { "Idempotency-Key": String(body.idempotencyKey) } : {},
        body: JSON.stringify(payload),
      });
      return json({ data });
    }

    if (action === "analytics.dashboard") {
      const fromDate = String(body.fromDate || "");
      const toDate = String(body.toDate || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        return json({ error: "Indica fromDate y toDate en formato YYYY-MM-DD." }, 400);
      }
      const params = new URLSearchParams({ profileId: workspace.profile_id, fromDate, toDate, platform: "all" });
      const data = await zernioRequest(`/v1/analytics/dashboard?${params.toString()}`, apiKey);
      return json({ data });
    }

    if (action === "inbox.list") {
      const data = await zernioRequest(`/v1/inbox/conversations?profileId=${encodeURIComponent(workspace.profile_id)}&limit=50`, apiKey);
      return json({ data });
    }

    if (action === "ads.campaigns") {
      const accountId = String(body.accountId || "");
      if (!accountId) return json({ error: "Selecciona una cuenta publicitaria conectada." }, 400);
      const data = await zernioRequest(`/v1/ads/campaigns?accountId=${encodeURIComponent(accountId)}`, apiKey);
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
