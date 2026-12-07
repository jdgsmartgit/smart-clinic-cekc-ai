/**
 * Supabase agenda RPC adapter.
 *
 * This module is intentionally transport-only: callers must supply a Supabase
 * Auth access token and UUID scope resolved from the authenticated membership.
 * It never uses service_role and does not persist credentials.
 */

const getSupabaseConfig = () => {
  const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error("SUPABASE_CLIENT_NOT_CONFIGURED");
  }

  return { url, publishableKey };
};

const requireAccessToken = (accessToken) => {
  if (typeof accessToken !== "string" || !accessToken.trim()) {
    throw new Error("SUPABASE_AUTH_SESSION_REQUIRED");
  }
  return accessToken.trim();
};

const parseResponse = async (response) => {
  const raw = await response.text();
  let payload = null;

  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = { message: raw };
    }
  }

  if (!response.ok) {
    const error = new Error(
      payload?.message || payload?.error || payload?.hint || `SUPABASE_RPC_ERROR_${response.status}`
    );
    error.status = response.status;
    error.code = payload?.code || null;
    error.details = payload?.details || null;
    error.hint = payload?.hint || null;
    throw error;
  }

  return payload;
};

const invokeRpc = async (functionName, args, accessToken) => {
  const { url, publishableKey } = getSupabaseConfig();
  const token = requireAccessToken(accessToken);

  const response = await fetch(`${url}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(args),
  });

  return parseResponse(response);
};

/**
 * Read-only availability query. The JWT is validated by Supabase and the RPC
 * independently enforces appointment.read and operational scope.
 */
export const consultarDisponibilidadProfesionales = ({
  accessToken,
  tenantId,
  empresaId,
  sedeId,
  fecha,
  duracionMinutos,
  pasoMinutos = 30,
  profesionalId = null,
}) =>
  invokeRpc(
    "consultar_disponibilidad_profesionales",
    {
      p_tenant_id: tenantId,
      p_empresa_id: empresaId,
      p_sede_id: sedeId,
      p_fecha: fecha,
      p_duracion_minutos: duracionMinutos,
      p_paso_minutos: pasoMinutos,
      p_profesional_id: profesionalId,
    },
    accessToken
  );

/**
 * Generates a key once per user intent. Keep and reuse that exact key for
 * network retries; generate a new key only for a genuinely new operation.
 */
export const crearClaveIdempotenciaAgenda = () => {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error("CRYPTO_RANDOM_UUID_UNAVAILABLE");
  }
  return globalThis.crypto.randomUUID();
};

/**
 * Atomic lifecycle write: CREAR | EDITAR | CANCELAR | REPROGRAMAR.
 * The database validates auth.uid(), scope, RBAC, availability, overlap,
 * optimistic concurrency and idempotency.
 */
export const gestionarCitaTransaccional = ({
  accessToken,
  accion,
  tenantId,
  empresaId,
  sedeId,
  citaId = null,
  datos = {},
  idempotencyKey,
}) => {
  if (!idempotencyKey || typeof idempotencyKey !== "string") {
    throw new Error("APPOINTMENT_IDEMPOTENCY_KEY_REQUIRED");
  }

  return invokeRpc(
    "gestionar_cita_transaccional",
    {
      p_accion: accion,
      p_tenant_id: tenantId,
      p_empresa_id: empresaId,
      p_sede_id: sedeId,
      p_cita_id: citaId,
      p_datos: datos,
      p_idempotency_key: idempotencyKey,
    },
    accessToken
  );
};
