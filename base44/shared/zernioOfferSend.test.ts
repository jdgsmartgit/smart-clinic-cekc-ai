import { sendZernioMessage } from "./zernioMessageEngine.ts";

function expect(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function baseArgs(db: any, payload: any, extra: any = {}) {
  return {
    db,
    apiKey: "test-key",
    tenant: { tenant_id: "tenant-1", profile_id: "profile-1", empresa_id: "empresa-1", sede_id: "sede-1" },
    conversation: { id: "conv-1", account_id: "account-1", canal: "instagram" },
    actor: { id: "user-1", label: "Asesora" },
    origin: "HUMAN",
    payload,
    idempotencyKey: "offer-test-001",
    ...extra,
  };
}

Deno.test("Oferta: no envía cuando la ventana de mensajería es desconocida", async () => {
  const records: any[] = [];
  let postCount = 0;
  const db: any = {
    ZernioMensajeSalida: {
      filter: async () => [],
      create: async (data: any) => { const row = { ...data, id: "out-unknown-window" }; records.push(row); return row; },
      update: async (_id: string, patch: any) => Object.assign(records[0], patch),
    },
    ZernioWebhookEvent: { filter: async () => [] },
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => { postCount++; return new Response("{}", { status: 200 }); };
  let blocked = false;
  try {
    await sendZernioMessage(baseArgs(db, {
      type: "interactive",
      text: "Selecciona",
      quickReplies: [{ title: "08 dic 9:00a", payload: "HORARIO:o1:h1" }],
    }, { requireOpenWindow: true }));
  } catch (error: any) {
    blocked = error?.code === "BUSINESS_WINDOW_NOT_VERIFIED";
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  expect(blocked, "Debe bloquear la oferta cuando no se verifica ventana abierta");
  expect(records.length === 0 && postCount === 0, "No debe crear registro de envío ni llamar a Zernio");
});

Deno.test("Oferta: data.messageId se persiste como ID de plataforma en Instagram", async () => {
  const records: any[] = [];
  const entity = {
    filter: async () => [],
    create: async (data: any) => { const row = { ...data, id: "out-ig-platform" }; records.push(row); return row; },
    update: async (_id: string, patch: any) => Object.assign(records[0], patch),
  };
  const recent = new Date().toISOString();
  const db: any = {
    ZernioMensajeSalida: entity,
    ZernioWebhookEvent: { filter: async () => [{ mensaje_enviado_en: recent }] },
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: true,
    data: { messageId: "ig-platform-message-1", conversationId: "conv-1" },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const result = await sendZernioMessage(baseArgs(db, {
      type: "interactive",
      text: "Selecciona",
      quickReplies: [{ title: "08 dic 9:00a", payload: "HORARIO:o1:h1" }],
    }, { requireOpenWindow: true, requireMessageId: true }));
    expect(result.success && result.record.status === "SENT", "El envío confirmado debe quedar SENT");
    expect(result.record.platform_message_id === "ig-platform-message-1", "Debe guardar data.messageId como ID de plataforma");
    expect(result.record.zernio_message_id === "", "No debe confundir el ID de plataforma con el ID interno de Zernio");
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

Deno.test("Oferta: un resultado incierto sin ID queda UNKNOWN y bloquea el reintento automático", async () => {
  const records: any[] = [];
  let postCount = 0;
  const entity = {
    filter: async (query: any) => records.filter((row) => row.tenant_id === query.tenant_id && row.idempotency_key === query.idempotency_key),
    create: async (data: any) => { const row = { ...data, id: "out-no-id" }; records.push(row); return row; },
    update: async (_id: string, patch: any) => Object.assign(records[0], patch),
  };
  const recent = new Date().toISOString();
  const db: any = {
    ZernioMensajeSalida: entity,
    ZernioWebhookEvent: { filter: async () => [{ mensaje_enviado_en: recent }] },
  };
  const payload = {
    type: "interactive",
    text: "Selecciona",
    quickReplies: [{ title: "08 dic 9:00a", payload: "HORARIO:o1:h1" }],
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => {
    postCount++;
    return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 });
  };
  let missingId = false;
  let reconciliationRequired = false;
  try {
    await sendZernioMessage(baseArgs(db, payload, {
      requireOpenWindow: true,
      requireMessageId: true,
      blockUnknownRetry: true,
      blockPendingRetry: true,
    }));
  } catch (error: any) {
    missingId = error?.code === "ZERNIO_MESSAGE_ID_MISSING";
  }
  try {
    await sendZernioMessage(baseArgs(db, payload, {
      requireOpenWindow: true,
      requireMessageId: true,
      blockUnknownRetry: true,
      blockPendingRetry: true,
    }));
  } catch (error: any) {
    reconciliationRequired = error?.code === "MESSAGE_RECONCILIATION_REQUIRED";
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  expect(missingId && records[0]?.status === "UNKNOWN", "Sin ID verificable debe quedar UNKNOWN");
  expect(reconciliationRequired && postCount === 1, "El reintento debe bloquearse sin un segundo POST");
});

Deno.test("Oferta: un registro PENDING bloquea una segunda solicitud concurrente", async () => {
  const payload = {
    type: "interactive",
    text: "Selecciona",
    quickReplies: [{ title: "08 dic 9:00a", payload: "HORARIO:o1:h1" }],
  };
  const normalized = JSON.stringify(payload);
  const pending = {
    id: "out-pending",
    tenant_id: "tenant-1",
    profile_id: "profile-1",
    account_id: "account-1",
    conversation_id: "conv-1",
    canal: "instagram",
    idempotency_key: "offer-test-001",
    payload_json: normalized,
    status: "PENDING",
  };
  let postCount = 0;
  const db: any = {
    ZernioMensajeSalida: {
      filter: async () => [pending],
      create: async () => { throw new Error("No debe crear"); },
      update: async (_id: string, patch: any) => Object.assign(pending, patch),
    },
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => { postCount++; return new Response("{}", { status: 200 }); };
  let blocked = false;
  try {
    await sendZernioMessage(baseArgs(db, payload, { blockPendingRetry: true }));
  } catch (error: any) {
    blocked = error?.code === "MESSAGE_SEND_IN_PROGRESS";
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  expect(blocked && postCount === 0, "Un registro PENDING debe bloquear el segundo POST");
});
