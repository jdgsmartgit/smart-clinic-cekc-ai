import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { resolverTenantObjetivo, puedeAcceder } from "../../shared/tenantScope.ts";
import { fechaHoraRegional } from "../../shared/zernioApi.ts";
import {
  CANALES_VALIDOS, CAMPOS_CONDICION, calcularPrecioPromocional, cargarConfigRegional, cargarPromocionesTenant,
  resolverPreciosLote, resolverZona, validarAplicabilidadPromocion, validarDatosPromocion, validarVigenciaPromocion,
} from "../../shared/motorPromociones.ts";

const ROLES_GESTION = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];
const CAMPOS = [
  "empresa_id", "sede_id", "codigo_promocion", "nombre", "descripcion", "tipo_promocion", "fecha_inicio", "hora_inicio",
  "fecha_fin", "hora_fin", "zona_horaria", "activar_automaticamente", "finalizar_automaticamente", "tipo_aplicacion",
  "servicios_ids", "productos_ids", "categorias_ids", "canales_aplicables", "sedes_ids", "clientes_tipo",
  "cantidad_minima", "acumulable", "prioridad", "tipo_descuento", "valor_descuento", "precio_promocional",
  "limite_descuento", "precio_base_referencia", "precio_minimo_permitido", "permitir_precio_cero", "condiciones_comerciales",
];
const ARREGLOS = ["servicios_ids", "productos_ids", "categorias_ids", "canales_aplicables", "sedes_ids"];
const NUMEROS = ["cantidad_minima", "prioridad", "valor_descuento", "precio_promocional", "limite_descuento", "precio_base_referencia", "precio_minimo_permitido"];
const BOOLEANOS = ["activar_automaticamente", "finalizar_automaticamente", "acumulable", "permitir_precio_cero"];
const HORAS_72 = 72 * 3600 * 1000;

const json = (data: unknown, status = 200) => Response.json(data, { status });
const texto = (v: unknown) => String(v ?? "").trim();
const filas = (r: any): any[] => (Array.isArray(r) ? r : (r?.items ?? []));
const falla = (status: number, error: string, code = "") => json({ error, ...(code ? { code } : {}) }, status);

function sanear(d: any, tenantId: string) {
  const out: any = { tenant_id: tenantId };
  for (const campo of CAMPOS) {
    if (!(campo in (d || {}))) continue;
    const v = d[campo];
    if (ARREGLOS.includes(campo)) out[campo] = [...new Set((Array.isArray(v) ? v : []).map(texto).filter(Boolean))];
    else if (NUMEROS.includes(campo)) out[campo] = v === "" || v === null || v === undefined ? null : Number(v);
    else if (BOOLEANOS.includes(campo)) out[campo] = v === true;
    else if (campo === "condiciones_comerciales") {
      const c = v || {};
      const num = (x: unknown) => (x === "" || x === null || x === undefined ? undefined : Number(x));
      out[campo] = {
        pago_inicial_porcentaje: num(c.pago_inicial_porcentaje), saldo_porcentaje: num(c.saldo_porcentaje),
        saldo_maximo_sesion: num(c.saldo_maximo_sesion), texto: texto(c.texto).slice(0, 500),
      };
    } else out[campo] = texto(v);
  }
  if (out.canales_aplicables) out.canales_aplicables = out.canales_aplicables.map((c: string) => c.toUpperCase());
  return out;
}

function puedeEditar(acceso: any, tenantId: string, ambito: any): boolean {
  if (ambito.tenant_id !== tenantId) return false;
  if (acceso.platformAdmin) return true;
  const m = acceso.membership;
  if (!m || !ROLES_GESTION.includes(m.rol)) return false;
  if (["superadmin", "admin_tenant"].includes(m.rol)) return true;
  if (!ambito.empresa_id || m.empresa_id !== ambito.empresa_id) return false;
  if (m.rol === "admin_empresa") return true;
  const sedes = [ambito.sede_id, ...(ambito.sedes_ids || [])].filter(Boolean);
  return sedes.length > 0 && sedes.every((s: string) => s === m.sede_id);
}

async function validarReferencias(db: any, tenantId: string, d: any): Promise<string> {
  if (d.empresa_id) {
    if (!filas(await db.Empresa.filter({ tenant_id: tenantId, id: d.empresa_id }, undefined, 1)).length) return "La empresa no pertenece al tenant.";
  }
  const sedes = [...new Set([d.sede_id, ...(d.sedes_ids || [])].filter(Boolean))];
  if (sedes.length) {
    if (!d.empresa_id) return "Las promociones por sede requieren seleccionar la empresa.";
    const reales = filas(await db.Sede.filter({ tenant_id: tenantId, id: { $in: sedes } }, undefined, 200));
    if (reales.length !== sedes.length || reales.some((s: any) => s.empresa_id !== d.empresa_id)) return "Alguna sede no pertenece a la empresa o al tenant.";
  }
  if (d.servicios_ids?.length) {
    const reales = filas(await db.Servicio.filter({ tenant_id: tenantId, id: { $in: d.servicios_ids } }, undefined, 500));
    if (reales.length !== d.servicios_ids.length) return "Alguno de los servicios seleccionados no pertenece al tenant.";
  }
  if (d.productos_ids?.length) {
    const [productos, inventario] = await Promise.all([
      filas(await db.Producto.filter({ tenant_id: tenantId, id: { $in: d.productos_ids } }, undefined, 500)),
      filas(await db.Inventario.filter({ tenant_id: tenantId, id: { $in: d.productos_ids } }, undefined, 500)),
    ]);
    const idsValidos = new Set([...productos, ...inventario].map((p: any) => p.id));
    if (d.productos_ids.some((id: string) => !idsValidos.has(id))) return "Alguno de los productos seleccionados no pertenece al tenant.";
  }
  return "";
}

async function historial(db: any, p: any, accion: string, motivo: string, cambios: unknown, conVentas: boolean, actor: string, zona: string) {
  const ahora = fechaHoraRegional(zona);
  await db.HistorialPromocion.create({
    tenant_id: p.tenant_id, empresa_id: p.empresa_id || "", sede_id: p.sede_id || "", promocion_id: p.id,
    codigo_promocion: p.codigo_promocion, accion, version: Number(p.version) || 1, motivo_cambio: motivo || "",
    con_ventas_asociadas: conVentas, cambios: JSON.stringify(cambios ?? []).slice(0, 8000), realizado_por: actor,
    creado_por: actor, fecha_creacion: ahora, modificado_por: actor, fecha_modificacion: ahora,
  });
}

async function tieneVentas(db: any, tenantId: string, promocionId: string): Promise<boolean> {
  return filas(await db.LineaOrden.filter({ tenant_id: tenantId, promocion_id: promocionId }, undefined, 1)).length > 0;
}

// Sin índice único en Base44: se verifica antes y después de escribir. Si dos registros comparten código,
// conserva el más antiguo (desempate por id) y elimina el nuevo.
async function codigoDisponible(db: any, tenantId: string, codigo: string, excluirId = ""): Promise<boolean> {
  const otros = filas(await db.PromocionComercial.filter({ tenant_id: tenantId, codigo_promocion: codigo }, undefined, 5));
  return !otros.some((o: any) => o.id !== excluirId);
}
async function resolverCarreraCodigo(db: any, tenantId: string, creada: any): Promise<boolean> {
  const mismas = filas(await db.PromocionComercial.filter({ tenant_id: tenantId, codigo_promocion: creada.codigo_promocion }, "created_date", 5));
  if (mismas.length <= 1) return true;
  const ganadora = [...mismas].sort((a, b) => `${a.created_date}${a.id}`.localeCompare(`${b.created_date}${b.id}`))[0];
  if (ganadora.id === creada.id) return true;
  await db.PromocionComercial.delete(creada.id);
  return false;
}

const enriquecer = (p: any, ahoraMs: number, zonaTenant: string) => {
  const v = validarVigenciaPromocion(p, ahoraMs, zonaTenant);
  return { ...p, estado_efectivo: v.estado_efectivo, motivo_vigencia: v.motivo, inicio_utc: v.inicio_utc, fin_utc: v.fin_utc };
};

async function cargarTodas(db: any, tenantId: string, filtro: any = {}): Promise<any[]> {
  const todas: any[] = [];
  for (let pagina = 0; pagina < 10; pagina++) {
    const lote = filas(await db.PromocionComercial.filter({ tenant_id: tenantId, ...filtro }, "-created_date", 500, pagina * 500));
    todas.push(...lote);
    if (lote.length < 500) break;
  }
  return todas;
}

const TRANSICIONES: Record<string, { desde: string[]; hacia: string; historial: string; motivo?: boolean }> = {
  publicar: { desde: ["BORRADOR"], hacia: "PROGRAMADA", historial: "PUBLICADA" },
  activar: { desde: ["PROGRAMADA", "PAUSADA"], hacia: "ACTIVA", historial: "ACTIVADA" },
  pausar: { desde: ["PROGRAMADA", "ACTIVA"], hacia: "PAUSADA", historial: "PAUSADA", motivo: true },
  reanudar: { desde: ["PAUSADA"], hacia: "ACTIVA", historial: "REANUDADA" },
  cancelar: { desde: ["BORRADOR", "PROGRAMADA", "ACTIVA", "PAUSADA"], hacia: "CANCELADA", historial: "CANCELADA", motivo: true },
};

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return falla(405, "Método no permitido");
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return falla(401, "Autenticación requerida");
    const body = await req.json().catch(() => ({}));
    const action = texto(body.action);
    const db = base44.asServiceRole.entities;

    const ctx = await resolverTenantObjetivo(db, user, texto(body.tenantId));
    if (ctx.error) return json(ctx.error.body, ctx.error.status);
    const tenantId = ctx.tenantId;
    const acceso = { platformAdmin: ctx.platformAdmin, membership: ctx.membership };
    const esGestor = ctx.platformAdmin || ROLES_GESTION.includes(ctx.membership?.rol);
    const regional = await cargarConfigRegional(db, tenantId);
    const zonaTenant = resolverZona(regional?.zona_horaria);
    const actor = user.email || user.id;
    const ahoraMs = Date.now(); // reloj del servidor

    /* ------------------- Consulta de precios (cualquier miembro autorizado) ------------------- */
    if (action === "precios") {
      const canal = texto(body.canal).toUpperCase();
      if (!CANALES_VALIDOS.includes(canal)) return falla(400, "Canal inválido.");
      const empresaId = texto(body.empresa_id);
      const sedeId = texto(body.sede_id);
      if (!puedeAcceder(acceso as any, { tenant_id: tenantId, empresa_id: empresaId || undefined, sede_id: sedeId || undefined })) {
        return falla(403, "No tienes acceso al ámbito solicitado.", "SCOPE_DENIED");
      }
      const lote = await resolverPreciosLote(db, {
        tenantId, empresa_id: empresaId, sede_id: sedeId, canal, lineas: Array.isArray(body.lineas) ? body.lineas : [],
        cliente_tipo: texto(body.cliente_tipo), ahoraMs,
      });
      return json(lote);
    }

    /* ------------------- Snapshot histórico al confirmar una venta ------------------- */
    if (action === "registrar_snapshot_venta") {
      const ordenId = texto(body.orden_id);
      if (!ordenId) return falla(400, "orden_id es obligatorio.");
      const orden = filas(await db.OrdenVenta.filter({ id: ordenId, tenant_id: tenantId }, undefined, 1))[0];
      if (!orden) return falla(404, "La orden no existe en este tenant.");
      if (!puedeAcceder(acceso as any, { tenant_id: tenantId, empresa_id: orden.empresa_id, sede_id: orden.sede_id })) {
        return falla(403, "No tienes acceso al ámbito de la orden.", "SCOPE_DENIED");
      }
      const lineas = filas(await db.LineaOrden.filter({ orden_id: ordenId, tenant_id: tenantId }, undefined, 500));
      const elegibles = lineas.filter((l: any) => !l.promocion_id && ((l.tipo === "Servicio" && l.servicio_id) || (l.tipo === "Producto" && l.producto_id)));
      const lote = await resolverPreciosLote(db, {
        tenantId, empresa_id: orden.empresa_id, sede_id: orden.sede_id, canal: "POS", ahoraMs,
        lineas: elegibles.map((l: any) => ({ tipo: l.tipo === "Servicio" ? "SERVICIO" : "PRODUCTO", id: l.tipo === "Servicio" ? l.servicio_id : l.producto_id, cantidad: l.cantidad })),
      });
      let registradas = 0;
      const discrepancias: any[] = [];
      for (let i = 0; i < elegibles.length; i++) {
        const linea = elegibles[i];
        const r: any = lote.resultados[i];
        if (!r?.tiene_promocion) continue;
        const bruto = Number(linea.precio) * Number(linea.cantidad || 1);
        const descLinea = linea.descuento_tipo === "Porcentaje" ? bruto * Number(linea.descuento_valor || 0) / 100
          : linea.descuento_tipo === "Monto fijo" ? Number(linea.descuento_valor || 0) : 0;
        if (Math.abs(descLinea - r.descuento_total) <= 1 && Math.abs(Number(linea.precio) - r.precio_base) <= 0.5) {
          await db.LineaOrden.update(linea.id, r.snapshot);
          registradas++;
        } else if (descLinea === 0) {
          discrepancias.push({ linea_id: linea.id, esperado: r.descuento_total, real: 0, promocion: r.promocion_aplicada?.codigo_promocion });
        }
      }
      return json({ success: true, registradas, discrepancias, instante: lote.instante_evaluacion });
    }

    /* ------------------- Administración (solo roles de gestión) ------------------- */
    if (!esGestor) return falla(403, "Solo los administradores pueden gestionar promociones.", "RBAC_DENIED");

    if (action === "listar") {
      const f = body.filtros || {};
      const q = texto(f.q).toLowerCase();
      const todas = await cargarTodas(db, tenantId, texto(f.empresa_id) ? { empresa_id: texto(f.empresa_id) } : {});
      const mapa = todas.map((p) => enriquecer(p, ahoraMs, zonaTenant)).filter((p) => {
        if (texto(f.estado) && f.estado !== "TODAS" && p.estado_efectivo !== f.estado) return false;
        if (q && !`${p.codigo_promocion} ${p.nombre}`.toLowerCase().includes(q)) return false;
        const sede = texto(f.sede_id);
        if (sede) {
          const sedes = [p.sede_id, ...(p.sedes_ids || [])].filter(Boolean);
          if (sedes.length && !sedes.includes(sede)) return false;
        }
        if (texto(f.desde) && p.fecha_fin < f.desde) return false;
        if (texto(f.hasta) && p.fecha_inicio > f.hasta) return false;
        return true;
      });
      const total = mapa.length;
      const pagina = Math.max(0, Number(body.pagina) || 0);
      const tamano = Math.min(Math.max(Number(body.tamano) || 50, 1), 100);
      const visibles = mapa.slice(pagina * tamano, pagina * tamano + tamano);
      const ids = visibles.map((p) => p.id);
      const ventas = ids.length ? filas(await db.LineaOrden.filter({ tenant_id: tenantId, promocion_id: { $in: ids } }, undefined, 5000)) : [];
      const resumen = new Map<string, { n: number; desc: number }>();
      for (const l of ventas) {
        const acc = resumen.get(l.promocion_id) || { n: 0, desc: 0 };
        acc.n += 1; acc.desc += Number(l.promo_descuento_total) || 0;
        resumen.set(l.promocion_id, acc);
      }
      return json({
        total, pagina, tamano, zona_horaria: zonaTenant,
        promociones: visibles.map((p) => ({
          ...p, ventas_asociadas: resumen.get(p.id)?.n || 0, descuento_otorgado: resumen.get(p.id)?.desc || 0,
          editable: puedeEditar(acceso, tenantId, p),
        })),
      });
    }

    if (action === "proximas") {
      const todas = await cargarPromocionesTenant(db, tenantId);
      const proximas = todas.map((p) => enriquecer(p, ahoraMs, zonaTenant))
        .filter((p) => p.estado_efectivo === "ACTIVA" && p.fin_utc && Date.parse(p.fin_utc) - ahoraMs <= HORAS_72)
        .sort((a, b) => Date.parse(a.fin_utc) - Date.parse(b.fin_utc));
      return json({ promociones: proximas });
    }

    if (action === "historial") {
      const id = texto(body.id);
      const promo = filas(await db.PromocionComercial.filter({ id, tenant_id: tenantId }, undefined, 1))[0];
      if (!promo) return falla(404, "Promoción no encontrada.");
      const items = filas(await db.HistorialPromocion.filter({ tenant_id: tenantId, promocion_id: id }, "-created_date", 100));
      return json({ historial: items });
    }

    if (action === "previsualizar") {
      const borrador = { ...sanear(body.promocion || {}, tenantId), id: "borrador", estado: "ACTIVA" };
      const tipo = texto(body.item?.tipo).toUpperCase();
      const itemId = texto(body.item?.id);
      const entidad = tipo === "PRODUCTO" ? "Producto" : "Servicio";
      let registro = filas(await db[entidad].filter({ id: itemId, tenant_id: tenantId }, undefined, 1))[0];
      if (!registro && tipo === "PRODUCTO") {
        registro = filas(await db.Inventario.filter({ id: itemId, tenant_id: tenantId }, undefined, 1))[0];
      }
      if (!registro) return falla(404, "El artículo no existe en este tenant.");
      const precioBase = Number(tipo === "PRODUCTO" ? (registro.precio ?? registro.precio_venta) : registro.precio);
      const cantidad = Math.max(1, Number(body.cantidad) || 1);
      const calculo = calcularPrecioPromocional(borrador, precioBase, cantidad);
      const canal = (borrador.canales_aplicables || [])[0] || "POS";
      const aplicabilidad = validarAplicabilidadPromocion(borrador, {
        tipo, id: itemId, tenant_id: tenantId, categoria: tipo === "PRODUCTO" ? registro.categoria : registro.tipo_servicio,
      }, { tenant_id: tenantId, empresa_id: borrador.empresa_id, sede_id: borrador.sede_id || (borrador.sedes_ids || [])[0], canal, cantidad,
        carrito: [{ tipo, id: itemId }, ...(borrador.servicios_ids || []).map((id: string) => ({ tipo: "SERVICIO", id })), ...(borrador.productos_ids || []).map((id: string) => ({ tipo: "PRODUCTO", id }))] });
      return json({ nombre: registro.nombre, precio_base: precioBase, calculo, aplicabilidad, vigencia: validarVigenciaPromocion({ ...borrador, estado: "ACTIVA" }, ahoraMs, zonaTenant) });
    }

    if (action === "guardar") {
      const datos = sanear(body.promocion || {}, tenantId);
      const id = texto(body.promocion?.id);
      const motivo = texto(body.motivo_cambio);
      const ahora = fechaHoraRegional(zonaTenant);
      let existente: any = null;
      if (id) {
        existente = filas(await db.PromocionComercial.filter({ id, tenant_id: tenantId }, undefined, 1))[0];
        if (!existente) return falla(404, "Promoción no encontrada.");
        if (!puedeEditar(acceso, tenantId, existente)) return falla(403, "No tienes permiso sobre el ámbito de esta promoción.", "RBAC_DENIED");
        if (["CANCELADA", "VENCIDA"].includes(enriquecer(existente, ahoraMs, zonaTenant).estado_efectivo)) {
          return falla(409, "Una promoción vencida o cancelada no se puede editar. Duplícala para crear una nueva.", "PROMOCION_CERRADA");
        }
        if (body.promocion?.version !== undefined && Number(body.promocion.version) !== (Number(existente.version) || 1)) {
          return falla(409, "La promoción fue modificada por otra persona. Recarga e intenta de nuevo.", "VERSION_CONFLICT");
        }
      }
      const final = { ...(existente || {}), ...datos, tenant_id: tenantId };
      final.zona_horaria = resolverZona(final.zona_horaria, zonaTenant);
      if (!id && !final.estado) final.estado = "BORRADOR";
      const errores = validarDatosPromocion(final);
      if (errores.length) return falla(400, errores.join(" "), "VALIDATION");
      if (!puedeEditar(acceso, tenantId, final)) return falla(403, "No tienes permiso para crear promociones en ese ámbito.", "RBAC_DENIED");
      const errorRef = await validarReferencias(db, tenantId, final);
      if (errorRef) return falla(400, errorRef, "SCOPE_INVALID");
      if (!(await codigoDisponible(db, tenantId, final.codigo_promocion, id))) return falla(409, "Ya existe una promoción con ese código.", "CODIGO_DUPLICADO");

      if (!existente) {
        const creada = await db.PromocionComercial.create({
          ...datos, zona_horaria: final.zona_horaria, estado: "BORRADOR", version: 1,
          creado_por: actor, fecha_creacion: ahora, modificado_por: actor, fecha_modificacion: ahora, motivo_cambio: motivo || "Creación",
        });
        if (!(await resolverCarreraCodigo(db, tenantId, creada))) return falla(409, "Ya existe una promoción con ese código.", "CODIGO_DUPLICADO");
        await historial(db, creada, "CREADA", motivo || "Creación", [], false, actor, zonaTenant);
        return json({ promocion: creada });
      }

      const cambios: any[] = [];
      for (const campo of CAMPOS) {
        if (!(campo in datos)) continue;
        if (JSON.stringify(existente[campo] ?? null) !== JSON.stringify(datos[campo] ?? null)) {
          cambios.push({ campo, antes: existente[campo] ?? null, despues: datos[campo] ?? null });
        }
      }
      if (!cambios.length) return json({ promocion: existente, sin_cambios: true });
      const conVentas = await tieneVentas(db, tenantId, id);
      const tocaCondiciones = cambios.some((c) => CAMPOS_CONDICION.includes(c.campo));
      if (motivo.length < 5) return falla(400, "Indica el motivo del cambio (mínimo 5 caracteres).", "MOTIVO_REQUERIDO");
      if (conVentas && tocaCondiciones && motivo.length < 15) {
        return falla(400, "Esta promoción ya tiene ventas asociadas. Documenta el motivo del cambio de condiciones (mínimo 15 caracteres). Las ventas históricas no se modifican.", "MOTIVO_VENTAS_REQUERIDO");
      }
      const actualizada = await db.PromocionComercial.update(id, {
        ...datos, zona_horaria: final.zona_horaria, version: (Number(existente.version) || 1) + 1,
        modificado_por: actor, fecha_modificacion: ahora, motivo_cambio: motivo,
      });
      await historial(db, actualizada, "EDITADA", motivo, cambios, conVentas && tocaCondiciones, actor, zonaTenant);
      return json({ promocion: actualizada, con_ventas_asociadas: conVentas });
    }

    if (action === "cambiar_estado") {
      const id = texto(body.id);
      const t = TRANSICIONES[texto(body.accion)];
      if (!t) return falla(400, "Acción inválida.");
      const promo = filas(await db.PromocionComercial.filter({ id, tenant_id: tenantId }, undefined, 1))[0];
      if (!promo) return falla(404, "Promoción no encontrada.");
      if (!puedeEditar(acceso, tenantId, promo)) return falla(403, "No tienes permiso sobre el ámbito de esta promoción.", "RBAC_DENIED");
      const efectivo = enriquecer(promo, ahoraMs, zonaTenant).estado_efectivo;
      if (efectivo === "VENCIDA" && texto(body.accion) !== "cancelar") return falla(409, "La promoción ya venció.", "PROMOCION_CERRADA");
      if (!t.desde.includes(promo.estado)) return falla(409, `No se puede ${texto(body.accion)} una promoción en estado ${promo.estado}.`, "TRANSICION_INVALIDA");
      const motivo = texto(body.motivo_cambio);
      if (t.motivo && motivo.length < 5) return falla(400, "Indica el motivo (mínimo 5 caracteres).", "MOTIVO_REQUERIDO");
      if (["publicar", "activar", "reanudar"].includes(texto(body.accion))) {
        const errores = validarDatosPromocion(promo);
        if (errores.length) return falla(400, errores.join(" "), "VALIDATION");
      }
      const ahora = fechaHoraRegional(zonaTenant);
      const actualizada = await db.PromocionComercial.update(id, {
        estado: t.hacia, version: (Number(promo.version) || 1) + 1, modificado_por: actor, fecha_modificacion: ahora, motivo_cambio: motivo || t.historial,
      });
      await historial(db, actualizada, t.historial, motivo, [{ campo: "estado", antes: promo.estado, despues: t.hacia }], false, actor, zonaTenant);
      return json({ promocion: actualizada });
    }

    if (action === "duplicar") {
      const id = texto(body.id);
      const origen = filas(await db.PromocionComercial.filter({ id, tenant_id: tenantId }, undefined, 1))[0];
      if (!origen) return falla(404, "Promoción no encontrada.");
      if (!puedeEditar(acceso, tenantId, origen)) return falla(403, "No tienes permiso sobre el ámbito de esta promoción.", "RBAC_DENIED");
      let codigo = `${origen.codigo_promocion}-COPIA`;
      for (let n = 2; !(await codigoDisponible(db, tenantId, codigo)) && n < 50; n++) codigo = `${origen.codigo_promocion}-COPIA${n}`;
      const ahora = fechaHoraRegional(zonaTenant);
      const copia: any = { tenant_id: tenantId };
      for (const campo of CAMPOS) if (origen[campo] !== undefined) copia[campo] = origen[campo];
      const creada = await db.PromocionComercial.create({
        ...copia, codigo_promocion: codigo, nombre: `${origen.nombre} (copia)`, estado: "BORRADOR", version: 1,
        creado_por: actor, fecha_creacion: ahora, modificado_por: actor, fecha_modificacion: ahora, motivo_cambio: `Duplicada de ${origen.codigo_promocion}`,
      });
      if (!(await resolverCarreraCodigo(db, tenantId, creada))) return falla(409, "Conflicto de código al duplicar. Intenta de nuevo.", "CODIGO_DUPLICADO");
      await historial(db, creada, "DUPLICADA", `Duplicada de ${origen.codigo_promocion}`, [], false, actor, zonaTenant);
      return json({ promocion: creada });
    }

    return falla(400, "Acción no reconocida.");
  } catch (error: any) {
    console.error("gestionarPromociones:", error);
    const status = error?.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    return json({ error: error?.message || "Error al procesar la solicitud de promociones." }, status);
  }
}