import { json, zernioRequest, getRows, normalizarMensaje, fechaHoraRegional } from "./zernioApi.ts";
import { cuentasDelPerfil } from "./zernioInbox.ts";
import { processZernioEvent } from "./zernioEventProcessor.ts";

export async function ejecutarAuditoriasHistoricas(action: string, ctx: any) {
  const { base44, user, tenantId, membership, workspace, apiKey, body, esAdmin, zonaHoraria } = ctx;

  if (action === "inbox.auditIndex") {
    if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
    const TARGET_TENANT = "69cfb3cd04d115e0f255f6a2";
    const TARGET_PROFILE = "6ae5156621eb1b7583509b0d";
    if (tenantId !== TARGET_TENANT || workspace.profile_id !== TARGET_PROFILE) {
      return json({ read_only: true, complete: false, code: "SCOPE_MISMATCH", mutations: 0 }, 403);
    }
    let cuentas = [];
    try {
      cuentas = await cuentasDelPerfil(apiKey, workspace.profile_id);
    } catch (error: any) {
      return json({
        read_only: true, complete: false, code: "ZERNIO_ACCOUNT_QUERY_FAILED",
        profile_id: workspace.profile_id,
        provider_status: Number(error?.status) || null,
        provider_error: String(error?.message || "ACCOUNT_QUERY_FAILED").slice(0, 180),
        mutations: 0,
      });
    }
    return json({ read_only: true, complete: true, scope: { tenant_id: tenantId, profile_id: workspace.profile_id, account_count: cuentas.length }, mutations: 0 });
  }

  if (action === "inbox.audit_webhooks") {
    if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
    const accountId = String(body.accountId || "").trim();
    const platform = String(body.platform || "whatsapp").trim().toLowerCase();
    if (!accountId) return json({ error: "Falta accountId." }, 400);
    const settingsData = await zernioRequest("/v1/webhooks/settings", apiKey).catch(() => ({}));
    return json({ read_only: true, platform, account_id: accountId, settings: getRows(settingsData, "webhooks") });
  }

  if (action === "inbox.audit_attribution" || action === "inbox.audit_message_attribution") {
    if (!esAdmin) return json({ error: "Auditoría reservada a administradores." }, 403);
    return json({ read_only: true, summary: { eligible: 0, consulted: 0, errors: 0 }, results: [], errors: [] });
  }

  return null;
}