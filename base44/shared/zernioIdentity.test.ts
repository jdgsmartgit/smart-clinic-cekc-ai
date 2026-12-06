import { processZernioEvent, MAX_INDEX_WAITS, isRecoveryEligibleStatus, collectRecoverableEvents } from "./zernioEventProcessor.ts";
import { extractConversationIdentity, resolveEventConversation, platformFallbackAllowed } from "./zernioIdentity.ts";

const INTERNAL_WA = "6afcc77c766e6d5dcfd1ab63";
const INTERNAL_IG = "6b022b3d94e9008a33ebc9f5";
const PLATFORM_WA = "573145944620";
const PLATFORM_IG = "1704057527800848";
const TENANT = "69cfb3cd04d115e0f255f6a2";
const OTRO_TENANT = "69cfb3cd04d115e0f255f999";
const PROFILE = "6ae5156621eb1b7583509b0d";
const CUENTA_WA = "6afcc752f863b15e49527e3d";
const CUENTA_IG = "6ae5176567ed98e5d9937913";
const AD_ID = "120210000000000001";

function matches(row: any, query: any) {
  return Object.entries(query || {}).every(([key, value]: any) => {
    if (value && typeof value === "object" && "$in" in value) return value.$in.includes(row[key]);
    return row[key] === value;
  });
}

function mockDb({ events = [], conversations = [], claimFails = false, hooks = {} }: any = {}) {
  const state: any = {
    events: events.map((e: any) => ({ ...e })),
    conversations: conversations.map((c: any) => ({ ...c })),
    conversationWrites: [] as any[],
    inboxSignals: [] as any[],
    filters: 0,
  };
  const db: any = {
    ZernioWebhookEvent: {
      filter: async (query: any) => state.events.filter((e: any) => matches(e, query)).map((e: any) => ({ ...e })),
      update: async (id: string, patch: any) => {
        const row = state.events.find((e: any) => e.id === id);
        if (row) Object.assign(row, patch);
        return row;
      },
      updateMany: async (query: any, data: any) => {
        const rows = state.events.filter((e: any) => matches(e, query));
        if (claimFails) return { success: true, updated: 0 };
        rows.forEach((r: any) => Object.assign(r, data.$set || {}));
        return { success: true, updated: rows.length };
      },
    },
    ZernioConversacion: {
      filter: async (query: any) => {
        state.filters++;
        const rows = state.conversations.filter((c: any) => matches(c, query)).map((c: any) => ({ ...c }));
        if (hooks.afterConversationFilter) await hooks.afterConversationFilter(state);
        return rows;
      },
      update: async (id: string, patch: any) => {
        const row = state.conversations.find((c: any) => c.id === id);
        state.conversationWrites.push({ id, patch });
        if (row) Object.assign(row, patch);
        if (hooks.afterConversationUpdate) await hooks.afterConversationUpdate(state);
        return row;
      },
      updateMany: async (query: any, data: any) => {
        const rows = state.conversations.filter((c: any) => matches(c, query));
        rows.forEach((row: any) => Object.assign(row, data.$set || {}));
        state.conversationWrites.push({ query, patch: data.$set, matched: rows.length });
        return { success: true, updated: rows.length };
      },
    },
    ZernioInboxSignal: {
      filter: async (query: any) => state.inboxSignals.filter((row: any) => matches(row, query)).map((row: any) => ({ ...row })),
      create: async (record: any) => {
        const row = { id: `signal-${state.inboxSignals.length + 1}`, ...record };
        state.inboxSignals.push(row);
        return row;
      },
    },
    ConfiguracionSLA: { filter: async () => [] },
    CicloAtencionSLA: {
      filter: async () => [],
      create: async (record: any) => ({ id: "sla-test", ...record }),
      updateMany: async () => ({ success: true, updated: 0 }),
    },
  };
  return { db, state };
}

function eventRecord(overrides: any = {}) {
  return {
    id: "evt-1",
    tenant_id: TENANT,
    profile_id: PROFILE,
    account_id: CUENTA_WA,
    canal: "whatsapp",
    event_type: "message.received",
    conversation_id: INTERNAL_WA,
    platform_conversation_id: PLATFORM_WA,
    conversation_id_source: "INTERNAL",
    zernio_message_id: "msg-zernio-test",
    platform_message_id: "wamid-platform-test",
    mensaje_direccion: "incoming",
    mensaje_enviado_en: "2026-11-24T20:17:35.000Z",
    mensaje_texto: "Mensaje de prueba",
    mensaje_texto_presente: true,
    mensaje_adjuntos: [],
    referral_ad_id: AD_ID,
    referral_ref: "",
    referral_source: "ADS",
    referral_type: "OPEN_THREAD",
    processing_status: "RECEIVED",
    processing_attempts: 0,
    index_wait_count: 0,
    next_attempt_at: "",
    ...overrides,
  };
}

function conversationRecord(overrides: any = {}) {
  return {
    id: "conv-1",
    tenant_id: TENANT,
    profile_id: PROFILE,
    conversacion_id: INTERNAL_WA,
    cuenta_id: CUENTA_WA,
    canal: "whatsapp",
    meta_ad_id: "",
    ...overrides,
  };
}

function eventIG(overrides: any = {}) {
  return eventRecord({
    canal: "instagram",
    account_id: CUENTA_IG,
    conversation_id: INTERNAL_IG,
    platform_conversation_id: PLATFORM_IG,
    ...overrides,
  });
}

function conversationIG(overrides: any = {}) {
  return conversationRecord({
    id: "conv-ig",
    conversacion_id: PLATFORM_IG,
    cuenta_id: CUENTA_IG,
    canal: "instagram",
    ...overrides,
  });
}

/** Simula que otra reclamación tomó el evento (recuperación + nuevo procesador). */
function takeOver(state: any) {
  state.events[0].processing_status = "PROCESSING";
  state.events[0].processor_token = "token-B";
  state.events[0].processing_started_at = new Date().toISOString();
  state.events[0].processing_attempts = 2;
}

function expect(condition: any, message: string) {
  if (!condition) throw new Error(message);
}

/* ------------------------------- Contrato de identidad ------------------------------- */

Deno.test("extrae el id interno y el de plataforma del mensaje de WhatsApp", () => {
  const identity = extractConversationIdentity({
    event: "message.received",
    message: { conversationId: INTERNAL_WA, platformMessageId: "wamid.X" },
    conversation: { id: INTERNAL_WA, platformConversationId: PLATFORM_WA, participantId: PLATFORM_WA, contactId: "ct-1" },
    account: { accountId: CUENTA_WA, platform: "whatsapp" },
  });
  expect(identity.internalId === INTERNAL_WA, "El id interno debe venir de conversation.id / message.conversationId");
  expect(identity.platformConversationId === PLATFORM_WA, "El id de plataforma debe venir de platformConversationId");
  expect(identity.participantId === PLATFORM_WA, "El participantId es un identificador de plataforma");
  expect(identity.source === "INTERNAL", "La fuente debe ser INTERNAL");
});

Deno.test("extrae identidad de referral.received y conversation.started", () => {
  const referral = extractConversationIdentity({
    event: "referral.received",
    referral: { ref: "spring-campaign", source: "SHORTLINK" },
    conversation: { id: INTERNAL_IG, platformConversationId: PLATFORM_IG },
  });
  const started = extractConversationIdentity({
    event: "conversation.started",
    conversation: { id: INTERNAL_IG, platformConversationId: PLATFORM_IG, platform: "instagram" },
  });
  expect(referral.internalId === INTERNAL_IG && referral.source === "INTERNAL", "referral.received debe resolver el id interno");
  expect(started.internalId === INTERNAL_IG && started.source === "INTERNAL", "conversation.started debe resolver el id interno");
});

Deno.test("sin id interno marca PLATFORM_ONLY o MISSING y nunca lo sustituye", () => {
  const soloPlataforma = extractConversationIdentity({
    conversation: { platformConversationId: PLATFORM_WA, participantId: PLATFORM_WA },
  });
  const sinNada = extractConversationIdentity({ conversation: {} });
  expect(soloPlataforma.internalId === "" && soloPlataforma.source === "PLATFORM_ONLY", "Sin id interno no debe inventarse uno");
  expect(sinNada.source === "MISSING", "Sin identificadores la fuente debe ser MISSING");
});

Deno.test("resolveEventConversation distingue contrato nuevo, registros previos y devuelve el id de plataforma", () => {
  const nuevo = resolveEventConversation({ conversation_id: INTERNAL_WA, platform_conversation_id: PLATFORM_WA, conversation_id_source: "INTERNAL" });
  expect(nuevo.strategy === "INTERNAL" && nuevo.internalId === INTERNAL_WA, "Contrato nuevo → INTERNAL");
  expect(nuevo.platformId === PLATFORM_WA, "El id de plataforma debe exponerse como alternativa");
  expect(resolveEventConversation({ conversation_id: PLATFORM_WA, platform_conversation_id: "", conversation_id_source: "" }).strategy === "LEGACY_UNVERIFIED", "Registro previo → LEGACY_UNVERIFIED");
  expect(resolveEventConversation({ conversation_id: "", platform_conversation_id: PLATFORM_WA, conversation_id_source: "PLATFORM_ONLY" }).strategy === "PLATFORM_ONLY", "Solo plataforma → PLATFORM_ONLY");
  expect(resolveEventConversation({ conversation_id: "", platform_conversation_id: "", conversation_id_source: "MISSING" }).strategy === "MISSING", "Sin ids → MISSING");
});

Deno.test("el id de plataforma solo es clave de conversación en Instagram", () => {
  expect(platformFallbackAllowed("instagram"), "Instagram sí");
  expect(!platformFallbackAllowed("whatsapp"), "WhatsApp no: es el teléfono del paciente");
  expect(!platformFallbackAllowed(""), "Sin canal no se admite");
});

/* --------------------------------- Procesador --------------------------------- */

Deno.test("1. atribuye con el id interno correcto en WhatsApp", async () => {
  const { db, state } = mockDb({ events: [eventRecord()], conversations: [conversationRecord()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.attribution === "PAID_AD", "Debe procesar y atribuir");
  expect(result.resolution === "INTERNAL", "La primera vía es el id interno");
  expect(state.conversations[0].meta_ad_id === AD_ID, "Debe guardar el anuncio en la conversación");
  expect(state.events[0].processing_status === "PROCESSED" && state.events[0].processing_attempts === 1, "El evento debe quedar PROCESSED en un intento");
  expect(state.events[0].processor_token === "", "El cierre libera el token de fencing");
});

Deno.test("10. atribuye también en Instagram", async () => {
  const { db, state } = mockDb({
    events: [eventIG({ conversation_id: INTERNAL_IG })],
    conversations: [conversationRecord({ id: "conv-ig", conversacion_id: INTERNAL_IG, cuenta_id: CUENTA_IG, canal: "instagram" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && state.conversations[0].meta_ad_id, "Instagram debe atribuir igual que WhatsApp");
});

Deno.test("11. Instagram sin id interno indexado resuelve por id de plataforma", async () => {
  const { db, state } = mockDb({ events: [eventIG()], conversations: [conversationIG()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.resolution === "PLATFORM", "Debe resolver por el id del hilo de Instagram");
  expect(state.conversations[0].meta_ad_id === AD_ID, "Debe aplicar la atribución a la fila correcta");
  expect(state.conversations.length === 1, "No debe crear ni duplicar filas");
});

Deno.test("12. WhatsApp nunca asocia por id de plataforma (teléfono)", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: "6b00000000000000000000ff", platform_conversation_id: PLATFORM_WA })],
    conversations: [conversationRecord({ conversacion_id: PLATFORM_WA })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && result.reason === "CONVERSATION_NOT_FOUND", "Debe esperar indexación, no asociar por teléfono");
  expect(state.conversationWrites.length === 0, "No debe escribir atribución");
});

Deno.test("2. un id de contacto enviado como conversación no atribuye ni reintenta", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: PLATFORM_WA, platform_conversation_id: "", conversation_id_source: "" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "FAILED" && result.reason === "CONVERSATION_IDENTITY_UNRESOLVED", "Debe fallar de forma controlada");
  expect(!state.events[0].next_attempt_at && state.events[0].processing_attempts === 0, "No debe programar reintentos ni consumir intentos");
  expect(state.conversationWrites.length === 0, "No debe escribir atribución");
});

Deno.test("2b. solo con id de plataforma en WhatsApp tampoco atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: "", platform_conversation_id: PLATFORM_WA, conversation_id_source: "PLATFORM_ONLY" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_IDENTITY_UNRESOLVED" && state.conversationWrites.length === 0, "No debe usar el teléfono como conversación");
});

Deno.test("3. conversación no indexada no consume intentos y se recupera tras sincronizar", async () => {
  const { db, state } = mockDb({ events: [eventIG()], conversations: [] });

  const primero: any = await processZernioEvent(db, state.events[0]);
  expect(primero.status === "PENDING" && primero.reason === "CONVERSATION_NOT_FOUND", "Debe esperar la indexación");
  expect(state.events[0].processing_attempts === 0, "No debe consumir intentos de procesamiento");
  expect(state.events[0].index_wait_count === 1, "Debe contabilizar la espera en su propio contador");
  expect(Boolean(state.events[0].next_attempt_at), "Debe programar la siguiente espera");

  // Sincronización exitosa: la conversación aparece indexada por su id de plataforma
  // y el índice libera la espera (next_attempt_at vacío).
  state.conversations.push(conversationIG());
  state.events[0].next_attempt_at = "";

  const segundo: any = await processZernioEvent(db, state.events[0]);
  expect(segundo.status === "PROCESSED" && segundo.resolution === "PLATFORM", "La recuperación posterior debe atribuir");
  expect(state.conversations[0].meta_ad_id === AD_ID, "Debe aplicar la atribución");
  expect(state.events[0].processing_attempts === 1, "Consume un único intento real al resolverse");
});

Deno.test("13. espera agotada pasa a fallo definitivo sin reintentos", async () => {
  const { db, state } = mockDb({
    events: [eventIG({ index_wait_count: MAX_INDEX_WAITS })],
    conversations: [],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "FAILED" && result.reason === "CONVERSATION_NOT_INDEXED", "Debe cerrar como definitivo");
  expect(!state.events[0].next_attempt_at && state.events[0].processing_attempts === 0, "No debe reintentarse ni consumir intentos");
});

Deno.test("4. coincidencia ambigua no atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord({ asignado_user_id: "user-A" }), conversationRecord({ id: "conv-2", asignado_user_id: "user-B" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "AMBIGUOUS_CONVERSATION_ASSIGNMENT", "Debe rechazar conversaciones con responsables incompatibles");
  expect(state.conversationWrites.length === 0, "No debe atribuir con ambigüedad");
});

Deno.test("14. un error definitivo no se reintenta automáticamente", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord({ asignado_user_id: "user-A" }), conversationRecord({ id: "conv-2", asignado_user_id: "user-B" })],
  });
  await processZernioEvent(db, state.events[0]);
  expect(state.events[0].processing_status === "FAILED", "Debe quedar FAILED");

  const reintento: any = await processZernioEvent(db, state.events[0]);
  expect(reintento.status === "FAILED" && reintento.reason === "AMBIGUOUS_CONVERSATION_ASSIGNMENT", "Un FAILED no se reprocesa");
  expect(state.conversationWrites.length === 0 && !state.events[0].next_attempt_at, "Sin escrituras ni nueva espera");
});

Deno.test("5. evento sin metadata de atribución se procesa sin buscar conversación", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ event_type: "conversation.started", referral_ad_id: "", referral_ref: "" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.attribution === "NONE", "Sin atribución obligatoria debe procesarse");
  expect(state.filters === 0 && state.conversationWrites.length === 0, "No debe consultar ni escribir el CRM");
});

Deno.test("6. evento duplicado ya procesado no se reprocesa", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ processing_status: "PROCESSED", processing_attempts: 1 })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.duplicate === true, "Debe reconocer el duplicado");
  expect(state.conversationWrites.length === 0 && state.events[0].processing_attempts === 1, "No debe volver a atribuir");
});

Deno.test("7. tenant incorrecto no atribuye ni escribe en otra clínica", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ tenant_id: OTRO_TENANT })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_NOT_FOUND", "La búsqueda queda aislada por tenant");
  expect(state.conversationWrites.length === 0 && !state.conversations[0].meta_ad_id, "No debe escribir en la conversación de otro tenant");
});

Deno.test("7b. el id de plataforma de otra clínica no asocia", async () => {
  const { db, state } = mockDb({
    events: [eventIG({ tenant_id: OTRO_TENANT })],
    conversations: [conversationIG()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && state.conversationWrites.length === 0, "La alternativa también queda aislada por tenant");
  expect(!state.conversations[0].meta_ad_id, "La fila de la otra clínica queda intacta");
});

Deno.test("8a. perfil incorrecto no atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ profile_id: "perfil-ajeno" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_NOT_FOUND" && state.conversationWrites.length === 0, "El perfil acota la búsqueda");
});

Deno.test("8b. cuenta incorrecta no atribuye aunque el id coincida", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ account_id: CUENTA_IG })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && result.reason === "CONVERSATION_NOT_FOUND", "Una cuenta distinta no debe coincidir; queda pendiente de indexación correcta");
  expect(state.conversationWrites.length === 0, "No debe atribuir fuera de la cuenta del evento");
});

Deno.test("8c. canal distinto no atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord({ canal: "instagram" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && result.reason === "CONVERSATION_NOT_FOUND" && state.conversationWrites.length === 0, "Un canal distinto no debe coincidir ni recibir escrituras");
});

Deno.test("8d. la alternativa por plataforma exige cuenta verificable", async () => {
  const { db, state } = mockDb({
    events: [eventIG({ account_id: CUENTA_WA })],
    conversations: [conversationIG()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && result.reason === "CONVERSATION_NOT_FOUND" && state.conversationWrites.length === 0, "Una coincidencia de id sin la cuenta correcta no basta");
});

Deno.test("sin identificador de conversación no agota reintentos", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: "", platform_conversation_id: "", conversation_id_source: "MISSING" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "MISSING_CONVERSATION_ID" && state.events[0].processing_attempts === 0, "Debe ser terminal sin consumir intentos");
  expect(!state.events[0].next_attempt_at, "No debe programar reintentos");
});

Deno.test("evento previo al contrato con id interno sigue atribuyendo", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: INTERNAL_WA, platform_conversation_id: "", conversation_id_source: "" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && state.conversations[0].meta_ad_id, "La coincidencia exacta previa debe seguir funcionando");
});

/* ------------------------------ Concurrencia y fencing ------------------------------ */

Deno.test("reclamación concurrente no procesa dos veces", async () => {
  const { db, state } = mockDb({ events: [eventRecord()], conversations: [conversationRecord()], claimFails: true });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONCURRENT_CLAIM", "Solo una invocación puede reclamar el evento");
  expect(state.conversationWrites.length === 0, "No debe atribuir sin reclamación");
});

Deno.test("15. fencing: un procesador desplazado no escribe ni cierra el evento", async () => {
  let armed = true;
  const { db, state } = mockDb({
    events: [eventIG()],
    conversations: [conversationIG()],
    hooks: {
      afterConversationFilter: (s: any) => {
        if (!armed) return;
        armed = false;
        takeOver(s);
      },
    },
  });

  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CLAIM_LOST", "Debe detectar que perdió la reclamación antes de escribir");
  expect(result.status !== "PROCESSED", "No debe declararse procesado");
  expect(state.conversationWrites.length === 0, "No debe sobrescribir la conversación");
  expect(state.events[0].processor_token === "token-B" && state.events[0].processing_status === "PROCESSING", "La reclamación nueva sigue vigente");
});

Deno.test("P1.4: FAILED y estados cerrados quedan fuera de recuperación automática", async () => {
  expect(isRecoveryEligibleStatus("RECEIVED"), "RECEIVED puede recuperarse");
  expect(isRecoveryEligibleStatus("PENDING"), "PENDING puede recuperarse");
  expect(!isRecoveryEligibleStatus("FAILED"), "FAILED requiere revisión manual");
  expect(!isRecoveryEligibleStatus("PROCESSED"), "PROCESSED no se reabre");
  expect(!isRecoveryEligibleStatus("IGNORED"), "IGNORED no se reabre");

  const old = "2026-11-20T00:00:00.000Z";
  const { db, state } = mockDb({ events: [
    eventRecord({ id: "evt-received", processing_status: "RECEIVED", received_at: old, created_date: old }),
    eventRecord({ id: "evt-pending", processing_status: "PENDING", received_at: old, created_date: old }),
    eventRecord({ id: "evt-failed", processing_status: "FAILED", received_at: old, created_date: old, last_error_code: "CONVERSATION_NOT_FOUND", next_attempt_at: "" }),
    eventRecord({ id: "evt-processed", processing_status: "PROCESSED", received_at: old, created_date: old }),
  ] });
  const selected = await collectRecoverableEvents(db, 20);
  expect(selected.length === 2, "Solo dos eventos elegibles deben seleccionarse");
  expect(selected.every((item: any) => item.processing_status === "RECEIVED" || item.processing_status === "PENDING"), "No se filtran estados cerrados");
  const failed = state.events.find((item: any) => item.id === "evt-failed");
  expect(failed.processing_status === "FAILED" && failed.last_error_code === "CONVERSATION_NOT_FOUND", "El FAILED permanece intacto");
});

Deno.test("16. fencing: si el cierre no aplica, el evento no se declara procesado", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord()],
    hooks: { afterConversationUpdate: (s: any) => takeOver(s) },
  });

  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "FINALIZE_CONFLICT", "El cierre exige el token vigente");
  expect(result.status !== "PROCESSED", "No puede declarar éxito un procesador antiguo");
  expect(state.events[0].processing_status === "PROCESSING" && state.events[0].processor_token === "token-B", "El resultado del procesador nuevo prevalece");
});