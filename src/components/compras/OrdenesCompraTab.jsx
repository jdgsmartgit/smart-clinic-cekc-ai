import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/TenantContext";
import { base44 } from "@/api/base44Client";
import { Plus, ChevronRight, Trash2, PackageCheck, Search } from "lucide-react";
import ExportButton from "./ExportButton";
import ColumnCustomizer from "./ColumnCustomizer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import OrdenCompraDetalle from "./OrdenCompraDetalle";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

const ESTADO_STYLE = {
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  DEVOLUCION: "bg-red-100 text-red-700",
};

const CAN_DELETE = ["BORRADOR", "POR_RECIBIR"];

const DEFAULT_COLS_OC = [
  { key: "numero", label: "Número", visible: true },
  { key: "proveedor", label: "Proveedor", visible: true },
  { key: "fecha", label: "Fecha OC", visible: true },
  { key: "fecha_recibo", label: "Fecha Recibo", visible: true },
  { key: "creado_por", label: "Creado por", visible: true },
  { key: "recibido_por", label: "Recibido por", visible: true },
  { key: "estado", label: "Estado", visible: true },
  { key: "total", label: "Total", visible: true },
];

export default function OrdenesCompraTab({ userRole }) {
  const { config: regionalConfig } = useRegional();
  const { filtroSede, scopeData } = useTenant();
  const filtro = filtroSede();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [cols, setCols] = useState(DEFAULT_COLS_OC);

  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_compra", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.OrdenCompra.filter(filtro, "-created_date") : base44.entities.OrdenCompra.list("-created_date") });
  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Proveedor.filter(filtro) : base44.entities.Proveedor.list() });
  const { data: inventario = [] } = useQuery({ queryKey: ["inventario", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Inventario.filter(filtro) : base44.entities.Inventario.list() });

  const deleteMutation = useMutation({
    mutationFn: async (oc) => {
      if (!CAN_DELETE.includes(oc.estado)) throw new Error(`No se puede eliminar una OC en estado ${oc.estado}`);
      const lineas = await base44.entities.LineaOrdenCompra.filter({ orden_compra_id: oc.id });
      for (const l of lineas) await base44.entities.LineaOrdenCompra.delete(l.id);
      return base44.entities.OrdenCompra.delete(oc.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ordenes_compra"] }); toast.success("OC eliminada"); },
    onError: (err) => toast.error(err.message),
  });

  const filtered = ordenes.filter(o =>
    (o.numero || "").toLowerCase().includes(search.toLowerCase()) ||
    (o.proveedor_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  const nextNumero = `OC-${String((ordenes.length || 0) + 1).padStart(5, "0")}`;

  if (showCreate || selectedId) {
    return (
      <OrdenCompraDetalle
        ocId={selectedId}
        isNew={showCreate}
        userRole={userRole}
        proveedores={proveedores}
        inventario={inventario}
        nextNumero={nextNumero}
        onBack={() => { qc.invalidateQueries({ queryKey: ["ordenes_compra"] }); setSelectedId(null); setShowCreate(false); }}
      />
    );
  }

  return (
    <div className="p-4 flex flex-col h-full" style={{ minHeight: 'calc(100vh - 120px)' }}>
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar OC..." className="pl-9 rounded-xl" />
        </div>
        <ColumnCustomizer columns={cols} onChange={setCols} />
        <ExportButton
          data={filtered}
          filename="ordenes_compra"
          headers={cols.filter(c => c.visible).map(c => ({ key: c.key === "total" ? "subtotal" : c.key, label: c.label }))}
        />
        {(userRole === "admin" || userRole === "user") && (
          <Button onClick={() => setShowCreate(true)} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            <Plus className="w-4 h-4" /> Nueva OC
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto flex-1 flex flex-col">
        <table className="w-full text-sm h-full">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              {cols.filter(c => c.visible).map(c => (
                <th key={c.key} className={`px-3 py-3 ${c.key === "total" ? "text-right" : c.key === "numero" ? "text-left" : "text-center"}`}>{c.label}</th>
              ))}
              <th className="px-3 py-3 w-16"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.length === 0 && <tr><td colSpan={cols.filter(c=>c.visible).length+1} className="text-center text-slate-400 py-12">No hay órdenes de compra</td></tr>}
            {filtered.map(oc => (
              <tr key={oc.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(oc.id)}>
                {cols.filter(c => c.visible).map(c => {
                  if (c.key === "numero") return (
                    <td key={c.key} className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <PackageCheck className="w-5 h-5 text-teal-500 shrink-0" />
                        <span className="font-semibold text-slate-800 whitespace-nowrap">{oc.numero}</span>
                      </div>
                    </td>
                  );
                  if (c.key === "proveedor") return <td key={c.key} className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{oc.proveedor_nombre || "—"}</td>;
                  if (c.key === "fecha") return <td key={c.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{oc.fecha || "—"}</td>;
                  if (c.key === "fecha_recibo") return <td key={c.key} className="px-3 py-2.5 text-center text-slate-500 text-xs whitespace-nowrap">{oc.fecha_recibo || "—"}</td>;
                  if (c.key === "creado_por") return <td key={c.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{oc.creado_por || "—"}</td>;
                  if (c.key === "recibido_por") return <td key={c.key} className="px-3 py-2.5 text-slate-500 text-xs whitespace-nowrap">{oc.recibido_por || "—"}</td>;
                  if (c.key === "estado") return (
                    <td key={c.key} className="px-3 py-2.5 text-center">
                      <Badge className={`text-xs ${ESTADO_STYLE[oc.estado]}`}>{oc.estado}</Badge>
                      {oc.estado_devolucion && oc.estado_devolucion !== "NINGUNA" && (
                        <Badge className="text-xs ml-1 bg-orange-100 text-orange-700">Dev. {oc.estado_devolucion}</Badge>
                      )}
                    </td>
                  );
                  if (c.key === "total") return <td key={c.key} className="px-3 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap">{fmt(oc.subtotal)}</td>;
                  return null;
                })}
                <td className="px-3 py-2.5 text-center" onClick={e => e.stopPropagation()}>
                  <div className="flex gap-1 justify-center">
                    {(userRole === "admin" || userRole === "user") && CAN_DELETE.includes(oc.estado) && (
                      <button onClick={() => deleteMutation.mutate(oc)} className="p-1.5 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-3.5 h-3.5 text-red-400" />
                      </button>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-300 mt-1.5" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}