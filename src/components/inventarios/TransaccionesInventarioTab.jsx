import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, ArrowDownCircle, ArrowUpCircle, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { fmtMonto, fmtFechaHora } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import InsumoDocumentoDialog from "./InsumoDocumentoDialog";

const TIPO_MOV_LINKS = {
  "Orden de Compra": "/Compras",
  "Orden de Venta": "/Ventas",
  "Transferencia Recibo": "/Compras",
  "Transferencia Envío": "/Compras",
  "Devolución de OV": "/Ventas",
  "Devolución de OC": "/Compras",
  "Ajuste de Inventario": null,
  "Orden Insumo": null,
};

const TIPO_MOV_COLORS = {
  "Orden de Compra": "bg-blue-100 text-blue-700",
  "Orden de Venta": "bg-orange-100 text-orange-700",
  "Transferencia Recibo": "bg-teal-100 text-teal-700",
  "Transferencia Envío": "bg-purple-100 text-purple-700",
  "Devolución de OV": "bg-green-100 text-green-700",
  "Devolución de OC": "bg-red-100 text-red-700",
  "Ajuste de Inventario": "bg-slate-100 text-slate-600",
  "Orden Insumo": "bg-indigo-100 text-indigo-700",
};

export default function TransaccionesInventarioTab() {
  const { config: regionalConfig } = useRegional();
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const fmt = (n) => n != null && n !== "" ? fmtMonto(Number(n), regionalConfig) : "—";
  const [search, setSearch] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("Todos");
  const [filtroMovimiento, setFiltroMovimiento] = useState("Todos");
  const [docInsumo, setDocInsumo] = useState(null);

  const { data: transacciones = [], isLoading } = useQuery({
    queryKey: ["transacciones_inventario", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.TransaccionInventario.filter({ tenant_id: tenantId }, "-fecha"),
  });

  const filtradas = transacciones.filter(t => {
    const matchSearch = !search ||
      (t.producto_nombre || "").toLowerCase().includes(search.toLowerCase()) ||
      (t.producto_codigo || "").toLowerCase().includes(search.toLowerCase()) ||
      (t.documento || "").toLowerCase().includes(search.toLowerCase());
    const matchTipo = filtroTipo === "Todos" || t.tipo === filtroTipo;
    const matchMov = filtroMovimiento === "Todos" || t.tipo_movimiento === filtroMovimiento;
    return matchSearch && matchTipo && matchMov;
  });

  const formatFecha = (iso) => fmtFechaHora(iso, regionalConfig);

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por producto, código, documento..." className="pl-9 rounded-xl h-8 text-sm" />
          </div>
          <Select value={filtroTipo} onValueChange={setFiltroTipo}>
            <SelectTrigger className="rounded-xl h-8 text-xs w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Todos">Todos los tipos</SelectItem>
              <SelectItem value="Ingreso">Ingreso</SelectItem>
              <SelectItem value="Salida">Salida</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filtroMovimiento} onValueChange={setFiltroMovimiento}>
            <SelectTrigger className="rounded-xl h-8 text-xs w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Todos">Todos los movimientos</SelectItem>
              {Object.keys(TIPO_MOV_LINKS).map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-sm">
          <p className="text-xl font-bold text-slate-700">{filtradas.length}</p>
          <p className="text-xs text-slate-500">Total transacciones</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-sm">
          <p className="text-xl font-bold text-green-600">{filtradas.filter(t => t.tipo === "Ingreso").length}</p>
          <p className="text-xs text-slate-500">Ingresos</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-sm">
          <p className="text-xl font-bold text-red-500">{filtradas.filter(t => t.tipo === "Salida").length}</p>
          <p className="text-xs text-slate-500">Salidas</p>
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        {isLoading ? (
          <div className="flex justify-center py-12 text-slate-400 text-sm">Cargando transacciones...</div>
        ) : filtradas.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-sm">No hay transacciones registradas</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase">
                <th className="text-left px-3 py-3 whitespace-nowrap">Fecha y Hora</th>
                <th className="text-left px-3 py-3 whitespace-nowrap">Tipo Movimiento</th>
                <th className="text-center px-3 py-3">Tipo</th>
                <th className="text-left px-3 py-3">Documento</th>
                <th className="text-left px-3 py-3">Código</th>
                <th className="text-left px-3 py-3">Producto</th>
                <th className="text-right px-3 py-3">Cantidad</th>
                <th className="text-right px-3 py-3 whitespace-nowrap">Nuevo Stock</th>
                <th className="text-right px-3 py-3 whitespace-nowrap">P. Unitario</th>
                <th className="text-right px-3 py-3 whitespace-nowrap">P. Total</th>
                <th className="text-left px-3 py-3 whitespace-nowrap">Creado por</th>
                <th className="text-left px-3 py-3 whitespace-nowrap">Modificado por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtradas.map(t => {
                const link = TIPO_MOV_LINKS[t.tipo_movimiento];
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">{formatFecha(t.fecha)}</td>
                    <td className="px-3 py-2.5">
                      <Badge className={`text-xs ${TIPO_MOV_COLORS[t.tipo_movimiento] || "bg-slate-100 text-slate-600"}`}>
                        {t.tipo_movimiento}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {t.tipo === "Ingreso" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
                          <ArrowDownCircle className="w-3.5 h-3.5" /> Ingreso
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                          <ArrowUpCircle className="w-3.5 h-3.5" /> Salida
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {t.documento ? (
                        t.tipo_movimiento === "Orden Insumo" ? (
                          <button
                            type="button"
                            onClick={() => setDocInsumo(t.documento)}
                            className="font-mono text-teal-700 font-semibold hover:underline text-xs"
                          >
                            {t.documento}
                          </button>
                        ) : link ? (
                          <a href={link} target="_blank" rel="noopener noreferrer"
                            className="font-mono text-teal-700 font-semibold hover:underline flex items-center gap-1 text-xs">
                            {t.documento} <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        ) : (
                          <span className="font-mono text-slate-600 text-xs">{t.documento}</span>
                        )
                      ) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-400">{t.producto_codigo || "—"}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-800 whitespace-nowrap">{t.producto_nombre || "—"}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      <span className={t.tipo === "Ingreso" ? "text-green-700" : "text-red-600"}>
                        {t.tipo === "Ingreso" ? "+" : "-"}{t.cantidad}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-700">{t.nuevo_stock ?? "—"}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600 text-xs">{fmt(t.precio_unitario)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-700 font-medium text-xs">{fmt(t.precio_total)}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{t.creado_por || "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{t.modificado_por || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Detalle del documento de insumos */}
      <InsumoDocumentoDialog
        open={!!docInsumo}
        onClose={() => setDocInsumo(null)}
        documento={docInsumo}
      />
    </div>
  );
}