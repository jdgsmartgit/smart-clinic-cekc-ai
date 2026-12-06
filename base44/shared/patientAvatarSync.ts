/**
 * Copia el avatar del contacto de Zernio a Patient.profile_photo cuando la ficha
 * no tiene foto o cuando ya administra una foto sincronizada por Zernio. La identidad se valida
 * por patient_id + tenant_id + empresa_id; nunca se busca por nombre.
 */
export async function sincronizarAvatarPaciente(
  db: any,
  input: {
    patientId?: string;
    avatarUrl?: string;
    tenantId?: string;
    empresaId?: string;
  },
) {
  const patientId = String(input?.patientId || "").trim();
  const avatarUrl = String(input?.avatarUrl || "").trim();
  const tenantId = String(input?.tenantId || "").trim();
  const empresaId = String(input?.empresaId || "").trim();

  if (!patientId || !avatarUrl || !tenantId || !empresaId) {
    return { estado: "OMITIDO", motivo: "DATOS_INCOMPLETOS" };
  }
  if (!/^https:\/\//i.test(avatarUrl) || avatarUrl.length > 2000) {
    return { estado: "OMITIDO", motivo: "URL_AVATAR_INVALIDA" };
  }

  const filas = await db.Patient.filter({
    id: patientId,
    tenant_id: tenantId,
    empresa_id: empresaId,
  }, null, 2);
  const pacientes = Array.isArray(filas) ? filas : (filas?.items || []);
  if (pacientes.length !== 1) {
    return { estado: "OMITIDO", motivo: pacientes.length > 1 ? "PACIENTE_AMBIGUO" : "PACIENTE_FUERA_DE_AMBITO" };
  }

  const paciente = pacientes[0];
  const fotoActual = String(paciente.profile_photo || "").trim();
  const origenActual = String(paciente.profile_photo_source || "").trim().toUpperCase();
  if (fotoActual && origenActual !== "ZERNIO") {
    return { estado: "CONSERVADO", motivo: "FOTO_MANUAL_O_NO_CLASIFICADA" };
  }
  if (fotoActual === avatarUrl && origenActual === "ZERNIO") {
    return { estado: "SIN_CAMBIOS", motivo: "AVATAR_YA_SINCRONIZADO" };
  }

  await db.Patient.update(patientId, {
    profile_photo: avatarUrl,
    profile_photo_source: "ZERNIO",
  });
  return { estado: "SINCRONIZADO" };
}
