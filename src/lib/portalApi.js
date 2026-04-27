import { base44 } from "@/api/base44Client";

/**
 * Helper para llamar a entidades desde el portal de pacientes.
 * Usa la función backend `portalDatos` que actúa con serviceRole.
 */
export async function portalFilter(entity, filter, session) {
  const res = await base44.functions.invoke("portalDatos", {
    entity,
    operation: "filter",
    filter,
    accesoId: session?.accesoId,
  });
  return res.data?.result || [];
}

export async function portalGet(entity, id, session) {
  const res = await base44.functions.invoke("portalDatos", {
    entity,
    operation: "get",
    id,
    accesoId: session?.accesoId,
  });
  return res.data?.result || null;
}

export async function portalCreate(entity, data, session) {
  const res = await base44.functions.invoke("portalDatos", {
    entity,
    operation: "create",
    data,
    accesoId: session?.accesoId,
  });
  return res.data?.result || null;
}

export async function portalUpdate(entity, id, data, session) {
  const res = await base44.functions.invoke("portalDatos", {
    entity,
    operation: "update",
    id,
    data,
    accesoId: session?.accesoId,
  });
  return res.data?.result || null;
}