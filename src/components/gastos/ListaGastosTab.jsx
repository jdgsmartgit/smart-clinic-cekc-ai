import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTenant } from "@/lib/TenantContext";
import { base44 } from "@/api/base44Client";
import { Plus, Search, Trash2, Pencil, ExternalLink, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import GastoForm from "./GastoForm";
import { toast } from "sonner";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { usePermisos } from "@/lib/PermisosContext";

const ESTADO_COLORS = {
  Pagado: "bg-green-100 text-green-700",
  Pendiente: "bg-yellow-100 text-yellow-700",
  Anulado: "bg-slate-100 text-slate-500",
};

export default function ListaGastosTab({ userRole }) {
  const { config: regionalConfig } = useRegional();
  const { filtroSede } = useTenant();
  const { hasPermiso } = usePermisos();
  const filtro = filtroSede();
  const fmt = (n) => fmtMonto(n || 0, regionalConfig);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filterEstado, setFilterEstado] = useState("todos");
  const [filterOrigen, setFilterOrigen] = useState("todos");
  const [showForm, setShowForm] = useState(false);
  const [editingGasto, setEditingGasto] = useState(null);

  const { data: gastos = [] } = useQuery({ queryKey: ["gastos", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Gasto.filter(filtro, "-created_date") : base44.entities.Gasto.list("-created_date") });
  const { data: ordenesCompra = [] } = useQuery({ queryKey: ["ordenes_compra_lookup", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.OrdenCompra.filter(filtro) : base44.entities.OrdenCompra.list() });

  const ocMap = Object.fromEntries(ordenesCompra.map(oc => [oc.id, oc.numero]));

  const deleteMutation = useMutation({
    mutationFn: (g) => {
      if (g.origen === "Compra") throw new Error("No se puede eliminar un gasto vinculado a una compra");
      return base44.entities.Gasto.delete(g.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["gastos"] }); toast.success("Gasto eliminado"); },
    onError: (err) => toast.error(err.message),
  });

  const filtered = gastos.filter(g => {
    const q = search.toLowerCase();
    const matchSearch = (g.numero || "").toLowerCase().includes(q) || (g.descripcion || "").toLowerCase().includes(q) || (g.categoria || "").toLowerCase().includes(q) || (g.proveedor_nombre || "").toLowerCase().includes(q);
    const matchEstado = filterEstado === "todos" || g.estado === filterEstado;
    const matchOrigen = filterOrigen === "todos" || g.origen === filterOrigen;
    return matchSearch && matchEstado && matchOrigen;
  });

  const totalFiltrado = filtered.filter(g => g.estado !== "Anulado").reduce((s, g) => s + (g.valor || 0), 0);

  const canDelete = hasPermiso("gastos:eliminar");
  const canEdit = hasPermiso("gastos:editar");

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar gastos..." className="pl-9 rounded-xl" />
        </div>
        <Select value={filterEstado} onValueChange={setFilterEstado}>
          <SelectTrigger className="rounded-xl w-36"><SelectValue placeholder="Estado" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            {["Pagado","Pendiente","Anulado"].map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterOrigen} onValueChange={setFilterOrigen}>
          <SelectTrigger className="rounded-xl w-36"><SelectValue placeholder="Origen" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            {["Manual","Compra","Recurrente"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
        {userRole !== "profesional" && (
          <Button onClick={() => { setEditingGasto(null); setShowForm(true); }} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white gap-2">
            <Plus className="w-4 h-4" /> Registrar Gasto
          </Button>
        )}
      </div>

      {/* Total */}
      <div className="flex items-center justify-between px-4 py-2 bg-red-50 rounded-xl border border-red-100 text-sm">
        <span className="text-slate-600">{filtered.length} registros · Total gasto activo</span>
        <span className="font-bold text-red-700">{fmt(totalFiltrado)}</span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-xs text-slate-500 uppercase tracking-wider">
                <th className="text-left px-4 py-3">N°</th>
                <th className="text-left px-4 py-3">Fecha</th>
                <th className="text-left px-4 py-3">Categoría</th>
                <th className="text-left px-4 py-3">Descripción</th>
                <th className="text-left px-4 py-3">Proveedor</th>
                <th className="text-left px-4 py-3">Origen</th>
                <th className="text-left px-4 py-3">Documento</th>
                <th className="text-left px-4 py-3">Estado</th>
                <th className="text-right px-4 py-3">Valor</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.length === 0 && (
                <tr><td colSpan={10} className="text-center text-slate-400 py-12">No hay gastos registrados</td></tr>
              )}
              {filtered.map(g => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{g.numero || "-"}</td>
                  <td className="px-4 py-3 text-slate-600">{g.fecha}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{g.categoria}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[180px] truncate">{g.descripcion || "-"}</td>
                  <td className="px-4 py-3 text-slate-500">{g.proveedor_nombre || "-"}</td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="text-xs">{g.origen || "Manual"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-600">
                    {g.compra_id && ocMap[g.compra_id]
                      ? <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{ocMap[g.compra_id]}</span>
                      : g.compra_id
                        ? <span className="text-slate-400">OC vinculada</span>
                        : <span className="text-slate-300">—</span>
                    }
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={`text-xs ${ESTADO_COLORS[g.estado] || ""}`}>{g.estado}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">{fmt(g.valor)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {g.comprobante_url && (
                        <a href={g.comprobante_url} target="_blank" rel="noreferrer" className="p-1.5 hover:bg-slate-100 rounded-lg">
                          <ExternalLink className="w-3.5 h-3.5 text-teal-500" />
                        </a>
                      )}
                      {canEdit && (
                        <button onClick={() => { setEditingGasto(g); setShowForm(true); }} className="p-1.5 hover:bg-slate-100 rounded-lg">
                          <Pencil className="w-3.5 h-3.5 text-slate-400" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => deleteMutation.mutate(g)} className="p-1.5 hover:bg-red-50 rounded-lg">
                          <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <GastoForm open={showForm} onClose={() => { setShowForm(false); setEditingGasto(null); }} gasto={editingGasto} />
    </div>
  );
}