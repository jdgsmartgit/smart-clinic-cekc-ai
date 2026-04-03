import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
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
  const [step, setStep] = useState(0);
  const [items, setItems] = useState([]);
  const [cliente, setCliente] = useState(null);
  const [comentario, setComentario] = useState("");
  const [descGlobal, setDescGlobal] = useState(0);
  const [cargosGlobal, setCargosGlobal] = useState(0);
  const [descGlobalPct, setDescGlobalPct] = useState(0);
  const [cargosGlobalPct, setCargosGlobalPct] = useState(0);
  const [propina, setPropina] = useState(0);
  const [ordenCreada, setOrdenCreada] = useState(null);
  const [facturaCreada, setFacturaCreada] = useState(null);

  const { data: ordenesCount = [] } = useQuery({ queryKey: ["ordenes_count"], queryFn: () => base44.entities.OrdenVenta.list() });
  const { data: facturasCount = [] } = useQuery({ queryKey: ["facturas_count"], queryFn: () => base44.entities.Factura.list() });
  const { data: cotizacionesCount = [] } = useQuery({ queryKey: ["cotizaciones_count"], queryFn: () => base44.entities.Cotizacion.list() });
  const { data: pacientes = [] } = useQuery({ queryKey: ["pacientes"], queryFn: () => base44.entities.Patient.list() });

  const ovNumero = `OV-${String((ordenesCount.length || 0) + 1).padStart(6, "0")}`;
  const facNumero = `FAC-${String((facturasCount.length || 0) + 1).padStart(4, "0")}`;
  const cotNumero = `COT-${String((cotizacionesCount.length || 0) + 1).padStart(4, "0")}`;

  // Totals
  const subtotalSinDesc = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const descLineas = items.reduce((s, i) => s + calcDescLinea(i), 0);
  const cargosLineas = items.reduce((s, i) => s + (i.cargos_linea || 0), 0);
  const subtotalBase = subtotalSinDesc - descLineas + cargosLineas;
  const descGlobalPctAmt = subtotalBase * (descGlobalPct || 0) / 100;
  const cargosGlobalPctAmt = subtotalBase * (cargosGlobalPct || 0) / 100;
  const subtotal = subtotalBase - (descGlobal || 0) - descGlobalPctAmt + (cargosGlobal || 0) + cargosGlobalPctAmt + (propina || 0);
  const totalImpuestos = items.reduce((s, i) => {
    if (!i.impuesto_porcentaje) return s;
    const base = i.precio * i.cantidad - calcDescLinea(i) + (i.cargos_linea || 0);
    return s + base * (i.impuesto_porcentaje / 100);
  }, 0);
  const total = subtotal + totalImpuestos;
  const totales = { subtotalSinDesc, descLineas, cargosLineas, descGlobal, cargosGlobal, subtotal, iva: totalImpuestos, total };

  const guardarCotizacion = useMutation({
    mutationFn: async () => {
      await base44.entities.Cotizacion.create({
        numero: cotNumero,
        cliente_id: cliente?.id || null,
        cliente_nombre: cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso",
        lineas_json: JSON.stringify(items),
        subtotal,
        total,
        comentarios: comentario,
        descuento_global: descGlobal,
        cargos_global: cargosGlobal,
        propina,
        estado: "Cotizado",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cotizaciones_count", "cotizaciones"] });
      toast.success(`Cotización ${cotNumero} creada`);
      resetCart();
    },
  });

  const guardarOrden = useMutation({
    mutationFn: async (estado) => {
      const ovData = { numero: ovNumero, cliente_id: cliente?.id || null, cliente_nombre: cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso", subtotal_sin_descuento: subtotalSinDesc, descuento_lineas: descLineas, cargos_lineas: cargosLineas, descuento_global: descGlobal, cargos_global: cargosGlobal, propina, subtotal, iva: totalImpuestos, total, comentarios: comentario, estado };
      const ov = await base44.entities.OrdenVenta.create(ovData);
      for (const it of items) {
        await base44.entities.LineaOrden.create({ orden_id: ov.id, codigo: it.codigo, nombre: it.nombre, tipo: it.tipo, precio: it.precio, cantidad: it.cantidad, descuento_tipo: it.descuento_tipo, descuento_valor: it.descuento_valor, descuento_autorizado: it.descuento_autorizado, cargos_linea: it.cargos_linea, vendedor: it.vendedor, notas: it.notas, subtotal: it.subtotal || it.precio * it.cantidad });
      }
      return ov;
    }
  });

  const guardarFactura = useMutation({
    mutationFn: async ({ ov, pagos }) => {
      const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);
      const estadoPago = totalPagado >= total ? "Pagada Total" : totalPagado > 0 ? "Pagada Parcial" : "Pendiente";
      const fac = await base44.entities.Factura.create({ numero: facNumero, orden_id: ov.id, orden_numero: ov.numero, cliente_id: cliente?.id || null, cliente_nombre: ov.cliente_nombre, subtotal, iva: totalImpuestos, total, saldo: Math.max(0, total - totalPagado), estado_factura: "Facturada", estado_pago: estadoPago });
      for (const pago of pagos) {
        await base44.entities.TransaccionPago.create({ factura_id: fac.id, factura_numero: fac.numero, orden_numero: ov.numero, cliente_nombre: ov.cliente_nombre, metodo: pago.metodo, monto: pago.monto, referencia: pago.referencia });
      }
      return fac;
    }
  });

  const handleGuardarBorrador = async () => {
    if (items.length === 0) return toast.error("Agrega artículos primero");
    await guardarOrden.mutateAsync("Borrador");
    queryClient.invalidateQueries({ queryKey: ["ordenes_count"] });
    toast.success("Borrador guardado");
    resetCart();
  };

  const handleProcederPago = () => {
    if (items.length === 0) return toast.error("Agrega artículos primero");
    setStep(1);
  };

  const handleCompletarVenta = async (pagos) => {
    const ov = await guardarOrden.mutateAsync("Completada");
    setOrdenCreada(ov);
    const fac = await guardarFactura.mutateAsync({ ov, pagos });
    setFacturaCreada(fac);
    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count"] });
    setStep(2);
  };

  const resetCart = () => {
    setItems([]); setCliente(null); setComentario(""); setDescGlobal(0); setCargosGlobal(0);
    setDescGlobalPct(0); setCargosGlobalPct(0); setPropina(0);
    setOrdenCreada(null); setFacturaCreada(null); setStep(0);
    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count", "citas"] });
  };

  if (step === 0) return (
    <div className="flex h-[calc(100vh-120px)] overflow-hidden">
      <ArticulosGrid onAdd={item => setItems(p => [...p, item])} />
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
        onGuardarCotizacion={() => guardarCotizacion.mutate()}
        onNext={handleProcederPago}
        pacientes={pacientes}
      />
    </div>
  );

  if (step === 1) return (
    <div className="overflow-y-auto h-[calc(100vh-120px)]">
      <Paso2Pagos orden={ordenCreada} cliente={cliente} items={items} totales={totales} onBack={() => setStep(0)} onComplete={handleCompletarVenta} />
    </div>
  );

  if (step === 2) return (
    <div className="overflow-y-auto h-[calc(100vh-120px)]">
      <Paso3Factura factura={facturaCreada} orden={ordenCreada} cliente={cliente} totales={totales} onFinish={resetCart} />
    </div>
  );
}