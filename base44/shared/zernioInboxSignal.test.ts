import {
  estadoInicialSenalInbox,
  esSenalInformativa,
  NOTA_SENAL_INFORMATIVA,
  normalizarSenalesInformativasPendientes,
} from "./zernioInboxSignal.ts";

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

Deno.test("las señales de ciclo de vida nacen SKIPPED para procesamiento comercial", () => {
  const estado = estadoInicialSenalInbox("ESTADO_MENSAJE_ACTUALIZADO", "2026-12-06T12:00:00.000Z");
  assert(estado.processing_status === "SKIPPED", "El ciclo de vida no debe quedar PENDING");
  assert(estado.processed_at === "2026-12-06T12:00:00.000Z", "Debe registrar el cierre");
  assert(estado.last_error === NOTA_SENAL_INFORMATIVA, "Debe explicar por qué no requiere procesamiento comercial");
});

Deno.test("la atribución nace SKIPPED y no entra al agente comercial", () => {
  const estado = estadoInicialSenalInbox("ATRIBUCION_ACTUALIZADA", "2026-12-06T12:00:00.000Z");
  assert(esSenalInformativa("ATRIBUCION_ACTUALIZADA"), "Atribución debe clasificarse como informativa");
  assert(estado.processing_status === "SKIPPED", "Atribución no debe quedar PENDING");
});

Deno.test("los mensajes entrantes conservan el flujo comercial PENDING", () => {
  const estado = estadoInicialSenalInbox("MENSAJE_RECIBIDO", "2026-12-06T12:00:00.000Z");
  assert(!esSenalInformativa("MENSAJE_RECIBIDO"), "Mensaje recibido no es señal informativa");
  assert(estado.processing_status === "PENDING", "El mensaje entrante debe activar el workflow comercial");
  assert(estado.processed_at === "", "No debe cerrar antes de procesarse");
});

Deno.test("la normalización histórica solo cierra señales informativas PENDING del tenant y empresa indicados", async () => {
  const queries: unknown[] = [];
  const updates: unknown[] = [];
  const db = {
    ZernioInboxSignal: {
      filter: async (...args: unknown[]) => {
        queries.push(args);
        return [
          { id: "lifecycle-1", tipo_evento: "ESTADO_MENSAJE_ACTUALIZADO" },
          { id: "attribution-1", tipo_evento: "ATRIBUCION_ACTUALIZADA" },
        ];
      },
      updateMany: async (query: unknown, update: unknown) => {
        updates.push({ query, update });
        return { updated: 2 };
      },
    },
  };
  const count = await normalizarSenalesInformativasPendientes(
    db, "tenant-1", "company-1", 100, "2026-12-06T12:00:00.000Z",
  );
  assert(count === 2, "Debe contar únicamente las actualizaciones confirmadas");
  assert(queries.length === 1, "Debe consultar un lote");
  const [filterQuery, sort, limit] = queries[0] as [Record<string, unknown>, string, number];
  assert(filterQuery.tenant_id === "tenant-1", "Debe limitar por tenant");
  assert(filterQuery.empresa_id === "company-1", "Debe limitar por empresa");
  assert(filterQuery.processing_status === "PENDING", "Debe seleccionar solo PENDING");
  assert(sort === "created_date" && limit === 100, "Debe respetar orden y límite de lote");
  assert(updates.length === 1, "Debe ejecutar una sola escritura masiva por lote");
  const item = updates[0] as {query: Record<string, any>; update: any};
  assert(item.query.tenant_id === "tenant-1", "La escritura debe limitarse al tenant");
  assert(item.query.empresa_id === "company-1", "La escritura debe limitarse a la empresa");
  assert(item.query.processing_status === "PENDING", "La actualización debe ser condicional al estado PENDING");
  assert(item.query.id.$in.length === 2, "Debe restringir la escritura a los IDs consultados");
  assert(item.update.$set.processing_status === "SKIPPED", "Debe cerrar como SKIPPED");
  assert(item.update.$set.processor_token === "", "Debe limpiar el fencing token");
});

Deno.test("la normalización no ejecuta escrituras si falta el alcance tenant/empresa", async () => {
  let queried = false;
  const db = { ZernioInboxSignal: { filter: async () => { queried = true; return []; } } };
  const count = await normalizarSenalesInformativasPendientes(db, "", "company-1");
  assert(count === 0, "Sin tenant no debe normalizar registros");
  assert(!queried, "Sin alcance no debe consultar ni escribir");
});
