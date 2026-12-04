import {
  aplicarEstadoMensajeSaliente,
  consultarVentanaAtencion,
  obtenerCapacidadesCanal,
  sendZernioMessage,
  validarPayloadMensaje,
} from "./zernioMessageEngine.ts";
import { extraerMensajeEntrante } from "./zernioIdentity.ts";
import { normalizarMensaje } from "./zernioApi.ts";

function expect(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}


Deno.test("P0: valida listas interactivas de WhatsApp y rechaza títulos fuera de límite", () => {
  const valid = validarPayloadMensaje({
    canal: "whatsapp",
    payload: {
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: "Selecciona un horario" },
        action: { button: "Ver horarios", sections: [{ title: "Disponibles", rows: [
          { id: "h1", title: "08 dic 9:00a" },
          { id: "h2", title: "08 dic 10:00a" },
          { id: "h3", title: "09 dic 11:00a" },
        ] }] },
      },
    },
  });
  expect(valid.valid && valid.type === "interactive", "Lista WhatsApp válida debe pasar");
  const invalid = validarPayloadMensaje({
    canal: "whatsapp",
    payload: { type: "interactive", interactive: {
      type: "list", body: { text: "Horarios" },
      action: { button: "Ver horarios", sections: [{ title: "Disponibles", rows: [{ id: "h1", title: "Este título supera los 24 caracteres" }] }] },
    } },
  });
  expect(!invalid.valid && invalid.code === "INVALID_INTERACTIVE_ROWS", "Título extenso debe rechazarse");
});

Deno.test("P0: valida quick replies para Instagram y Facebook y rechaza más de 13", () => {
  const quickReplies = [
    { title: "08 dic 9:00a", payload: "HORARIO:o1:h1" },
    { title: "08 dic 10:00a", payload: "HORARIO:o1:h2" },
    { title: "09 dic 11:00a", payload: "HORARIO:o1:h3" },
  ];
  for (const canal of ["instagram", "facebook"]) {
    const result = validarPayloadMensaje({ canal, payload: { type: "interactive", text: "Elige tu horario", quickReplies } });
    expect(result.valid && result.quickReplies.length === 3, canal + " debe admitir quick replies");
  }
  const excessive = Array.from({ length: 14 }, (_, i) => ({ title: "Opción " + i, payload: "h" + i }));
  const rejected = validarPayloadMensaje({ canal: "instagram", payload: { type: "interactive", text: "Elige", quickReplies: excessive } });
  expect(!rejected.valid && rejected.code === "INVALID_QUICK_REPLIES", "Más de 13 quick replies debe rechazarse");
});

Deno.test("P0: el envío interactivo transmite el objeto de canal y mantiene idempotencia", async () => {
  const records: any[] = [];
  let postBody: any = null;
  let postCount = 0;
  const entity = {
    filter: async (query: any) => records.filter((row) => row.tenant_id === query.tenant_id && row.idempotency_key === query.idempotency_key),
    create: async (data: any) => { const row = { ...data, id: "out-interactive" }; records.push(row); return row; },
    update: async (_id: string, patch: any) => Object.assign(records[0], patch),
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (_input: any, init: any) => {
    postCount++;
    postBody = JSON.parse(init.body);
    return new Response(JSON.stringify({ data: { message: { id: "z-interactive-1" } } }), { status: 200 });
  };
  try {
    const payload = {
      type: "interactive",
      text: "Elige tu horario",
      quickReplies: [{ title: "08 dic 9:00a", payload: "HORARIO:o1:h1" }],
    };
    const args = {
      db: { ZernioMensajeSalida: entity },
      apiKey: "test-key",
      tenant: { tenant_id: "tenant-1", profile_id: "profile-1" },
      conversation: { id: "conv-1", account_id: "account-1", canal: "instagram" },
      payload,
      idempotencyKey: "interactive-key-001",
    };
    const first = await sendZernioMessage(args);
    const second = await sendZernioMessage(args);
    expect(first.success && second.duplicate === true, "El segundo envío debe reutilizar el registro existente");
    expect(postBody.quickReplies?.[0]?.payload === "HORARIO:o1:h1", "Debe transmitir quickReplies con payload de correlación");
    expect(postCount === 1, "No debe repetir el POST");
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

Deno.test("P0: la matriz de capacidades reconoce WhatsApp, Instagram y Facebook Messenger", () => {
  expect(Boolean(obtenerCapacidadesCanal("whatsapp")?.location), "WhatsApp debe admitir ubicación");
  expect(obtenerCapacidadesCanal("instagram")?.quickRepliesMax === 13, "Instagram debe declarar el límite de quick replies");
  expect(obtenerCapacidadesCanal("facebook")?.reactions === true, "Facebook debe declarar reacciones");
  expect(obtenerCapacidadesCanal("unknown") === null, "Canal desconocido debe rechazarse");
});

Deno.test("P1: el validador admite texto, imagen y PDF solo para WhatsApp", () => {
  expect(validarPayloadMensaje({ canal: "whatsapp", payload: { type: "text", text: " Hola " } }).valid, "Texto válido debe pasar");
  const empty = validarPayloadMensaje({ canal: "instagram", payload: { type: "text", text: " " } });
  expect(!empty.valid && empty.code === "EMPTY_MESSAGE", "Texto vacío debe rechazarse");
  const image = validarPayloadMensaje({ canal: "whatsapp", payload: { type: "image", attachmentUrl: "https://files.example.com/a.jpg", sizeBytes: 1024 } });
  expect(image.valid && image.type === "image" && image.attachmentType === "image", "Imagen WhatsApp válida debe pasar");
  const pdf = validarPayloadMensaje({ canal: "whatsapp", payload: { type: "file", attachmentUrl: "https://files.example.com/a.pdf", attachmentName: "a.pdf", sizeBytes: 1024 } });
  expect(pdf.valid && pdf.attachmentType === "file", "PDF WhatsApp válido debe pasar");
  const instagramMedia = validarPayloadMensaje({ canal: "instagram", payload: { type: "image", attachmentUrl: "https://files.example.com/a.jpg" } });
  expect(!instagramMedia.valid && instagramMedia.code === "MEDIA_CHANNEL_NOT_ENABLED", "Multimedia debe permanecer deshabilitada en Instagram en esta fase");
  const noPdf = validarPayloadMensaje({ canal: "whatsapp", payload: { type: "file", attachmentUrl: "https://files.example.com/a.docx", attachmentName: "a.docx" } });
  expect(!noPdf.valid && noPdf.code === "UNSUPPORTED_DOCUMENT", "Solo PDF debe admitirse en documentos en esta fase");
  const contact = validarPayloadMensaje({ canal: "instagram", payload: { type: "contact" } });
  expect(!contact.valid && contact.code === "MESSAGE_TYPE_NOT_SUPPORTED", "Contacto no soportado en Instagram debe rechazarse");
});

Deno.test("P0: normalización conserva metadatos interactivos y propiedades de adjuntos", () => {
  const incoming = extraerMensajeEntrante({
    timestamp: "2026-12-02T10:00:00.000Z",
    message: {
      id: "z-msg-1",
      platformMessageId: "wamid-1",
      direction: "incoming",
      metadata: {
        interactiveType: "nfm_reply",
        nfmReplyName: "form_reply",
        flowResponseData: { first_name: "Ana", consent: true },
        contacts: [{ name: { formatted_name: "Ana" }, phones: [{ phone: "+573001234567" }] }],
        location: { latitude: 4.6, longitude: -74.1, name: "Sede" },
        order: { currency: "COP", total_amount: 50000 },
      },
      attachments: [{
        type: "image",
        mimeType: "image/jpeg",
        name: "foto.jpg",
        mediaId: "media-1",
        refreshUrl: "https://zernio.example/refresh",
        url: "https://zernio.example/media",
        size: 1234,
        width: 640,
        height: 480,
      }],
    },
  });
  expect(incoming.interaction.interactiveType === "nfm_reply", "Debe conservar tipo de interacción");
  expect(incoming.interaction.nfmReplyName === "form_reply", "Debe conservar nombre del Flow");
  expect((incoming.interaction.location as any)?.latitude === 4.6, "Debe conservar ubicación estructurada");
  expect(incoming.attachments[0]?.mime_type === "image/jpeg", "Debe conservar MIME");
  expect(incoming.attachments[0]?.refresh_url.startsWith("https://"), "Debe conservar URL de refresco");
  const message = normalizarMensaje({
    id: "rest-1",
    direction: "incoming",
    metadata: { interactiveType: "button_reply", quickReplyPayload: "BOOK" },
    attachments: [{ type: "image", mimeType: "image/jpeg", refreshUrl: "https://zernio.example/refresh" }],
  });
  expect(message.interaccion.interactiveType === "button_reply", "La lectura REST debe conservar interacción");
  expect(message.adjuntos[0]?.mimeType === "image/jpeg", "La lectura REST debe conservar metadatos del adjunto");
});

Deno.test("P0: el envío central registra idempotencia y evita un segundo POST", async () => {
  const records: any[] = [];
  let nextId = 0;
  let postCount = 0;
  const entity = {
    filter: async (query: any) => records.filter((row) =>
      row.tenant_id === query.tenant_id && row.idempotency_key === query.idempotency_key
    ),
    create: async (data: any) => {
      const row = { ...data, id: `out-${++nextId}` };
      records.push(row);
      return row;
    },
    update: async (id: string, patch: any) => {
      const row = records.find((item) => item.id === id);
      Object.assign(row, patch);
      return row;
    },
  };
  const db: any = { ZernioMensajeSalida: entity };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (_input: any, init: any) => {
    postCount++;
    expect(init.headers["Idempotency-Key"] === "test-key-001", "Debe enviar Idempotency-Key a Zernio");
    return new Response(JSON.stringify({
      data: { message: { id: "zernio-msg-1", platformMessageId: "wamid-1" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const args = {
      db,
      apiKey: "test-key",
      tenant: { tenant_id: "tenant-1", profile_id: "profile-1", empresa_id: "empresa-1", sede_id: "sede-1" },
      conversation: { id: "conv-1", account_id: "account-1", canal: "whatsapp" },
      actor: { id: "user-1", label: "Asesora" },
      origin: "HUMAN",
      payload: { type: "text", text: "Hola" },
      idempotencyKey: "test-key-001",
    };
    const first = await sendZernioMessage(args);
    expect(first.success && first.record.status === "SENT", "Primer envío debe quedar SENT");
    expect(first.record.zernio_message_id === "zernio-msg-1", "Debe persistir el ID interno de Zernio");
    const second = await sendZernioMessage(args);
    expect(second.duplicate === true, "Segundo envío con misma clave debe ser idempotente");
    expect(postCount === 1, "No debe ejecutar un segundo POST");
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

Deno.test("P0: una respuesta REST con WAMID genérico se guarda como ID de plataforma", async () => {
  const records: any[] = [];
  const entity = {
    filter: async () => [],
    create: async (data: any) => { const row = { ...data, id: "out-wamid" }; records.push(row); return row; },
    update: async (_id: string, patch: any) => { Object.assign(records[0], patch); return records[0]; },
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: { id: "wamid.platform-only" } }), { status: 200 });
  try {
    await sendZernioMessage({
      db: { ZernioMensajeSalida: entity }, apiKey: "test-key",
      tenant: { tenant_id: "tenant-1", profile_id: "profile-1" },
      conversation: { id: "conv-1", account_id: "account-1", canal: "whatsapp" },
      payload: { type: "text", text: "Hola" }, idempotencyKey: "wamid-test-001",
    });
    expect(records[0].zernio_message_id === "", "No debe tipar un WAMID como ID interno de Zernio");
    expect(records[0].platform_message_id === "wamid.platform-only", "Debe guardar el WAMID en platform_message_id");
  } finally { globalThis.fetch = fetchOriginal; }
});
Deno.test("P0: los eventos de entrega actualizan estado sin regresiones", async () => {
  const record: any = {
    id: "out-1",
    tenant_id: "tenant-1",
    profile_id: "profile-1",
    account_id: "account-1",
    conversation_id: "conv-1",
    zernio_message_id: "z-msg-1",
    status: "SENT",
  };
  const db: any = {
    ZernioMensajeSalida: {
      filter: async (query: any) => {
        const matches = record.tenant_id === query.tenant_id &&
          record.account_id === query.account_id &&
          record.conversation_id === query.conversation_id &&
          record.zernio_message_id === query.zernio_message_id;
        return matches ? [record] : [];
      },
      update: async (_id: string, patch: any) => Object.assign(record, patch),
    },
  };
  const base = {
    tenant_id: "tenant-1",
    profile_id: "profile-1",
    account_id: "account-1",
    conversation_id: "conv-1",
    zernio_message_id: "z-msg-1",
  };
  const delivered = await aplicarEstadoMensajeSaliente(db, { ...base, event_type: "message.delivered" });
  expect(delivered.status === "DELIVERED" && record.status === "DELIVERED", "Debe marcar DELIVERED");
  const failedLate = await aplicarEstadoMensajeSaliente(db, { ...base, event_type: "message.failed" });
  expect(failedLate.unchanged === true && record.status === "DELIVERED", "Un fallo tardío no debe degradar DELIVERED");
  const read = await aplicarEstadoMensajeSaliente(db, { ...base, event_type: "message.read" });
  expect(read.status === "READ" && record.status === "READ", "Debe marcar READ");
});

Deno.test("P0: lifecycle correlaciona registros antiguos con WAMID en zernio_message_id y corrige los IDs", async () => {
  const record: any = {
    id: "out-legacy", tenant_id: "tenant-1", profile_id: "profile-1", account_id: "account-1",
    conversation_id: "conv-1", zernio_message_id: "wamid.LEGACY", platform_message_id: "", status: "SENT",
  };
  const db: any = {
    ZernioMensajeSalida: {
      filter: async (q: any) => {
        const ok = record.tenant_id === q.tenant_id && record.account_id === q.account_id &&
          record.conversation_id === q.conversation_id &&
          (q.zernio_message_id === undefined || record.zernio_message_id === q.zernio_message_id) &&
          (q.platform_message_id === undefined || record.platform_message_id === q.platform_message_id);
        return ok ? [record] : [];
      },
      update: async (_id: string, patch: any) => Object.assign(record, patch),
    },
  };
  const ev = {
    tenant_id: "tenant-1", profile_id: "profile-1", account_id: "account-1", conversation_id: "conv-1",
    zernio_message_id: "z-internal-1", platform_message_id: "wamid.LEGACY",
  };
  const r = await aplicarEstadoMensajeSaliente(db, { ...ev, event_type: "message.read" });
  expect(r.matched === true && record.status === "READ", "Debe marcar READ en el registro antiguo");
  expect(record.zernio_message_id === "z-internal-1" && record.platform_message_id === "wamid.LEGACY", "Debe separar los IDs");
  const otra = await aplicarEstadoMensajeSaliente(db, { ...ev, conversation_id: "otra", event_type: "message.read" });
  expect(otra.matched === false, "No debe correlacionar en otra conversación");
});

Deno.test("P0: la ventana de atención identifica IDs internos y de plataforma", async () => {
  const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  const db: any = {
    ZernioWebhookEvent: {
      filter: async (query: any) => {
        if (query.conversation_id === "wa-internal") {
          return [{ mensaje_enviado_en: recent }];
        }
        if (query.platform_conversation_id === "ig-platform") {
          return [{ mensaje_enviado_en: old }];
        }
        return [];
      },
    },
  };
  const wa = await consultarVentanaAtencion(db, {
    tenantId: "tenant-1", profileId: "profile-1", conversationId: "wa-internal", accountId: "account-1", channel: "whatsapp",
  });
  const ig = await consultarVentanaAtencion(db, {
    tenantId: "tenant-1", profileId: "profile-2", conversationId: "ig-platform", accountId: "account-2", channel: "instagram",
  });
  expect(wa.state === "OPEN", "Debe reconocer una entrada reciente por ID interno");
  expect(ig.state === "CLOSED", "Debe reconocer una ventana vencida por ID de plataforma");
});

Deno.test("P0: el motor bloquea un texto cuando la ventana de 24 horas está cerrada", async () => {
  const records: any[] = [];
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  const db: any = {
    ZernioMensajeSalida: {
      filter: async () => [],
      create: async (data: any) => { records.push(data); return { ...data, id: "out-closed" }; },
      update: async () => ({}),
    },
    ZernioWebhookEvent: {
      filter: async (query: any) => query.conversation_id === "conv-closed"
        ? [{ mensaje_enviado_en: old }]
        : [],
    },
  };
  let blocked = false;
  try {
    await sendZernioMessage({
      db,
      apiKey: "test-key",
      tenant: { tenant_id: "tenant-1", profile_id: "profile-1" },
      conversation: { id: "conv-closed", account_id: "account-1", canal: "whatsapp" },
      actor: { id: "user-1" },
      payload: { type: "text", text: "Hola" },
      idempotencyKey: "closed-window-001",
    });
  } catch (error: any) {
    blocked = error?.code === "BUSINESS_WINDOW_CLOSED" && error?.status === 409;
  }
  expect(blocked, "Debe bloquear el texto y exigir una plantilla aprobada");
  expect(records.length === 0, "No debe registrar ni enviar el mensaje bloqueado");
});