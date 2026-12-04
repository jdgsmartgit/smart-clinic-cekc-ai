import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { calcularCicloSLA, clasificarSLA, validarConfiguracionSLA } from "./slaConversacion.ts";

const cfg = { activo: true, unidad_tiempo: "MINUTOS", umbral_verde: 1, umbral_naranja: 2, version_configuracion: 3 };
const incoming = (id, at) => ({ id, direccion: "incoming", timestamp: at });
const outgoing = (id, at, origin = "HUMAN", status = "SENT") => ({ id, direccion: "outgoing", timestamp: at, origin, status });

Deno.test("umbrales iniciales: verde <=1, naranja <=2, rojo >2 minutos", () => {
  assertEquals(clasificarSLA(60, cfg), "VERDE");
  assertEquals(clasificarSLA(61, cfg), "NARANJA");
  assertEquals(clasificarSLA(120, cfg), "NARANJA");
  assertEquals(clasificarSLA(121, cfg), "ROJO");
});

Deno.test("valida unidad y umbrales crecientes", () => {
  assertEquals(validarConfiguracionSLA(cfg).valida, true);
  assertEquals(validarConfiguracionSLA({ ...cfg, umbral_naranja: 1 }).error, "UMBRALES_INVALIDOS");
  assertEquals(validarConfiguracionSLA({ ...cfg, unidad_tiempo: "DIAS" }).error, "UNIDAD_TIEMPO_INVALIDA");
});

Deno.test("mensajes entrantes consecutivos mantienen la hora del primero", () => {
  const result = calcularCicloSLA({
    configuracion: cfg,
    mensajes: [incoming("in-1", "2026-12-04T10:00:00Z"), incoming("in-2", "2026-12-04T10:00:45Z")],
    ahora: "2026-12-04T10:01:30Z",
  });
  assertEquals(result.ciclo?.mensaje_entrante_id, "in-1");
  assertEquals(result.ciclo?.tiempo_espera_segundos, 90);
  assertEquals(result.ciclo?.estado_sla, "NARANJA");
});

Deno.test("respuesta humana válida cierra ciclo y nuevo entrante inicia otro", () => {
  const result = calcularCicloSLA({
    configuracion: cfg,
    mensajes: [
      incoming("in-1", "2026-12-04T10:00:00Z"),
      outgoing("out-1", "2026-12-04T10:00:30Z", "HUMAN", "DELIVERED"),
      incoming("in-2", "2026-12-04T10:01:00Z"),
    ],
    ahora: "2026-12-04T10:01:30Z",
  });
  assertEquals(result.ciclo?.mensaje_entrante_id, "in-2");
  assertEquals(result.ciclo?.tiempo_espera_segundos, 30);
  assertEquals(result.ciclo?.estado_sla, "VERDE");
});

Deno.test("respuesta IA cierra ciclo; SYSTEM no", () => {
  const base = [incoming("in-1", "2026-12-04T10:00:00Z")];
  const system = calcularCicloSLA({ configuracion: cfg, mensajes: [...base, outgoing("sys", "2026-12-04T10:00:10Z", "SYSTEM")], ahora: "2026-12-04T10:00:20Z" });
  const ai = calcularCicloSLA({ configuracion: cfg, mensajes: [...base, outgoing("ai", "2026-12-04T10:00:10Z", "AI", "SENT")], ahora: "2026-12-04T10:00:20Z" });
  assertEquals(system.ciclo?.mensaje_entrante_id, "in-1");
  assertEquals(ai.estado, "AL_DIA");
});

Deno.test("salida fallida no cierra ciclo", () => {
  const result = calcularCicloSLA({
    configuracion: cfg,
    mensajes: [incoming("in-1", "2026-12-04T10:00:00Z"), outgoing("out-fail", "2026-12-04T10:00:20Z", "HUMAN", "FAILED")],
    ahora: "2026-12-04T10:00:40Z",
  });
  assertEquals(result.ciclo?.mensaje_entrante_id, "in-1");
});

Deno.test("conversación cerrada no cuenta como espera activa", () => {
  const result = calcularCicloSLA({ configuracion: cfg, mensajes: [incoming("in-1", "2026-12-04T10:00:00Z")], conversacionActiva: false });
  assertEquals(result.estado, "CONVERSACION_CERRADA");
  assertEquals(result.ciclo, null);
});

Deno.test("versiona umbrales usados en el ciclo", () => {
  const result = calcularCicloSLA({ configuracion: cfg, mensajes: [incoming("in-1", "2026-12-04T10:00:00Z")], ahora: "2026-12-04T10:00:30Z" });
  assertEquals(result.ciclo?.version_configuracion_sla, 3);
  assertEquals(result.ciclo?.umbral_verde_snapshot, 1);
});

Deno.test("persistencia: registra primer entrante y no reinicia con el segundo", async () => {
  const rows = [];
  const db = {
    ConfiguracionSLA: { filter: async () => [] },
    CicloAtencionSLA: {
      filter: async (query) => rows.filter((r) => Object.entries(query).every(([k, v]) => r[k] === v)),
      create: async (data) => { const row = { id: "cycle-" + (rows.length + 1), ...data }; rows.push(row); return row; },
    },
  };
  const conversation = { id: "local-1", tenant_id: "t1", profile_id: "p1", cuenta_id: "a1", conversacion_id: "c1", canal: "whatsapp", empresa_id: "e1" };
  const first = await (await import("./slaConversacion.ts")).registrarEntradaSLA(db, {
    conversation,
    event: { tenant_id: "t1", profile_id: "p1", account_id: "a1", canal: "whatsapp", platform_message_id: "m1", mensaje_enviado_en: "2026-12-04T10:00:00Z" },
  });
  const second = await (await import("./slaConversacion.ts")).registrarEntradaSLA(db, {
    conversation,
    event: { tenant_id: "t1", profile_id: "p1", account_id: "a1", canal: "whatsapp", platform_message_id: "m2", mensaje_enviado_en: "2026-12-04T10:00:40Z" },
  });
  assertEquals(first.created, true);
  assertEquals(second.created, false);
  assertEquals(second.reason, "WAITING_CYCLE_ALREADY_OPEN");
  assertEquals(rows.length, 1);
  assertEquals(rows[0].mensaje_entrante_id, "m1");
});

Deno.test("persistencia: respuesta AI confirmada cierra ciclo y SYSTEM no", async () => {
  const rows = [{
    id: "cycle-1", tenant_id: "t1", profile_id: "p1", account_id: "a1", canal: "whatsapp",
    conversacion_id: "c1", estado_ciclo: "PENDIENTE", fecha_inicio_espera: "2026-12-04T10:00:00Z",
    unidad_tiempo_snapshot: "MINUTOS", umbral_verde_snapshot: 1, umbral_naranja_snapshot: 2,
  }];
  const db = { CicloAtencionSLA: {
    filter: async (query) => rows.filter((r) => Object.entries(query).every(([k, v]) => r[k] === v)),
    updateMany: async (query, update) => {
      const row = rows.find((r) => Object.entries(query).every(([k, v]) => r[k] === v));
      if (!row) return { updated: 0 };
      Object.assign(row, update.$set); return { updated: 1 };
    },
  }};
  const { cerrarCicloSLA } = await import("./slaConversacion.ts");
  const system = await cerrarCicloSLA(db, { event: {}, salida: { tenant_id:"t1", profile_id:"p1", account_id:"a1", canal:"whatsapp", conversation_id:"c1", origin:"SYSTEM", status:"SENT" } });
  assertEquals(system.closed, false);
  assertEquals(rows[0].estado_ciclo, "PENDIENTE");
  const ai = await cerrarCicloSLA(db, { event: {}, salida: {
    tenant_id:"t1", profile_id:"p1", account_id:"a1", canal:"whatsapp", conversation_id:"c1",
    origin:"AI", status:"SENT", sent_at:"2026-12-04T10:00:45Z", platform_message_id:"out-1",
  }});
  assertEquals(ai.closed, true);
  assertEquals(rows[0].estado_ciclo, "RESPONDIDO");
  assertEquals(rows[0].tiempo_respuesta_segundos, 45);
  assertEquals(rows[0].origen_respuesta, "AI");
});
