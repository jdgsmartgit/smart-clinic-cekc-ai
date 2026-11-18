/**
 * Motor de procesamiento de eventos webhook de Zernio.
 * Compartido por el procesador invocado desde el workflow y por la recuperación programada.
 * Todas las mutaciones se hacen con asServiceRole (el evento ya fue autenticado por firma HMAC
 * en el receptor y persistido con un token de un solo uso).
 */

export const MAX_ATTEMPTS = 5;
export const STALE_PROCESSING_MS = 10 * 60_000;
export const SUPPORTED_CHANNELS = ["instagram", "whatsapp"];

const nowIso = () => new Date().toISOString();

/** Fecha y hora regional (America/Bogota) con el formato de Config. Regional. */
export function regionalNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).replace("T", " ").slice(0, 16);
}

export function tokenMatches(expected, supplied) {
  const a = String(expected || "");
  const b = String(supplied || "");
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function retryAt(attempt) {
  const delayMs = Math.min(16 * 60_000, 60_000 * (2 ** Math.max(0, attempt - 1)));
  return new Date(Date.now() + delayMs).toISOString();
}

function isDue(value) {
  if (!value) return true;
  const ts = Date.parse(value);
  return !Number.isFinite(ts) || ts <= Date.now();
}

async function finalize(db, eventId, patch) {
  await db.ZernioWebhookEvent.update(eventId, {
    ...patch,
    modificado_por: "zernio_processor",
    fecha_modificacion: regionalNow(),
  });
}

async function retryOrFail(db, event, attempt, code, note) {
  if (attempt >= MAX_ATTEMPTS) {
    await finalize(db, event.id, {
      processing_status: "FAILED",
      last_error_code: code,
      processing_note: `${note} Se agotaron los ${MAX_ATTEMPTS} intentos; requiere revisión manual.`,
      next_attempt_at: "",
      processor_token: "",
      processed_at: nowIso(),
    });
    return { success: false, status: "FAILED", reason: code, httpStatus: 202 };
  }
  await finalize(db, event.id, {
    processing_status: "PENDING",
    last_error_code: code,
    processing_note: `${note} Reintento programado (intento ${attempt}/${MAX_ATTEMPTS}).`,
    next_attempt_at: retryAt(attempt),
  });
  return { success: false, status: "PENDING", reason: code, retry_at: retryAt(attempt), httpStatus: 202 };
}

/**
 * Procesa un evento ya persistido. Devuelve un resultado técnico sin datos sensibles.
 * `event` es el registro leído de ZernioWebhookEvent.
 */
export async function processZernioEvent(db, event) {
  if (!event?.id) return { success: false, status: "NOT_FOUND", httpStatus: 404 };

  const status = String(event.processing_status || "RECEIVED");

  if (status === "PROCESSED" || status === "IGNORED") {
    return { success: true, duplicate: true, status };
  }
  if (status === "FAILED") {
    return { success: false, status: "FAILED", reason: event.last_error_code || "FAILED", httpStatus: 202 };
  }
  if (status === "PROCESSING") {
    const started = Date.parse(event.processing_started_at || "") || 0;
    if (Date.now() - started < STALE_PROCESSING_MS) {
      return { success: false, status: "PROCESSING", reason: "BUSY", httpStatus: 202 };
    }
  }

  const attempts = Number(event.processing_attempts) || 0;
  if (attempts >= MAX_ATTEMPTS) {
    await finalize(db, event.id, {
      processing_status: "FAILED",
      last_error_code: "MAX_ATTEMPTS_REACHED",
      processing_note: `Se agotaron los ${MAX_ATTEMPTS} intentos; requiere revisión manual.`,
      next_attempt_at: "",
      processor_token: "",
    });
    return { success: false, status: "FAILED", reason: "MAX_ATTEMPTS_REACHED", httpStatus: 202 };
  }
  if (!isDue(event.next_attempt_at)) {
    return { success: false, status, reason: "RETRY_NOT_DUE", httpStatus: 202 };
  }

  const attempt = attempts + 1;

  // Reclamación atómica: solo una invocación pasa de RECEIVED/PENDING a PROCESSING.
  const claim = await db.ZernioWebhookEvent.updateMany(
    { id: event.id, processing_status: status },
    {
      $set: {
        processing_status: "PROCESSING",
        processing_started_at: nowIso(),
        processing_attempts: attempt,
        next_attempt_at: "",
        last_error_code: "",
        processing_note: `Procesamiento iniciado (intento ${attempt}/${MAX_ATTEMPTS}).`,
        modificado_por: "zernio_processor",
        fecha_modificacion: regionalNow(),
      },
    },
  );
  if (Number(claim?.updated || 0) !== 1) {
    return { success: false, status: "PROCESSING", reason: "CONCURRENT_CLAIM", httpStatus: 202 };
  }

  const canal = String(event.canal || "").toLowerCase();
  if (!SUPPORTED_CHANNELS.includes(canal)) {
    await finalize(db, event.id, {
      processing_status: "IGNORED",
      processing_note: "Ignorado: canal fuera del alcance Instagram/WhatsApp.",
      processed_at: nowIso(),
      next_attempt_at: "",
      processor_token: "",
      last_error_code: "",
    });
    return { success: true, status: "IGNORED", reason: "CHANNEL_OUT_OF_SCOPE" };
  }

  try {
    if (!event.referral_ad_id && !event.referral_ref) {
      await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: "Procesado: sin atribución publicitaria explícita; no se infirió origen.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      });
      return { success: true, status: "PROCESSED", attribution: "NONE" };
    }

    if (!event.conversation_id) {
      return await retryOrFail(
        db, event, attempt,
        "MISSING_CONVERSATION_ID",
        "El evento trae referencia publicitaria pero no identificador de conversación.",
      );
    }

    const matches = await db.ZernioConversacion.filter({
      tenant_id: event.tenant_id,
      profile_id: event.profile_id,
      conversacion_id: event.conversation_id,
    }, null, 2);

    if (!matches?.length) {
      return await retryOrFail(
        db, event, attempt,
        "CONVERSATION_NOT_FOUND",
        "La conversación aún no existe en el CRM; se reintentará.",
      );
    }
    if (matches.length !== 1) {
      await finalize(db, event.id, {
        processing_status: "FAILED",
        last_error_code: "AMBIGUOUS_CONVERSATION",
        processing_note: "Coincidencia ambigua de conversación; no se aplicó atribución. Requiere revisión manual.",
        next_attempt_at: "",
        processor_token: "",
        processed_at: nowIso(),
      });
      return { success: false, status: "FAILED", reason: "AMBIGUOUS_CONVERSATION", httpStatus: 202 };
    }

    const current = matches[0];
    const updates = {
      modificado_por: "zernio_webhook",
      fecha_modificacion: regionalNow(),
    };
    if (event.referral_ad_id) {
      updates.meta_ad_id = event.referral_ad_id;
      updates.meta_ad_source = event.referral_source || current.meta_ad_source || "";
      updates.meta_ad_type = event.referral_type || current.meta_ad_type || "";
      updates.origen_lead_tipo = "PAGADO";
      updates.origen_lead_subtipo = "ANUNCIO";
      updates.origen_lead_confirmado = true;
    } else if (event.referral_ref && !current.meta_ad_id) {
      updates.origen_lead_tipo = "NO_IDENTIFICADO";
      updates.origen_lead_subtipo = "NO_IDENTIFICADO";
      updates.origen_lead_confirmado = false;
      updates.origen_lead_notas = "Referencia de enlace recibida; requiere clasificación.";
    }

    await db.ZernioConversacion.update(current.id, updates);
    await finalize(db, event.id, {
      processing_status: "PROCESSED",
      processing_note: event.referral_ad_id
        ? `Atribución publicitaria aplicada a la conversación de ${canal}.`
        : "Referencia de enlace registrada como no identificada; no se infirió origen orgánico.",
      processed_at: nowIso(),
      next_attempt_at: "",
      processor_token: "",
      last_error_code: "",
    });
    return {
      success: true,
      status: "PROCESSED",
      attribution: event.referral_ad_id ? "PAID_AD" : "UNIDENTIFIED_REF",
    };
  } catch (error) {
    console.error("zernio processor:", error?.message || error);
    return await retryOrFail(
      db, event, attempt,
      "PROCESSING_EXCEPTION",
      "Error controlado durante el procesamiento del evento.",
    );
  }
}

/** Devuelve los eventos que deben reintentarse o recuperarse de un estado estancado. */
export async function collectRecoverableEvents(db, limit = 20) {
  const graceMs = 90_000;
  const stale = await db.ZernioWebhookEvent.filter({ processing_status: "PROCESSING" }, "-processing_started_at", 20);
  for (const item of stale || []) {
    const started = Date.parse(item.processing_started_at || "") || 0;
    if (started && Date.now() - started > STALE_PROCESSING_MS) {
      await finalize(db, item.id, {
        processing_status: "PENDING",
        next_attempt_at: nowIso(),
        last_error_code: "RECOVERED_FROM_STALE_PROCESSING",
        processing_note: "Estado PROCESSING estancado recuperado para reintento.",
      });
    }
  }

  const candidates = await db.ZernioWebhookEvent.filter(
    { processing_status: { $in: ["RECEIVED", "PENDING"] } },
    "created_date",
    100,
  );

  const due = (candidates || []).filter((item) => {
    const received = Date.parse(item.received_at || item.created_date || "") || 0;
    if (!received || Date.now() - received < graceMs) return false;
    return isDue(item.next_attempt_at);
  });

  return due.slice(0, limit);
}