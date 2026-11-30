import { base44 } from "@/api/base44Client";

// Único punto de acceso del frontend al motor de promociones. El navegador nunca calcula precios finales.
export async function invocarPromociones(action, payload = {}) {
  try {
    const res = await base44.functions.invoke("gestionarPromociones", { action, ...payload });
    return res?.data ?? res;
  } catch (e) {
    throw new Error(e?.response?.data?.error || e?.message || "No fue posible completar la operación.");
  }
}