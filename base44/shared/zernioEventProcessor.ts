/**
 * Motor de procesamiento de eventos webhook de Zernio.
 * Compartido por el procesador invocado desde el workflow y por la recuperación programada.
 * Todas las mutaciones se hacen con asServiceRole (el evento ya fue autenticado por firma HMAC
 * en el receptor y persistido).
 *
 * Identidad: primero el id interno de Zernio; si el CRM aún no lo tiene, se admite el id de
 * plataforma solo en Instagram y siempre validando tenant, workspace, cuenta y canal.
 *
 * Recuperación: un evento cuya conversación todavía no está indexada NO consume intentos:
 * queda PENDING con una espera acotada y se reprocesa tras una sincronización del índice.
 * Los errores determinísticos no se reintentan.
 *
 * Fencing: cada reclamación escribe un `processor_token` único. Toda transición final y toda
 * escritura de atribución exigen ese token, de modo que un procesador antiguo nunca puede
 * cerrar ni sobrescribir el resultado de una reclamación posterior.
 */

import { resolveEventConversation, platformFallbackAllowed } from "./zernioIdentity.ts";

export const MAX_ATTEMPTS = 5;
export const MAX_INDEX_WAITS = 12;
export const INDEX_WAIT_MS = 5 * 60_000;
export const STALE_PROCESSING_MS = 10 * 60_000;
export const SUPPORTED_CHANNELS = ["instagram", "whatsapp"];

const nowIso = () => new Date().toISOString();
const str = (value: unknown, max = 200) => String(value ?? "").trim().slice(0, max);

/** Fecha y hora regional con el formato de Config. Regional (zona explícita). */
export function regionalNow(zona = "America/Bogota") {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona || "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).replace("T", " ").slice(0, 16);
}

/** Zona horaria configurada para la clínica; Bogotá solo como respaldo documentado. */
export async function zonaHorariaConfig(db) {
  try {
    const configs = await db.ConfiguracionRegional.list("created_date", 1);
    const lista = Array.isArray(configs) ? configs : (configs?.items ?? []);
    return lista[0]?.zona_horaria || "America/Bogota";
  } catch {
    return "America/Bogota";
  }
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

/**
 * Cierra el evento solo si sigue en uno de los estados esperados y, cuando se indica,
 * si la reclamación vigente sigue siendo la de este procesador (fencing por token).
 * Devuelve false cuando otra invocación ya lo cerró o tomó el control (no se confirma nada).
 */
async function finalize(db, eventId, patch, expected = ["PROCESSING"], zona = "America/Bogota", token = "", match = {}) {
  const query = { id: eventId, processing_status: { $in: expected }, ...(token ? { processor_token: token } : {}), ...match };
  const resultado = await db.ZernioWebhookEvent.updateMany(query, {
    $set: {
      ...patch,
      modificado_por: "zernio_processor",
      fecha_modificacion: regionalNow(zona),
    },
  });
  return Number(resultado?.updated || 0) === 1;
}

async function retryOrFail(db, event, attempt, code, note, zona, token) {
  if (attempt >= MAX_ATTEMPTS) {
    await finalize(db, event.id, {
      processing_status: "FAILED",
      last_error_code: code,
      processing_note: `${note} Se agotaron los ${MAX_ATTEMPTS} intentos; requiere revisión manual.`,
      next_attempt_at: "",
      processor_token: "",
      processed_at: nowIso(),
    }, ["PROCESSING"], zona, token);
    return { success: false, status: "FAILED", reason: code, httpStatus: 202 };
  }
  const reintento = retryAt(attempt);
  await finalize(db, event.id, {
    processing_status: "PENDING",
    last_error_code: code,
    processing_note: `${note} Reintento programado (intento ${attempt}/${MAX_ATTEMPTS}).`,
    next_attempt_at: reintento,
    processor_token: "",
  }, ["PROCESSING"], zona, token);
  return { success: false, status: "PENDING", reason: code, retry_at: reintento, httpStatus: 202 };
}

/**
 * Fallo determinístico: no se aplica atribución y no se reintenta,
 * porque reintentar no puede cambiar el resultado.
 */
async function terminalFailure(db, event, code, note, zona, token, attempts) {
  const cerrado = await finalize(db, event.id, {
    processing_status: "FAILED",
    ...(typeof attempts === "number" ? { processing_attempts: attempts } : {}),
    last_error_code: code,
    processing_note: `${note} No se aplicó atribución y no se reintentará.`,
    next_attempt_at: "",
    processor_token: "",
    processed_at: nowIso(),
  }, ["PROCESSING"], zona, token);
  if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
  return { success: false, status: "FAILED", reason: code, httpStatus: 202 };
}

/**
 * La conversación todavía no está indexada: error transitorio de datos, no de identidad.
 * No consume intentos de procesamiento (se devuelve el contador previo) y espera de forma
 * acotada a que una sincronización del índice cree la fila.
 */
async function waitForIndex(db, event, attempts, zona, token) {
  const esperas = (Number(event.index_wait_count) || 0) + 1;

  if (esperas > MAX_INDEX_WAITS) {
    return await terminalFailure(
      db, event,
      "CONVERSATION_NOT_INDEXED",
      `La conversación no se indexó tras ${MAX_INDEX_WAITS} esperas; sincroniza el índice del inbox.`,
      zona, token, attempts,
    );
  }

  const reintento = new Date(Date.now() + INDEX_WAIT_MS).toISOString();
  const cerrado = await finalize(db, event.id, {
    processing_status: "PENDING",
    processing_attempts: attempts,
    index_wait_count: esperas,
    last_error_code: "CONVERSATION_NOT_FOUND",
    processing_note: `La conversación aún no está indexada; espera ${esperas}/${MAX_INDEX_WAITS} sin consumir intentos.`,
    next_attempt_at: reintento,
    processor_token: "",
  }, ["PROCESSING"], zona, token);
  if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
  return { success: false, status: "PENDING", reason: "CONVERSATION_NOT_FOUND", retry_at: reintento, httpStatus: 202 };
}

/**
 * La conversación debe pertenecer a la misma cuenta y canal del evento.
 * En `strict` (resolución por id de plataforma) ambos valores deben existir y coincidir:
 * una coincidencia de identificador por sí sola nunca basta para asociar.
 */
function conversationScopeMismatch(current, event, strict = false) {
  const cuenta = str(current?.cuenta_id);
  const cuentaEvento = str(event?.account_id);
  if (cuenta && cuentaEvento) {
    if (cuenta !== cuentaEvento) {
      return {
        code: "CONVERSATION_ACCOUNT_MISMATCH",
        note: "La conversación pertenece a otra cuenta de la misma clínica.",
      };
    }
  } else if (strict) {
    return {
      code: "CONVERSATION_ACCOUNT_UNVERIFIED",
      note: "No se pudo verificar la cuenta de la conversación candidata.",
    };
  }

  const canal = str(current?.canal).toLowerCase();
  const canalEvento = str(event?.canal).toLowerCase();
  if (canal && canalEvento) {
    if (canal !== canalEvento) {
      return {
        code: "CONVERSATION_CHANNEL_MISMATCH",
        note: "La conversación pertenece a otro canal.",
      };
    }
  } else if (strict) {
    return {
      code: "CONVERSATION_CHANNEL_UNVERIFIED",
      note: "No se pudo verificar el canal de la conversación candidata.",
    };
  }
  return null;
}

/**
 * Procesa un evento ya persistido. Devuelve un resultado técnico sin datos sensibles.
 * `event` es el registro leído de ZernioWebhookEvent.
 */
export async function processZernioEvent(db, event) {
  if (!event?.id) return { success: false, status: "NOT_FOUND", httpStatus: 404 };

  const zona = await zonaHorariaConfig(db);
  const status = String(event.processing_status || "RECEIVED");

  if (status === "PROCESSED" || status === "IGNORED") {
    return { success: true, duplicate: true, status };
  }
  if (status === "FAILED") {
    // Estado final: los eventos ya cerrados (incluidos los históricos fuera de alcance)
    // no se reprocesan automáticamente.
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
    }, [status], zona);
    return { success: false, status: "FAILED", reason: "MAX_ATTEMPTS_REACHED", httpStatus: 202 };
  }
  if (!isDue(event.next_attempt_at)) {
    return { success: false, status, reason: "RETRY_NOT_DUE", httpStatus: 202 };
  }

  const attempt = attempts + 1;
  const token = crypto.randomUUID();

  // Reclamación atómica con token de fencing: solo una invocación pasa de
  // RECEIVED/PENDING a PROCESSING e instala su token.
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
        processor_token: token,
        modificado_por: "zernio_processor",
        fecha_modificacion: regionalNow(zona),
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
    }, ["PROCESSING"], zona, token);
    return { success: true, status: "IGNORED", reason: "CHANNEL_OUT_OF_SCOPE" };
  }

  try {
    if (!event.referral_ad_id && !event.referral_ref) {
      const cerrado = await finalize(db, event.id, {
        processing_status: "PROCESSED",
        processing_note: "Procesado: sin atribución publicitaria explícita; no se infirió origen.",
        processed_at: nowIso(),
        next_attempt_at: "",
        processor_token: "",
        last_error_code: "",
      }, ["PROCESSING"], zona, token);
      if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };
      return { success: true, status: "PROCESSED", attribution: "NONE" };
    }

    const identity = resolveEventConversation(event);
    const permitePlataforma = platformFallbackAllowed(event.canal);

    if (identity.strategy === "MISSING") {
      return await terminalFailure(
        db, event,
        "MISSING_CONVERSATION_ID",
        "El evento trae referencia publicitaria pero ningún identificador de conversación.",
        zona, token, attempts,
      );
    }

    // 1) Coincidencia por id interno de Zernio (clave primaria del CRM).
    let matches = identity.internalId
      ? await db.ZernioConversacion.filter({
        tenant_id: event.tenant_id,
        profile_id: event.profile_id,
        conversacion_id: identity.internalId,
      }, null, 2)
      : [];
    let resolution = "INTERNAL";

    // 2) Alternativa por id de plataforma, solo donde identifica el hilo (Instagram).
    if (!matches?.length && identity.platformId && permitePlataforma) {
      const porPlataforma = await db.ZernioConversacion.filter({
        tenant_id: event.tenant_id,
        profile_id: event.profile_id,
        conversacion_id: identity.platformId,
      }, null, 2);
      if (porPlataforma?.length) {
        matches = porPlataforma;
        resolution = "PLATFORM";
      }
    }

    if (!matches?.length) {
      // WhatsApp: un id de plataforma es el teléfono del paciente y un registro previo sin
      // contrato no permite asociar. Son fallos determinísticos, no esperas de índice.
      if (!permitePlataforma && identity.strategy !== "INTERNAL") {
        return await terminalFailure(
          db, event,
          "CONVERSATION_IDENTITY_UNRESOLVED",
          "El evento no aporta un identificador interno utilizable para esta conversación.",
          zona, token, attempts,
        );
      }
      return await waitForIndex(db, event, attempts, zona, token);
    }

    if (matches.length !== 1) {
      return await terminalFailure(
        db, event,
        "AMBIGUOUS_CONVERSATION",
        "Coincidencia ambigua de conversación; no se aplicó atribución.",
        zona, token, attempts,
      );
    }

    const current = matches[0];
    const scope = conversationScopeMismatch(current, event, resolution === "PLATFORM");
    if (scope) {
      return await terminalFailure(db, event, scope.code, scope.note, zona, token, attempts);
    }

    // Fencing: si otra reclamación tomó el evento, este procesador no escribe nada.
    const owner = await db.ZernioWebhookEvent.filter({
      id: event.id,
      processing_status: "PROCESSING",
      processor_token: token,
    }, null, 1);
    if (!(owner || []).length) {
      return { success: false, status: "PROCESSING", reason: "CLAIM_LOST", httpStatus: 202 };
    }

    const updates = {
      modificado_por: "zernio_webhook",
      fecha_modificacion: regionalNow(zona),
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

    const cerrado = await finalize(db, event.id, {
      processing_status: "PROCESSED",
      processing_note: event.referral_ad_id
        ? `Atribución publicitaria aplicada a la conversación de ${canal}${resolution === "PLATFORM" ? " (resuelta por id de plataforma)" : ""}.`
        : "Referencia de enlace registrada como no identificada; no se infirió origen orgánico.",
      processed_at: nowIso(),
      next_attempt_at: "",
      processor_token: "",
      last_error_code: "",
    }, ["PROCESSING"], zona, token);

    // La atribución ya quedó aplicada (operación idempotente); si el cierre no aplica,
    // otra reclamación tomó el evento y no se declara procesado.
    if (!cerrado) return { success: false, status: "PROCESSING", reason: "FINALIZE_CONFLICT", httpStatus: 202 };

    return {
      success: true,
      status: "PROCESSED",
      attribution: event.referral_ad_id ? "PAID_AD" : "UNIDENTIFIED_REF",
      resolution,
    };
  } catch (error) {
    console.error("zernio processor:", error?.message || error);
    return await retryOrFail(
      db, event, attempt,
      "PROCESSING_EXCEPTION",
      "Error controlado durante el procesamiento del evento.",
      zona, token,
    );
  }
}

/** Devuelve los eventos que deben reintentarse o recuperarse de un estado estancado. */
export async function collectRecoverableEvents(db, limit = 20) {
  const zona = await zonaHorariaConfig(db);
  const graceMs = 90_000;
  const stale = await db.ZernioWebhookEvent.filter({ processing_status: "PROCESSING" }, "-processing_started_at", 20);
  for (const item of stale || []) {
    const started = Date.parse(item.processing_started_at || "") || 0;
    if (started && Date.now() - started > STALE_PROCESSING_MS) {
      // Solo se libera la reclamación exacta que estaba estancada: si otra invocación
      // ya la reemplazó, el match por processing_started_at no aplica.
      await finalize(db, item.id, {
        processing_status: "PENDING",
        next_attempt_at: nowIso(),
        last_error_code: "RECOVERED_FROM_STALE_PROCESSING",
        processing_note: "Estado PROCESSING estancado recuperado para reintento.",
        processor_token: "",
      }, ["PROCESSING"], zona, "", item.processing_started_at ? { processing_started_at: item.processing_started_at } : {});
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