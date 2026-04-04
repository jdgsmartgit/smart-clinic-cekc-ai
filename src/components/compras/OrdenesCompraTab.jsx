import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, ChevronRight, Trash2, CheckCircle, PackageCheck, Search } from "lucide-react";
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
  const { data: ocCount = [] } = useQuery({ queryKey: ["oc_count"], queryFn: () => base44.entities.OrdenCompra.list() });

  const deleteMutation = useMutation({
    mutationFn: async (oc) => {
      if (!CAN_DELETE.includes(oc.estado)) throw new Error(`No se puede eliminar una OC en estado ${oc.estado}`);
      const lineas = await base44.entities.LineaOrdenCompra.filter({ orden_compra_id: oc.id });
      for (const l of lineas) await base44.entities.LineaOrdenCompra.delete(l.id);
      return base44.entities.OrdenCompra.delete(oc.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ordenes_compra", "oc_count"] }); toast.success("OC eliminada"); },
    onError: (err) => toast.error(err.message),
  });

  const filtered = ordenes.filter(o =>
    (o.numero || "").toLowerCase().includes(search.toLowerCase()) ||
    (o.proveedor_nombre || "").toLowerCase().includes(search.toLowerCase())
  );

  if (showCreate || selectedId) {
    return (
      <OrdenCompraDetalle
        ocId={selectedId}
        isNew={showCreate}
        userRole={userRole}
        proveedores={proveedores}
        inventario={inventario}
        nextNumero={`OC-${String((ocCount.length || 0) + 1).padStart(5, "0")}`}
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

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-50">
        {filtered.length === 0 && <p className="text-center text-slate-400 py-12">No hay órdenes de compra</p>}
        {filtered.map(oc => (
          <div key={oc.id} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedId(oc.id)}>
            <div className="flex items-center gap-4">
              <PackageCheck className="w-8 h-8 text-teal-500 bg-teal-50 rounded-xl p-1.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-800">{oc.numero}</p>
                <p className="text-xs text-slate-500">{oc.proveedor_nombre || "Sin proveedor"} · {oc.fecha}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge className={`text-xs ${ESTADO_STYLE[oc.estado]}`}>{oc.estado}</Badge>
              <span className="font-bold text-slate-800 text-sm">{fmt(oc.subtotal)}</span>
              {userRole === "admin" && CAN_DELETE.includes(oc.estado) && (
                <button onClick={e => { e.stopPropagation(); deleteMutation.mutate(oc); }} className="p-2 hover:bg-red-50 rounded-xl">
                  <Trash2 className="w-4 h-4 text-red-400" />
                </button>
              )}
              <ChevronRight className="w-4 h-4 text-slate-300" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}