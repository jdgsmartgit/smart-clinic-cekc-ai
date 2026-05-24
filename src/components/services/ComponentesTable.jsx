import React, { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const FALLBACK_TIPOS = ["Recurso", "Equipo", "Insumo", "Otro"];
import { Plus, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const EMPTY = { tipo_componente: "", nombre_componente: "", cantidad: "", valor_unitario: "", tiempo_minutos: "" };

export default function ComponentesTable({ sesionId, componentes = [] }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [form, setForm] = useState(EMPTY);
  const [adding, setAdding] = useState(false);

  const { data: categoriasComp = [] } = useQuery({
    queryKey: ["categorias_componente"],
    queryFn: () => base44.entities.CategoriaComponente.list("nombre")
  });
  const tiposComponente = categoriasComp.filter(c => c.activo !== false).map(c => c.nombre);
  const tipos = tiposComponente.length > 0 ? tiposComponente : FALLBACK_TIPOS;

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.ComponenteSesion.create({ ...data, sesion_id: sesionId, ...tenantScope }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["componentes"] });
      setForm(EMPTY);
      setAdding(false);
    },
    onError: () => toast.error("Error al guardar componente")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ComponenteSesion.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["componentes"] }),
    onError: () => toast.error("Error al eliminar")
  });

  const handleSave = () => {
    if (!form.tipo_componente || !form.nombre_componente) {
      toast.error("Tipo y nombre son obligatorios");
      return;
    }
    const payload = {
      ...form,
      cantidad: form.cantidad ? parseFloat(form.cantidad) : undefined,
      valor_unitario: form.valor_unitario ? parseFloat(form.valor_unitario) : undefined,
      tiempo_minutos: form.tiempo_minutos ? parseFloat(form.tiempo_minutos) : undefined,
    };
    createMutation.mutate(payload);
  };

  const fmt = (n) => n != null ? new Intl.NumberFormat("es-CO").format(n) : "-";

  return (
    <div className="mt-3">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-500">
              <th className="text-left py-2 px-2 font-medium">Tipo</th>
              <th className="text-left py-2 px-2 font-medium">Nombre</th>
              <th className="text-right py-2 px-2 font-medium">Cantidad</th>
              <th className="text-right py-2 px-2 font-medium">Valor Unit.</th>
              <th className="text-right py-2 px-2 font-medium">Costo Total</th>
              <th className="text-right py-2 px-2 font-medium">Tiempo (min)</th>
              <th className="py-2 px-2"></th>
            </tr>
          </thead>
          <tbody>
            {componentes.map((c) => {
              const costo = (c.cantidad ?? 0) * (c.valor_unitario ?? 0);
              return (
                <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="py-2 px-2"><span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{c.tipo_componente}</span></td>
                  <td className="py-2 px-2 font-medium text-slate-700">{c.nombre_componente}</td>
                  <td className="text-right py-2 px-2">{c.cantidad ?? "-"}</td>
                  <td className="text-right py-2 px-2">${fmt(c.valor_unitario)}</td>
                  <td className="text-right py-2 px-2 font-semibold text-teal-700">${fmt(costo)}</td>
                  <td className="text-right py-2 px-2">{c.tiempo_minutos ?? "-"}</td>
                  <td className="py-2 px-2 text-right">
                    <button onClick={() => deleteMutation.mutate(c.id)} className="p-1 hover:bg-red-50 rounded text-slate-400 hover:text-red-500">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}

            {adding && (
              <tr className="border-b border-teal-100 bg-teal-50/30">
                <td className="py-1.5 px-1">
                  <Select value={form.tipo_componente} onValueChange={(v) => setForm(p => ({ ...p, tipo_componente: v }))}>
                    <SelectTrigger className="h-7 text-xs rounded-lg"><SelectValue placeholder="Tipo" /></SelectTrigger>
                    <SelectContent>
                      {tipos.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </td>
                <td className="py-1.5 px-1">
                  <Input value={form.nombre_componente} onChange={(e) => setForm(p => ({ ...p, nombre_componente: e.target.value }))} placeholder="Nombre" className="h-7 text-xs rounded-lg" />
                </td>
                <td className="py-1.5 px-1">
                  <Input type="number" value={form.cantidad} onChange={(e) => setForm(p => ({ ...p, cantidad: e.target.value }))} placeholder="0" className="h-7 text-xs rounded-lg text-right" />
                </td>
                <td className="py-1.5 px-1">
                  <Input type="number" value={form.valor_unitario} onChange={(e) => setForm(p => ({ ...p, valor_unitario: e.target.value }))} placeholder="0" className="h-7 text-xs rounded-lg text-right" />
                </td>
                <td className="py-1.5 px-2 text-right text-xs font-semibold text-teal-700">
                  ${fmt((parseFloat(form.cantidad) || 0) * (parseFloat(form.valor_unitario) || 0))}
                </td>
                <td className="py-1.5 px-1">
                  <Input type="number" value={form.tiempo_minutos} onChange={(e) => setForm(p => ({ ...p, tiempo_minutos: e.target.value }))} placeholder="0" className="h-7 text-xs rounded-lg text-right" />
                </td>
                <td className="py-1.5 px-1 text-right">
                  <div className="flex gap-1 justify-end">
                    <Button size="sm" onClick={handleSave} disabled={createMutation.isPending} className="h-7 px-2 text-xs bg-teal-500 hover:bg-teal-600 text-white rounded-lg">
                      {createMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Guardar"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setForm(EMPTY); }} className="h-7 px-2 text-xs rounded-lg">×</Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!adding && (
        <button onClick={() => setAdding(true)} className="mt-2 flex items-center gap-1 text-xs text-teal-600 hover:text-teal-700 font-medium">
          <Plus className="w-3.5 h-3.5" /> Agregar componente
        </button>
      )}
    </div>
  );
}