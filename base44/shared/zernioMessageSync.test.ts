import { processZernioEvent, MAX_SYNC_RETRIES, seleccionarConversacionCanonica } from "./zernioEventProcessor.ts";
import {
  extraerMensajeEntrante,
  evaluarGateRespuestaAutomatica,
  coincideIdentidadSenalEvento,
  resolverThreadControlDesdeListado,
  compararMensajeEntrante,
  normalizarInstante,
} from "./zernioIdentity.ts";
import { resolverWorkspacePorCuenta, zonaHorariaTenant } from "./zernioWorkspace.ts";
import { normalizarMensaje } from "./zernioApi.ts";
import { sincronizarIndice, estadoIndice, resumenIndice } from "./zernioInbox.ts";

const TENANT = "69cfb3cd04d115e0f255f6a2";
const OTRO_TENANT = "69cfb3cd04d115e0f255f999";
const PROFILE = "6ae5156621eb1b7583509b0d";
const CUENTA_WA = "6afcc752f863b15e49527e3d";
const CUENTA_IG = "6ae5176567ed98e5d9937913";
const CONV_WA = "6afcc77c766e6d5dcfd1ab63";
const CONV_IG = "1373224051043091";
const AD_ID = "120210000000000001";

function expect(condition: any, message: string) {
  if (!condition) throw new Error(message);
}

function matches(row: any, query: any) {
  return Object.entries(query || {}).every(([key, value]: any) => {
    if (value && typeof value === "object" && "$in" in value) return value.$in.includes(row[key]);
    if (value === "" && (row[key] === undefined || row[key] === null)) return true;
    return row[key] === value;
  });
}

/** Mock con semántica de compare-and-set: solo escribe si la guarda sigue coincidiendo. */
function mockDb({ events = [], conversations = [], workspaces = [], hooks = {} }: any = {}) {
  const state: any = {
    events: events.map((e: any) => ({ ...e })),
    conversations: conversations.map((c: any) => ({ ...c })),
    workspaces: workspaces.map((w: any) => ({ ...w })),
    conversationWrites: [] as any[],
    retries: 0,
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
        rows.forEach((r: any) => Object.assign(r, data.$set || {}));
        return { success: true, updated: rows.length };
      },
    },
    ZernioConversacion: {
      filter: async (query: any) => {
        const rows = state.conversations.filter((c: any) => matches(c, query)).map((c: any) => ({ ...c }));
        if (hooks.afterConversationFilter) await hooks.afterConversationFilter(state);
        return rows;
      },
      update: async (id: string, patch: any) => {
        const row = state.conversations.find((c: any) => c.id === id);
        state.conversationWrites.push({ id, patch });
        if (row) Object.assign(row, patch, { updated_date: new Date().toISOString() });
        return row;
      },
      updateMany: async (query: any, data: any) => {
        const rows = state.conversations.filter((c: any) => matches(c, query));
        if (!rows.length) state.retries++;
        rows.forEach((r: any) => {
          Object.assign(r, data.$set || {});
          r.updated_date = new Date(Date.now() + Math.random()).toISOString();
        });
        state.conversationWrites.push({ query, patch: data.$set, matched: rows.length });
        return { success: true, updated: rows.length };
      },
    },
    ZernioWorkspace: {
      filter: async (query: any) => state.workspaces.filter((w: any) => matches(w, query)).map((w: any) => ({ ...w })),
    },
  };
  return { db, state };
}

function conversation(overrides: any = {}) {
  return {
    id: "conv-1",
    tenant_id: TENANT,
    profile_id: PROFILE,
    conversacion_id: CONV_WA,
    cuenta_id: CUENTA_WA,
    canal: "whatsapp",
    ultimo_mensaje: "hola",
    ultima_actividad: "2026-11-20T10:00:00.000Z",
    ultimo_mensaje_id: "wamid.viejo",
    ultimo_mensaje_enviado_en: "2026-11-20T10:00:00.000Z",
    asignado_user_id: "",
    meta_ad_id: "",
    updated_date: "2026-11-20T10:00:00.000Z",
    ...overrides,
  };
}

function event(overrides: any = {}) {
  return {
    id: "evt-1",
    tenant_id: TENANT,
    profile_id: PROFILE,
    account_id: CUENTA_WA,
    canal: "whatsapp",
    event_type: "message.received",
    conversation_id: CONV_WA,
    platform_conversation_id: "573145944620",
    conversation_id_source: "INTERNAL",
    platform_message_id: "wamid.nuevo",
    message_id: "wamid.nuevo",
    mensaje_texto: "Hola, quiero una cita",
    mensaje_texto_presente: true,
    mensaje_direccion: "incoming",
    mensaje_enviado_en: "2026-11-24T20:17:35.000Z",
    mensaje_adjuntos: [],
    metadata_standby: false,
    referral_ad_id: "",
    referral_ref: "",
    processing_status: "RECEIVED",
    processing_attempts: 0,
    index_wait_count: 0,
    next_attempt_at: "",
    ...overrides,
  };
}

function eventoIG(overrides: any = {}) {
  return event({
    id: "evt-ig",
    canal: "instagram",
    account_id: CUENTA_IG,
    conversation_id: CONV_IG,
    platform_conversation_id: CONV_IG,
    ...overrides,
  });
}

function conversacionIG(overrides: any = {}) {
  return conversation({
    id: "conv-ig",
    conversacion_id: CONV_IG,
    cuenta_id: CUENTA_IG,
    canal: "instagram",
    ultimo_mensaje_id: "ig.viejo",
    ...overrides,
  });
}

/* ------------------------------ Contrato del mensaje ------------------------------ */

Deno.test("normaliza sentAt a ISO UTC y distingue epoch de segundos y milisegundos", () => {
  const ISO = "2026-11-24T20:17:35.000Z";
  const ms = Date.parse(ISO);
  expect(normalizarInstante(ISO) === ISO, "ISO con zona");
  expect(normalizarInstante(ms / 1000) === ISO, "epoch en segundos");
  expect(normalizarInstante(ms) === ISO, "epoch en milisegundos");
  expect(normalizarInstante(String(ms)) === ISO, "epoch como cadena");
  expect(normalizarInstante("") === "" && normalizarInstante(null) === "", "sin fecha no se inventa una");
});

Deno.test("extrae el mensaje entrante y conserva texto vacío como presente", () => {
  const conTexto = extraerMensajeEntrante({
    message: {
      id: "msg-1",
      platformMessageId: "wamid.1",
      conversationId: CONV_WA,
      direction: "incoming",
      text: "Hola",
      sentAt: "2026-11-24T20:17:35.000Z",
      sender: { name: "Ana" },
      attachments: [{ type: "image", url: "https://cdn.zernio.com/x.jpg" }],
    },
    metadata: { standby: true },
  });
  expect(conTexto.platformMessageId === "wamid.1" && conTexto.zernioMessageId === "msg-1", "ids separados");
  expect(conTexto.text === "Hola" && conTexto.textProvided === true, "texto presente");
  expect(conTexto.attachments.length === 1 && conTexto.attachments[0].es_temporal === true, "adjunto marcado temporal");
  expect(conTexto.standby === true, "standby detectado");

  const vacio = extraerMensajeEntrante({ message: { id: "msg-2", text: "" } });
  expect(vacio.text === "" && vacio.textProvided === true, "texto vacío es un valor, no ausencia");

  const ausente = extraerMensajeEntrante({ message: { id: "msg-3", attachments: [{ type: "image", url: "https://cdn.zernio.com/y.jpg" }] } });
  expect(ausente.textProvided === false, "sin campo de texto no se inventa contenido");
  expect(ausente.standby === null, "standby ausente permanece desconocido");
  const standbyFalso = extraerMensajeEntrante({ message: { id: "msg-4" }, metadata: { standby: false } });
  expect(standbyFalso.standby === false, "standby false explícito se conserva");
});

Deno.test("ordena mensajes por instante y desempata por id de forma determinista", () => {
  const vigente = { ultimo_mensaje_id: "wamid.b", ultimo_mensaje_enviado_en: "2026-11-24T20:00:00.000Z" };
  expect(compararMensajeEntrante({ id: "wamid.b", sentAt: "2026-11-24T20:00:00.000Z" }, vigente) === "IGUAL", "mismo id → igual");
  expect(compararMensajeEntrante({ id: "wamid.a", sentAt: "2026-11-24T19:59:00.000Z" }, vigente) === "ANTERIOR", "más antiguo");
  expect(compararMensajeEntrante({ id: "wamid.c", sentAt: "2026-11-24T20:01:00.000Z" }, vigente) === "POSTERIOR", "más nuevo");
  expect(compararMensajeEntrante({ id: "wamid.a", sentAt: "2026-11-24T20:00:00.000Z" }, vigente) === "ANTERIOR", "empate resuelto por id");
  expect(compararMensajeEntrante({ id: "wamid.c", sentAt: "2026-11-24T20:00:00.000Z" }, vigente) === "POSTERIOR", "empate resuelto por id (mayor)");
});

Deno.test("Resuelve threadControl desde listado por id, cuenta y plataforma exactos", () => {
  const identidad = { conversationId: CONV_WA, accountId: CUENTA_WA, platform: "whatsapp" };
  const fila = { id: CONV_WA, accountId: CUENTA_WA, platform: "whatsapp", threadControl: "app" };
  const resultado = resolverThreadControlDesdeListado({ data: [fila] }, identidad);
  expect(resultado.threadControl === "app" && resultado.reason === "THREAD_CONTROL_CONFIRMED", "Lee app desde data del listado");

  const otroCanal = resolverThreadControlDesdeListado({ data: [{ ...fila, platform: "instagram" }] }, identidad);
  expect(!otroCanal.threadControl && otroCanal.reason === "THREAD_CONTROL_NOT_FOUND", "No acepta plataforma distinta");
  const otraCuenta = resolverThreadControlDesdeListado({ data: [{ ...fila, accountId: CUENTA_IG }] }, identidad);
  expect(!otraCuenta.threadControl, "No acepta cuenta distinta");
  const otroId = resolverThreadControlDesdeListado({ data: [{ ...fila, id: "otra-conversacion" }] }, identidad);
  expect(!otroId.threadControl, "No acepta conversación distinta");
  const duplicados = resolverThreadControlDesdeListado({ data: [fila, fila] }, identidad);
  expect(!duplicados.threadControl && duplicados.reason === "THREAD_CONTROL_AMBIGUOUS", "Duplicados bloquean");
  const ausente = resolverThreadControlDesdeListado({ data: [{ id: CONV_WA, accountId: CUENTA_WA, platform: "whatsapp" }] }, identidad);
  expect(ausente.threadControl === "app" && ausente.reason === "THREAD_CONTROL_NOT_APPLICABLE_NO_META_AGENT", "Campo omitido por Zernio no bloquea cuentas sin Meta Business Agent");
  const otroAgente = resolverThreadControlDesdeListado({ data: [{ ...fila, threadControl: "other" }] }, identidad);
  expect(otroAgente.threadControl === "other", "Conserva control de otro agente para que el gate lo bloquee");
  const agenteIA = resolverThreadControlDesdeListado({ data: [{ ...fila, threadControl: "ai_agent" }] }, identidad);
  expect(agenteIA.threadControl === "ai_agent", "Conserva control ai_agent para que el gate lo bloquee");
  const valorInvalido = resolverThreadControlDesdeListado({ data: [{ ...fila, threadControl: "unknown" }] }, identidad);
  expect(!valorInvalido.threadControl && valorInvalido.reason === "THREAD_CONTROL_INVALID_VALUE", "Un valor desconocido sigue bloqueado");
  const respuestaInvalida = resolverThreadControlDesdeListado({ error: "fallo" }, identidad);
  expect(!respuestaInvalida.threadControl, "Respuesta sin data bloquea");
});

Deno.test("Gate exige evento exacto y control actual app; standby true es veto y ausencia no bloquea", () => {
  const base = {
    id: "evt-1", tenant_id: TENANT, conversation_id: CONV_WA, account_id: CUENTA_WA,
    canal: "whatsapp", event_type: "message.received", mensaje_direccion: "incoming",
    zernio_message_id: "msg-interno", platform_message_id: "wamid.123",
    metadata_standby_present: true, metadata_standby: false,
  };
  const evaluar = (eventos: any[], overrides: any = {}) => evaluarGateRespuestaAutomatica({
    eventos, tenantId: TENANT, conversationId: CONV_WA, accountId: CUENTA_WA,
    canal: "whatsapp", zernioMessageId: "msg-interno", platformMessageId: "", threadControl: "app", ...overrides,
  });
  expect(evaluar([base]).allowed, "evidencia explícita y control actual app permite");
  expect(!evaluar([{ ...base, metadata_standby: true }]).allowed, "standby true bloquea");
  expect(evaluar([{ ...base, metadata_standby_present: false, metadata_standby: undefined }]).allowed, "standby ausente permite con control app");
  expect(evaluar([{ ...base, metadata_standby_present: undefined, metadata_standby: undefined }]).allowed, "standby desconocido permite con control app");
  expect(evaluar([{ ...base, metadata_standby_present: false, metadata_standby: null }]).allowed, "standby null permite con control app");
  expect(!evaluar([]).allowed, "evento inexistente bloquea");
  expect(!evaluar([{ ...base, zernio_message_id: "otro-id" }]).allowed, "ID interno inconsistente bloquea");
  expect(!evaluar([{ ...base, zernio_message_id: "", platform_message_id: "wamid.123" }]).allowed, "no se cruza ID plataforma con ID interno");
  expect(!evaluar([base], { zernioMessageId: "", platformMessageId: "" }).allowed, "sin IDs tipados bloquea");
  expect(evaluar([{ ...base, zernio_message_id: "", platform_message_id: "wamid.123" }], { zernioMessageId: "", platformMessageId: "wamid.123" }).allowed, "coincidencia de ID plataforma tipado permite");
  expect(!evaluar([{ ...base, tenant_id: OTRO_TENANT }]).allowed, "tenant distinto bloquea");
  expect(!evaluar([base], { threadControl: undefined }).allowed, "control ausente bloquea");
  expect(!evaluar([base], { threadControl: "other" }).allowed, "control de otro agente bloquea");
  expect(!evaluar([base, { ...base, id: "evt-2" }]).allowed, "eventos ambiguos bloquean");
  const eventoInstagram = {
    ...base, id: "evt-ig", canal: "instagram", conversation_id: "zernio-internal-conversation",
    platform_conversation_id: "instagram-platform-conversation", account_id: "ig-account",
    zernio_message_id: "ig-zernio-message", platform_message_id: "ig-platform-message",
  };
  const gateInstagram = evaluarGateRespuestaAutomatica({
    eventos: [eventoInstagram], tenantId: TENANT, conversationId: "instagram-platform-conversation",
    accountId: "ig-account", canal: "instagram", zernioMessageId: "ig-zernio-message",
    platformMessageId: "", threadControl: "app",
  });
  expect(gateInstagram.allowed, "Instagram correlaciona el ID externo de conversación con platform_conversation_id");
});

Deno.test("REST conserva IDs interno y de plataforma en campos separados", () => {
  const normalizado = normalizarMensaje({ id: "msg-zernio-1", platformMessageId: "wamid.123", text: "hola" });
  expect(normalizado.id === "msg-zernio-1" && normalizado.zernioMessageId === "", "id REST genérico no se clasifica como interno");
  expect(normalizado.platformMessageId === "wamid.123", "id de plataforma explícito queda separado");
  const tipado = normalizarMensaje({ id: "rest-id", zernio_message_id: "msg-interno" });
  expect(tipado.id === "rest-id" && tipado.zernioMessageId === "msg-interno", "solo campo interno explícito se tipa");
  const sinPlataforma = normalizarMensaje({ id: "msg-zernio-2", messageId: "opaque-generic" });
  expect(sinPlataforma.platformMessageId === "", "messageId genérico REST no se tipa");
});

Deno.test("ID genérico del sobre no se promueve a ID interno ni de plataforma", () => {
  const payload = { messageId: "ig:opaque:123", conversation: { id: CONV_IG } };
  const entrante = extraerMensajeEntrante(payload);
  expect(entrante.zernioMessageId === "" && entrante.platformMessageId === "", "messageId genérico no se tipa");
});

/* ------------------------------ Sincronización real ------------------------------ */

Deno.test("1. WhatsApp con texto sincroniza el resumen sin atribución publicitaria", async () => {
  const { db, state } = mockDb({ events: [event()], conversations: [conversation()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.resumen === "SINCRONIZADO", "Debe sincronizar");
  expect(result.attribution === "NONE", "Sin referencia no hay atribución");
  expect(state.conversations[0].ultimo_mensaje === "Hola, quiero una cita", "Debe guardar el texto entrante");
  expect(state.conversations[0].ultimo_mensaje_id === "wamid.nuevo", "Debe guardar el id del mensaje");
  expect(state.conversations[0].ultima_actividad === "2026-11-24T20:17:35.000Z", "Debe guardar la fecha real");
  expect(state.events[0].resumen_sincronizado === true, "El evento declara el resumen aplicado");
});

Deno.test("2. Instagram con texto sincroniza el resumen", async () => {
  const { db, state } = mockDb({ events: [eventoIG()], conversations: [conversacionIG()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.resumen === "SINCRONIZADO", "Debe sincronizar en Instagram");
  expect(state.conversations[0].ultimo_mensaje === "Hola, quiero una cita", "Debe guardar el texto");
  expect(state.conversations[0].ultimo_mensaje_direccion === "incoming", "Debe registrar la dirección");
});

Deno.test("message.received incompleto no se marca PROCESSED ni modifica la conversación", async () => {
  const incompleto = event({
    zernio_message_id: "",
    platform_message_id: "",
    mensaje_direccion: "",
    mensaje_enviado_en: "",
    mensaje_texto_presente: false,
    mensaje_adjuntos: [],
  });
  const { db, state } = mockDb({ events: [incompleto], conversations: [conversation()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "FAILED" && result.reason === "INCOMPLETE_MESSAGE_PAYLOAD", "El evento incompleto debe quedar en revisión");
  expect(state.events[0].processing_status === "FAILED", "Nunca debe etiquetarse PROCESSED");
  expect(state.conversationWrites.length === 0, "No debe modificar el resumen");
});

Deno.test("conversation.started sin mensaje ni referencia se cierra como no-op", async () => {
  const { db, state } = mockDb({
    events: [event({
      event_type: "conversation.started",
      zernio_message_id: "",
      platform_message_id: "",
      mensaje_direccion: "",
      mensaje_enviado_en: "",
      mensaje_texto_presente: false,
      referral_ad_id: "",
      referral_ref: "",
    })],
    conversations: [],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.attribution === "NONE", "Evento sin mensaje puede cerrarse como no-op");
  expect(state.conversationWrites.length === 0, "No debe tocar conversaciones");
});

Deno.test("3. mensaje sin texto no borra el texto vigente pero actualiza actividad", async () => {
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "wamid.adjunto", mensaje_texto: "", mensaje_texto_presente: false, mensaje_adjuntos: [] })],
    conversations: [conversation()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.resumen === "SINCRONIZADO", "Debe sincronizar la actividad");
  expect(state.conversations[0].ultimo_mensaje === "hola", "No debe borrar el texto existente");
  expect(state.conversations[0].ultimo_mensaje_id === "wamid.adjunto", "Debe registrar el nuevo mensaje");
});

Deno.test("4. mensaje con adjunto sincroniza sin depender de la descarga del medio", async () => {
  const adjuntos = [{ tipo: "image", nombre: "foto.jpg", url_temporal: "https://cdn.zernio.com/a.jpg", es_temporal: true }];
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "wamid.media", mensaje_texto_presente: false, mensaje_texto: "", mensaje_adjuntos: adjuntos })],
    conversations: [conversation()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.resumen === "SINCRONIZADO", "El texto no se bloquea por el adjunto");
  expect(state.events[0].mensaje_adjuntos.length === 1, "El descriptor del adjunto queda registrado");
});

Deno.test("5. evento duplicado no reescribe el resumen", async () => {
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "wamid.nuevo" })],
    conversations: [conversation({ ultimo_mensaje_id: "wamid.nuevo", ultimo_mensaje_enviado_en: "2026-11-24T20:17:35.000Z", ultimo_mensaje: "Hola, quiero una cita" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.resumen === "MENSAJE_YA_SINCRONIZADO", "Debe reconocer el mensaje ya aplicado");
  expect(state.conversationWrites.length === 0, "No debe escribir dos veces");
});

Deno.test("6. un mensaje antiguo recibido después de uno nuevo no sobrescribe", async () => {
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "wamid.antiguo", mensaje_enviado_en: "2026-11-24T19:00:00.000Z", mensaje_texto: "mensaje viejo" })],
    conversations: [conversation({ ultimo_mensaje_id: "wamid.nuevo", ultimo_mensaje_enviado_en: "2026-11-24T20:17:35.000Z", ultimo_mensaje: "mensaje nuevo" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.resumen === "MENSAJE_ANTERIOR", "Debe descartar el resumen por ser anterior");
  expect(state.conversations[0].ultimo_mensaje === "mensaje nuevo", "El resumen vigente se conserva");
  expect(state.conversationWrites.length === 0, "No debe escribir");
});

Deno.test("7. dos mensajes con el mismo instante se resuelven por id, una sola vez", async () => {
  const iguales = conversation({ ultimo_mensaje_id: "wamid.b", ultimo_mensaje_enviado_en: "2026-11-24T20:00:00.000Z", ultima_actividad: "2026-11-24T20:00:00.000Z" });

  const mayor = mockDb({ events: [event({ platform_message_id: "wamid.c", mensaje_enviado_en: "2026-11-24T20:00:00.000Z" })], conversations: [{ ...iguales }] });
  const r1: any = await processZernioEvent(mayor.db, mayor.state.events[0]);
  expect(r1.resumen === "SINCRONIZADO" && mayor.state.conversations[0].ultimo_mensaje_id === "wamid.c", "El id mayor gana el empate");

  const menor = mockDb({ events: [event({ platform_message_id: "wamid.a", mensaje_enviado_en: "2026-11-24T20:00:00.000Z" })], conversations: [{ ...iguales }] });
  const r2: any = await processZernioEvent(menor.db, menor.state.events[0]);
  expect(r2.resumen === "MENSAJE_ANTERIOR" && menor.state.conversations[0].ultimo_mensaje_id === "wamid.b", "El id menor no sobrescribe");
});

Deno.test("8. conversación asignada a un humano se sincroniza sin respuesta automática", async () => {
  const { db, state } = mockDb({
    events: [event()],
    conversations: [conversation({ asignado_user_id: "user-9", asignado_nombre: "Asesora" })],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.resumen === "SINCRONIZADO" && result.handoff === true, "Debe sincronizar y marcar handoff");
  expect(state.conversations[0].asignado_user_id === "user-9", "No debe tocar la asignación humana");
  expect(/sin respuesta automática/i.test(state.events[0].processing_note), "Debe registrar la condición");
});

Deno.test("9. metadata.standby se registra y bloquea la respuesta automática", async () => {
  const { db, state } = mockDb({ events: [event({ metadata_standby: true })], conversations: [conversation()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.standby === true, "Debe informar standby");
  expect(/standby/i.test(state.events[0].processing_note), "Debe registrar la condición");
  expect(state.conversations[0].ultimo_mensaje_id === "wamid.nuevo", "El resumen sí se actualiza");
});

Deno.test("10. perfil inexistente o ambiguo se rechaza con su motivo", async () => {
  const inexistente = await resolverWorkspacePorCuenta(
    mockDb({ workspaces: [] }).db,
    { profileId: PROFILE, accountId: CUENTA_WA },
  );
  expect(inexistente.error === "PROFILE_NOT_MAPPED", "Sin workspace debe rechazar");

  const ambiguo = await resolverWorkspacePorCuenta(
    mockDb({ workspaces: [{ id: "w1", profile_id: PROFILE, estado: "activo" }, { id: "w2", profile_id: PROFILE, estado: "activo" }] }).db,
    { profileId: PROFILE, accountId: CUENTA_WA },
  );
  expect(ambiguo.error === "PROFILE_AMBIGUOUS", "Dos workspaces activos deben rechazarse");

  const sinPerfil = await resolverWorkspacePorCuenta(
    mockDb({
      conversations: [conversation(), conversation({ id: "conv-2", profile_id: "otro-perfil" })],
      workspaces: [{ id: "w1", profile_id: PROFILE, estado: "activo" }],
    }).db,
    { profileId: "", accountId: CUENTA_WA },
  );
  expect(sinPerfil.error === "PROFILE_AMBIGUOUS", "Sin perfil y dos perfiles indexados debe rechazarse");

  const unico = await resolverWorkspacePorCuenta(
    mockDb({ conversations: [conversation()], workspaces: [{ id: "w1", profile_id: PROFILE, estado: "activo" }] }).db,
    { profileId: "", accountId: CUENTA_WA },
  );
  expect(unico.workspace?.id === "w1", "Una relación única y autorizada sí resuelve");
});

Deno.test("10b. la zona horaria se lee dentro del tenant y no de forma global", async () => {
  const db: any = {
    ConfiguracionRegional: {
      filter: async (query: any) => (query.tenant_id === TENANT ? [{ zona_horaria: "America/Mexico_City" }] : []),
    },
  };
  expect(await zonaHorariaTenant(db, TENANT) === "America/Mexico_City", "Debe usar la configuración del tenant");
  expect(await zonaHorariaTenant(db, OTRO_TENANT) === "America/Bogota", "Otro tenant no hereda la configuración");
  expect(await zonaHorariaTenant(db, "") === "America/Bogota", "Sin tenant no hay consulta global");
});

Deno.test("11. un evento de otro tenant no escribe en la conversación ajena", async () => {
  const { db, state } = mockDb({ events: [event({ tenant_id: OTRO_TENANT })], conversations: [conversation()] });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.reason === "CONVERSATION_NOT_FOUND", "La búsqueda queda aislada por tenant");
  expect(state.conversationWrites.length === 0 && state.conversations[0].ultimo_mensaje === "hola", "La fila ajena queda intacta");
});

Deno.test("12. evento con referencia publicitaria sincroniza y además atribuye", async () => {
  const { db, state } = mockDb({
    events: [event({ referral_ad_id: AD_ID, referral_source: "ADS", referral_type: "OPEN_THREAD" })],
    conversations: [conversation()],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED" && result.attribution === "PAID_AD", "Debe atribuir");
  expect(result.resumen === "SINCRONIZADO", "Y sincronizar en la misma ejecución");
  expect(state.conversations[0].meta_ad_id === AD_ID, "Debe aplicar la atribución");
  expect(state.conversations[0].ultimo_mensaje === "Hola, quiero una cita", "Y guardar el texto");
});

/* ------------------------------ Concurrencia ------------------------------ */

Deno.test("concurrencia: si la guarda pierde la carrera, se relee y no se sobrescribe", async () => {
  let armed = true;
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "wamid.antiguo", mensaje_enviado_en: "2026-11-24T19:00:00.000Z", mensaje_texto: "viejo" })],
    conversations: [conversation({ ultimo_mensaje_id: "wamid.base", ultimo_mensaje_enviado_en: "2026-11-24T18:00:00.000Z" })],
    hooks: {
      afterConversationFilter: (s: any) => {
        if (!armed) return;
        armed = false;
        // Otra invocación aplica un mensaje más nuevo justo después de nuestra lectura.
        Object.assign(s.conversations[0], {
          ultimo_mensaje_id: "wamid.paralelo",
          ultimo_mensaje_enviado_en: "2026-11-24T21:00:00.000Z",
          ultimo_mensaje: "mensaje paralelo",
          updated_date: new Date().toISOString(),
        });
      },
    },
  });

  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.resumen === "MENSAJE_ANTERIOR", "Tras releer, el mensaje propio resulta anterior");
  expect(state.conversations[0].ultimo_mensaje === "mensaje paralelo", "No debe sobrescribir el mensaje más nuevo");
  expect(state.retries >= 1 && state.retries <= MAX_SYNC_RETRIES, "Reintentos acotados por la guarda condicional");
});

Deno.test("concurrencia: dos eventos con el mismo mensaje aplican el resumen una sola vez", async () => {
  const { db, state } = mockDb({ events: [event()], conversations: [conversation()] });
  const primero: any = await processZernioEvent(db, state.events[0]);
  expect(primero.resumen === "SINCRONIZADO", "El primero sincroniza");

  const escrituras = state.conversationWrites.length;
  state.events[0].processing_status = "PENDING";
  state.events[0].processor_token = "";
  const segundo: any = await processZernioEvent(db, state.events[0]);
  expect(segundo.resumen === "MENSAJE_YA_SINCRONIZADO", "El segundo reconoce el mensaje aplicado");
  expect(state.conversationWrites.length === escrituras, "Sin escrituras adicionales");
});

Deno.test("13. sin id de plataforma, el id interno del mensaje protege el resumen igual", async () => {
  const interno = "6afcc0000000000000000abc";
  const { db, state } = mockDb({
    events: [event({ platform_message_id: "", zernio_message_id: interno, message_id: interno })],
    conversations: [conversation()],
  });
  const primero: any = await processZernioEvent(db, state.events[0]);
  expect(primero.resumen === "SINCRONIZADO", "Sincroniza con el id interno del mensaje");
  expect(state.conversations[0].ultimo_mensaje_id === interno, "Guarda el id interno usado como clave");

  state.events[0].processing_status = "PENDING";
  state.events[0].processor_token = "";
  const segundo: any = await processZernioEvent(db, state.events[0]);
  expect(segundo.resumen === "MENSAJE_YA_SINCRONIZADO", "El mismo mensaje no se aplica dos veces");
  expect(state.conversations[0].ultimo_mensaje === "Hola, quiero una cita", "El texto se conserva");
});

/* ------------------------------ Índice Zernio: cursor e integridad ------------------------------ */

async function ejecutarSyncIndice({ cursor = "", response, fallaLectura = false, fallaEscritura = false }: any = {}) {
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(response ?? {
    conversations: [{ id: "conv-index-1", platform: "whatsapp", accountId: CUENTA_WA, participantName: "Contacto", lastMessage: "Hola", updatedTime: "2026-11-25T10:00:00.000Z" }],
    pagination: { hasMore: false, nextCursor: "" },
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  const state: any = { creadas: 0, actualizadas: 0, workspacePatch: null, eventosModificados: 0 };
  const workspace = { id: "workspace-1", profile_id: PROFILE, sync_cursor: cursor, sync_indice_completo: false };
  const db: any = {
    ZernioConversacion: {
      filter: async () => {
        if (fallaLectura) throw new Error("DB_READ_FAILED");
        return [];
      },
      create: async () => {
        if (fallaEscritura) throw new Error("DB_WRITE_FAILED");
        state.creadas++;
        return { id: "created-1" };
      },
      update: async () => { state.actualizadas++; },
    },
    ZernioWorkspace: {
      update: async (_id: string, patch: any) => { state.workspacePatch = patch; return { ...workspace, ...patch }; },
    },
    AnuncioMarketing: { filter: async () => [], create: async () => ({}) },
    ZernioWebhookEvent: {
      updateMany: async () => { state.eventosModificados++; return { updated: 0 }; },
    },
  };

  try {
    const result = await sincronizarIndice({
      db, apiKey: "test-key", workspace, tenantId: TENANT,
      membership: { empresa_id: "empresa-1", sede_id: "sede-1" },
      actor: "test", zonaHoraria: "America/Bogota", maxPaginas: 1,
    });
    return { result, state };
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}

Deno.test("P1.3: si falla la lectura de existentes, no crea duplicados y conserva cursor", async () => {
  const { result, state }: any = await ejecutarSyncIndice({
    cursor: "cursor-page-1",
    fallaLectura: true,
    response: {
      conversations: [{ id: "conv-index-1", platform: "whatsapp", accountId: CUENTA_WA }],
      pagination: { hasMore: true, nextCursor: "cursor-page-2" },
    },
  });
  expect(state.creadas === 0, "Una lectura fallida nunca debe disparar create");
  expect(result.estado === "PARCIAL" && result.has_more === true, "La página queda pendiente");
  expect(result.next_cursor === "cursor-page-1", "Se conserva el cursor de entrada");
  expect(state.workspacePatch.sync_cursor === "cursor-page-1", "El workspace conserva el cursor seguro");
  expect(state.eventosModificados === 0 && result.eventos_liberados === 0, "P1.3 no modifica eventos");
});

Deno.test("P1.3: si falla una escritura, la página completa queda reanudable", async () => {
  const { result, state }: any = await ejecutarSyncIndice({
    cursor: "cursor-page-1",
    fallaEscritura: true,
    response: {
      conversations: [{ id: "conv-index-1", platform: "whatsapp", accountId: CUENTA_WA }],
      pagination: { hasMore: true, nextCursor: "cursor-page-2" },
    },
  });
  expect(state.creadas === 0, "La escritura fallida no se contabiliza como creada");
  expect(result.has_more === true && result.next_cursor === "cursor-page-1", "No avanza el cursor tras error");
  expect(state.workspacePatch.sync_cursor === "cursor-page-1", "El cursor persistido permite reintentar la misma página");
});

Deno.test("P1.3: respuesta sin paginación válida no certifica índice completo", async () => {
  const { result, state }: any = await ejecutarSyncIndice({
    cursor: "cursor-page-1",
    response: { conversations: [] },
  });
  expect(result.estado === "PARCIAL" && result.has_more === true, "Respuesta incompleta se trata como parcial");
  expect(result.next_cursor === "cursor-page-1", "Cursor de entrada se conserva");
  expect(state.workspacePatch.sync_indice_completo === false, "No se marca recorrido completo");
});

Deno.test("P1.3: una página correcta confirma el cursor siguiente sin liberar eventos", async () => {
  const { result, state }: any = await ejecutarSyncIndice({
    cursor: "cursor-page-1",
    response: {
      conversations: [{ id: "conv-index-1", platform: "whatsapp", accountId: CUENTA_WA }],
      pagination: { hasMore: true, nextCursor: "cursor-page-2" },
    },
  });
  expect(state.creadas === 1, "La conversación nueva se indexa");
  expect(result.has_more === true && result.next_cursor === "cursor-page-2", "Avanza solo tras procesar la página");
  expect(state.workspacePatch.sync_cursor === "cursor-page-2", "El cursor siguiente queda persistido");
  expect(state.eventosModificados === 0 && result.eventos_liberados === 0, "La sincronización no altera eventos pendientes ni fallidos");
});

Deno.test("P1.3: cursor estancado detiene la sincronización y conserva la página pendiente", async () => {
  const { result, state }: any = await ejecutarSyncIndice({
    cursor: "cursor-page-1",
    response: {
      conversations: [],
      pagination: { hasMore: true, nextCursor: "cursor-page-1" },
    },
  });
  expect(result.estado === "PARCIAL" && result.has_more, "El cursor estancado nunca certifica el índice");
  expect(result.errores === 1, "El cursor estancado se reporta como error");
  expect(result.next_cursor === "cursor-page-1", "Se conserva el cursor de entrada para revisión/reintento");
  expect(state.workspacePatch.sync_cursor === "cursor-page-1", "El workspace conserva la página pendiente");
});

Deno.test("Índice: cursor pendiente prevalece sobre recorrido completo histórico", () => {
  const workspace = {
    sync_cursor: "cursor-pendiente",
    sync_estado: "COMPLETO",
    sync_indice_completo: true,
    sync_ultima_corrida: new Date().toISOString(),
  };
  const resumen = resumenIndice(workspace);
  expect(estadoIndice(workspace) === "PARCIAL", "El cursor pendiente impide declarar completo el recorrido vigente");
  expect(resumen.estado === "PARCIAL" && resumen.pendiente, "El resumen comunica el estado parcial vigente");
  expect(resumen.completo === false, "completo representa el recorrido vigente, no el histórico");
  expect(resumen.recorrido_completo_historico === true, "Se conserva la evidencia histórica de un recorrido completo");
});

Deno.test("Índice: solo se declara completo cuando no hay cursor y el último estado fue completo", () => {
  const workspace = {
    sync_cursor: "",
    sync_estado: "COMPLETO",
    sync_indice_completo: true,
    sync_ultima_corrida: new Date().toISOString(),
  };
  expect(estadoIndice(workspace) === "COMPLETO", "Sin cursor y con estado completo vigente se certifica el índice");
});

Deno.test("Duplicados CRM: selecciona el registro con el ID exacto del mensaje entrante", () => {
  const base = {
    tenant_id: TENANT, profile_id: PROFILE, conversacion_id: CONV_WA,
    cuenta_id: CUENTA_WA, canal: "whatsapp", asignado_user_id: "",
  };
  const antiguo = { ...base, id: "crm-antiguo", ultimo_mensaje_id: "", updated_date: "2026-12-01T23:48:00.000Z" };
  const vigente = { ...base, id: "crm-vigente", ultimo_mensaje_id: "wamid.exacto", ultimo_mensaje_enviado_en: "2026-12-01T23:23:58.000Z" };
  const resultado = seleccionarConversacionCanonica([antiguo, vigente], event({
    conversation_id: CONV_WA, platform_message_id: "wamid.exacto",
    mensaje_enviado_en: "2026-12-01T23:23:58.000Z",
  }));
  expect(resultado.record?.id === "crm-vigente", "Debe priorizar el registro que confirma ID y timestamp del evento");
  expect(resultado.duplicateCount === 2, "Debe identificar la cantidad de duplicados evaluados");
});

Deno.test("Integración: evento webhook con duplicados exactos actualiza solo el CRM canónico", async () => {
  const base = {
    tenant_id: TENANT, profile_id: PROFILE, conversacion_id: CONV_WA,
    cuenta_id: CUENTA_WA, canal: "whatsapp", asignado_user_id: "",
  };
  const sinMensaje = conversation({ ...base, id: "crm-sin-mensaje", ultimo_mensaje_id: "", ultimo_mensaje_enviado_en: "", ultima_actividad: "2026-12-01T23:48:00.000Z" });
  const conMensaje = conversation({ ...base, id: "crm-con-mensaje", ultimo_mensaje_id: "wamid.evento", ultimo_mensaje_enviado_en: "2026-12-01T23:23:58.000Z" });
  const { db, state } = mockDb({
    events: [event({ conversation_id: CONV_WA, platform_message_id: "wamid.evento", mensaje_enviado_en: "2026-12-01T23:23:58.000Z" })],
    conversations: [sinMensaje, conMensaje],
  });
  const result: any = await processZernioEvent(db, state.events[0]);
  expect(result.status === "PROCESSED", "Debe procesar la conversación duplicada cuando la identidad es exacta");
  expect(state.conversations.find((fila: any) => fila.id === "crm-sin-mensaje")?.ultimo_mensaje_id === "", "No debe escribir sobre el duplicado no canónico");
  expect(state.conversations.find((fila: any) => fila.id === "crm-con-mensaje")?.ultimo_mensaje_id === "wamid.evento", "Debe conservar el registro canónico confirmado");
});

Deno.test("Duplicados CRM: no selecciona si hay asignaciones humanas incompatibles", () => {
  const base = {
    tenant_id: TENANT, profile_id: PROFILE, conversacion_id: CONV_WA,
    cuenta_id: CUENTA_WA, canal: "whatsapp",
  };
  const resultado = seleccionarConversacionCanonica([
    { ...base, id: "crm-a", asignado_user_id: "asesora-1" },
    { ...base, id: "crm-b", asignado_user_id: "asesora-2" },
  ], event({ conversation_id: CONV_WA }));
  expect(resultado.error === "AMBIGUOUS_CONVERSATION_ASSIGNMENT", "No debe decidir entre asignaciones humanas distintas");
});

Deno.test("Duplicados CRM: rechaza candidatos fuera de la misma cuenta", () => {
  const base = {
    tenant_id: TENANT, profile_id: PROFILE, conversacion_id: CONV_WA,
    canal: "whatsapp", asignado_user_id: "",
  };
  const resultado = seleccionarConversacionCanonica([
    { ...base, id: "crm-a", cuenta_id: CUENTA_WA },
    { ...base, id: "crm-b", cuenta_id: "otra-cuenta" },
  ], event({ conversation_id: CONV_WA }));
  expect(resultado.error === "AMBIGUOUS_CONVERSATION", "No debe cruzar cuentas");
});

Deno.test("Señal CRM: Instagram correlaciona por ID de conversación de plataforma", () => {
  const senal = { canal: "instagram", conversacion_id: "ig-platform-1" };
  const evento = { canal: "instagram", platform_conversation_id: "ig-platform-1", conversation_id: "zernio-internal-1", mensaje_direccion: "incoming" };
  expect(coincideIdentidadSenalEvento(senal, evento), "Debe usar el ID de plataforma que guarda el CRM para Instagram");
});

Deno.test("Señal CRM: WhatsApp correlaciona por ID interno y no por teléfono", () => {
  const senal = { canal: "whatsapp", conversacion_id: "zernio-internal-wa" };
  const evento = { canal: "whatsapp", conversation_id: "zernio-internal-wa", platform_conversation_id: "573001234567", mensaje_direccion: "incoming" };
  expect(coincideIdentidadSenalEvento(senal, evento), "Debe usar el ID interno de Zernio para WhatsApp");
  expect(!coincideIdentidadSenalEvento(senal, { ...evento, conversation_id: "573001234567" }), "Nunca debe usar el teléfono como ID de conversación");
});

Deno.test("Señal CRM: rechaza dirección saliente o canal distinto", () => {
  const senal = { canal: "instagram", conversacion_id: "ig-platform-1" };
  const evento = { canal: "instagram", platform_conversation_id: "ig-platform-1", mensaje_direccion: "outgoing" };
  expect(!coincideIdentidadSenalEvento(senal, evento), "No debe procesar mensajes salientes");
  expect(!coincideIdentidadSenalEvento(senal, { ...evento, canal: "whatsapp", mensaje_direccion: "incoming" }), "No debe cruzar canales");
});
