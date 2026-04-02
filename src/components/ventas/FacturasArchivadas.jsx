import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Archive, Search, ArchiveRestore, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

export default function FacturasArchivadas() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [search, setSearch] = useState("");

  const { data: facturas = [], isLoading } = useQuery({
    queryKey: ["facturas_archivadas"],
    queryFn: () => base44.entities.FacturaVenta.filter({ archivada: true })
  });

  const restoreMutation = useMutation({
    mutationFn: (id) => base44.entities.FacturaVenta.update(id, { archivada: false, estado_factura: "Facturada" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas_archivadas"] }); queryClient.invalidateQueries({ queryKey: ["facturas_venta"] }); toast.success("Factura restaurada"); }
  });

  const filtered = facturas.filter(f =>
    !search || (f.cliente_nombre || "").toLowerCase().includes(search.toLowerCase()) || (f.numero_factura || "").includes(search)
  );

  const isAdmin = user?.role === "admin";

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Archive className="w-6 h-6 text-slate-600" /> Facturas Archivadas</h2>
        <Badge className="bg-slate-100 text-slate-600">{filtered.length} facturas</Badge>
      </div>
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-700">
        ⚠️ Estas son facturas en estado <strong>Abandonado</strong> — clientes que dejaron pagos pendientes. Solo un administrador puede restaurarlas.
      </div>
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9 rounded-xl" />
        </div>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-slate-400" /></div> :
          filtered.length === 0 ? <div className="text-center py-12 text-slate-400"><Archive className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>No hay facturas archivadas</p></div> : (
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>{["Factura", "Cliente", "Total", "Pagado", "Deuda", "Fecha", ""].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(f => (
                  <tr key={f.id} className="hover:bg-slate-50 opacity-80">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{f.numero_factura}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{f.cliente_nombre}</td>
                    <td className="px-4 py-3 text-sm font-semibold">{fmt(f.total)}</td>
                    <td className="px-4 py-3 text-sm text-emerald-600">{fmt(f.total_pagado)}</td>
                    <td className="px-4 py-3 text-sm font-bold text-red-500">{fmt(f.saldo)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{f.fecha_factura}</td>
                    <td className="px-4 py-3">
                      {isAdmin && (
                        <Button size="sm" variant="ghost" onClick={() => restoreMutation.mutate(f.id)} disabled={restoreMutation.isPending} className="h-7 text-xs text-emerald-600 hover:bg-emerald-50">
                          <ArchiveRestore className="w-3.5 h-3.5 mr-1" /> Restaurar
                        </Button>
                      )}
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