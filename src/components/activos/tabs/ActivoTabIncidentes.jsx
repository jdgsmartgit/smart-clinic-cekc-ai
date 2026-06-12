import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const emptyInc = { fecha: "", tipo: "Falla técnica", descripcion: "", responsable: "", accion_tomada: "", estado: "Abierto" };

const TIPO_ICONS = {
  "Falla técnica": <AlertTriangle className="w-4 h-4 text-red-500" />,
  "Accidente": <ShieldAlert className="w-4 h-4 text-orange-500" />,
  "Incidente menor": <Info className="w-4 h-4 text-blue-500" />,
};
const TIPO_COLORS = {
  "Falla técnica": "bg-red-100 text-red-700",
  "Accidente": "bg-orange-100 text-orange-700",
  "Incidente menor": "bg-blue-100 text-blue-700",
};

export default function ActivoTabIncidentes({ activoId, isNew }) {
  const qc = useQueryClient();
  const { sedeActual, empresaActual, tenantId } = useTenant();
  const [showForm, setShowForm] = useState(false);
  const [inc, setInc] = useState(emptyInc);

  const { data: registros = [], isLoading } = useQuery({
    queryKey: ["incidentes_activo", activoId],
    queryFn: () => base44.entities.IncidenteActivo
      ? base44.entities.IncidenteActivo.filter({ activo_id: activoId })
      : Promise.resolve([]),
    enabled: !isNew && !!activoId,
  });

  const createMut = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toISOString().slice(0, 16).replace("T", " ");
      return base44.entities.IncidenteActivo
        ? base44.entities.IncidenteActivo.create({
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
      qc.invalidateQueries({ queryKey: ["incidentes_activo", activoId] });
      setShowForm(false);
      setInc(emptyInc);
      toast.success("Incidente registrado");
    },
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-4 bg-red-500 rounded-full inline-block" />
            Registro de Incidentes y Novedades
          </h3>
          {!isNew && (
            <Button onClick={() => setShowForm(s => !s)} variant="outline" className="rounded-xl gap-2 text-sm">
              <Plus className="w-4 h-4" /> Registrar
            </Button>
          )}
        </div>

        {isNew && (
          <div className="text-center py-10 text-slate-400">
            <AlertTriangle className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Guarda el activo primero para registrar incidentes</p>
          </div>
        )}

        {!isNew && showForm && (
          <div className="mb-5 p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-sm font-semibold text-slate-700">Nueva novedad / incidente</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-600 text-sm">Fecha</Label>
                <Input type="date" value={inc.fecha} onChange={e => setInc(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Tipo</Label>
                <Select value={inc.tipo} onValueChange={v => setInc(p => ({ ...p, tipo: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Falla técnica", "Accidente", "Incidente menor", "Otro"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Responsable</Label>
                <Input value={inc.responsable} onChange={e => setInc(p => ({ ...p, responsable: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Estado</Label>
                <Select value={inc.estado} onValueChange={v => setInc(p => ({ ...p, estado: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Abierto", "En gestión", "Cerrado"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label className="text-slate-600 text-sm">Descripción</Label>
                <Textarea value={inc.descripcion} onChange={e => setInc(p => ({ ...p, descripcion: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-slate-600 text-sm">Acción tomada</Label>
                <Textarea value={inc.accion_tomada} onChange={e => setInc(p => ({ ...p, accion_tomada: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={2} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => { setShowForm(false); setInc(emptyInc); }}>Cancelar</Button>
              <Button type="button" onClick={() => createMut.mutate(inc)} disabled={createMut.isPending || !inc.fecha} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {createMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Guardar
              </Button>
            </div>
          </div>
        )}

        {!isNew && isLoading && <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>}

        {!isNew && !isLoading && registros.length === 0 && !showForm && (
          <div className="text-center py-10 text-slate-400">
            <AlertTriangle className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Sin incidentes registrados</p>
          </div>
        )}

        {!isNew && registros.length > 0 && (
          <div className="space-y-3">
            {registros.map((r, i) => (
              <div key={r.id || i} className="flex gap-4 p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center">
                    {TIPO_ICONS[r.tipo] || <AlertTriangle className="w-4 h-4 text-slate-400" />}
                  </div>
                  {i < registros.length - 1 && <div className="w-0.5 flex-1 bg-slate-200 min-h-4" />}
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-slate-800">
                      {r.fecha ? new Date(r.fecha + "T00:00:00").toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                    </span>
                    <Badge className={`text-xs ${TIPO_COLORS[r.tipo] || "bg-slate-100 text-slate-600"}`}>{r.tipo}</Badge>
                    {r.estado && (
                      <Badge className={`text-xs ${r.estado === "Cerrado" ? "bg-emerald-100 text-emerald-700" : r.estado === "En gestión" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>
                        {r.estado}
                      </Badge>
                    )}
                  </div>
                  {r.responsable && <p className="text-xs text-slate-500">Responsable: {r.responsable}</p>}
                  {r.descripcion && <p className="text-xs text-slate-700 mt-1">{r.descripcion}</p>}
                  {r.accion_tomada && <p className="text-xs text-slate-500 mt-1 italic">Acción: {r.accion_tomada}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}