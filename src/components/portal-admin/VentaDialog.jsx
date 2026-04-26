import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import ArticulosGrid from "@/components/ventas/ArticulosGrid";
import CartPanel from "@/components/ventas/CartPanel";
import Paso2Pagos from "@/components/ventas/Paso2Pagos";
import Paso3Factura from "@/components/ventas/Paso3Factura";

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

export default function VentaDialog({ open, onClose, patient }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [items, setItems] = useState([]);
  const [cliente, setCliente] = useState(patient || null);
  const [comentario, setComentario] = useState("");
  const [descGlobal, setDescGlobal] = useState(0);
  const [cargosGlobal, setCargosGlobal] = useState(0);
  const [descGlobalPct, setDescGlobalPct] = useState(0);
  const [cargosGlobalPct, setCargosGlobalPct] = useState(0);
  const [propina, setPropina] = useState(0);
  const [ordenCreada, setOrdenCreada] = useState(null);
  const [facturaCreada, setFacturaCreada] = useState(null);
  const [fechaVenta, setFechaVenta] = useState(new Date().toISOString().split("T")[0]);

  const { data: ordenesCount = [] } = useQuery({ queryKey: ["ordenes_count"], queryFn: () => base44.entities.OrdenVenta.list(), enabled: open });
  const { data: facturasCount = [] } = useQuery({ queryKey: ["facturas_count"], queryFn: () => base44.entities.Factura.list(), enabled: open });
  const { data: pacientes = [] } = useQuery({ queryKey: ["pacientes"], queryFn: () => base44.entities.Patient.list(), enabled: open });
  const { data: servicios = [] } = useQuery({ queryKey: ["servicios"], queryFn: () => base44.entities.Servicio.list(), enabled: open });

  const ovNumero = `OV-${String((ordenesCount.length || 0) + 1).padStart(6, "0")}`;
  const facNumero = `FAC-${String((facturasCount.length || 0) + 1).padStart(4, "0")}`;

  // Totales (misma lógica que VentaPOS)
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
      const ovData = {
        numero: ovNumero, fecha_venta: fechaVenta,
        cliente_id: cliente?.id || null,
        cliente_nombre: cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso",
        subtotal_sin_descuento: subtotalSinDesc, descuento_lineas: descLineas,
        cargos_lineas: cargosLineas, descuento_global: descGlobalMonto,
        cargos_global: cargosGlobalMonto, propina, subtotal, iva: totalImpuestos, total,
        comentarios: comentario, estado
      };
      const ov = await base44.entities.OrdenVenta.create(ovData);
      for (const it of items) {
        await base44.entities.LineaOrden.create({
          orden_id: ov.id, codigo: it.codigo, nombre: it.nombre, tipo: it.tipo,
          precio: it.precio, cantidad: it.cantidad, descuento_tipo: it.descuento_tipo,
          descuento_valor: it.descuento_valor, descuento_autorizado: it.descuento_autorizado,
          cargos_linea: it.cargos_linea, vendedor: it.vendedor, notas: it.notas,
          subtotal: it.subtotal || it.precio * it.cantidad
        });
      }
      return ov;
    }
  });

  const guardarFactura = useMutation({
    mutationFn: async ({ ov, pagos }) => {
      const totalPagado = pagos.reduce((s, p) => s + (p.monto || 0), 0);
      const estadoPago = totalPagado >= total ? "Pagada Total" : totalPagado > 0 ? "Pagada Parcial" : "Pendiente";
      const fac = await base44.entities.Factura.create({
        numero: facNumero, fecha_venta: fechaVenta, orden_id: ov.id, orden_numero: ov.numero,
        cliente_id: cliente?.id || null, cliente_nombre: ov.cliente_nombre,
        subtotal, iva: totalImpuestos, total,
        saldo: Math.max(0, total - totalPagado),
        estado_factura: "Facturada", estado_pago: estadoPago
      });
      for (const pago of pagos) {
        await base44.entities.TransaccionPago.create({
          factura_id: fac.id, factura_numero: fac.numero, orden_numero: ov.numero,
          cliente_nombre: ov.cliente_nombre, metodo: pago.metodo, monto: pago.monto, referencia: pago.referencia
        });
      }
      return fac;
    }
  });

  const crearPlanesTratamiento = async (clienteData, itemsVendidos) => {
    if (!clienteData) return;
    const serviciosVendidos = itemsVendidos.filter(i => i.tipo === "Servicio");
    const today = new Date().toISOString().split("T")[0];
    for (const item of serviciosVendidos) {
      const servicioRef = servicios.find(s => s.id === item.id);
      await base44.entities.TreatmentPlan.create({
        patient_id: clienteData.id,
        treatment_name: item.nombre,
        treatment_type: servicioRef?.tipo_servicio || "Combinado",
        total_sessions: servicioRef?.numero_sesiones || item.cantidad || 1,
        start_date: today,
        status: "Activo",
        completed_sessions: 0,
      });
    }
  };

  const handleCompletarVenta = async (pagos) => {
    const ov = await guardarOrden.mutateAsync("Completada");
    setOrdenCreada(ov);
    const fac = await guardarFactura.mutateAsync({ ov, pagos });
    setFacturaCreada(fac);
    await crearPlanesTratamiento(cliente, items);

    // Descontar inventario
    const productosInventario = items.filter(i => i.tipo === "Producto" && String(i.id).startsWith("inv_"));
    for (const it of productosInventario) {
      const invId = String(it.id).replace("inv_", "");
      const freshList = await base44.entities.Inventario.filter({ id: invId });
      const prod = freshList[0];
      if (prod) {
        const nuevoStock = Math.max(0, (prod.stock_actual || 0) - it.cantidad);
        await base44.entities.Inventario.update(prod.id, { stock_actual: nuevoStock });
        await base44.entities.TransaccionInventario.create({
          fecha: new Date().toISOString(), tipo_movimiento: "Factura", tipo: "Salida",
          documento: fac?.numero || ov?.numero || "", documento_id: fac?.id || ov?.id || "",
          inventario_id: prod.id, producto_codigo: prod.codigo || it.codigo || "",
          producto_nombre: prod.nombre || it.nombre || "", cantidad: it.cantidad,
          nuevo_stock: nuevoStock, precio_unitario: it.precio || 0,
          precio_total: it.precio * it.cantidad || 0, creado_por: "",
        });
      }
    }

    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count", "inventarios_venta", "inventario", "transacciones_inventario", "facturas_panel", "planes_panel"] });
    setStep(2);
  };

  const resetAndClose = () => {
    setItems([]); setCliente(patient || null); setComentario("");
    setDescGlobal(0); setCargosGlobal(0); setDescGlobalPct(0); setCargosGlobalPct(0); setPropina(0);
    setOrdenCreada(null); setFacturaCreada(null);
    setFechaVenta(new Date().toISOString().split("T")[0]);
    setStep(0);
    queryClient.invalidateQueries({ queryKey: ["ordenes_count", "facturas_count"] });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="max-w-5xl p-0 overflow-hidden rounded-2xl h-[85vh] flex flex-col [&>button:last-of-type]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {step === 0 && (
          <div className="flex h-full overflow-hidden">
            {/* Grid artículos */}
            <div className="flex-1 flex flex-col overflow-hidden">
              <ArticulosGrid onAdd={item => setItems(p => [...p, item])} onBack={() => {}} />
            </div>
            {/* Carrito — con cliente pre-fijado al paciente */}
            <div className="flex flex-col w-[380px] shrink-0">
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
                fechaVenta={fechaVenta} setFechaVenta={setFechaVenta}
                onNext={() => {
                  if (items.length === 0) return toast.error("Agrega artículos primero");
                  setStep(1);
                }}
                pacientes={pacientes}
                onShowArticulos={() => {}}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="overflow-y-auto flex-1">
            <Paso2Pagos
              orden={ordenCreada} cliente={cliente} items={items} totales={totales}
              onBack={() => setStep(0)}
              onComplete={handleCompletarVenta}
            />
          </div>
        )}

        {step === 2 && (
          <div className="overflow-y-auto flex-1">
            <Paso3Factura
              factura={facturaCreada} orden={ordenCreada} cliente={cliente} totales={totales}
              onFinish={resetAndClose}
            />
          </div>
        )}

        {/* Botón cerrar siempre visible (solo en paso 0) */}
        {step === 0 && (
          <div className="absolute top-3 right-3 z-50">
            <button
              onClick={resetAndClose}
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-700 shadow-sm border border-slate-200"
              title="Cerrar"
            >
              ✕
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}