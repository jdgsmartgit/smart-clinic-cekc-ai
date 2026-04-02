import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { FileText, Search, Filter, Download, Plus, Eye, Edit, Trash2, RotateCcw, Loader2, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_COLORS = { Borrador: "bg-yellow-100 text-yellow-700", Confirmada: "bg-green-100 text-green-700", Cancelada: "bg-red-100 text-red-700" };
const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

function exportCSV(data) {
  const headers = ["Número", "Cliente", "Estado", "Total", "Fecha"];
  const rows = data.map(o => [o.numero_orden, o.cliente_nombre, o.estado, o.total, o.created_date?.split("T")[0]]);
  const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
  const a = document.createElement("a"); a.href = "data:text/csv," + encodeURIComponent(csv); a.download = "ordenes_venta.csv"; a.click();
}

function exportExcel(data) {
  const headers = "Número\tCliente\tEstado\tTotal\tFecha\n";
  const rows = data.map(o => `${o.numero_orden}\t${o.cliente_nombre}\t${o.estado}\t${o.total}\t${o.created_date?.split("T")[0]}`).join("\n");
  const a = document.createElement("a"); a.href = "data:application/vnd.ms-excel," + encodeURIComponent(headers + rows); a.download = "ordenes_venta.xls"; a.click();
}

function exportJSON(data) {
  const a = document.createElement("a"); a.href = "data:application/json," + encodeURIComponent(JSON.stringify(data, null, 2)); a.download = "ordenes_venta.json"; a.click();
}

export default function OrdenesVenta({ onResumeOrden, onNuevaVenta }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [exportFmt, setExportFmt] = useState("");

  const { data: ordenes = [], isLoading } = useQuery({
    queryKey: ["ordenes_venta"],
    queryFn: () => base44.entities.OrdenVenta.list("-created_date", 100)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.OrdenVenta.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["ordenes_venta"] }); toast.success("Orden eliminada"); }
  });

  const cancelMutation = useMutation({
    mutationFn: (id) => base44.entities.OrdenVenta.update(id, { estado: "Cancelada" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["ordenes_venta"] }); toast.success("Orden cancelada"); }
  });

  const filtered = useMemo(() => ordenes.filter(o => {
    const matchSearch = !search || (o.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (o.numero_orden || "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || o.estado === statusFilter;
    return matchSearch && matchStatus;
  }), [ordenes, search, statusFilter]);

  const handleExport = () => {
    if (exportFmt === "csv") exportCSV(filtered);
    else if (exportFmt === "excel") exportExcel(filtered);
    else if (exportFmt === "json") exportJSON(filtered);
    else toast.error("Selecciona un formato");
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><FileText className="w-6 h-6 text-emerald-600" /> Órdenes de Venta</h2>
        <Button onClick={onNuevaVenta} className="bg-emerald-500 text-white rounded-xl"><Plus className="w-4 h-4 mr-1" /> Nueva</Button>
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por cliente u orden..." className="pl-9 rounded-xl" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="Borrador">Borrador</SelectItem>
            <SelectItem value="Confirmada">Confirmada</SelectItem>
            <SelectItem value="Cancelada">Cancelada</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-1">
          <Select value={exportFmt} onValueChange={setExportFmt}>
            <SelectTrigger className="w-28 rounded-xl"><SelectValue placeholder="Exportar" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="csv">CSV</SelectItem>
              <SelectItem value="excel">Excel</SelectItem>
              <SelectItem value="json">JSON/PowerBI</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleExport} className="rounded-xl"><Download className="w-4 h-4" /></Button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-emerald-500" /></div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-400"><FileText className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>No hay órdenes</p></div>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                {["Orden", "Cliente", "Items", "Total", "Estado", "Fecha", ""].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(orden => (
                <tr key={orden.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{orden.numero_orden}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{orden.cliente_nombre || "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">—</td>
                  <td className="px-4 py-3 text-sm font-semibold text-emerald-700">{fmt(orden.total)}</td>
                  <td className="px-4 py-3"><Badge className={STATUS_COLORS[orden.estado] || "bg-slate-100"}>{orden.estado}</Badge></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{orden.created_date?.split("T")[0]}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {orden.estado === "Borrador" && (
                        <Button size="sm" variant="ghost" onClick={() => onResumeOrden(orden.id)} className="h-7 w-7 p-0 text-emerald-600 hover:bg-emerald-50" title="Reanudar">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {orden.estado !== "Cancelada" && (
                        <Button size="sm" variant="ghost" onClick={() => cancelMutation.mutate(orden.id)} className="h-7 w-7 p-0 text-orange-400 hover:bg-orange-50" title="Cancelar">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </motion.div>
  );
}