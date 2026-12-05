import {
  validarVigenciaPromocion, validarAplicabilidadPromocion, calcularPrecioPromocional,
  resolverMejorPromocion, evaluarPrecioItem, resolverPreciosLote, obtenerPrecioFinal,
  validarDatosPromocion, instanteLocalAUTC,
} from "./motorPromociones.ts";

const T = "tenant-A";
const OTRO = "tenant-B";
const EMP = "emp-1";
const SEDE = "sede-1";
const SERV = "serv-cierre";

// Datos de PRUEBA del caso CEKC (no codificados en el motor).
const cekc = (extra: any = {}) => ({
  id: "p1", tenant_id: T, empresa_id: EMP, codigo_promocion: "BF-2026", nombre: "Black Week · Cierre de Costillas",
  estado: "ACTIVA", tipo_aplicacion: "SERVICIO", servicios_ids: [SERV], canales_aplicables: ["POS", "AGENTE"],
  tipo_descuento: "PRECIO_FIJO", precio_promocional: 715000, prioridad: 10, acumulable: false, version: 1,
  fecha_inicio: "2026-11-24", hora_inicio: "00:00:00", fecha_fin: "2026-12-01", hora_fin: "23:59:59",
  zona_horaria: "America/Bogota", activar_automaticamente: true, finalizar_automaticamente: true,
  condiciones_comerciales: { pago_inicial_porcentaje: 50, saldo_porcentaje: 50, saldo_maximo_sesion: 5 },
  ...extra,
});
const ITEM = { tipo: "SERVICIO", id: SERV, tenant_id: T, categoria: "Corporal" };
const CTX = { tenant_id: T, empresa_id: EMP, sede_id: SEDE, canal: "AGENTE", cantidad: 1 };
const utc = (iso: string) => Date.parse(iso);
const aplica = (promos: any[], ahora: string, ctx: any = CTX, item: any = ITEM) =>
  evaluarPrecioItem({ promociones: promos, item, precioBase: 829000, ctx, ahoraMs: utc(ahora), zonaTenant: "America/Bogota" });
const igual = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} esperado ${JSON.stringify(b)} obtuvo ${JSON.stringify(a)}`); };

Deno.test("1 promoción futura no aplica", () => {
  const r = aplica([cekc()], "2026-11-20T12:00:00Z");
  igual(r.precio_final, 829000); igual(r.tiene_promocion, false); igual(r.promocion_referencia?.motivo, "AUN_NO_INICIA");
});
Deno.test("2 promoción activa aplica ($829.000 → $715.000, descuento $114.000)", () => {
  const r = aplica([cekc()], "2026-11-27T15:00:00Z");
  igual(r.precio_final, 715000); igual(r.descuento_unitario, 114000); igual(r.estado_vigencia, "VIGENTE");
});
Deno.test("3 promoción vencida no aplica", () => {
  const r = aplica([cekc()], "2026-12-02T05:00:01Z");
  igual(r.precio_final, 829000); igual(r.promocion_referencia?.motivo, "PROMOCION_VENCIDA");
});
Deno.test("4 pausada y 5 cancelada no aplican", () => {
  igual(aplica([cekc({ estado: "PAUSADA" })], "2026-11-27T15:00:00Z").precio_final, 829000);
  igual(aplica([cekc({ estado: "CANCELADA" })], "2026-11-27T15:00:00Z").precio_final, 829000);
});
Deno.test("6 inicio exacto (inclusivo): 00:00:00 Bogotá = 05:00:00Z", () => {
  igual(aplica([cekc()], "2026-11-24T04:59:59Z").tiene_promocion, false);
  igual(aplica([cekc()], "2026-11-24T05:00:00Z").tiene_promocion, true);
});
Deno.test("7 final exacto: aplica en el instante final y vence un segundo después", () => {
  igual(aplica([cekc()], "2026-12-02T04:59:59Z").tiene_promocion, true);
  igual(aplica([cekc()], "2026-12-02T05:00:00Z").tiene_promocion, false);
});
Deno.test("8 cambio de día por zona horaria: UTC ya es 2 dic pero en Bogotá sigue 1 dic", () => {
  igual(aplica([cekc()], "2026-12-02T03:00:00Z").tiene_promocion, true);
  igual(instanteLocalAUTC("2026-12-01", "23:59:59", "America/Bogota"), utc("2026-12-02T04:59:59Z"));
  // Misma promoción en otra zona (Madrid, UTC+1): el instante cambia
  const madrid = cekc({ zona_horaria: "Europe/Madrid" });
  igual(validarVigenciaPromocion(madrid, utc("2026-12-02T03:00:00Z")).vigente, false);
});
Deno.test("9 servicio fuera del alcance no aplica", () => {
  const r = aplica([cekc()], "2026-11-27T15:00:00Z", CTX, { ...ITEM, id: "otro" });
  igual(r.tiene_promocion, false); igual(r.decision.evaluadas[0].motivos.includes("SERVICIO_FUERA_DE_ALCANCE"), true);
});
Deno.test("10 sede fuera del alcance no aplica", () => {
  const r = aplica([cekc({ sedes_ids: ["sede-9"] })], "2026-11-27T15:00:00Z");
  igual(r.tiene_promocion, false); igual(r.decision.evaluadas[0].motivos.includes("SEDE_FUERA_DE_ALCANCE"), true);
});
Deno.test("canal fuera de alcance no aplica", () => {
  igual(aplica([cekc()], "2026-11-27T15:00:00Z", { ...CTX, canal: "ONLINE" }).tiene_promocion, false);
});
Deno.test("11 tenant diferente: no aplica (promoción ni ítem de otro tenant)", () => {
  igual(aplica([cekc({ tenant_id: OTRO })], "2026-11-27T15:00:00Z").tiene_promocion, false);
  igual(validarAplicabilidadPromocion(cekc(), { ...ITEM, tenant_id: OTRO }, CTX).motivos.includes("ITEM_OTRO_TENANT"), true);
});
Deno.test("12 incompatibles: gana la prioridad; empate de prioridad: mayor beneficio; luego determinístico", () => {
  const a = cekc({ id: "a", codigo_promocion: "A", prioridad: 5, tipo_descuento: "PORCENTAJE", valor_descuento: 50 });
  const b = cekc({ id: "b", codigo_promocion: "B", prioridad: 20, tipo_descuento: "PORCENTAJE", valor_descuento: 5 });
  const r = aplica([a, b], "2026-11-27T15:00:00Z");
  igual(r.promocion_aplicada?.codigo_promocion, "B"); igual(r.decision.rechazadas[0].motivo, "INCOMPATIBLE_PRINCIPAL_NO_ACUMULABLE");
  const c = cekc({ id: "c", codigo_promocion: "C", prioridad: 10, tipo_descuento: "PORCENTAJE", valor_descuento: 5 });
  const d = cekc({ id: "d", codigo_promocion: "D", prioridad: 10, tipo_descuento: "PORCENTAJE", valor_descuento: 10 });
  igual(aplica([c, d], "2026-11-27T15:00:00Z").promocion_aplicada?.codigo_promocion, "D");
  const e = cekc({ id: "e", codigo_promocion: "E", prioridad: 10, tipo_descuento: "PORCENTAJE", valor_descuento: 10 });
  igual(aplica([e, d], "2026-11-27T15:00:00Z").promocion_aplicada?.codigo_promocion, "D"); // empate total: código ascendente
});
Deno.test("13 acumulables: suman sobre el precio base y respetan límites", () => {
  const a = cekc({ id: "a", codigo_promocion: "A", acumulable: true, tipo_descuento: "PORCENTAJE", valor_descuento: 10, prioridad: 10 });
  const b = cekc({ id: "b", codigo_promocion: "B", acumulable: true, tipo_descuento: "VALOR_FIJO", valor_descuento: 50000, prioridad: 9 });
  const r = aplica([a, b], "2026-11-27T15:00:00Z");
  igual(r.descuento_unitario, 82900 + 50000); igual(r.precio_final, 829000 - 132900); igual(r.promociones_aplicadas.length, 2);
  const grande = cekc({ id: "g", codigo_promocion: "G", acumulable: true, tipo_descuento: "VALOR_FIJO", valor_descuento: 800000, prioridad: 8 });
  const r2 = aplica([a, grande], "2026-11-27T15:00:00Z");
  igual(r2.promociones_aplicadas.length, 1); igual(r2.decision.rechazadas[0].motivo, "LIMITE_COMERCIAL_PRECIO_NO_VALIDO");
  const noAcum = cekc({ id: "n", codigo_promocion: "N", acumulable: false, tipo_descuento: "PORCENTAJE", valor_descuento: 5, prioridad: 1 });
  igual(aplica([a, noAcum], "2026-11-27T15:00:00Z").decision.rechazadas[0].motivo, "NO_ACUMULABLE");
  // limite_descuento recorta el beneficio
  igual((calcularPrecioPromocional(cekc({ tipo_descuento: "PORCENTAJE", valor_descuento: 50, limite_descuento: 100000 }), 829000) as { descuento_unitario: number }).descuento_unitario, 100000);
});
Deno.test("14 precio final cero o negativo se bloquea", () => {
  igual(calcularPrecioPromocional(cekc({ tipo_descuento: "VALOR_FIJO", valor_descuento: 900000 }), 829000).motivo, "PRECIO_FINAL_NEGATIVO");
  igual(calcularPrecioPromocional(cekc({ tipo_descuento: "VALOR_FIJO", valor_descuento: 829000 }), 829000).motivo, "PRECIO_FINAL_CERO_NO_PERMITIDO");
  igual(calcularPrecioPromocional(cekc({ tipo_descuento: "VALOR_FIJO", valor_descuento: 829000, permitir_precio_cero: true }), 829000).valido, true);
  igual(calcularPrecioPromocional(cekc({ precio_minimo_permitido: 800000 }), 829000).motivo, "PRECIO_BAJO_MINIMO_COMERCIAL");
  igual(aplica([cekc({ tipo_descuento: "VALOR_FIJO", valor_descuento: 900000 })], "2026-11-27T15:00:00Z").precio_final, 829000);
});
Deno.test("descuento previo no se duplica salvo acumulación; combo requiere carrito completo", () => {
  igual(aplica([cekc()], "2026-11-27T15:00:00Z", CTX, { ...ITEM, tiene_descuento_previo: true }).tiene_promocion, false);
  const combo = cekc({ tipo_aplicacion: "COMBO", servicios_ids: [SERV], productos_ids: ["prod-1"], tipo_descuento: "PORCENTAJE", valor_descuento: 10 });
  igual(aplica([combo], "2026-11-27T15:00:00Z", { ...CTX, carrito: [{ tipo: "SERVICIO", id: SERV }] }).tiene_promocion, false);
  igual(aplica([combo], "2026-11-27T15:00:00Z", { ...CTX, carrito: [{ tipo: "SERVICIO", id: SERV }, { tipo: "PRODUCTO", id: "prod-1" }] }).tiene_promocion, true);
});
Deno.test("validación de datos: rangos inválidos y negativos", () => {
  igual(validarDatosPromocion(cekc()).length, 0);
  igual(validarDatosPromocion(cekc({ fecha_fin: "2026-11-01" })).length > 0, true);
  igual(validarDatosPromocion(cekc({ tipo_descuento: "PORCENTAJE", valor_descuento: -5 })).length > 0, true);
  igual(validarDatosPromocion(cekc({ tipo_descuento: "PORCENTAJE", valor_descuento: 120 })).length > 0, true);
  igual(validarDatosPromocion(cekc({ canales_aplicables: [] })).length > 0, true);
});

/* ---- Base de datos en memoria para 11, 15 y 16 ---- */
function fakeDb(estado: Record<string, any[]>) {
  const matches = (row: any, q: any) => Object.entries(q || {}).every(([k, v]: any) =>
    v && typeof v === "object" && "$in" in v ? v.$in.includes(row[k]) : row[k] === v);
  const tabla = (nombre: string) => ({
    filter: (q: any, _s?: any, limit = 500, skip = 0) =>
      Promise.resolve((estado[nombre] || []).filter((r) => matches(r, q)).slice(skip, skip + limit)),
  });
  return { ConfiguracionRegional: tabla("ConfiguracionRegional"), PromocionComercial: tabla("PromocionComercial"), Servicio: tabla("Servicio"), Producto: tabla("Producto"), Inventario: tabla("Inventario") };
}
const SERVICIO = { id: SERV, tenant_id: T, empresa_id: EMP, nombre: "Cierre de Costillas Yosag", tipo_precio: "FIJO", precio: 829000, tipo_servicio: "Corporal" };

Deno.test("11b ítem de otro tenant: el motor lo trata como inexistente (acceso denegado)", async () => {
  const db = fakeDb({ Servicio: [SERVICIO], PromocionComercial: [cekc()], ConfiguracionRegional: [{ tenant_id: T, zona_horaria: "America/Bogota" }] });
  const r = await obtenerPrecioFinal(db, { tenantId: OTRO, canal: "AGENTE", tipo: "SERVICIO", id: SERV, ahoraMs: utc("2026-11-27T15:00:00Z") });
  igual(r.ok, false); igual(r.error, "ITEM_NO_ENCONTRADO_EN_TENANT");
});
Deno.test("16 consulta del agente antes, durante y después de la vigencia", async () => {
  const db = fakeDb({ Servicio: [SERVICIO], PromocionComercial: [cekc()], ConfiguracionRegional: [{ tenant_id: T, zona_horaria: "America/Bogota", formato_fecha: "DD/MM/YYYY" }] });
  const consulta = (ahora: string) => obtenerPrecioFinal(db, { tenantId: T, empresa_id: EMP, sede_id: SEDE, canal: "AGENTE", tipo: "SERVICIO", id: SERV, ahoraMs: utc(ahora) });
  const antes: any = await consulta("2026-11-20T12:00:00Z");
  const durante: any = await consulta("2026-11-27T15:00:00Z");
  const despues: any = await consulta("2026-12-03T12:00:00Z");
  igual(antes.precio_final, 829000); igual(antes.tiene_promocion, false);
  igual(durante.precio_final, 715000); igual(durante.descuento_unitario, 114000);
  igual(durante.condiciones_pago, { pago_inicial_porcentaje: 50, saldo_porcentaje: 50, saldo_maximo_sesion: 5 });
  igual(despues.precio_final, 829000); igual(despues.tiene_promocion, false);
});
Deno.test("15 el snapshot histórico no cambia si la promoción se modifica o cancela después", async () => {
  const promo = cekc();
  const db = fakeDb({ Servicio: [SERVICIO], PromocionComercial: [promo], ConfiguracionRegional: [{ tenant_id: T }] });
  const venta: any = await obtenerPrecioFinal(db, { tenantId: T, empresa_id: EMP, canal: "POS", tipo: "SERVICIO", id: SERV, ahoraMs: utc("2026-11-27T15:00:00Z") });
  const linea = JSON.parse(JSON.stringify(venta.snapshot)); // lo que se persiste en LineaOrden
  promo.precio_promocional = 600000; promo.version = 2; promo.estado = "CANCELADA";
  igual(linea.promo_precio_final, 715000); igual(linea.promo_precio_base, 829000); igual(linea.promo_version_regla, 1);
  igual(linea.promocion_id, "p1"); igual(typeof linea.promo_fecha_hora_aplicacion, "string");
  const nueva: any = await obtenerPrecioFinal(db, { tenantId: T, empresa_id: EMP, canal: "POS", tipo: "SERVICIO", id: SERV, ahoraMs: utc("2026-11-27T16:00:00Z") });
  igual(nueva.precio_final, 829000);
});
Deno.test("lote: varias líneas con una sola carga y política consistente", async () => {
  const db = fakeDb({ Servicio: [SERVICIO], PromocionComercial: [cekc()], ConfiguracionRegional: [] });
  const r = await resolverPreciosLote(db, { tenantId: T, empresa_id: EMP, canal: "POS", lineas: [{ tipo: "SERVICIO", id: SERV, cantidad: 2 }], ahoraMs: utc("2026-11-27T15:00:00Z") });
  igual((r.resultados[0] as any).descuento_total, 228000); igual((r.resultados[0] as any).precio_final_total, 1430000);
});
Deno.test("caso CEKC Cierre de Costillas Silver: 20% de descuento ($715.000 → $572.000)", async () => {
  const servicio = { id: "69dd3712a4fead59989ddcdf", tenant_id: T, empresa_id: EMP, sede_id: SEDE, nombre: "Cierre de Costillas Silver", tipo_precio: "FIJO", precio: 715000, tipo_servicio: "Corporal" };
  const promo = cekc({
    id: "promo-cbs20", codigo_promocion: "202612_CBS20OFF", nombre: "CHRISTMAS BEAUTY SALE – CEKC",
    estado: "PROGRAMADA", activar_automaticamente: true, tipo_aplicacion: "SERVICIO",
    servicios_ids: [servicio.id], sedes_ids: [SEDE], canales_aplicables: ["POS", "COTIZACION", "AGENTE"],
    tipo_descuento: "PORCENTAJE", valor_descuento: 20, precio_promocional: null,
    fecha_inicio: "2026-12-01", fecha_fin: "2026-12-31",
  });
  const db = fakeDb({ Servicio: [servicio], PromocionComercial: [promo], ConfiguracionRegional: [{ tenant_id: T, zona_horaria: "America/Bogota" }] });
  const r: any = await resolverPreciosLote(db, {
    tenantId: T, empresa_id: EMP, sede_id: SEDE, canal: "AGENTE",
    lineas: [{ tipo: "SERVICIO", id: servicio.id, cantidad: 1 }],
    ahoraMs: utc("2026-12-05T15:00:00Z"),
  });
  igual(r.resultados[0].ok, true);
  igual(r.resultados[0].tiene_promocion, true);
  igual(r.resultados[0].precio_base, 715000);
  igual(r.resultados[0].descuento_unitario, 143000);
  igual(r.resultados[0].precio_final, 572000);
});
Deno.test("catálogo comercial Inventario: resuelve precio_venta y aplica campaña por id de inventario", async () => {
  const inventario = { id: "inv-1", tenant_id: T, empresa_id: EMP, sede_id: SEDE, nombre: "Kit CEKC", precio_venta: 269900, categoria: "Kit" };
  const promo = cekc({
    tipo_aplicacion: "PRODUCTO", servicios_ids: [], productos_ids: ["inv-1"],
    tipo_descuento: "PORCENTAJE", valor_descuento: 20, fecha_inicio: "2026-11-01", fecha_fin: "2026-12-31",
  });
  const db = fakeDb({ Inventario: [inventario], PromocionComercial: [promo], ConfiguracionRegional: [{ tenant_id: T, zona_horaria: "America/Bogota" }] });
  const r: any = await resolverPreciosLote(db, {
    tenantId: T, empresa_id: EMP, sede_id: SEDE, canal: "AGENTE",
    lineas: [{ tipo: "PRODUCTO", id: "inv-1", cantidad: 1 }],
    ahoraMs: utc("2026-12-05T15:00:00Z"),
  });
  igual(r.resultados[0].ok, true);
  igual(r.resultados[0].precio_base, 269900);
  igual(r.resultados[0].tiene_promocion, true);
  igual(r.resultados[0].precio_final, 215920);
  igual(r.resultados[0].descuento_unitario, 53980);
});