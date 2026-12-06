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
