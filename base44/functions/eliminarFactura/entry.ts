Deno.serve(async (_req: Request) => {
  return Response.json(
    {
      error: "La eliminación permanente de facturas está deshabilitada. Utiliza la opción de archivar.",
      code: "INVOICE_DELETE_DISABLED"
    },
    { status: 410 }
  );
});
