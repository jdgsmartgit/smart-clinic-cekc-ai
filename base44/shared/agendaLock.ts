/**
 * Bloqueo cooperativo compartido para operaciones de escritura de agenda.
 * Todas las rutas que creen o modifiquen citas deben usar este mismo lock.
 * No sustituye una transacción/índice único de Base44; reduce carreras entre
 * escritores que respetan el contrato AGENDA_GLOBAL.
 */
export async function ejecutarConBloqueoAgenda(
  entities: any,
  tenantId: string,
  operacion: () => Promise<any>,
) {
  const locks = await entities.BloqueoAgenda.filter({
    tenant_id: tenantId,
    lock_key: "AGENDA_GLOBAL",
  }, undefined, 1);
  const lock = locks?.[0];
  if (!lock?.id) {
    throw new Error("La agenda no tiene configurado su bloqueo transaccional. No se creó ni modificó la cita.");
  }

  const token = crypto.randomUUID();
  const ahora = new Date();
  const expira = new Date(ahora.getTime() + 120000).toISOString();
  const reclamo = await entities.BloqueoAgenda.updateMany({
    id: lock.id,
    tenant_id: tenantId,
    $or: [
      { estado: "LIBRE" },
      { expira_en: { $lt: ahora.toISOString() } },
    ],
  }, {
    $set: {
      estado: "OCUPADO",
      token,
      expira_en: expira,
      actualizado_en: ahora.toISOString(),
    },
  });

  if (Number(reclamo?.updated || 0) !== 1) {
    throw new Error("La agenda está procesando otra reserva. Vuelve a consultar disponibilidad e inténtalo nuevamente.");
  }

  try {
    return await operacion();
  } finally {
    await entities.BloqueoAgenda.updateMany({
      id: lock.id,
      tenant_id: tenantId,
      estado: "OCUPADO",
      token,
    }, {
      $set: { estado: "LIBRE", token: "", expira_en: "", actualizado_en: new Date().toISOString() },
    }).catch(() => null);
  }
}
