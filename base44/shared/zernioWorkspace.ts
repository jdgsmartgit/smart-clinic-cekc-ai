/**
 * Resolución de ámbito (tenant / workspace) y de configuración regional para el flujo de
 * recepción de Zernio.
 *
 * Reglas:
 * - El perfil (workspace) nunca se elige por posición en una lista (`profiles[0]`).
 * - Sin perfil declarado en el payload, solo se resuelve por una relación inequívoca entre la
 *   cuenta conectada y un único perfil del índice local, y ese perfil debe tener un único
 *   workspace activo. Cualquier ambigüedad se rechaza con su motivo.
 * - La configuración regional se lee dentro del tenant resuelto; no existe consulta global.
 */

const str = (value: unknown, max = 200): string => String(value ?? "").trim().slice(0, max);

const filas = (registro: any): any[] => (Array.isArray(registro) ? registro : (registro?.items ?? []));

/** Zona horaria de Config. Regional dentro del tenant autorizado. */
export async function zonaHorariaTenant(db: any, tenantId: string): Promise<string> {
  if (!str(tenantId)) return "America/Bogota";
  try {
    const configs = await db.ConfiguracionRegional.filter({ tenant_id: tenantId }, null, 1);
    return filas(configs)[0]?.zona_horaria || "America/Bogota";
  } catch {
    return "America/Bogota";
  }
}

/**
 * Devuelve `{ workspace }` o `{ error }` con un código estable:
 * PROFILE_NOT_MAPPED (no hay relación) o PROFILE_AMBIGUOUS (más de una posible).
 */
export async function resolverWorkspacePorCuenta(
  db: any,
  { profileId, accountId }: { profileId?: string; accountId: string },
): Promise<{ workspace?: any; error?: string }> {
  const perfil = str(profileId);

  if (perfil) {
    const rows = filas(await db.ZernioWorkspace.filter({ profile_id: perfil, estado: "activo" }, null, 2));
    if (rows.length === 1) return { workspace: rows[0] };
    return { error: rows.length ? "PROFILE_AMBIGUOUS" : "PROFILE_NOT_MAPPED" };
  }

  // Sin perfil en el payload: la cuenta conectada debe apuntar a un único perfil indexado.
  const indexadas = filas(await db.ZernioConversacion.filter({ cuenta_id: str(accountId) }, null, 20).catch(() => []));
  const perfiles = [...new Set(indexadas.map((fila: any) => str(fila?.profile_id)).filter(Boolean))];
  if (perfiles.length !== 1) {
    return { error: perfiles.length ? "PROFILE_AMBIGUOUS" : "PROFILE_NOT_MAPPED" };
  }

  const rows = filas(await db.ZernioWorkspace.filter({ profile_id: perfiles[0], estado: "activo" }, null, 2));
  if (rows.length === 1) return { workspace: rows[0] };
  return { error: rows.length ? "PROFILE_AMBIGUOUS" : "PROFILE_NOT_MAPPED" };
}