import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { generarSnapshotsCosteoOrden } from "@/lib/snapshotCosteoLineaOrden";
import { registrarCostosVentaOrden } from "@/lib/transaccionCostoVenta";
import { validarVentaConsolidadaPersistida } from "@/lib/validacionVentaConsolidada";
import { filtrarServiciosElegibles } from "@/lib/elegibilidadServicio";
import { usePromocionesCarrito } from "@/hooks/usePromocionesCarrito";
import { validarPreciosServidor, registrarSnapshotVenta } from "@/lib/promoPos";
import { toast } from "sonner";
import ArticulosGrid from "./ArticulosGrid";
import CartPanel from "./CartPanel";
import Paso2Pagos from "./Paso2Pagos";
import Paso3Factura from "./Paso3Factura";

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

export default function VentaPOS() {
  const queryClient = useQueryClient();
  const { sede, empresa, tenant, scopeData } = useTenant();
  const { config: regionalConfig } = useRegional();
  const [currentUser, setCurrentUser] = useState(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUser(u)).catch(() => {});
  }, []);
  const [mobileView, setMobileView] = useState("carrito");
  const [items, setItems] = useState([]);
  usePromocionesCarrito(items, setItems);
  const [cliente, setCliente] = useState(null);
  const [comentario, setComentario] = useState("");
  const [descGlobal, setDescGlobal] = useState(0);
  const [cargosGlobal, setCargosGlobal] = useState(0);
  const [descGlobalPct, setDescGlobalPct] = useState(0);
  const [cargosGlobalPct, setCargosGlobalPct] = useState(0);
  const [propina, setPropina] = useState(0);
  const [ordenCreada, setOrdenCreada] = useState(null);
  const [facturaCreada, setFacturaCreada] = useState(null);
  const [resultadoCosto, setResultadoCosto] = useState(null);
  const [costoPendiente, setCostoPendiente] = useState(null);
  const [costeando, setCosteando] = useState(false);
  const getFechaBogota = () => new Date().toLocaleDateString("es-CO", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
  const fechaVenta = getFechaBogota();

  const { data: pacientes = [] } = useQuery({ queryKey: ["pacientes"], queryFn: () => base44.entities.Patient.list() });
  const { data: servicios = [] } = useQuery({ queryKey: ["servicios"], queryFn: () => base44.entities.Servicio.list() });

  // Obtener el último número usado para mostrar una preview (no definitivo)
  const { data: ordenesAll = [] } = useQuery({ queryKey: ["ordenes_count"], queryFn: () => base44.entities.OrdenVenta.list() });
  const { data: facturasAll = [] } = useQuery({ queryKey: ["facturas_count"], queryFn: () => base44.entities.Factura.list() });

  // Preview del consecutivo (solo informativo, el real se calcula al momento de guardar)
  const getNextOvNum = (ordenes) => {
    if (!ordenes.length) return "OV-000001";
    const maxNum = Math.max(...ordenes.map(o => {
      const m = (o.numero || "").match(/OV-(\d+)/);
      return m ? parseInt(m[1]) : 0;
    }));
    return `OV-${String(maxNum + 1).padStart(6, "0")}`;
  };
  const getNextFacNum = (facturas) => {
    if (!facturas.length) return "FAC-0001";
    const maxNum = Math.max(...facturas.map(f => {
      const m = (f.numero || "").match(/FAC-(\d+)/);
      return m ? parseInt(m[1]) : 0;
    }));
    return `FAC-${String(maxNum + 1).padStart(4, "0")}`;
  };

  const ovNumero = getNextOvNum(ordenesAll);
  const facNumero = getNextFacNum(facturasAll);

  // Totals (mirroring CartPanel logic)
  const subtotalSinDesc = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const descLineas = items.reduce((s, i) => s + calcDescLinea(i), 0);
  const cargosLineas = items.reduce((s, i) => s + (i.cargos_linea || 0), 0);
  const subtotalBase = subtotalSinDesc - descLineas + cargosLineas;
  const descGlobalMonto = (descGlobalPct || 0) > 0 ? subtotalBase * (descGlobalPct / 100) : (descGlobal || 0);
  const cargosGlobalMonto = (cargosGlobalPct || 0) > 0 ? subtotalBase * (cargosGlobalPct / 100) : (cargosGlobal || 0);
  const subtotal = subtotalBase - descGlobalMonto + cargosGlobalMonto + (propina || 0);
  const totalImpuestos = items.reduce((s, i) => {
    if (!i.impuesto_porcentaje) return s;
    const base = i.precio * i.cantidad - calcDescLinea(i) + (i.cargos_linea || 0);
    return s + base * (i.impuesto_porcentaje / 100);
  }, 0);
  const total = subtotal + totalImpuestos;
  const totales = { subtotalSinDesc, descLineas, cargosLineas, descGlobal: descGlobalMonto, cargosGlobal: cargosGlobalMonto, subtotal, iva: totalImpuestos, total };

  const guardarOrden = useMutation({
    mutationFn: async (estado) => {
      const lineasServicio = items.filter(it => ["Servicio", "Sesión Individual"].includes(it.tipo));
      if (lineasServicio.length) {
        const tenantId = tenant?.id || scopeData()?.tenant_id;
        const [serviciosFrescos, configRows] = await Promise.all([
          base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500),
          base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1),
        ]);
        const elegibles = new Set(filtrarServiciosElegibles(serviciosFrescos || [], configRows?.[0] || { disponibilidad_comercial_activa: true }, "POS").map(s => s.id));
        const rechazados = lineasServicio.filter(it => !elegibles.has(it.id));
        if (rechazados.length) throw new Error("La venta contiene servicios que ya no son elegibles comercialmente: " + rechazados.map(it => it.nombre).join(", "));
      }
      // El servidor recalcula promociones y precio base antes de confirmar; el navegador no impone el precio.
      if (estado === "Completada") {
        await validarPreciosServidor({ tenantId: tenant?.id || scopeData()?.tenant_id, empresaId: empresa?.id, sedeId: sede?.id, items });
      }
      // Reintento seguro: reutilizar la orden ya completada creada en esta sesión.
      if (ordenCreada?.id && ordenCreada.estado === "Completada") {
        const existentes = await base44.entities.OrdenVenta.filter({ id: ordenCreada.id }, undefined, 1);
        if (existentes?.[0]) return existentes[0];
      }
      // Recalcular consecutivo en tiempo real para evitar duplicados
      const todasOrdenes = await base44.entities.OrdenVenta.list();
      const freshOvNum = getNextOvNum(todasOrdenes);
      const fechaVentaGuardado = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
      const ovData = { numero: freshOvNum, fecha_venta: fechaVentaGuardado, cliente_id: cliente?.id || null, cliente_nombre: cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso", subtotal_sin_descuento: subtotalSinDesc, descuento_lineas: descLineas, cargos_lineas: cargosLineas, descuento_global: descGlobalMonto, cargos_global: cargosGlobalMonto, propina, subtotal, iva: totalImpuestos, total, comentarios: comentario, estado };
      const ov = await base44.entities.OrdenVenta.create({ ...ovData, ...scopeData() });
      for (const it of items) {
        const esServicio = ["Servicio", "Sesión Individual"].includes(it.tipo);
        await base44.entities.LineaOrden.create({
          orden_id: ov.id,
          codigo: it.codigo,
          nombre: it.nombre,
          tipo: it.tipo,
          servicio_id: esServicio ? it.id : null,
          producto_id: it.tipo === "Producto" ? it.id : null,
          precio: it.precio,
          cantidad: it.cantidad,
          descuento_tipo: it.descuento_tipo,
          descuento_valor: it.descuento_valor,
          descuento_autorizado: it.descuento_autorizado,
          cargos_linea: it.cargos_linea,
          vendedor: it.vendedor,
          notas: it.notas,
          subtotal: it.subtotal || it.precio * it.cantidad,
          ...scopeData(),
        });
      }
      // Fotografía histórica de promoción por línea (la escribe el servidor; las ventas pasadas no se recalculan).
      if (estado === "Completada") await registrarSnapshotVenta({ tenantId: tenant?.id || scopeData()?.tenant_id, ordenId: ov.id });
      return ov;
    }
  });

  const guardarFactura = useMutation({
    mutationFn: async ({ ov, pagos }) => {
      // Reintento seguro: reutilizar la factura ya creada para esta orden.
      const facturasDeOrden = await base44.entities.Factura.filter({ orden_id: ov.id }, undefined, 10);
      const facturaExistente = (facturasDeOrden || []).find(f => f.estado_factura === "Facturada");
      if (facturaExistente) {
        const pagosExistentes = await base44.entities.TransaccionPago.filter({ factura_id: facturaExistente.id }, undefined, 500);
        return { factura: facturaExistente, pagoIds: (pagosExistentes || []).map(p => p.id), pagosYaRegistrados: true };
      }
      // Recalcular consecutivo en tiempo real para evitar duplicados
      const todasFacturas = await base44.entities.Factura.list();
      const freshFacNum = getNextFacNum(todasFacturas);
      const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);
      const estadoPago = totalPagado >= total ? "Pagada Total" : totalPagado > 0 ? "Pagada Parcial" : "Pendiente";
      const nowLocal = new Date();
      const fechaHoraLocal = nowLocal.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + nowLocal.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      const usuarioActual = currentUser?.full_name || currentUser?.email || "Desconocido";
      const fac = await base44.entities.Factura.create({ numero: freshFacNum, fecha_venta: fechaHoraLocal, orden_id: ov.id, orden_numero: ov.numero, cliente_id: cliente?.id || null, cliente_nombre: ov.cliente_nombre, subtotal, iva: totalImpuestos, total, saldo: Math.max(0, total - totalPagado), estado_factura: "Facturada", estado_pago: estadoPago, fecha_creacion: fechaHoraLocal, creado_por: usuarioActual, fecha_modificacion: fechaHoraLocal, modificado_por: usuarioActual, sede_id: sede?.id || null, empresa_id: empresa?.id || null, tenant_id: tenant?.id || null });
      const fechaHoraPago = nowLocal.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + nowLocal.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
      const pagosPersistidos = [];
      for (const [idx, pago] of pagos.entries()) {
        const pagoPersistido = await base44.entities.TransaccionPago.create({ factura_id: fac.id, factura_numero: fac.numero, orden_id: ov.id, orden_numero: ov.numero, cliente_id: cliente?.id || null, cliente_nombre: ov.cliente_nombre, metodo: pago.metodo, monto: pago.monto, referencia: pago.referencia, fecha: fechaHoraPago, secuencia: idx + 1, ...scopeData() });
        pagosPersistidos.push(pagoPersistido);
      }
      return { factura: fac, pagoIds: pagosPersistidos.map((pago) => pago.id) };
    }
  });

  const handleProcederPago = () => {
    if (items.length === 0) return toast.error("Agrega artículos primero");
    setStep(1);
  };

  const crearPlanesDesdeFactura = async (fac) => {
    const payload = { facturaId: fac.id, autor: currentUser?.full_name || currentUser?.email || "POS", zonaHoraria: regionalConfig?.zona_horaria };
    let ultimoError = "La función no confirmó la creación de los planes.";
    for (let intento = 0; intento < 3; intento++) {
      try {
        const res = await base44.functions.invoke("crearPlanesDesdeFactura", payload);
        // Compatibilidad con las formas de respuesta habituales del SDK.
        const resultado = res?.data ?? res;
        if (resultado?.success === true) {
          queryClient.invalidateQueries({ queryKey: ["treatmentPlans", fac.cliente_id] });
          queryClient.invalidateQueries({ queryKey: ["treatment-plans", fac.cliente_id] });
          return { success: true, resultado };
        }
        ultimoError = resultado?.faltantes?.map((f) => f.error).filter(Boolean).join("; ")
          || resultado?.error || resultado?.message
          || (resultado?.motivo === "sin_servicios" ? "La orden no contiene líneas de servicio." : "Respuesta sin confirmación de éxito.");
      } catch (e) {
        ultimoError = e?.response?.data?.error || e?.message || String(e);
      }
    }
    console.error("Error creando planes desde factura", { facturaId: fac.id, error: ultimoError });
    toast.error(`No se pudieron confirmar los planes de tratamiento: ${ultimoError}`);
    return { success: false, error: ultimoError };
  };

  // Costeo aislado: nunca lanza ni bloquea la confirmación de la venta
  const intentarCosteo = async ({ ordenId, factura, pagoIds }) => {
    setCosteando(true);
    try {
      const validacion = await validarVentaConsolidadaPersistida({ ordenId, facturaId: factura.id, pagoIds });
      if (!validacion.valida) {
        setResultadoCosto({ exito: false, motivo: validacion.motivo, incompletas: [] });
        return;
      }
      const sinSnapshot = await generarSnapshotsCosteoOrden({ ordenId, configRegional: regionalConfig });
      const res = await registrarCostosVentaOrden({
        ordenId, factura, pagoIds,
        autor: currentUser?.full_name || currentUser?.email || "POS",
        configRegional: regionalConfig,
      });
      const incompletas = [...(res?.incompletas || [])];
      sinSnapshot.forEach((s) => { if (!incompletas.some((i) => i.lineaId === s.lineaId)) incompletas.push(s); });
      const exito = !!res?.exito && incompletas.length === 0;
      setResultadoCosto({ exito, motivo: res?.motivo, incompletas });
    } catch (e) {
      console.warn("Costo de venta no registrado:", e);
      setResultadoCosto({ exito: false, motivo: "No fue posible registrar el costo de venta (error o interrupción de red).", incompletas: [] });
    } finally {
      setCosteando(false);
    }
  };

  const reintentarCosteo = () => costoPendiente && intentarCosteo(costoPendiente);

  const handleCompletarVenta = async (pagos) => {
    const ov = await guardarOrden.mutateAsync("Completada");
    setOrdenCreada(ov);
    const { factura: fac, pagoIds, pagosYaRegistrados } = await guardarFactura.mutateAsync({ ov, pagos });
    setOrdenCreada(ov);
    setFacturaCreada(fac);

    // La compra efectiva de un servicio convierte al lead vinculado en paciente.
    // La venta de productos por sí sola no cambia el ciclo de vida comercial.
    if (cliente?.id && items.some((item) => ["Servicio", "Sesión Individual"].includes(item.tipo))) {
      try {
        await base44.entities.Patient.update(cliente.id, { estado_relacion: "PACIENTE" });
        queryClient.invalidateQueries({ queryKey: ["patient", cliente.id] });
        queryClient.invalidateQueries({ queryKey: ["patients"] });
      } catch (error) {
        console.error("No se pudo actualizar el estado comercial del paciente:", error);
        toast.warning("La venta fue registrada, pero no se pudo actualizar el estado comercial del paciente.");
      }
    }

    // Los documentos principales ya están persistidos. Las tareas derivadas se notifican
    // por separado y no deben impedir que el usuario llegue al resumen de la factura.
    const erroresSecundarios = [];
    const planes = await crearPlanesDesdeFactura(fac);
    if (!planes.success) erroresSecundarios.push(`Planes: ${planes.error}`);

    setCostoPendiente({ ordenId: ov.id, factura: fac, pagoIds });
    await intentarCosteo({ ordenId: ov.id, factura: fac, pagoIds });

    try {
      const movimientoRes = await base44.functions.invoke("procesarVentaInventario", { factura_id: fac.id });
      const movimiento = movimientoRes?.data ?? movimientoRes;
      if (movimiento?.success !== true) {
        throw new Error(movimiento?.error || movimiento?.message || "No se confirmó el descuento de inventario.");
      }
    } catch (error) {
      erroresSecundarios.push(`Inventario: ${error?.response?.data?.error || error?.message || String(error)}`);
    }

    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count", "inventarios_venta", "inventario", "transacciones_inventario"] });
    setStep(2);
    if (erroresSecundarios.length) {
      toast.warning(`Factura ${fac.numero} creada. Revisa: ${erroresSecundarios.join(" | ")}`);
    } else if (pagosYaRegistrados) {
      toast.success(`Factura ${fac.numero} recuperada y verificada.`);
    } else {
      toast.success(`Venta ${fac.numero} completada correctamente.`);
    }
  };

  const resetCart = () => {
    setItems([]); setCliente(null); setComentario(""); setDescGlobal(0); setCargosGlobal(0);
    setDescGlobalPct(0); setCargosGlobalPct(0); setPropina(0);
    setOrdenCreada(null); setFacturaCreada(null);
    setResultadoCosto(null); setCostoPendiente(null);
    setStep(0);
    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count", "citas"] });
  };

  if (step === 0) return (
    <div className="flex h-[calc(100vh-120px)] overflow-hidden">
      <div className={`${mobileView === 'articulos' ? 'flex' : 'hidden'} md:flex flex-1 flex-col overflow-hidden`}>
        <ArticulosGrid onAdd={item => { setItems(p => [...p, item]); }} onBack={() => setMobileView('carrito')} />
      </div>
      <div className={`${mobileView === 'carrito' ? 'flex' : 'hidden'} md:flex flex-col w-full md:w-auto`}>
        <CartPanel
          items={items} setItems={setItems}
          cliente={cliente} setCliente={setCliente}
          comentario={comentario} setComentario={setComentario}
          descGlobal={descGlobal} setDescGlobal={setDescGlobal}
          cargosGlobal={cargosGlobal} setCargosGlobal={setCargosGlobal}
          descGlobalPct={descGlobalPct} setDescGlobalPct={setDescGlobalPct}
          cargosGlobalPct={cargosGlobalPct} setCargosGlobalPct={setCargosGlobalPct}
          propina={propina} setPropina={setPropina}
          ovNumero={ovNumero}
          fechaVenta={fechaVenta}
          onNext={handleProcederPago}
          pacientes={pacientes}
          onShowArticulos={() => setMobileView('articulos')}
        />
      </div>
    </div>
  );

  if (step === 1) return (
    <div className="overflow-y-auto h-[calc(100vh-120px)]">
      <Paso2Pagos orden={ordenCreada} cliente={cliente} items={items} totales={totales} onBack={() => setStep(0)} onComplete={handleCompletarVenta} />
    </div>
  );

  if (step === 2) return (
    <div className="overflow-y-auto h-[calc(100vh-120px)]">
      <Paso3Factura factura={facturaCreada} orden={ordenCreada} cliente={cliente} totales={totales} onFinish={resetCart} resultadoCosto={resultadoCosto} costeando={costeando} onReintentarCosto={reintentarCosteo} />
    </div>
  );
}