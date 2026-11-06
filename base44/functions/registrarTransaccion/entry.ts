Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ success: false, error: "Método no permitido." }, { status: 405 });
  }

  // Este endpoint heredado creaba asientos de kardex fuera del Inventory Movement Engine.
  // El consumo de insumos ahora se registra mediante gestionarConsumoInsumos + applyInventoryMovement.
  // Se conserva la ruta para que integraciones antiguas fallen explícitamente sin alterar el kardex.
  return Response.json({
    success: false,
    error: "La escritura heredada de transacciones de inventario está deshabilitada. Utiliza el flujo de movimientos de inventario.",
    code: "LEGACY_INVENTORY_JOURNAL_DISABLED"
  }, { status: 410 });
});
