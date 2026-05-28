import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/lib/TenantContext";
import { fmtFecha, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { Search, Download, FileText, X, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConsecutivoBtn from "./ConsecutivoBtn";
import ColumnPickerOV, { DEFAULT_COLS, ALL_COLUMNS } from "./ColumnPickerOV";

const STATUS_COLORS = { Borrador: "bg-slate-100 text-slate-600", Completada: "bg-green-100 text-green-700", Cancelada: "bg-red-100 text-red-700" };

function OrdenDetalle({ orden, factura, onClose }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const { data: lineas = [] } = useQuery({
    queryKey: ["lineas_orden", orden.id],
    queryFn: () => base44.entities.LineaOrden.filter({ orden_id: orden.id })
  });

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center justify-between pr-6">
          <div>
            <DialogTitle className="text-xl font-bold text-teal-700">{orden.numero}</DialogTitle>
            <p className="text-sm text-slate-500">{orden.cliente_nombre || "Sin cliente"} · {fmtFecha(orden.created_date, regionalConfig)}</p>
          </div>
          <Badge className={STATUS_COLORS[orden.estado]}>{orden.estado}</Badge>
        </div>
      </DialogHeader>
      <div className="mt-4 space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Total</p>
            <p className="text-xl font-bold text-teal-700">{fmt(orden.total)}</p>
          </div>
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs text-slate-400 uppercase">Subtotal</p>
            <p className="text-lg font-semibold text-slate-700">{fmt(orden.subtotal)}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs text-slate-600">
          {orden.cargos_lineas > 0 && <div className="flex justify-between px-3 py-2 bg-slate-50 rounded-xl"><span>Cargos Líneas</span><span>+{fmt(orden.cargos_lineas)}</span></div>}
          {orden.cargos_global > 0 && <div className="flex justify-between px-3 py-2 bg-slate-50 rounded-xl"><span>Cargos Global</span><span>+{fmt(orden.cargos_global)}</span></div>}
          {orden.propina > 0 && <div className="flex justify-between px-3 py-2 bg-slate-50 rounded-xl"><span>Propina</span><span>+{fmt(orden.propina)}</span></div>}
          {orden.iva > 0 && <div className="flex justify-between px-3 py-2 bg-slate-50 rounded-xl"><span>IVA</span><span>+{fmt(orden.iva)}</span></div>}
        </div>

        {(() => {
          const totalDesc = (orden.descuento_lineas || 0) + (orden.descuento_global || 0);
          if (totalDesc <= 0) return null;
          return (
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-red-50 border border-red-100">
              <div>
                <p className="text-xs text-red-400 uppercase font-semibold">Total Descuentos</p>
                {(orden.descuento_lineas > 0 || orden.descuento_global > 0) && (
                  <p className="text-xs text-red-300 mt-0.5">
                    {[orden.descuento_lineas > 0 && `Líneas: ${fmt(orden.descuento_lineas)}`, orden.descuento_global > 0 && `Global: ${fmt(orden.descuento_global)}`].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <span className="font-bold text-red-600 text-lg">-{fmt(totalDesc)}</span>
            </div>
          );
        })()}

        {factura && (
          <div className="border-t pt-3">
            <p className="text-xs text-slate-400 uppercase mb-1">Factura vinculada</p>
            <div className="flex items-center gap-3 bg-teal-50 rounded-xl px-3 py-2">
              <span className="font-mono font-bold text-teal-700">{factura.numero}</span>
              <Badge className={factura.estado_pago === "Pagada Total" ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"}>{factura.estado_pago}</Badge>
              <span className="ml-auto font-semibold">{fmt(factura.total)}</span>
            </div>
          </div>
        )}
        {/* Artículos de la OV */}
        {lineas.length > 0 && (
          <div className="border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 uppercase">Artículos</div>
            <table className="w-full">
              <thead>
                <tr className="border-t text-xs text-slate-400">
                  <th className="text-left px-3 py-1.5">Artículo</th>
                  <th className="text-left px-3 py-1.5">Tipo</th>
                  <th className="text-right px-3 py-1.5">Cant.</th>
                  <th className="text-right px-3 py-1.5">Precio</th>
                  <th className="text-right px-3 py-1.5">Total</th>
                </tr>
              </thead>
              <tbody>
                {lineas.map((l, i) => {
                  const subtotal = l.subtotal ?? (l.precio || 0) * (l.cantidad || 1);
                  const precioEfectivo = subtotal / (l.cantidad || 1);
                  return (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-2 font-medium text-slate-700">{l.nombre}</td>
                      <td className="px-3 py-2 text-slate-400 text-xs">{l.tipo}</td>
                      <td className="px-3 py-2 text-right">{l.cantidad}</td>
                      <td className="px-3 py-2 text-right">{fmt(precioEfectivo)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800">{fmt(subtotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {orden.cotizacion_numero && (
          <div className="border-t pt-3">
            <p className="text-xs text-slate-400 uppercase mb-1">Cotización de origen</p>
            <div className="flex items-center gap-3 bg-blue-50 rounded-xl px-3 py-2">
              <span className="font-mono font-bold text-blue-700">{orden.cotizacion_numero}</span>
            </div>
          </div>
        )}
        {orden.comentarios && <div className="p-3 bg-slate-50 rounded-xl text-slate-600"><strong>Notas:</strong> {orden.comentarios}</div>}
        
        {/* Auditoría */}
        <div className="border-t border-slate-100 pt-4 mt-2">
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Información de Auditoría</h4>
          <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Creado por</p>
              <p className="text-xs font-medium text-slate-700">{orden.creado_por || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Fecha creación</p>
              <p className="text-xs font-medium text-slate-700">{orden.fecha_creacion || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Modificado por</p>
              <p className="text-xs font-medium text-slate-700">{orden.modificado_por || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-slate-400">Fecha modificación</p>
              <p className="text-xs font-medium text-slate-700">{orden.fecha_modificacion || "—"}</p>
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  );
}

export default function OrdenesVentaTab() {
  const { config: regionalConfig } = useRegional();
  const { filtroSede } = useTenant();
  const filtro = filtroSede();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const [search, setSearch] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [selected, setSelected] = useState(null);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_COLS);

  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_venta", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.OrdenVenta.filter(filtro, "-created_date") : base44.entities.OrdenVenta.list("-created_date") });
  const { data: facturas = [] } = useQuery({ queryKey: ["facturas_todas", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Factura.filter(filtro) : base44.entities.Factura.list() });

  const filtradas = ordenes.filter(o => {
    const matchSearch = (o.numero || "").toLowerCase().includes(search.toLowerCase()) || (o.cliente_nombre || "").toLowerCase().includes(search.toLowerCase());
    const matchEstado = filtroEstado === "Todos" || o.estado === filtroEstado;
    return matchSearch && matchEstado;
  });

  const getFac = (ovId) => facturas.find(f => f.orden_id === ovId);

  const [showExportMenu, setShowExportMenu] = useState(false);

  const exportCSV = () => {
    const rows = [["N° Orden","Cliente","Total","Estado","Factura","Fecha"],...filtradas.map(o => [o.numero, o.cliente_nombre, o.total, o.estado, getFac(o.id)?.numero || "", o.created_date?.slice(0,10) || ""])];
    const csv = rows.map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv); a.download = "ordenes.csv"; a.click();
  };

  const exportXLS = () => {
    const headers = ["N° Orden","Cliente","Total","Estado","Factura","Fecha"];
    const dataRows = filtradas.map(o => [o.numero, o.cliente_nombre, o.total, o.estado, getFac(o.id)?.numero || "", o.created_date?.slice(0,10) || ""]);
    const tableRows = [headers, ...dataRows].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
    const html = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "ordenes.xls"; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">📋 Órdenes de Venta</h2>
        <div className="flex gap-2">
        <ColumnPickerOV columns={visibleCols} onChange={setVisibleCols} />
        <div className="relative">
          <Button variant="outline" size="sm" onClick={() => setShowExportMenu(p => !p)} className="rounded-xl gap-2"><Download className="w-4 h-4" /> Exportar <ChevronDown className="w-3.5 h-3.5" /></Button>
          {showExportMenu && (
            <div className="absolute right-0 top-9 z-50 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]">
              <button onClick={() => { exportCSV(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" /> CSV (.csv)</button>
              <button onClick={() => { exportXLS(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"><FileText className="w-4 h-4 text-green-600" /> Excel (.xls)</button>
            </div>
          )}
        </div>
        </div>
      </div>
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por Nº orden o cliente..." className="pl-9 rounded-xl" />
        </div>
        <Select value={filtroEstado} onValueChange={setFiltroEstado}>
          <SelectTrigger className="w-36 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{["Todos","Borrador","Completada","Cancelada"].map(e=><SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[700px]">
          <thead className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
            <tr>
              {visibleCols.map(key => {
                const col = ALL_COLUMNS.find(c => c.key === key);
                return <th key={key} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">{col?.label}</th>;
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtradas.length === 0 && <tr><td colSpan={visibleCols.length} className="text-center py-10 text-slate-400">No hay órdenes</td></tr>}
            {filtradas.map(o => {
              const fac = getFac(o.id);
              return (
                <tr key={o.id} className="hover:bg-slate-50">
                  {visibleCols.map(key => {
                    if (key === "numero") return <td key={key} className="px-4 py-3"><ConsecutivoBtn label={o.numero} id={o.id} tab="ordenes" icon={FileText} onOpen={() => setSelected(o)} /></td>;
                    if (key === "cliente_nombre") return <td key={key} className="px-4 py-3 text-slate-700">{o.cliente_nombre || <span className="text-slate-300">—</span>}</td>;
                    if (key === "estado") return <td key={key} className="px-4 py-3"><Badge className={STATUS_COLORS[o.estado]}>{o.estado}</Badge></td>;
                    if (key === "fecha_venta") return <td key={key} className="px-4 py-3 text-slate-500">{o.fecha_venta || <span className="text-slate-300">—</span>}</td>;
                    if (key === "fecha") return <td key={key} className="px-4 py-3 text-slate-500">{fmtFecha(o.created_date, regionalConfig)}</td>;
                    if (key === "total") return <td key={key} className="px-4 py-3 font-semibold">{fmt(o.total)}</td>;
                    if (key === "subtotal") return <td key={key} className="px-4 py-3 text-slate-600">{fmt(o.subtotal)}</td>;
                    if (key === "subtotal_sin_descuento") return <td key={key} className="px-4 py-3 text-slate-600">{fmt(o.subtotal_sin_descuento)}</td>;
                    if (key === "descuento_lineas") return <td key={key} className="px-4 py-3 text-red-600">{o.descuento_lineas > 0 ? `-${fmt(o.descuento_lineas)}` : <span className="text-slate-300">—</span>}</td>;
                    if (key === "descuento_global") return <td key={key} className="px-4 py-3 text-red-600">{o.descuento_global > 0 ? `-${fmt(o.descuento_global)}` : <span className="text-slate-300">—</span>}</td>;
                    if (key === "cargos_lineas") return <td key={key} className="px-4 py-3 text-slate-600">{o.cargos_lineas > 0 ? `+${fmt(o.cargos_lineas)}` : <span className="text-slate-300">—</span>}</td>;
                    if (key === "cargos_global") return <td key={key} className="px-4 py-3 text-slate-600">{o.cargos_global > 0 ? `+${fmt(o.cargos_global)}` : <span className="text-slate-300">—</span>}</td>;
                    if (key === "propina") return <td key={key} className="px-4 py-3 text-slate-600">{o.propina > 0 ? fmt(o.propina) : <span className="text-slate-300">—</span>}</td>;
                    if (key === "iva") return <td key={key} className="px-4 py-3 text-slate-600">{o.iva > 0 ? fmt(o.iva) : <span className="text-slate-300">—</span>}</td>;
                    if (key === "factura") return <td key={key} className="px-4 py-3">{fac ? <ConsecutivoBtn label={fac.numero} id={fac.id} tab="facturas" onOpen={() => setSelected({ _type: "factura", ...fac })} /> : <span className="text-slate-300">—</span>}</td>;
                    if (key === "cotizacion") return <td key={key} className="px-4 py-3">{o.cotizacion_numero ? <span className="font-mono text-blue-600 font-semibold text-xs">{o.cotizacion_numero}</span> : <span className="text-slate-300">—</span>}</td>;
                    if (key === "comentarios") return <td key={key} className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{o.comentarios || <span className="text-slate-300">—</span>}</td>;
                    return null;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <OrdenDetalle orden={selected} factura={getFac(selected.id)} onClose={() => setSelected(null)} />}
      </Dialog>
    </div>
  );
}