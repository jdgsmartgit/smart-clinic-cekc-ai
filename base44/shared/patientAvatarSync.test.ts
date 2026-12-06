import { sincronizarAvatarPaciente } from "./patientAvatarSync.ts";

Deno.test("sincroniza avatar HTTPS cuando la ficha no tiene foto", async () => {
  const updates: any[] = [];
  const db = {
    Patient: {
      filter: async () => [{ id: "p1", tenant_id: "t1", empresa_id: "e1", profile_photo: "" }],
      update: async (id: string, patch: any) => updates.push({ id, patch }),
    },
  };
  const result = await sincronizarAvatarPaciente(db, {
    patientId: "p1", avatarUrl: "https://cdn.example/avatar.jpg", tenantId: "t1", empresaId: "e1",
  });
  if (result.estado !== "SINCRONIZADO" || updates.length !== 1 || updates[0].patch.profile_photo !== "https://cdn.example/avatar.jpg") {
    throw new Error("No sincronizó el avatar esperado");
  }
});

Deno.test("conserva la fotografía manual existente", async () => {
  let writes = 0;
  const db = { Patient: {
    filter: async () => [{ id: "p1", tenant_id: "t1", empresa_id: "e1", profile_photo: "https://manual.example/photo.jpg" }],
    update: async () => { writes++; },
  } };
  const result = await sincronizarAvatarPaciente(db, {
    patientId: "p1", avatarUrl: "https://cdn.example/avatar.jpg", tenantId: "t1", empresaId: "e1",
  });
  if (result.motivo !== "FOTO_MANUAL_O_NO_CLASIFICADA" || writes !== 0) throw new Error("Sobrescribió una fotografía manual");
});

Deno.test("actualiza una foto sincronizada previamente desde Zernio", async () => {
  const updates: any[] = [];
  const db = { Patient: {
    filter: async () => [{ id: "p1", tenant_id: "t1", empresa_id: "e1", profile_photo: "https://cdn.example/old.jpg", profile_photo_source: "ZERNIO" }],
    update: async (id: string, patch: any) => updates.push({ id, patch }),
  } };
  const result = await sincronizarAvatarPaciente(db, {
    patientId: "p1", avatarUrl: "https://cdn.example/new.jpg", tenantId: "t1", empresaId: "e1",
  });
  if (result.estado !== "SINCRONIZADO" || updates[0]?.patch.profile_photo !== "https://cdn.example/new.jpg" || updates[0]?.patch.profile_photo_source !== "ZERNIO") {
    throw new Error("No actualizó el avatar administrado por Zernio");
  }
});

Deno.test("rechaza URL insegura y paciente fuera de ámbito", async () => {
  let writes = 0;
  const db = { Patient: {
    filter: async () => [],
    update: async () => { writes++; },
  } };
  const invalid = await sincronizarAvatarPaciente(db, {
    patientId: "p1", avatarUrl: "http://cdn.example/avatar.jpg", tenantId: "t1", empresaId: "e1",
  });
  const missing = await sincronizarAvatarPaciente(db, {
    patientId: "p1", avatarUrl: "https://cdn.example/avatar.jpg", tenantId: "t1", empresaId: "e1",
  });
  if (invalid.motivo !== "URL_AVATAR_INVALIDA" || missing.motivo !== "PACIENTE_FUERA_DE_AMBITO" || writes !== 0) {
    throw new Error("No aplicó las validaciones de seguridad");
  }
});
