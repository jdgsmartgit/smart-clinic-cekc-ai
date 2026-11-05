/**
 * Inventory Movement Engine
 * All physical stock mutations must pass through this service.
 * Uses optimistic CAS on Inventario.stock_version and a fail-closed
 * journal protocol because Base44 does not provide cross-entity transactions.
 */
type MovementInput = {
  inventoryId: string;
  delta: number;
  operationRef: string;
  transaction: Record<string, any>;
  actor?: string;
  maxRetries?: number;
  expectedStockVersion?: number;
  inventoryPatch?: (inventory: any, currentStock: number, nextStock: number) => Record<string, any>;
};

const nowIso = () => new Date().toISOString();

function responseError(code: string, message: string) {
  const error: any = new Error(message);
  error.code = code;
  return error;
}

async function findTransaction(db: any, operationRef: string, inventoryId: string) {
  const rows = await db.TransaccionInventario.filter({
    referencia_operacion: operationRef,
    inventario_id: inventoryId,
  }, undefined, 2);
  return (rows || [])[0] || null;
}

async function markJournaled(db: any, inventoryId: string, operationRef: string, version: number) {
  const result = await db.Inventario.updateMany(
    {
      id: inventoryId,
      stock_version: version,
      stock_last_operation_ref: operationRef,
      stock_last_operation_status: "JOURNALING",
    },
    { $set: { stock_last_operation_status: "JOURNALED" } },
  );
  return Number(result?.updated || 0) === 1;
}

/**
 * Completes a pending journal before allowing another movement on this SKU.
 * JOURNALING without a transaction is deliberately fail-closed: it requires
 * reconciliation instead of risking a duplicate stock mutation or kardex row.
 */
async function recoverPrevious(db: any, inventory: any) {
  const ref = String(inventory.stock_last_operation_ref || "");
  const status = String(inventory.stock_last_operation_status || "");
  if (!ref || status === "JOURNALED") return inventory;

  const payload = inventory.stock_last_operation_payload;
  if (!payload || typeof payload !== "object") {
    throw responseError("STOCK_RECONCILIATION_REQUIRED", "La operación previa no tiene snapshot recuperable.");
  }

  let tx = await findTransaction(db, ref, inventory.id);
  const version = Number(inventory.stock_version || 0);

  if (tx) {
    if (status !== "JOURNALED") {
      await db.Inventario.updateMany(
        { id: inventory.id, stock_version: version, stock_last_operation_ref: ref },
        { $set: { stock_last_operation_status: "JOURNALED" } },
      );
    }
    return (await db.Inventario.filter({ id: inventory.id }, undefined, 1))?.[0] || inventory;
  }

  if (status === "JOURNALING") {
    throw responseError("STOCK_RECONCILIATION_REQUIRED", "La operación previa quedó en proceso de kardex sin transacción confirmada.");
  }

  const claim = await db.Inventario.updateMany(
    {
      id: inventory.id,
      stock_version: version,
      stock_last_operation_ref: ref,
      stock_last_operation_status: "PENDING",
    },
    { $set: { stock_last_operation_status: "JOURNALING" } },
  );
  if (Number(claim?.updated || 0) !== 1) {
    throw responseError("STOCK_BUSY", "Otra solicitud está recuperando el movimiento anterior.");
  }

  tx = await findTransaction(db, ref, inventory.id);
  if (!tx) {
    tx = await db.TransaccionInventario.create(payload);
  }
  await markJournaled(db, inventory.id, ref, version);
  return (await db.Inventario.filter({ id: inventory.id }, undefined, 1))?.[0] || inventory;
}

export async function applyInventoryMovement(db: any, input: MovementInput) {
  const inventoryId = String(input.inventoryId || "");
  const operationRef = String(input.operationRef || "");
  const delta = Number(input.delta);
  const maxRetries = Math.max(1, Math.min(10, Number(input.maxRetries || 5)));

  if (!inventoryId || !operationRef || !Number.isFinite(delta) || delta === 0) {
    throw responseError("INVALID_MOVEMENT", "Movimiento de inventario inválido.");
  }
  if (!input.transaction || typeof input.transaction !== "object") {
    throw responseError("INVALID_TRANSACTION", "El snapshot de kardex es obligatorio.");
  }

  // The immutable kardex row is the durable idempotency witness, even after later movements supersede the inventory snapshot.
  const durableExisting = await findTransaction(db, operationRef, inventoryId);
  if (durableExisting) {
    const current = (await db.Inventario.filter({ id: inventoryId }, undefined, 1))?.[0];
    return { success: true, duplicate: true, transaction: durableExisting, stock: Number(current?.stock_actual) };
  }

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    let inventory = (await db.Inventario.filter({ id: inventoryId }, undefined, 1))?.[0];
    if (!inventory) throw responseError("INVENTORY_NOT_FOUND", "Producto de inventario no encontrado.");

    if (String(inventory.stock_last_operation_ref || "") === operationRef) {
      const existing = await findTransaction(db, operationRef, inventoryId);
      if (existing) {
        if (inventory.stock_last_operation_status !== "JOURNALED") {
          await db.Inventario.updateMany(
            { id: inventoryId, stock_version: Number(inventory.stock_version || 0), stock_last_operation_ref: operationRef },
            { $set: { stock_last_operation_status: "JOURNALED" } },
          );
        }
        return { success: true, duplicate: true, transaction: existing, stock: Number(inventory.stock_actual) };
      }
      inventory = await recoverPrevious(db, inventory);
      const recovered = await findTransaction(db, operationRef, inventoryId);
      if (recovered) return { success: true, duplicate: true, transaction: recovered, stock: Number(inventory.stock_actual) };
    } else if (inventory.stock_last_operation_status && inventory.stock_last_operation_status !== "JOURNALED") {
      inventory = await recoverPrevious(db, inventory);
    }

    const current = Number(inventory.stock_actual);
    const version = Number(inventory.stock_version);
    if (input.expectedStockVersion !== undefined && version !== input.expectedStockVersion) {
      throw responseError("STOCK_CONCURRENCY_CONFLICT", "El stock cambió desde que se preparó el ajuste. Actualiza la información y vuelve a intentarlo.");
    }
    if (!Number.isFinite(current) || current < 0 || !Number.isInteger(version) || version < 0) {
      throw responseError("INVALID_STOCK_STATE", "El stock o su versión no están inicializados correctamente.");
    }
    const next = current + delta;
    if (next < 0) throw responseError("INSUFFICIENT_STOCK", "Stock insuficiente para completar el movimiento.");

    const now = nowIso();
    const txPayload = {
      ...input.transaction,
      fecha: input.transaction.fecha || now,
      referencia_operacion: operationRef,
      inventario_id: inventoryId,
      cantidad: Math.abs(delta),
      nuevo_stock: next,
      tipo: delta > 0 ? "Ingreso" : "Salida",
      creado_por: input.actor || input.transaction.creado_por || "Sistema",
    };

    const domainPatch = typeof input.inventoryPatch === "function"
      ? input.inventoryPatch(inventory, current, next)
      : {};
    if (!domainPatch || typeof domainPatch !== "object" || Array.isArray(domainPatch)) {
      throw responseError("INVALID_INVENTORY_PATCH", "La actualización complementaria del inventario no es válida.");
    }

    const cas = await db.Inventario.updateMany(
      { id: inventoryId, stock_version: version },
      {
        $set: {
          ...domainPatch,
          stock_actual: next,
          stock_last_operation_ref: operationRef,
          stock_last_operation_status: "PENDING",
          stock_last_operation_payload: txPayload,
          modificado_por: input.actor || "Sistema",
          fecha_modificacion: now,
        },
        $inc: { stock_version: 1 },
      },
    );

    if (Number(cas?.updated || 0) !== 1) continue;

    const claim = await db.Inventario.updateMany(
      {
        id: inventoryId,
        stock_version: version + 1,
        stock_last_operation_ref: operationRef,
        stock_last_operation_status: "PENDING",
      },
      { $set: { stock_last_operation_status: "JOURNALING" } },
    );
    if (Number(claim?.updated || 0) !== 1) {
      throw responseError("STOCK_RECONCILIATION_REQUIRED", "El stock cambió, pero no se pudo reclamar el registro de kardex.");
    }

    const transaction = await db.TransaccionInventario.create(txPayload);
    await markJournaled(db, inventoryId, operationRef, version + 1);
    return { success: true, duplicate: false, transaction, stock: next, version: version + 1 };
  }

  throw responseError("STOCK_CONCURRENCY_CONFLICT", "El inventario cambió simultáneamente. Reintenta la operación.");
}
