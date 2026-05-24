import React, { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronDown, ChevronRight, Plus, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import ComponentesTable from "./ComponentesTable";

const EMPTY = { numero_sesion: "", nombre_sesion: "", duracion_minutos: "" };

export default function SesionesSection({ servicioId }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [expanded, setExpanded] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const { data: sesiones = [] } = useQuery({
    queryKey: ["sesiones", servicioId],
    queryFn: () => base44.entities.SesionServicio.filter({ servicio_id: servicioId }, "numero_sesion")
  });

  const { data: allComponentes = [] } = useQuery({
    queryKey: ["componentes"],
    queryFn: () => base44.entities.ComponenteSesion.list(),
    enabled: sesiones.length > 0
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.SesionServicio.create({ ...data, servicio_id: servicioId, ...tenantScope }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sesiones", servicioId] });
      setForm(EMPTY);
      setShowForm(false);
    },
    onError: () => toast.error("Error al guardar sesión")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.SesionServicio.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sesiones", servicioId] }),
    onError: () => toast.error("Error al eliminar")
  });

  const handleSave = () => {
    if (!form.numero_sesion) { toast.error("El número de sesión es obligatorio"); return; }
    createMutation.mutate({
      ...form,
      numero_sesion: parseInt(form.numero_sesion),
      duracion_minutos: form.duracion_minutos ? parseInt(form.duracion_minutos) : undefined
    });
  };

  const costoSesion = (sesionId) => {
    return allComponentes
      .filter(c => c.sesion_id === sesionId)
      .reduce((sum, c) => sum + (c.cantidad ?? 0) * (c.valor_unitario ?? 0), 0);
  };

  const fmt = (n) => new Intl.NumberFormat("es-CO").format(n);

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-slate-800">Configuración de Sesiones</h3>
        <Button onClick={() => setShowForm(true)} size="sm" className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl text-xs">
          <Plus className="w-3.5 h-3.5 mr-1" /> Nueva Sesión
        </Button>
      </div>

      {showForm && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 mb-4">
          <h4 className="text-sm font-semibold text-teal-800 mb-3">Nueva Sesión</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-slate-600">Número de sesión *</Label>
              <Input type="number" value={form.numero_sesion} onChange={(e) => setForm(p => ({ ...p, numero_sesion: e.target.value }))} placeholder="1" className="mt-1 rounded-xl h-9 text-sm" />
            </div>
            <div>
              <Label className="text-xs text-slate-600">Nombre de sesión</Label>
              <Input value={form.nombre_sesion} onChange={(e) => setForm(p => ({ ...p, nombre_sesion: e.target.value }))} placeholder="Ej: Sesión inicial" className="mt-1 rounded-xl h-9 text-sm" />
            </div>
            <div>
              <Label className="text-xs text-slate-600">Duración (min)</Label>
              <Input type="number" value={form.duracion_minutos} onChange={(e) => setForm(p => ({ ...p, duracion_minutos: e.target.value }))} placeholder="60" className="mt-1 rounded-xl h-9 text-sm" />
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <Button onClick={handleSave} disabled={createMutation.isPending} size="sm" className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {createMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null} Guardar
            </Button>
            <Button variant="outline" size="sm" onClick={() => { setShowForm(false); setForm(EMPTY); }} className="rounded-xl">Cancelar</Button>
          </div>
        </div>
      )}

      {sesiones.length === 0 && !showForm ? (
        <p className="text-sm text-slate-400 text-center py-6">No hay sesiones configuradas</p>
      ) : (
        <div className="space-y-3">
          {sesiones.map((s) => {
            const isOpen = expanded[s.id];
            const componentes = allComponentes.filter(c => c.sesion_id === s.id);
            const costo = costoSesion(s.id);
            return (
              <div key={s.id} className="border border-slate-200 rounded-xl overflow-hidden">
                <div
                  className="flex items-center justify-between px-4 py-3 bg-white cursor-pointer hover:bg-slate-50 transition-colors"
                  onClick={() => setExpanded(p => ({ ...p, [s.id]: !isOpen }))}
                >
                  <div className="flex items-center gap-3">
                    {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                    <div className="w-7 h-7 rounded-lg bg-teal-100 flex items-center justify-center text-teal-700 font-bold text-sm">{s.numero_sesion}</div>
                    <div>
                      <p className="font-medium text-slate-800 text-sm">{s.nombre_sesion || `Sesión ${s.numero_sesion}`}</p>
                      {s.duracion_minutos && <p className="text-xs text-slate-500">{s.duracion_minutos} min</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {costo > 0 && <span className="text-sm font-semibold text-teal-700">${fmt(costo)}</span>}
                    <button onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(s.id); }} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 pb-4 border-t border-slate-100 bg-slate-50/50">
                    <ComponentesTable sesionId={s.id} componentes={componentes} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}