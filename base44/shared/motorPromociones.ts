// Motor centralizado de promociones y descuentos de Smart Clinik.
// ÚNICA fuente autoritativa de precios promocionales: backend (gestionarPromociones, automatizacionBandeja,
// y cualquier flujo comercial) lo importa; el frontend solo consulta resultados.
//
// Política de selección (determinística y documentada):
//   1) mayor prioridad  2) mayor beneficio (mayor descuento unitario)  3) mayor especificidad
//   (SERVICIO/PRODUCTO > COMBO > CATEGORIA > GLOBAL)  4) código de promoción ascendente  5) id ascendente.
// Acumulación: solo si la promoción principal es acumulable; las demás candidatas deben ser acumulables, no
// PRECIO_FIJO y no violar límites. Cada descuento se calcula sobre el precio base (no se compone) y nunca se
// aplican dos descuentos incompatibles de forma silenciosa: toda candidata rechazada queda registrada.

export const ZONA_RESPALDO = "America/Bogota";
export const ESTADOS_PROMOCION = ["BORRADOR", "PROGRAMADA", "ACTIVA", "PAUSADA", "VENCIDA", "CANCELADA"];
export const TIPOS_APLICACION = ["GLOBAL", "CATEGORIA", "SERVICIO", "PRODUCTO", "COMBO"];
export const TIPOS_DESCUENTO = ["PORCENTAJE", "VALOR_FIJO", "PRECIO_FIJO"];
export const CANALES_VALIDOS = ["POS", "COTIZACION", "AGENTE", "ONLINE", "AGENDA"];
export const CRITERIO_DESEMPATE = "prioridad > mayor beneficio > especificidad > codigo_promocion > id";

const ESPECIFICIDAD: Record<string, number> = { SERVICIO: 4, PRODUCTO: 4, COMBO: 3, CATEGORIA: 2, GLOBAL: 1 };
const redondear = (n: number) => Math.round(n * 100) / 100;
const texto = (v: unknown) => String(v ?? "").trim();
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(texto).filter(Boolean) : []);
const norm = (v: unknown) => texto(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ------------------------------ Tiempo ------------------------------ */

export function zonaValida(zona: unknown): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: texto(zona) });
    return texto(zona) !== "";
  } catch {
    return false;
  }
}

export function resolverZona(...candidatas: unknown[]): string {
  for (const c of candidatas) if (zonaValida(c)) return texto(c);
  return ZONA_RESPALDO;
}

export function normalizarHora(hora: unknown): string | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(texto(hora));
  if (!m) return null;
  const [h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function offsetZonaMs(utcMs: number, zona: string): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const p: Record<string, string> = {};
  for (const x of partes) p[x.type] = x.value;
  const comoUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return comoUTC - Math.floor(utcMs / 1000) * 1000;
}

// Convierte fecha/hora de pared en la zona indicada al instante UTC (ms). null si el dato es inválido.
export function instanteLocalAUTC(fecha: unknown, hora: unknown, zona: string): number | null {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto(fecha));
  const h = normalizarHora(hora);
  if (!f || !h) return null;
  const [hh, mm, ss] = h.split(":").map(Number);
  const ingenuo = Date.UTC(+f[1], +f[2] - 1, +f[3], hh, mm, ss);
  if (new Date(ingenuo).getUTCMonth() !== +f[2] - 1) return null;
  let candidato = ingenuo - offsetZonaMs(ingenuo, zona);
  candidato = ingenuo - offsetZonaMs(candidato, zona);
  return candidato;
}

export function fechaHoraEnZona(ms: number, zona: string): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(ms));
  const p: Record<string, string> = {};
  for (const x of partes) p[x.type] = x.value;
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}:${p.second}` };
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
// Formato de presentación según Config. Regional (formato_fecha).
export function formatearFechaRegional(fecha: string, formato?: string): string {
  const [y, m, d] = texto(fecha).slice(0, 10).split("-");
  if (!y || !m || !d) return texto(fecha);
  switch (formato) {
    case "MM/DD/YYYY": return `${m}/${d}/${y}`;
    case "YYYY-MM-DD": return `${y}-${m}-${d}`;
    case "DD-MM-YYYY": return `${d}-${m}-${y}`;
    case "DD MMM YYYY": return `${d} ${MESES[Number(m) - 1]} ${y}`;
    default: return `${d}/${m}/${y}`;
  }
}

/* ------------------------------ Vigencia ------------------------------ */

export function validarVigenciaPromocion(promo: any, ahoraMs: number, zonaTenant?: string) {
  const zona = resolverZona(promo?.zona_horaria, zonaTenant);
  const inicio = instanteLocalAUTC(promo?.fecha_inicio, promo?.hora_inicio ?? "00:00:00", zona);
  const fin = instanteLocalAUTC(promo?.fecha_fin, promo?.hora_fin ?? "23:59:59", zona);
  const base = {
    zona_horaria: zona,
    inicio_utc: inicio === null ? null : new Date(inicio).toISOString(),
    fin_utc: fin === null ? null : new Date(fin).toISOString(),
  };
  const estado = texto(promo?.estado);
  const resultado = (vigente: boolean, estado_efectivo: string, motivo: string) => ({ vigente, estado_efectivo, motivo, ...base });

  if (!ESTADOS_PROMOCION.includes(estado)) return resultado(false, "BORRADOR", "ESTADO_INVALIDO");
  if (inicio === null || fin === null || fin < inicio) return resultado(false, estado, "FECHAS_INVALIDAS");
  if (estado === "CANCELADA") return resultado(false, "CANCELADA", "PROMOCION_CANCELADA");
  if (estado === "PAUSADA") return resultado(false, "PAUSADA", "PROMOCION_PAUSADA");
  if (estado === "BORRADOR") return resultado(false, "BORRADOR", "PROMOCION_EN_BORRADOR");
  if (estado === "VENCIDA") return resultado(false, "VENCIDA", "PROMOCION_VENCIDA");

  // Resolución de segundo: el instante final configurado es inclusivo.
  const ahora = Math.floor(ahoraMs / 1000) * 1000;
  if (ahora < inicio) return resultado(false, "PROGRAMADA", "AUN_NO_INICIA");
  if (ahora > fin && promo?.finalizar_automaticamente !== false) return resultado(false, "VENCIDA", "PROMOCION_VENCIDA");
  if (estado === "PROGRAMADA" && promo?.activar_automaticamente === false) {
    return resultado(false, "PROGRAMADA", "ACTIVACION_MANUAL_PENDIENTE");
  }
  return resultado(true, "ACTIVA", "VIGENTE");
}

/* --------------------------- Aplicabilidad --------------------------- */

export function validarAplicabilidadPromocion(promo: any, item: any, ctx: any) {
  const motivos: string[] = [];
  if (!texto(ctx?.tenant_id) || promo?.tenant_id !== ctx.tenant_id) motivos.push("TENANT_NO_COINCIDE");
  if (item?.tenant_id && item.tenant_id !== ctx?.tenant_id) motivos.push("ITEM_OTRO_TENANT");

  if (texto(promo?.empresa_id)) {
    if (!texto(ctx?.empresa_id)) motivos.push("EMPRESA_NO_VERIFICABLE");
    else if (promo.empresa_id !== ctx.empresa_id) motivos.push("EMPRESA_FUERA_DE_ALCANCE");
  }
  const sedes = [...new Set([texto(promo?.sede_id), ...lista(promo?.sedes_ids)].filter(Boolean))];
  if (sedes.length) {
    if (!texto(ctx?.sede_id)) motivos.push("SEDE_NO_VERIFICABLE");
    else if (!sedes.includes(ctx.sede_id)) motivos.push("SEDE_FUERA_DE_ALCANCE");
  }

  const canales = lista(promo?.canales_aplicables).map((c) => c.toUpperCase());
  if (!texto(ctx?.canal)) motivos.push("CANAL_NO_VERIFICABLE");
  else if (!canales.length) motivos.push("CANAL_NO_CONFIGURADO");
  else if (!canales.includes(texto(ctx.canal).toUpperCase())) motivos.push("CANAL_FUERA_DE_ALCANCE");

  const serviciosIds = lista(promo?.servicios_ids);
  const productosIds = lista(promo?.productos_ids);
  const tipoItem = texto(item?.tipo).toUpperCase();
  const enServicios = tipoItem === "SERVICIO" && serviciosIds.includes(texto(item?.id));
  const enProductos = tipoItem === "PRODUCTO" && productosIds.includes(texto(item?.id));
  switch (texto(promo?.tipo_aplicacion)) {
    case "GLOBAL": break;
    case "SERVICIO": if (!enServicios) motivos.push("SERVICIO_FUERA_DE_ALCANCE"); break;
    case "PRODUCTO": if (!enProductos) motivos.push("PRODUCTO_FUERA_DE_ALCANCE"); break;
    case "CATEGORIA": {
      const categorias = lista(promo?.categorias_ids).map(norm);
      if (!texto(item?.categoria) || !categorias.includes(norm(item.categoria))) motivos.push("CATEGORIA_FUERA_DE_ALCANCE");
      break;
    }
    case "COMBO": {
      if (!enServicios && !enProductos) { motivos.push("ITEM_FUERA_DEL_COMBO"); break; }
      const carrito = Array.isArray(ctx?.carrito) ? ctx.carrito : [];
      const presentes = new Set(carrito.map((l: any) => `${texto(l.tipo).toUpperCase()}:${texto(l.id)}`));
      const completo = serviciosIds.every((id) => presentes.has(`SERVICIO:${id}`))
        && productosIds.every((id) => presentes.has(`PRODUCTO:${id}`));
      if (!completo) motivos.push("COMBO_INCOMPLETO");
      break;
    }
    default: motivos.push("TIPO_APLICACION_INVALIDO");
  }

  const minima = Number(promo?.cantidad_minima);
  if (Number.isFinite(minima) && minima > 1 && (Number(ctx?.cantidad) || 1) < minima) motivos.push("CANTIDAD_MINIMA_NO_ALCANZADA");

  const clientes = texto(promo?.clientes_tipo);
  if (clientes && clientes.toUpperCase() !== "TODOS") {
    if (!texto(ctx?.cliente_tipo)) motivos.push("CLIENTE_TIPO_NO_VERIFICABLE");
    else if (norm(ctx.cliente_tipo) !== norm(clientes)) motivos.push("CLIENTE_TIPO_NO_ELEGIBLE");
  }
  if (item?.tiene_descuento_previo === true && promo?.acumulable !== true) motivos.push("DESCUENTO_PREVIO_NO_ACUMULABLE");

  return { aplicable: motivos.length === 0, motivos };
}

/* ------------------------------ Cálculo ------------------------------ */

export function calcularPrecioPromocional(promo: any, precioBase: number, cantidad = 1) {
  const base = Number(precioBase);
  const qty = Math.max(1, Number(cantidad) || 1);
  const invalido = (motivo: string) => ({ valido: false, motivo });
  if (!Number.isFinite(base) || base <= 0) return invalido("PRECIO_BASE_NO_COTIZABLE");

  let descuento: number;
  const tipo = texto(promo?.tipo_descuento);
  if (tipo === "PORCENTAJE") {
    const v = Number(promo?.valor_descuento);
    if (!Number.isFinite(v) || v <= 0 || v > 100) return invalido("VALOR_DESCUENTO_INVALIDO");
    descuento = base * v / 100;
  } else if (tipo === "VALOR_FIJO") {
    const v = Number(promo?.valor_descuento);
    if (!Number.isFinite(v) || v <= 0) return invalido("VALOR_DESCUENTO_INVALIDO");
    descuento = v;
  } else if (tipo === "PRECIO_FIJO") {
    const p = Number(promo?.precio_promocional);
    if (!Number.isFinite(p) || p < 0) return invalido("PRECIO_PROMOCIONAL_INVALIDO");
    descuento = base - p;
  } else {
    return invalido("TIPO_DESCUENTO_INVALIDO");
  }
  descuento = redondear(descuento);
  if (descuento <= 0) return invalido("SIN_BENEFICIO");

  let limiteAplicado = false;
  const limite = Number(promo?.limite_descuento);
  if (Number.isFinite(limite) && limite > 0 && descuento > limite) { descuento = redondear(limite); limiteAplicado = true; }

  const final = redondear(base - descuento);
  if (final < 0) return invalido("PRECIO_FINAL_NEGATIVO");
  if (final === 0 && promo?.permitir_precio_cero !== true) return invalido("PRECIO_FINAL_CERO_NO_PERMITIDO");
  const minimo = Number(promo?.precio_minimo_permitido);
  if (Number.isFinite(minimo) && minimo > 0 && final < minimo) return invalido("PRECIO_BAJO_MINIMO_COMERCIAL");

  return {
    valido: true, motivo: "OK", precio_base: base, cantidad: qty,
    descuento_unitario: descuento, precio_final_unitario: final,
    descuento_total: redondear(descuento * qty), precio_final_total: redondear(final * qty),
    limite_aplicado: limiteAplicado,
  };
}

/* ------------------------- Selección y conflictos ------------------------- */

function comparar(a: any, b: any): number {
  const pa = Number(a.promo.prioridad) || 0, pb = Number(b.promo.prioridad) || 0;
  if (pa !== pb) return pb - pa;
  if (a.calculo.descuento_unitario !== b.calculo.descuento_unitario) return b.calculo.descuento_unitario - a.calculo.descuento_unitario;
  const ea = ESPECIFICIDAD[a.promo.tipo_aplicacion] || 0, eb = ESPECIFICIDAD[b.promo.tipo_aplicacion] || 0;
  if (ea !== eb) return eb - ea;
  const ca = texto(a.promo.codigo_promocion), cb = texto(b.promo.codigo_promocion);
  if (ca !== cb) return ca < cb ? -1 : 1;
  return texto(a.promo.id) < texto(b.promo.id) ? -1 : texto(a.promo.id) > texto(b.promo.id) ? 1 : 0;
}

// candidatas: [{ promo, calculo }] ya aplicables con cálculo válido.
export function resolverMejorPromocion(candidatas: any[], precioBase: number, cantidad = 1) {
  const ordenadas = [...(candidatas || [])].sort(comparar);
  if (!ordenadas.length) {
    return { aplicadas: [], rechazadas: [], descuento_unitario: 0, precio_final_unitario: precioBase, criterio: CRITERIO_DESEMPATE, motivo: "SIN_CANDIDATAS" };
  }
  const principal = ordenadas[0];
  const aplicadas = [principal];
  const rechazadas: any[] = [];
  const maxMinimo = (lst: any[]) => Math.max(0, ...lst.map((x) => Number(x.promo.precio_minimo_permitido) || 0));

  for (const siguiente of ordenadas.slice(1)) {
    let motivo = "";
    if (principal.promo.acumulable !== true) motivo = "INCOMPATIBLE_PRINCIPAL_NO_ACUMULABLE";
    else if (siguiente.promo.acumulable !== true) motivo = "NO_ACUMULABLE";
    else if (principal.promo.tipo_descuento === "PRECIO_FIJO" || siguiente.promo.tipo_descuento === "PRECIO_FIJO") motivo = "PRECIO_FIJO_NO_ACUMULABLE";
    else {
      const tentativas = [...aplicadas, siguiente];
      const suma = redondear(tentativas.reduce((s, x) => s + x.calculo.descuento_unitario, 0));
      const final = redondear(precioBase - suma);
      const permiteCero = tentativas.every((x) => x.promo.permitir_precio_cero === true);
      if (final < 0 || (final === 0 && !permiteCero)) motivo = "LIMITE_COMERCIAL_PRECIO_NO_VALIDO";
      else if (final < maxMinimo(tentativas)) motivo = "LIMITE_COMERCIAL_PRECIO_MINIMO";
    }
    if (motivo) rechazadas.push({ promocion_id: siguiente.promo.id, codigo_promocion: siguiente.promo.codigo_promocion, motivo });
    else aplicadas.push(siguiente);
  }

  const descuentoUnitario = redondear(aplicadas.reduce((s, x) => s + x.calculo.descuento_unitario, 0));
  const finalUnitario = redondear(precioBase - descuentoUnitario);
  const qty = Math.max(1, Number(cantidad) || 1);
  return {
    aplicadas, rechazadas,
    descuento_unitario: descuentoUnitario, precio_final_unitario: finalUnitario,
    descuento_total: redondear(descuentoUnitario * qty), precio_final_total: redondear(finalUnitario * qty),
    criterio: CRITERIO_DESEMPATE,
    motivo: aplicadas.length > 1 ? "ACUMULACION_VALIDADA" : ordenadas.length > 1 ? "MEJOR_PROMOCION_UNICA" : "UNICA_PROMOCION_APLICABLE",
  };
}

/* ------------------------- Evaluación de un ítem ------------------------- */

const resumenPromo = (promo: any, calculo: any, vigencia: any) => ({
  promocion_id: promo.id, codigo_promocion: promo.codigo_promocion, nombre: promo.nombre,
  tipo_promocion: promo.tipo_promocion || "", tipo_descuento: promo.tipo_descuento,
  valor_descuento: promo.tipo_descuento === "PRECIO_FIJO" ? Number(promo.precio_promocional) : Number(promo.valor_descuento),
  descuento_unitario: calculo?.descuento_unitario ?? null, precio_final_unitario: calculo?.precio_final_unitario ?? null,
  version: Number(promo.version) || 1, prioridad: Number(promo.prioridad) || 0, acumulable: promo.acumulable === true,
  fecha_inicio: promo.fecha_inicio, hora_inicio: promo.hora_inicio, fecha_fin: promo.fecha_fin, hora_fin: promo.hora_fin,
  inicio_utc: vigencia.inicio_utc, fin_utc: vigencia.fin_utc, zona_horaria: vigencia.zona_horaria,
  condiciones_comerciales: promo.condiciones_comerciales || null,
});

export function evaluarPrecioItem(params: { promociones: any[]; item: any; precioBase: number; ctx: any; ahoraMs: number; zonaTenant?: string }) {
  const { promociones, item, precioBase, ctx, ahoraMs, zonaTenant } = params;
  const cantidad = Math.max(1, Number(ctx?.cantidad) || 1);
  const evaluadas: any[] = [];
  const candidatas: any[] = [];
  let referencia: any = null;

  for (const promo of promociones || []) {
    const vig = validarVigenciaPromocion(promo, ahoraMs, zonaTenant);
    const ambito = validarAplicabilidadPromocion(promo, item, ctx);
    const motivos = [...(vig.vigente ? [] : [vig.motivo]), ...ambito.motivos];
    let calculo: any = null;
    if (vig.vigente && ambito.aplicable) {
      calculo = calcularPrecioPromocional(promo, precioBase, cantidad);
      if (!calculo.valido) motivos.push(calculo.motivo);
      else candidatas.push({ promo, calculo, vigencia: vig });
    }
    evaluadas.push({
      promocion_id: promo.id, codigo_promocion: promo.codigo_promocion, estado_efectivo: vig.estado_efectivo,
      vigente: vig.vigente, aplicable: motivos.length === 0, motivos,
    });
    // Referencia informativa: promoción de este ítem que NO aplica por vigencia (futura o vencida).
    const soloVigencia = !vig.vigente && ambito.aplicable && ["AUN_NO_INICIA", "PROMOCION_VENCIDA", "ACTIVACION_MANUAL_PENDIENTE", "PROMOCION_PAUSADA"].includes(vig.motivo);
    if (soloVigencia && !referencia) referencia = { ...resumenPromo(promo, null, vig), estado_efectivo: vig.estado_efectivo, motivo: vig.motivo };
  }

  const seleccion = resolverMejorPromocion(candidatas, precioBase, cantidad);
  const aplicadas = seleccion.aplicadas;
  const principal = aplicadas[0] || null;
  const tienePromocion = aplicadas.length > 0;
  const ahoraISO = new Date(ahoraMs).toISOString();
  const descuentoUnitario = tienePromocion ? seleccion.descuento_unitario : 0;
  const precioFinal = tienePromocion ? seleccion.precio_final_unitario : precioBase;

  const snapshot = principal ? {
    promocion_id: principal.promo.id,
    promocion_codigo: principal.promo.codigo_promocion,
    promocion_nombre: principal.promo.nombre,
    promo_tipo_descuento: principal.promo.tipo_descuento,
    promo_valor_descuento: resumenPromo(principal.promo, principal.calculo, principal.vigencia).valor_descuento,
    promo_precio_base: precioBase,
    promo_descuento_total: seleccion.descuento_total,
    promo_precio_final: precioFinal,
    promo_fecha_hora_aplicacion: ahoraISO,
    promo_version_regla: Number(principal.promo.version) || 1,
    promo_acumuladas: aplicadas.slice(1).map((x: any) => ({
      promocion_id: x.promo.id, codigo_promocion: x.promo.codigo_promocion, nombre: x.promo.nombre,
      version: Number(x.promo.version) || 1, descuento_unitario: x.calculo.descuento_unitario,
    })),
    promo_condiciones_aplicadas: JSON.stringify({
      motivo_seleccion: seleccion.motivo, criterio: CRITERIO_DESEMPATE, canal: ctx?.canal, sede_id: ctx?.sede_id || null,
      cantidad, vigencia: { inicio_utc: principal.vigencia.inicio_utc, fin_utc: principal.vigencia.fin_utc, zona_horaria: principal.vigencia.zona_horaria },
      condiciones_comerciales: principal.promo.condiciones_comerciales || null,
      rechazadas: seleccion.rechazadas,
    }),
  } : null;

  return {
    precio_base: precioBase, cantidad, tiene_promocion: tienePromocion,
    descuento_unitario: descuentoUnitario, descuento_total: tienePromocion ? seleccion.descuento_total : 0,
    precio_final: precioFinal, precio_final_total: tienePromocion ? seleccion.precio_final_total : redondear(precioBase * cantidad),
    estado_vigencia: tienePromocion ? "VIGENTE" : "SIN_PROMOCION_VIGENTE",
    promocion_aplicada: principal ? resumenPromo(principal.promo, principal.calculo, principal.vigencia) : null,
    promociones_aplicadas: aplicadas.map((x: any) => resumenPromo(x.promo, x.calculo, x.vigencia)),
    promocion_referencia: tienePromocion ? null : referencia,
    decision: { evaluadas, rechazadas: seleccion.rechazadas, criterio: seleccion.criterio, motivo: seleccion.motivo },
    condiciones_pago: principal?.promo?.condiciones_comerciales || null,
    instante_evaluacion: ahoraISO, snapshot,
  };
}

/* ------------------------- Acceso a datos (servidor) ------------------------- */

const filas = (r: any): any[] => (Array.isArray(r) ? r : (r?.items ?? []));
const PAGINA = 500;
const MAX_PAGINAS = 10;

async function paginar(consulta: (skip: number) => Promise<any>): Promise<any[]> {
  const todas: any[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const lote = filas(await consulta(pagina * PAGINA));
    todas.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return todas;
}

export async function cargarConfigRegional(db: any, tenantId: string): Promise<any> {
  if (!tenantId) return {};
  return filas(await db.ConfiguracionRegional.filter({ tenant_id: tenantId }, undefined, 1))[0] || {};
}

export async function cargarPromocionesTenant(db: any, tenantId: string): Promise<any[]> {
  if (!tenantId) return [];
  return paginar((skip) => db.PromocionComercial.filter(
    { tenant_id: tenantId, estado: { $in: ["PROGRAMADA", "ACTIVA"] } }, "-prioridad", PAGINA, skip,
  ));
}

export async function consultarPromocionesVigentes(db: any, tenantId: string, ahoraMs: number, zonaTenant?: string) {
  const todas = await cargarPromocionesTenant(db, tenantId);
  return todas.filter((p) => validarVigenciaPromocion(p, ahoraMs, zonaTenant).vigente);
}

// Resuelve precios de varias líneas con una sola carga de promociones, ítems y configuración regional.
// lineas: [{ tipo: "SERVICIO"|"PRODUCTO", id, cantidad, tiene_descuento_previo }]
export async function resolverPreciosLote(db: any, params: {
  tenantId: string; empresa_id?: string; sede_id?: string; canal: string; lineas: any[];
  cliente_tipo?: string; ahoraMs?: number;
}) {
  const ahoraMs = params.ahoraMs ?? Date.now(); // instante del SERVIDOR, nunca del navegador
  const lineas = (params.lineas || []).slice(0, 100);
  const [regional, promociones] = await Promise.all([
    cargarConfigRegional(db, params.tenantId),
    cargarPromocionesTenant(db, params.tenantId),
  ]);
  const zonaTenant = resolverZona(regional?.zona_horaria);
  const idsServ = [...new Set(lineas.filter((l) => texto(l.tipo).toUpperCase() === "SERVICIO").map((l) => texto(l.id)).filter(Boolean))];
  const idsProd = [...new Set(lineas.filter((l) => texto(l.tipo).toUpperCase() === "PRODUCTO").map((l) => texto(l.id)).filter(Boolean))];
  const [servicios, productos, inventario] = await Promise.all([
    idsServ.length ? db.Servicio.filter({ tenant_id: params.tenantId, id: { $in: idsServ } }, undefined, 500).then(filas) : [],
    idsProd.length ? db.Producto.filter({ tenant_id: params.tenantId, id: { $in: idsProd } }, undefined, 500).then(filas) : [],
    idsProd.length && db.Inventario ? db.Inventario.filter({ tenant_id: params.tenantId, id: { $in: idsProd } }, undefined, 500).then(filas) : [],
  ]);
  const porId = new Map<string, any>();
  for (const s of servicios) porId.set(`SERVICIO:${s.id}`, s);
  // Compatibilidad: campañas históricas con Producto y catálogo comercial actual con Inventario.
  for (const p of productos) porId.set(`PRODUCTO:${p.id}`, { ...p, _precio_promocion: p.precio });
  for (const p of inventario) porId.set(`PRODUCTO:${p.id}`, { ...p, _precio_promocion: p.precio_venta });
  const carrito = lineas.map((l) => ({ tipo: texto(l.tipo).toUpperCase(), id: texto(l.id) }));

  const resultados = lineas.map((linea) => {
    const tipo = texto(linea.tipo).toUpperCase();
    const id = texto(linea.id);
    const registro = porId.get(`${tipo}:${id}`);
    const cantidad = Math.max(1, Number(linea.cantidad) || 1);
    if (!registro) {
      return { tipo, id, ok: false, error: "ITEM_NO_ENCONTRADO_EN_TENANT", tiene_promocion: false };
    }
    if (params.empresa_id && registro.empresa_id && registro.empresa_id !== params.empresa_id) {
      return { tipo, id, ok: false, error: "ITEM_FUERA_DE_EMPRESA", tiene_promocion: false };
    }
    const precioBase = Number(registro._precio_promocion ?? registro.precio);
    const cotizable = tipo === "PRODUCTO" ? precioBase > 0 : (registro.tipo_precio === "FIJO" && precioBase > 0);
    if (!cotizable) {
      return { tipo, id, ok: true, nombre: registro.nombre, precio_base: Number.isFinite(precioBase) ? precioBase : null, precio_final: Number.isFinite(precioBase) ? precioBase : null, tiene_promocion: false, estado_vigencia: "PRECIO_NO_COTIZABLE", cantidad };
    }
    const item = {
      tipo, id, tenant_id: registro.tenant_id,
      categoria: tipo === "SERVICIO" ? registro.tipo_servicio : registro.categoria,
      tiene_descuento_previo: linea.tiene_descuento_previo === true,
    };
    const evaluacion = evaluarPrecioItem({
      promociones, item, precioBase, ahoraMs, zonaTenant,
      ctx: {
        tenant_id: params.tenantId, empresa_id: params.empresa_id, sede_id: params.sede_id,
        canal: params.canal, cantidad, cliente_tipo: params.cliente_tipo, carrito,
      },
    });
    return { tipo, id, ok: true, nombre: registro.nombre, ...evaluacion };
  });
  return { resultados, instante_evaluacion: new Date(ahoraMs).toISOString(), zona_horaria: zonaTenant, formato_fecha: regional?.formato_fecha || "DD/MM/YYYY" };
}

export async function obtenerPrecioFinal(db: any, params: {
  tenantId: string; empresa_id?: string; sede_id?: string; canal: string; tipo: string; id: string;
  cantidad?: number; carrito?: any[]; cliente_tipo?: string; tiene_descuento_previo?: boolean; ahoraMs?: number;
}) {
  const lineas = [{ tipo: params.tipo, id: params.id, cantidad: params.cantidad, tiene_descuento_previo: params.tiene_descuento_previo }];
  for (const extra of params.carrito || []) lineas.push({ tipo: extra.tipo, id: extra.id, cantidad: 1, tiene_descuento_previo: false });
  const lote = await resolverPreciosLote(db, { ...params, lineas });
  return { ...lote.resultados[0], zona_horaria: lote.zona_horaria, formato_fecha: lote.formato_fecha };
}

/* ------------------------- Validación de datos de la promoción ------------------------- */

export function validarDatosPromocion(d: any): string[] {
  const e: string[] = [];
  const z = (c: boolean, m: string) => { if (!c) e.push(m); };
  z(!!texto(d?.codigo_promocion), "El código de la promoción es obligatorio.");
  z(!!texto(d?.nombre), "El nombre es obligatorio.");
  z(TIPOS_APLICACION.includes(d?.tipo_aplicacion), "Tipo de aplicación inválido.");
  z(TIPOS_DESCUENTO.includes(d?.tipo_descuento), "Tipo de descuento inválido.");
  const zona = resolverZona(d?.zona_horaria);
  const ini = instanteLocalAUTC(d?.fecha_inicio, d?.hora_inicio, zona);
  const fin = instanteLocalAUTC(d?.fecha_fin, d?.hora_fin, zona);
  z(ini !== null, "Fecha u hora de inicio inválida.");
  z(fin !== null, "Fecha u hora de finalización inválida.");
  z(ini === null || fin === null || fin > ini, "La finalización debe ser posterior al inicio.");
  const nn = (v: unknown) => v === undefined || v === null || v === "" || Number(v) >= 0;
  z(nn(d?.valor_descuento) && nn(d?.precio_promocional) && nn(d?.limite_descuento) && nn(d?.cantidad_minima)
    && nn(d?.precio_base_referencia) && nn(d?.precio_minimo_permitido), "No se permiten valores negativos.");
  if (d?.tipo_descuento === "PORCENTAJE") z(Number(d?.valor_descuento) > 0 && Number(d?.valor_descuento) <= 100, "El porcentaje debe estar entre 0 y 100.");
  if (d?.tipo_descuento === "VALOR_FIJO") z(Number(d?.valor_descuento) > 0, "El valor del descuento debe ser mayor que cero.");
  if (d?.tipo_descuento === "PRECIO_FIJO") z(d?.precio_promocional !== undefined && d?.precio_promocional !== "" && Number(d?.precio_promocional) >= 0, "El precio promocional es obligatorio.");
  const canales = lista(d?.canales_aplicables).map((c) => c.toUpperCase());
  z(canales.length > 0 && canales.every((c) => CANALES_VALIDOS.includes(c)), "Selecciona al menos un canal válido.");
  if (d?.tipo_aplicacion === "SERVICIO") z(lista(d?.servicios_ids).length > 0, "Selecciona al menos un servicio.");
  if (d?.tipo_aplicacion === "PRODUCTO") z(lista(d?.productos_ids).length > 0, "Selecciona al menos un producto.");
  if (d?.tipo_aplicacion === "CATEGORIA") z(lista(d?.categorias_ids).length > 0, "Selecciona al menos una categoría.");
  if (d?.tipo_aplicacion === "COMBO") {
    z(lista(d?.servicios_ids).length + lista(d?.productos_ids).length >= 2, "Un combo requiere al menos dos artículos.");
    z(d?.tipo_descuento === "PORCENTAJE", "Los combos solo admiten descuento porcentual.");
  }
  z(!(d?.acumulable === true && d?.tipo_descuento === "PRECIO_FIJO"), "Una promoción de precio fijo no puede ser acumulable.");
  return e;
}

// Campos que definen las condiciones comerciales (cambiarlos con ventas asociadas exige trazabilidad).
export const CAMPOS_CONDICION = [
  "tipo_aplicacion", "servicios_ids", "productos_ids", "categorias_ids", "canales_aplicables", "sedes_ids", "sede_id",
  "clientes_tipo", "cantidad_minima", "acumulable", "prioridad", "tipo_descuento", "valor_descuento",
  "precio_promocional", "limite_descuento", "condiciones_comerciales", "fecha_inicio", "hora_inicio", "fecha_fin",
  "hora_fin", "zona_horaria", "permitir_precio_cero", "precio_minimo_permitido",
];