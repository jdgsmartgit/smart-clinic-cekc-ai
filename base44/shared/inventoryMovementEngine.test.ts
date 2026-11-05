import { applyInventoryMovement } from "./inventoryMovementEngine.ts";

function mockDb(initialStock = 10) {
  const inventory: any = {
    id: "sku-1", stock_actual: initialStock, stock_version: 0,
    stock_last_operation_status: "JOURNALED",
  };
  const transactions: any[] = [];
  const matches = (row: any, query: any) => Object.entries(query).every(([key, value]: any) => {
    if (value && typeof value === "object" && "$exists" in value) return (row[key] !== undefined) === value.$exists;
    return row[key] === value;
  });
  const db: any = {
    Inventario: {
      filter: async (q: any) => matches(inventory, q) ? [{ ...inventory }] : [],
      updateMany: async (q: any, data: any) => {
        if (!matches(inventory, q)) return { success: true, updated: 0, has_more: false };
        Object.assign(inventory, data.$set || {});
        for (const [key, value] of Object.entries(data.$inc || {})) inventory[key] = Number(inventory[key] || 0) + Number(value);
        return { success: true, updated: 1, has_more: false };
      },
    },
    TransaccionInventario: {
      filter: async (q: any) => transactions.filter(t => matches(t, q)).map(t => ({ ...t })),
      create: async (payload: any) => {
        const row = { ...payload, id: "tx-" + (transactions.length + 1) };
        transactions.push(row);
        return row;
      },
    },
  };
  return { db, inventory, transactions };
}

Deno.test("movement applies stock once and journals", async () => {
  const { db, inventory, transactions } = mockDb(10);
  const input = {
    inventoryId: "sku-1", delta: -3, operationRef: "sale-001", actor: "test",
    transaction: { tipo_movimiento: "Orden de Venta", tipo: "Salida", documento_id: "invoice-1" },
  };
  const first = await applyInventoryMovement(db, input);
  const retry = await applyInventoryMovement(db, input);
  if (first.stock !== 7 || retry.stock !== 7 || transactions.length !== 1 || inventory.stock_version !== 1) {
    throw new Error("Idempotencia secuencial o actualización de stock incorrecta.");
  }
  if (inventory.stock_last_operation_status !== "JOURNALED") throw new Error("El kardex no quedó confirmado.");
});

Deno.test("inventoryPatch updates weighted average cost in the same CAS and only once", async () => {
  const { db, inventory, transactions } = mockDb(10);
  inventory.precio_compra = 100;
  const input = {
    inventoryId: "sku-1", delta: 5, operationRef: "purchase-receipt-001", actor: "test",
    transaction: { tipo_movimiento: "Orden de Compra", documento_id: "po-1", precio_unitario: 200 },
    inventoryPatch: (current: any, stock: number, next: number) => ({
      precio_compra: Math.round((stock * Number(current.precio_compra || 0) + 5 * 200) / next),
    }),
  };
  await applyInventoryMovement(db, input);
  await applyInventoryMovement(db, input);
  if (inventory.stock_actual !== 15 || inventory.precio_compra !== 133 || inventory.stock_version !== 1 || transactions.length !== 1) {
    throw new Error("El costo promedio ponderado no quedó sincronizado e idempotente con el movimiento.");
  }
});

Deno.test("insufficient stock does not mutate inventory", async () => {
  const { db, inventory, transactions } = mockDb(2);
  let code = "";
  try {
    await applyInventoryMovement(db, {
      inventoryId: "sku-1", delta: -3, operationRef: "sale-002",
      transaction: { tipo_movimiento: "Orden de Venta", documento_id: "invoice-2" },
    });
  } catch (error: any) { code = error.code; }
  if (code !== "INSUFFICIENT_STOCK" || inventory.stock_actual !== 2 || transactions.length !== 0) {
    throw new Error("La validación de stock insuficiente no es segura.");
  }
});

Deno.test("absolute adjustments reject a stale stock version", async () => {
  const { db, inventory, transactions } = mockDb(10);
  inventory.stock_version = 2;
  let code = "";
  try {
    await applyInventoryMovement(db, {
      inventoryId: "sku-1", delta: -3, operationRef: "adjust-stale",
      expectedStockVersion: 1,
      transaction: { tipo_movimiento: "Ajuste de Inventario" },
    });
  } catch (error: any) { code = error.code; }
  if (code !== "STOCK_CONCURRENCY_CONFLICT" || inventory.stock_actual !== 10 || transactions.length !== 0) {
    throw new Error("El ajuste absoluto no rechazó una versión obsoleta.");
  }
});

Deno.test("a failed journal leaves the SKU fail-closed", async () => {
  const { db, inventory } = mockDb(10);
  db.TransaccionInventario.create = async () => { throw new Error("simulated journal outage"); };
  try {
    await applyInventoryMovement(db, {
      inventoryId: "sku-1", delta: -2, operationRef: "sale-003",
      transaction: { tipo_movimiento: "Orden de Venta", documento_id: "invoice-3" },
    });
  } catch { /* expected */ }
  let code = "";
  try {
    await applyInventoryMovement(db, {
      inventoryId: "sku-1", delta: -1, operationRef: "sale-004",
      transaction: { tipo_movimiento: "Orden de Venta", documento_id: "invoice-4" },
    });
  } catch (error: any) { code = error.code; }
  if (inventory.stock_actual !== 8 || inventory.stock_last_operation_status !== "JOURNALING" || code !== "STOCK_RECONCILIATION_REQUIRED") {
    throw new Error("El sistema no bloqueó un SKU con kardex incompleto.");
  }
});
