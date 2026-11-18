import { processZernioEvent } from "./zernioEventProcessor.ts";
import { extractConversationIdentity, resolveEventConversation } from "./zernioIdentity.ts";

const INTERNAL_WA = "6afcc77c766e6d5dcfd1ab63";
const INTERNAL_IG = "1701553218240002";
const PLATFORM_WA = "573145944620";
const TENANT = "69cfb3cd04d115e0f255f6a2";
const OTRO_TENANT = "69cfb3cd04d115e0f255f999";
const PROFILE = "6ae5156621eb1b7583509b0d";
const CUENTA_WA = "6afcc752f863b15e49527e3d";
const CUENTA_IG = "6ae5176567ed98e5d9937913";

function matches(row: any, query: any) {
  return Object.entries(query || {}).every(([key, value]: any) => {
    if (value && typeof value === "object" && "$in" in value) return value.$in.includes(row[key]);
    return row[key] === value;
  });
}

function mockDb({ events = [], conversations = [], claimFails = false }: any) {
  const state: any = {
    events: events.map((e: any) => ({ ...e })),
    conversations: conversations.map((c: any) => ({ ...c })),
    conversationWrites: [] as any[],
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
        return state.conversations.filter((c: any) => matches(c, query)).map((c: any) => ({ ...c }));
      },
      update: async (id: string, patch: any) => {
        const row = state.conversations.find((c: any) => c.id === id);
        state.conversationWrites.push({ id, patch });
        if (row) Object.assign(row, patch);
        return row;
      },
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
    referral_ad_id: "120210000000000001",
    referral_ref: "",
    referral_source: "ADS",
    referral_type: "OPEN_THREAD",
    processing_status: "RECEIVED",
    processing_attempts: 0,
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
    conversation: { id: INTERNAL_IG, platformConversationId: "t_10000000000000001" },
  });
  const started = extractConversationIdentity({
    event: "conversation.started",
    conversation: { id: INTERNAL_IG, platformConversationId: "t_10000000000000001", platform: "instagram" },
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

Deno.test("resolveEventConversation distingue contrato nuevo y registros previos", () => {
  expect(resolveEventConversation({ conversation_id: INTERNAL_WA, platform_conversation_id: PLATFORM_WA, conversation_id_source: "INTERNAL" }).strategy === "INTERNAL", "Contrato nuevo → INTERNAL");
  expect(resolveEventConversation({ conversation_id: PLATFORM_WA, platform_conversation_id: "", conversation_id_source: "" }).strategy === "LEGACY_UNVERIFIED", "Registro previo → LEGACY_UNVERIFIED");
  expect(resolveEventConversation({ conversation_id: "", platform_conversation_id: PLATFORM_WA, conversation_id_source: "PLATFORM_ONLY" }).strategy === "PLATFORM_ONLY", "Solo plataforma → PLATFORM_ONLY");
  expect(resolveEventConversation({ conversation_id: "", platform_conversation_id: "", conversation_id_source: "MISSING" }).strategy === "MISSING", "Sin ids → MISSING");
});

/* --------------------------------- Procesador --------------------------------- */

Deno.test("1. atribuye con el id interno correcto en WhatsApp", async () => {
  const { db, state } = mockDb({ events: [eventRecord()], conversations: [conversationRecord()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.attribution === "PAID_AD", "Debe procesar y atribuir");
  expect(state.conversations[0].meta_ad_id === "120210000000000001", "Debe guardar el anuncio en la conversación");
  expect(state.events[0].processing_status === "PROCESSED" && state.events[0].processing_attempts === 1, "El evento debe quedar PROCESSED en un intento");
});

Deno.test("10. atribuye también en Instagram", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ canal: "instagram", account_id: CUENTA_IG, conversation_id: INTERNAL_IG, platform_conversation_id: "t_10000000000000001" })],
    conversations: [conversationRecord({ id: "conv-ig", conversacion_id: INTERNAL_IG, cuenta_id: CUENTA_IG, canal: "instagram" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && state.conversations[0].meta_ad_id, "Instagram debe atribuir igual que WhatsApp");
});

Deno.test("2. un id de contacto enviado como conversación no atribuye ni reintenta", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: PLATFORM_WA, platform_conversation_id: "", conversation_id_source: "" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "FAILED" && result.reason === "CONVERSATION_IDENTITY_UNRESOLVED", "Debe fallar de forma controlada");
  expect(state.events[0].processing_attempts === 1 && !state.events[0].next_attempt_at, "No debe programar reintentos");
  expect(state.conversationWrites.length === 0, "No debe escribir atribución");
});

Deno.test("2b. solo con id de plataforma tampoco atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: "", platform_conversation_id: PLATFORM_WA, conversation_id_source: "PLATFORM_ONLY" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_IDENTITY_UNRESOLVED" && state.conversationWrites.length === 0, "No debe usar el teléfono como conversación");
});

Deno.test("3. conversación inexistente con id interno válido sí reintenta", async () => {
  const { db, state } = mockDb({ events: [eventRecord()], conversations: [] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PENDING" && result.reason === "CONVERSATION_NOT_FOUND", "Debe reintentar cuando el CRM aún no tiene la conversación");
  expect(Boolean(state.events[0].next_attempt_at), "Debe programar el siguiente intento");
});

Deno.test("4. coincidencia ambigua no atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord(), conversationRecord({ id: "conv-2" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "AMBIGUOUS_CONVERSATION", "Debe rechazar coincidencias ambiguas");
  expect(state.conversationWrites.length === 0, "No debe atribuir con ambigüedad");
});

Deno.test("5. evento sin metadata de atribución se procesa sin buscar conversación", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ referral_ad_id: "", referral_ref: "" })],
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
  expect(result.reason === "CONVERSATION_ACCOUNT_MISMATCH", "Debe validar el ámbito de cuenta");
  expect(state.conversationWrites.length === 0, "No debe atribuir fuera de la cuenta del evento");
});

Deno.test("8c. canal distinto no atribuye", async () => {
  const { db, state } = mockDb({
    events: [eventRecord()],
    conversations: [conversationRecord({ canal: "instagram" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_CHANNEL_MISMATCH" && state.conversationWrites.length === 0, "Debe validar el canal");
});

Deno.test("sin identificador de conversación no agota reintentos", async () => {
  const { db, state } = mockDb({
    events: [eventRecord({ conversation_id: "", platform_conversation_id: "", conversation_id_source: "MISSING" })],
    conversations: [conversationRecord()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "MISSING_CONVERSATION_ID" && state.events[0].processing_attempts === 1, "Debe ser terminal en el primer intento");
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

Deno.test("reclamación concurrente no procesa dos veces", async () => {
  const { db, state } = mockDb({ events: [eventRecord()], conversations: [conversationRecord()], claimFails: true });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONCURRENT_CLAIM", "Solo una invocación puede reclamar el evento");
  expect(state.conversationWrites.length === 0, "No debe atribuir sin reclamación");
});