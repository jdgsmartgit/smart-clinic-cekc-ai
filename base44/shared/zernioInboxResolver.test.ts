import { extraerProfileIdCuenta, resolverConversacion } from "./zernioInbox.ts";

Deno.test("extrae profileId cuando Zernio lo entrega como objeto", () => {
  assert(extraerProfileIdCuenta({ profileId: { id: "profile-cekc" } }, "requested") === "profile-cekc", "Debe leer profileId.id");
  assert(extraerProfileIdCuenta({ profile_id: { _id: "profile-cekc" } }, "requested") === "profile-cekc", "Debe leer profile_id._id");
  assert(extraerProfileIdCuenta({ profile: { id: "profile-cekc" } }, "requested") === "profile-cekc", "Debe leer profile.id");
  assert(extraerProfileIdCuenta({ profileId: "profile-cekc" }, "requested") === "profile-cekc", "Debe conservar profileId string");
  assert(extraerProfileIdCuenta({}, "requested") === "requested", "Debe usar el perfil de la consulta cuando la respuesta omite el campo");
  assert(extraerProfileIdCuenta({ profileId: { name: "CEKC" } }, "requested") === "", "No debe convertir un objeto sin ID a [object Object]");
});

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

Deno.test("resolver consulta el detalle de Instagram por ID de plataforma y cuenta cuando falta el índice", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/v1/accounts?")) {
      return Response.json({ accounts: [{ id: "account-cekc", platform: "instagram", profileId: "profile-cekc" }] });
    }
    if (url.includes("/v1/inbox/conversations/platform-thread?")) {
      return Response.json({
        conversation: {
          id: "platform-thread",
          accountId: "account-cekc",
          platform: "instagram",
          participantName: "Juliana Heredia",
        },
      });
    }
    throw new Error("Unexpected URL " + url);
  };

  try {
    const db = { ZernioConversacion: { filter: async () => [] } };
    const result = await resolverConversacion({
      db,
      apiKey: "test-key",
      workspace: { profile_id: "profile-cekc" },
      tenantId: "tenant-cekc",
      conversationId: "internal-thread",
      platformConversationId: "platform-thread",
      accountId: "account-cekc",
    });
    assert(!result.error, "La resolución no debe fallar: " + result.error);
    assert(result.resolution === "PLATFORM_DETAIL", "Debe indicar resolución por detalle remoto");
    assert(result.conversacion.id === "platform-thread", "Debe conservar el ID remoto de plataforma");
    assert(result.cuentaId === "account-cekc", "Debe devolver la cuenta validada");
    assert(calls.length === 2, "Debe consultar cuentas y detalle remoto");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("resolver rechaza detalle remoto cuya cuenta no coincide con el evento", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/v1/accounts?")) {
      return Response.json({ accounts: [{ id: "account-cekc", platform: "instagram", profileId: "profile-cekc" }] });
    }
    return Response.json({
      conversation: {
        id: "platform-thread",
        accountId: "another-account",
        platform: "instagram",
        participantName: "Juliana Heredia",
      },
    });
  };

  try {
    const db = { ZernioConversacion: { filter: async () => [] } };
    const result = await resolverConversacion({
      db,
      apiKey: "test-key",
      workspace: { profile_id: "profile-cekc" },
      tenantId: "tenant-cekc",
      conversationId: "internal-thread",
      platformConversationId: "platform-thread",
      accountId: "account-cekc",
    });
    assert(result.error === "CONVERSATION_ACCOUNT_MISMATCH", "Debe rechazar una cuenta diferente");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("resolver admite duplicados del mismo hilo cuando tenant, perfil, cuenta y canal coinciden", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/v1/accounts?")) {
      return Response.json({ accounts: [{ id: "account-wa", platform: "whatsapp", profileId: "profile-cekc" }] });
    }
    if (url.includes("/v1/inbox/conversations/thread-wa?")) {
      return Response.json({ conversation: {
        id: "thread-wa", accountId: "account-wa", platform: "whatsapp",
        participantName: "John D", lastMessage: "Mensaje más reciente",
      } });
    }
    throw new Error("Unexpected URL " + url);
  };

  try {
    const db = { ZernioConversacion: { filter: async () => [
      { id: "old", tenant_id: "tenant-cekc", profile_id: "profile-cekc", conversacion_id: "thread-wa", cuenta_id: "account-wa", canal: "whatsapp", ultimo_mensaje_id: "wamid.latest", ultimo_mensaje_enviado_en: "2026-12-01T23:23:58.000Z", ultimo_mensaje_direccion: "incoming" },
      { id: "duplicate", tenant_id: "tenant-cekc", profile_id: "profile-cekc", conversacion_id: "thread-wa", cuenta_id: "account-wa", canal: "whatsapp", ultimo_mensaje: "Mensaje reciente" },
    ] } };
    const result = await resolverConversacion({
      db, apiKey: "test-key", workspace: { profile_id: "profile-cekc" },
      tenantId: "tenant-cekc", conversationId: "thread-wa",
    });
    assert(!result.error, "Los duplicados con identidad coincidente no deben bloquear el hilo: " + result.error);
    assert(result.cuentaId === "account-wa", "Debe conservar la cuenta validada");
    assert(result.conversacion.id === "thread-wa", "Debe devolver el hilo validado de Zernio");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("resolver rechaza duplicados que discrepan en la cuenta", async () => {
  const originalFetch = globalThis.fetch;
  let detailCalled = false;
  globalThis.fetch = async (input: RequestInfo | URL) => {
    if (String(input).includes("/v1/inbox/conversations/")) detailCalled = true;
    return Response.json({ accounts: [{ id: "account-wa", platform: "whatsapp", profileId: "profile-cekc" }] });
  };
  try {
    const db = { ZernioConversacion: { filter: async () => [
      { tenant_id: "tenant-cekc", profile_id: "profile-cekc", conversacion_id: "thread-wa", cuenta_id: "account-wa", canal: "whatsapp" },
      { tenant_id: "tenant-cekc", profile_id: "profile-cekc", conversacion_id: "thread-wa", cuenta_id: "another-account", canal: "whatsapp" },
    ] } };
    const result = await resolverConversacion({
      db, apiKey: "test-key", workspace: { profile_id: "profile-cekc" },
      tenantId: "tenant-cekc", conversationId: "thread-wa",
    });
    assert(result.error === "AMBIGUOUS_CONVERSATION", "Debe rechazar identidades de cuenta en conflicto");
    assert(!detailCalled, "No debe consultar un hilo remoto cuando las identidades locales discrepan");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("resolver nunca usa fallback por ID de plataforma para WhatsApp", async () => {
  const originalFetch = globalThis.fetch;
  let detailCalled = false;
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/v1/accounts?")) {
      return Response.json({ accounts: [{ id: "account-cekc", platform: "whatsapp", profileId: "profile-cekc" }] });
    }
    detailCalled = true;
    return Response.json({});
  };

  try {
    const db = { ZernioConversacion: { filter: async () => [] } };
    const result = await resolverConversacion({
      db,
      apiKey: "test-key",
      workspace: { profile_id: "profile-cekc" },
      tenantId: "tenant-cekc",
      conversationId: "internal-thread",
      platformConversationId: "573001234567",
      accountId: "account-cekc",
    });
    assert(result.error === "PLATFORM_FALLBACK_NOT_ALLOWED", "Debe bloquear fallback por plataforma en WhatsApp");
    assert(!detailCalled, "No debe consultar un teléfono como ID de conversación");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
