import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Pencil, Trash2, Download, ArrowRight, X, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const ESTADO_COLORS = {
  Borrador: "bg-slate-100 text-slate-600",
  Cotizado: "bg-blue-100 text-blue-700",
  Convertido_OV: "bg-teal-100 text-teal-700",
  Facturado: "bg-green-100 text-green-700",
};

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

function exportXlsx(rows) {
  const headers = ["Número","Cliente","Fecha","Estado","Total","Notas"];
  const csv = [headers, ...rows.map(c => [c.numero_cotizacion, c.cliente_nombre || "", c.fecha || "", c.estado, c.total, c.notas || ""])].map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cotizaciones.csv"; a.click();
}

function CotizacionDetalle({ cotizacion, onClose, onConvertirOV }) {
  const lineas = cotizacion.lineas || [];

  return (
    <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center justify-between pr-6">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{cotizacion.numero_cotizacion}</DialogTitle>
            <p className="text-sm text-slate-500">{cotizacion.cliente_nombre || "Sin cliente"} · {cotizacion.fecha}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={ESTADO_COLORS[cotizacion.estado]}>{cotizacion.estado}</Badge>
            {cotizacion.estado !== "Convertido_OV" && cotizacion.estado !== "Facturado" && (
              <Button onClick={() => onConvertirOV(cotizacion)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
                <ArrowRight className="w-4 h-4" /> Crear OV
              </Button>
            )}
          </div>
        </div>
      </DialogHeader>

      <div className="mt-4">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="text-left px-3 py-2">Artículo</th>
              <th className="text-left px-3 py-2">Tipo</th>
              <th className="text-right px-3 py-2">Cant.</th>
              <th className="text-right px-3 py-2">Precio Unit.</th>
              <th className="text-right px-3 py-2">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {lineas.map((l, i) => {
              const desc = calcDescLinea(l);
              const lineTotal = l.precio * l.cantidad - desc + (l.cargos_linea || 0);
              return (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-800">{l.nombre}</td>
                  <td className="px-3 py-2 text-slate-500">{l.tipo}</td>
                  <td className="px-3 py-2 text-right">{l.cantidad}</td>
                  <td className="px-3 py-2 text-right">{fmt(l.precio)}</td>
                  <td className="px-3 py-2 text-right font-bold text-slate-800">{fmt(lineTotal)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex justify-end mt-4 border-t pt-3">
          <div className="text-right">
            <p className="text-sm text-slate-500">Total</p>
            <p className="text-2xl font-bold text-teal-700">{fmt(cotizacion.total)}</p>
          </div>
        </div>
        {cotizacion.notas && <div className="mt-3 p-3 bg-slate-50 rounded-xl text-sm text-slate-600"><strong>Notas:</strong> {cotizacion.notas}</div>}
        {cotizacion.orden_venta_id && <div className="mt-2 text-xs text-teal-600 font-mono">OV vinculada: {cotizacion.orden_venta_id}</div>}
      </div>
    </DialogContent>
  );
}

export default function CotizacionesTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null); // detalle abierto
  const [converting, setConverting] = useState(false);

  const { data: cotizaciones = [], isLoading } = useQuery({
    queryKey: ["cotizaciones"],
    queryFn: () => base44.entities.Cotizacion.list("-created_date")
  });
  const { data: ordenesCount = [] } = useQuery({
    queryKey: ["ordenes_count_cot"],
    queryFn: () => base44.entities.OrdenVenta.list()
  });
  const { data: facturasCount = [] } = useQuery({
    queryKey: ["facturas_count_cot"],
    queryFn: () => base44.entities.Factura.list()
  });

  const deleteCot = useMutation({
    mutationFn: id => base44.entities.Cotizacion.delete(id),
    onSuccess: () => { qc.invalidateQueries(["cotizaciones"]); toast.success("Cotización eliminada"); }
  });

  const convertirOV = useMutation({
    mutationFn: async (cot) => {
      setConverting(true);
      const ovNumero = `OV-${String((ordenesCount.length || 0) + 1).padStart(6, "0")}`;
      const facNumero = `FAC-${String((facturasCount.length || 0) + 1).padStart(4, "0")}`;
      const lineas = cot.lineas || [];
      const subtotalSinDesc = lineas.reduce((s, l) => s + (l.precio || 0) * (l.cantidad || 1), 0);
      const descLineas = lineas.reduce((s, l) => s + calcDescLinea(l), 0);
      const subtotal = subtotalSinDesc - descLineas;
      const ov = await base44.entities.OrdenVenta.create({
        numero: ovNumero, cliente_id: cot.cliente_id || null, cliente_nombre: cot.cliente_nombre || "Cliente de Paso",
        subtotal_sin_descuento: subtotalSinDesc, descuento_lineas: descLineas, cargos_lineas: 0,
        descuento_global: 0, cargos_global: 0, propina: 0, subtotal, iva: 0, total: cot.total,
        comentarios: cot.notas, estado: "Completada", cotizacion_id: cot.id
      });
      for (const l of lineas) {
        await base44.entities.LineaOrden.create({ orden_id: ov.id, nombre: l.nombre, tipo: l.tipo, precio: l.precio, cantidad: l.cantidad, descuento_tipo: l.descuento_tipo, descuento_valor: l.descuento_valor, cargos_linea: l.cargos_linea, notas: l.notas, subtotal: l.precio * l.cantidad });
      }
      await base44.entities.Cotizacion.update(cot.id, { estado: "Convertido_OV", orden_venta_id: ov.id });
      return ov;
    },
    onSuccess: () => {
      setConverting(false);
      setSelected(null);
      qc.invalidateQueries(["cotizaciones"]);
      qc.invalidateQueries(["ordenes_count_cot"]);
      toast.success("Orden de Venta creada exitosamente");
    },
    onError: () => setConverting(false)
  });

  const filtered = cotizaciones.filter(c =>
    !search || c.numero_cotizacion?.includes(search) || (c.cliente_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-lg font-semibold text-slate-800">Cotizaciones</h2>
        <div className="flex gap-2 items-center">
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="rounded-xl w-52" />
          <Button variant="outline" onClick={() => exportXlsx(filtered)} className="rounded-xl gap-2">
            <Download className="w-4 h-4" /> Exportar
          </Button>
        </div>
      </div>

      {isLoading ? <p className="text-slate-400 text-sm">Cargando...</p> : (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="text-left px-4 py-3">Número</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-right px-4 py-3">Total</th>
                <th className="text-right px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(c => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <button onClick={() => setSelected(c)} className="font-mono font-bold text-teal-700 hover:underline flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />{c.numero_cotizacion}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.cliente_nombre || "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{c.fecha || c.created_date?.split("T")[0] || "—"}</td>
                  <td className="px-4 py-3"><Badge className={ESTADO_COLORS[c.estado]}>{c.estado}</Badge></td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">{fmt(c.total)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setSelected(c)} className="p-1.5 hover:bg-teal-50 rounded-lg" title="Ver detalle"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                      <button onClick={() => { if (confirm("¿Eliminar cotización?")) deleteCot.mutate(c.id); }} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-slate-400">No hay cotizaciones</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && (
          <CotizacionDetalle
            cotizacion={selected}
            onClose={() => setSelected(null)}
            onConvertirOV={(cot) => { if (confirm("¿Convertir cotización a Orden de Venta?")) convertirOV.mutate(cot); }}
          />
        )}
      </Dialog>
    </div>
  );
}