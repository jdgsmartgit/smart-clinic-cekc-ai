import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, ChevronRight, Trash2, PackageCheck, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import OrdenCompraDetalle from "./OrdenCompraDetalle";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const ESTADO_STYLE = {
  BORRADOR: "bg-slate-100 text-slate-600",
  POR_RECIBIR: "bg-blue-100 text-blue-700",
  RECIBIDA_PARCIAL: "bg-yellow-100 text-yellow-700",
  RECIBIDA_TOTAL: "bg-green-100 text-green-700",
  DEVOLUCION: "bg-red-100 text-red-700",
};

const CAN_DELETE = ["BORRADOR", "POR_RECIBIR"];

export default function OrdenesCompraTab({ userRole }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const { data: ordenes = [] } = useQuery({ queryKey: ["ordenes_compra"], queryFn: () => base44.entities.OrdenCompra.list("-created_date") });
  const { data: proveedores = [] } = useQuery({ queryKey: ["proveedores"], queryFn: () => base44.entities.Proveedor.list() });
  const { data: inventario = [] } = useQuery({ queryKey: ["inventario"], queryFn: () => base44.entities.Inventario.list() });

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
        onBack={() => { setSelectedId(null); setShowCreate(false); }}
      />
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar OC..." className="pl-9 rounded-xl" />
        </div>
        {(userRole === "admin" || userRole === "user") && (
          <Button onClick={() => setShowCreate(true)} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            <Plus className="w-4 h-4" /> Nueva OC
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
              <th className="text-left px-4 py-3">Número</th>
              <th className="text-left px-3 py-3">Proveedor</th>
              <th className="text-center px-3 py-3">Fecha OC</th>
              <th className="text-center px-3 py-3">Fecha Recibo</th>
              <th className="text-left px-3 py-3">Creado por</th>
              <th className="text-left px-3 py-3">Recibido por</th>
              <th className="text-center px-3 py-3">% Llenado</th>
              <th className="text-center px-3 py-3">Estado</th>
              <th className="text-right px-4 py-3">Total</th>
              <th className="px-3 py-3 w-16"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.length === 0 && <tr><td colSpan={10} className="text-center text-slate-400 py-12">No hay órdenes de compra</td></tr>}
            {filtered.map(oc => {
              // We don't have line totals here, show pct from oc fields if available
              return (
                <tr key={oc.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(oc.id)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <PackageCheck className="w-5 h-5 text-teal-500 shrink-0" />
                      <span className="font-semibold text-slate-800">{oc.numero}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-slate-600">{oc.proveedor_nombre || "—"}</td>
                  <td className="px-3 py-3 text-center text-slate-500 text-xs">{oc.fecha || "—"}</td>
                  <td className="px-3 py-3 text-center text-slate-500 text-xs">{oc.fecha_recibo || "—"}</td>
                  <td className="px-3 py-3 text-slate-500 text-xs">{oc.creado_por || "—"}</td>
                  <td className="px-3 py-3 text-slate-500 text-xs">{oc.recibido_por || "—"}</td>
                  <td className="px-3 py-3 text-center">
                    {["RECIBIDA_PARCIAL", "RECIBIDA_TOTAL", "POR_RECIBIR"].includes(oc.estado) ? (
                      <span className="text-xs text-slate-500">—</span>
                    ) : <span className="text-xs text-slate-400">—</span>}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <Badge className={`text-xs ${ESTADO_STYLE[oc.estado]}`}>{oc.estado}</Badge>
                    {oc.estado_devolucion && oc.estado_devolucion !== "NINGUNA" && (
                      <Badge className="text-xs ml-1 bg-orange-100 text-orange-700">Dev. {oc.estado_devolucion}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">{fmt(oc.subtotal)}</td>
                  <td className="px-3 py-3 text-center" onClick={e => e.stopPropagation()}>
                    <div className="flex gap-1 justify-center">
                      {userRole === "admin" && CAN_DELETE.includes(oc.estado) && (
                        <button onClick={() => deleteMutation.mutate(oc)} className="p-1.5 hover:bg-red-50 rounded-lg">
                          <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        </button>
                      )}
                      <ChevronRight className="w-4 h-4 text-slate-300 mt-1.5" />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}