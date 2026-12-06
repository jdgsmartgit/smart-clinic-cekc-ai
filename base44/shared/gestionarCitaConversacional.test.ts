import { gestionarCitaConversacional } from "./gestionarCitaConversacional.ts";

Deno.test("cancela lógicamente una cita vinculada y conserva el registro", async () => {
  const crm = {
    id: "crm-1", tenant_id: "tenant-1", conversacion_id: "zernio-1",
    patient_id: "patient-1", estado_conversion: "LEAD_CON_CITA",
  };
  const cita: Record<string, any> = {
    id: "cita-1", tenant_id: "tenant-1", paciente_id: "patient-1",
    empresa_id: "empresa-1", sede_id: "sede-1", fecha: "2099-10-10",
    hora: "10:00", estado: "Confirmada", servicio: "Valoración", notas: "",
  };
  const lock: Record<string, any> = {
    id: "lock-1", tenant_id: "tenant-1", lock_key: "AGENDA_GLOBAL",
    estado: "LIBRE", token: "", expira_en: "",
  };
  const db = {
    BloqueoAgenda: {
      filter: async () => [lock],
      updateMany: async (_query: any, update: any) => {
        Object.assign(lock, update.$set);
        return { updated: 1 };
      },
    },
    ZernioConversacion: {
      filter: async () => [crm],
      update: async (_id: string, changes: any) => Object.assign(crm, changes),
    },
    Cita: {
      filter: async () => [cita],
      get: async () => cita,
      update: async (_id: string, changes: any) => Object.assign(cita, changes),
    },
  };

  const result = await gestionarCitaConversacional({
    db, tenantId: "tenant-1", conversationRecordId: "crm-1",
    externalConversationId: "zernio-1", operation: "CANCELAR",
  });

  if (result.estado !== "CANCELADA") throw new Error("La operación no devolvió CANCELADA.");
  if (cita.estado !== "Cancelada") throw new Error("La cita no quedó en estado Cancelada.");
  if (crm.estado_conversion !== "SIN_CITA") throw new Error("El CRM no se actualizó a SIN_CITA.");
  if (lock.estado !== "LIBRE") throw new Error("El bloqueo de agenda no se liberó.");
});

Deno.test("consulta separa citas futuras e históricas pendientes", async () => {
  const crm = { id: "crm-1", tenant_id: "tenant-1", conversacion_id: "zernio-1", patient_id: "patient-1" };
  const registros = [
    { id: "past-pending", fecha: "2000-01-01", hora: "09:00", estado: "Pendiente", servicio: "Valoración" },
    { id: "future-confirmed", fecha: "2099-10-10", hora: "10:00", estado: "Confirmada", servicio: "Facial" },
    { id: "past-cancelled", fecha: "2000-02-01", hora: "11:00", estado: "Cancelada", servicio: "Masaje" },
  ];
  const db = {
    ZernioConversacion: { filter: async () => [crm] },
    Cita: { filter: async () => registros },
  };
  const result = await gestionarCitaConversacional({
    db, tenantId: "tenant-1", conversationRecordId: "crm-1",
    externalConversationId: "zernio-1", operation: "CONSULTAR",
  });
  if (result.estado !== "CONSULTADAS") throw new Error("La consulta no se completó.");
  if (result.citas?.length !== 1 || result.citas[0].id !== "future-confirmed") {
    throw new Error("No se clasificó correctamente la cita futura.");
  }
  if (result.citasHistoricasPendientes?.length !== 1 || result.citasHistoricasPendientes[0].id !== "past-pending") {
    throw new Error("No se clasificó correctamente la cita histórica pendiente.");
  }
  if (result.registrosConsultados !== 3 || result.hayRegistros !== true) {
    throw new Error("No se informó el total de registros.");
  }
});

Deno.test("consulta distingue un historial completamente vacío", async () => {
  const crm = { id: "crm-1", tenant_id: "tenant-1", conversacion_id: "zernio-1", patient_id: "patient-1" };
  const db = {
    ZernioConversacion: { filter: async () => [crm] },
    Cita: { filter: async () => [] },
  };
  const result = await gestionarCitaConversacional({
    db, tenantId: "tenant-1", conversationRecordId: "crm-1",
    externalConversationId: "zernio-1", operation: "CONSULTAR",
  });
  if (result.estado !== "CONSULTADAS" || result.registrosConsultados !== 0 || result.hayRegistros !== false) {
    throw new Error("El historial vacío no se identificó correctamente.");
  }
  if (result.citas?.length !== 0 || result.citasHistoricasPendientes?.length !== 0) {
    throw new Error("El historial vacío devolvió citas inesperadas.");
  }
});

