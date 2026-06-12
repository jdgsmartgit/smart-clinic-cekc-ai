import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Plus, Loader2, Droplets, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const emptyLimp = { fecha: "", producto: "", responsable: "", observaciones: "" };

export default function ActivoTabLimpieza({ activoId, isNew }) {
  const qc = useQueryClient();
  const { sedeActual, empresaActual, tenantId } = useTenant();
  const [showForm, setShowForm] = useState(false);
  const [limp, setLimp] = useState(emptyLimp);

  const { data: registros = [], isLoading } = useQuery({
    queryKey: ["limpiezas_activo", activoId],
    queryFn: () => base44.entities.LimpiezaActivo
      ? base44.entities.LimpiezaActivo.filter({ activo_id: activoId })
      : Promise.resolve([]),
    enabled: !isNew && !!activoId,
  });

  const createMut = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toISOString().slice(0, 16).replace("T", " ");
      return base44.entities.LimpiezaActivo
        ? base44.entities.LimpiezaActivo.create({
            ...data,
            activo_id: activoId,
            tenant_id: tenantId,
            empresa_id: empresaActual?.id,
            sede_id: sedeActual?.id,
            creado_por: user?.full_name || user?.email,
            fecha_creacion: now,
          })
        : Promise.resolve({});
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["limpiezas_activo", activoId] });
      setShowForm(false);
      setLimp(emptyLimp);
      toast.success("Registro de limpieza guardado");
    },
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-4 bg-cyan-500 rounded-full inline-block" />
            <Droplets className="w-4 h-4 text-cyan-500" /> Bitácora de Limpieza y Desinfección
          </h3>
          {!isNew && (
            <Button onClick={() => setShowForm(s => !s)} variant="outline" className="rounded-xl gap-2 text-sm">
              <Plus className="w-4 h-4" /> Registrar
            </Button>
          )}
        </div>

        {isNew && (
          <div className="text-center py-10 text-slate-400">
            <Droplets className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Guarda el activo primero para registrar limpiezas</p>
          </div>
        )}

        {!isNew && showForm && (
          <div className="mb-5 p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-sm font-semibold text-slate-700">Nuevo registro de limpieza</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-600 text-sm">Fecha y hora</Label>
                <Input type="datetime-local" value={limp.fecha} onChange={e => setLimp(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Responsable</Label>
                <Input value={limp.responsable} onChange={e => setLimp(p => ({ ...p, responsable: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-slate-600 text-sm">Producto desinfectante usado</Label>
                <Input value={limp.producto} onChange={e => setLimp(p => ({ ...p, producto: e.target.value }))} className="mt-1.5 rounded-xl" placeholder="Nombre del producto, concentración..." />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-slate-600 text-sm">Observaciones</Label>
                <Textarea value={limp.observaciones} onChange={e => setLimp(p => ({ ...p, observaciones: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => { setShowForm(false); setLimp(emptyLimp); }}>Cancelar</Button>
              <Button type="button" onClick={() => createMut.mutate(limp)} disabled={createMut.isPending || !limp.fecha} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {createMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Guardar
              </Button>
            </div>
          </div>
        )}

        {!isNew && isLoading && <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>}

        {!isNew && !isLoading && registros.length === 0 && !showForm && (
          <div className="text-center py-10 text-slate-400">
            <Droplets className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Sin registros de limpieza</p>
          </div>
        )}

        {!isNew && registros.length > 0 && (
          <div className="space-y-3">
            {registros.map((r, i) => (
              <div key={r.id || i} className="flex gap-4 p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className="w-9 h-9 rounded-full bg-cyan-100 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-cyan-600" />
                  </div>
                  {i < registros.length - 1 && <div className="w-0.5 flex-1 bg-slate-200 min-h-4" />}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-800">
                    {r.fecha ? new Date(r.fecha).toLocaleString("es-CO", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
                  </p>
                  {r.responsable && <p className="text-xs text-slate-500 mt-0.5">Por: {r.responsable}</p>}
                  {r.producto && <p className="text-xs text-slate-600 mt-1">Producto: {r.producto}</p>}
                  {r.observaciones && <p className="text-xs text-slate-500 mt-1 italic">{r.observaciones}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}