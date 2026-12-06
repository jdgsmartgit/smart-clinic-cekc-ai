export async function emitirSenalLeadRegistrado(db: any, conversation: any, patientId: string) {
  if (!db?.ZernioInboxSignal || !conversation?.tenant_id || !conversation?.empresa_id
    || !conversation?.id || !conversation?.conversacion_id || !patientId) return;

  const eventoId = `lead-registrado-${conversation.id}-${patientId}`;
  try {
    const existentes = await db.ZernioInboxSignal.filter({
      tenant_id: conversation.tenant_id,
      evento_id: eventoId,
    }, undefined, 1);
    if (existentes?.length) return;

    await db.ZernioInboxSignal.create({
      tenant_id: conversation.tenant_id,
      empresa_id: conversation.empresa_id,
      sede_id: conversation.sede_id || "",
      evento_id: eventoId,
      conversation_record_id: conversation.id,
      conversacion_id: conversation.conversacion_id,
      canal: String(conversation.canal || "").toLowerCase(),
      tipo_evento: "LEAD_REGISTRADO",
      occurred_at: new Date().toISOString(),
      processing_status: "SKIPPED",
      processed_at: new Date().toISOString(),
      last_error: "",
    });
  } catch (error) {
    // La señal solo refresca la UI; su fallo no invalida el registro del lead.
    console.warn("No fue posible emitir la señal LEAD_REGISTRADO para CRM:", error);
  }
}
