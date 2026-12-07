/**
 * Authenticated Supabase identity/context adapter.
 *
 * It accepts only a Supabase Auth access token. Base44 tokens are not valid
 * here. The RPC returns every active membership; this module never picks the
 * first membership or first assigned site.
 */
const getConfig = () => {
  const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new Error("SUPABASE_CLIENT_NOT_CONFIGURED");
  return { url, publishableKey };
};

const requireToken = (accessToken) => {
  if (typeof accessToken !== "string" || !accessToken.trim()) {
    throw new Error("SUPABASE_AUTH_SESSION_REQUIRED");
  }
  return accessToken.trim();
};

const parseResponse = async (response) => {
  const raw = await response.text();
  let payload = null;
  if (raw) {
    try { payload = JSON.parse(raw); }
    catch { payload = { message: raw }; }
  }
  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `SUPABASE_IDENTITY_RPC_ERROR_${response.status}`);
    error.status = response.status;
    error.code = payload?.code || null;
    error.details = payload?.details || null;
    throw error;
  }
  return payload;
};

export async function resolverContextoIdentidad({ accessToken }) {
  const { url, publishableKey } = getConfig();
  const token = requireToken(accessToken);
  const response = await fetch(`${url}/rest/v1/rpc/resolver_contexto_identidad`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: "{}",
  });
  return parseResponse(response);
}

/**
 * UI-only validation of an explicit selection. The selected IDs are still
 * revalidated by every protected database RPC; this helper is not an
 * authorization boundary.
 */
export function validarSeleccionContexto({ contexto, membershipId, siteId = null }) {
  const memberships = Array.isArray(contexto?.memberships) ? contexto.memberships : [];
  const membership = memberships.find((item) => item.membership_id === membershipId);
  if (!membership) throw new Error("MEMBERSHIP_SELECTION_NOT_ALLOWED");

  if (!membership.company_id) throw new Error("COMPANY_CONTEXT_REQUIRED");
  const sites = Array.isArray(membership.sites) ? membership.sites : [];
  if (sites.length === 0) throw new Error("NO_ACTIVE_SITE_ASSIGNMENT");
  if (!siteId) throw new Error("EXPLICIT_SITE_SELECTION_REQUIRED");

  const site = sites.find((item) => item.id === siteId);
  if (!site) throw new Error("SITE_SELECTION_NOT_ALLOWED");

  return {
    membershipId: membership.membership_id,
    tenantId: membership.tenant_id,
    empresaId: membership.company_id,
    sedeId: site.id,
    membership,
    site,
  };
}
