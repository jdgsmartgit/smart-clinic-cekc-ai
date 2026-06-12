import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, Wrench, CheckCircle2, AlertTriangle, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const emptyMant = { fecha: "", tipo: "Preventivo", tecnico: "", resultado: "", costo: "", observaciones: "" };

const TIPO_COLORS = {
  "Preventivo": "bg-blue-100 text-blue-700",
  "Correctivo": "bg-red-100 text-red-700",
  "Predictivo": "bg-purple-100 text-purple-700",
  "Calibración": "bg-teal-100 text-teal-700",
};

export default function ActivoTabMantenimiento({ activoId, isNew, form, setForm }) {
  const qc = useQueryClient();
  const { sedeActual, empresaActual, tenantId } = useTenant();
  const [showForm, setShowForm] = useState(false);
  const [mant, setMant] = useState(emptyMant);
  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));

  const { data: registros = [], isLoading } = useQuery({
    queryKey: ["mantenimientos_activo", activoId],
    queryFn: () => base44.entities.MantenimientoActivo
      ? base44.entities.MantenimientoActivo.filter({ activo_id: activoId })
      : Promise.resolve([]),
    enabled: !isNew && !!activoId,
  });

  const createMut = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toISOString().slice(0, 16).replace("T", " ");
      return base44.entities.MantenimientoActivo
        ? base44.entities.MantenimientoActivo.create({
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
      qc.invalidateQueries({ queryKey: ["mantenimientos_activo", activoId] });
      setShowForm(false);
      setMant(emptyMant);
      toast.success("Mantenimiento registrado");
    },
  });

  const proximoMantenimiento = (() => {
    if (!form.frecuencia_mantenimientos || !form.fecha_adquisicion) return null;
    const freq = Number(form.frecuencia_mantenimientos);
    if (!freq) return null;
    const diasEntreMant = Math.floor(365 / freq);
    const ultima = registros.length > 0
      ? new Date(registros[0].fecha)
      : new Date(form.fecha_adquisicion + "T00:00:00");
    const proximo = new Date(ultima);
    proximo.setDate(proximo.getDate() + diasEntreMant);
    return proximo;
  })();

  return (
    <div className="space-y-6">

      {/* Config */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 bg-amber-500 rounded-full inline-block" />
          Configuración de Mantenimiento
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <Label className="text-slate-600 text-sm">Mantenimientos por año</Label>
            <Input type="number" value={form.frecuencia_mantenimientos || ""} onChange={f("frecuencia_mantenimientos")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 4 (trimestral)" />
          </div>
          <div>
            <Label className="text-slate-600 text-sm">Último mantenimiento</Label>
            <Input type="date" value={form.ultimo_mantenimiento || ""} onChange={f("ultimo_mantenimiento")} className="mt-1.5 rounded-xl h-11" />
          </div>
          {proximoMantenimiento && (
            <div className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-100 rounded-xl self-end mb-0.5">
              <CalendarClock className="w-5 h-5 text-blue-500 shrink-0" />
              <div>
                <p className="text-xs text-blue-500 font-medium">Próximo mantenimiento</p>
                <p className="text-sm font-bold text-blue-700">
                  {proximoMantenimiento.toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Registros */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-4 bg-teal-500 rounded-full inline-block" />
            Historial de Mantenimientos
          </h3>
          {!isNew && (
            <Button onClick={() => setShowForm(s => !s)} variant="outline" className="rounded-xl gap-2 text-sm">
              <Plus className="w-4 h-4" /> Registrar
            </Button>
          )}
        </div>

        {isNew && (
          <div className="text-center py-10 text-slate-400">
            <Wrench className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Guarda el activo primero para registrar mantenimientos</p>
          </div>
        )}

        {/* Form inline */}
        {!isNew && showForm && (
          <div className="mb-5 p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-sm font-semibold text-slate-700">Nuevo registro de mantenimiento</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-600 text-sm">Fecha</Label>
                <Input type="date" value={mant.fecha} onChange={e => setMant(p => ({ ...p, fecha: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Tipo</Label>
                <Select value={mant.tipo} onValueChange={v => setMant(p => ({ ...p, tipo: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Preventivo", "Correctivo", "Predictivo", "Calibración"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Técnico responsable</Label>
                <Input value={mant.tecnico} onChange={e => setMant(p => ({ ...p, tecnico: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Costo ($)</Label>
                <Input type="number" value={mant.costo} onChange={e => setMant(p => ({ ...p, costo: e.target.value }))} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-slate-600 text-sm">Resultado</Label>
                <Select value={mant.resultado} onValueChange={v => setMant(p => ({ ...p, resultado: v }))}>
                  <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue placeholder="Seleccionar..." /></SelectTrigger>
                  <SelectContent>
                    {["Satisfactorio", "Con observaciones", "Requiere seguimiento", "Equipo retenido"].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label className="text-slate-600 text-sm">Observaciones</Label>
                <Textarea value={mant.observaciones} onChange={e => setMant(p => ({ ...p, observaciones: e.target.value }))} className="mt-1.5 rounded-xl resize-none" rows={3} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => { setShowForm(false); setMant(emptyMant); }}>Cancelar</Button>
              <Button type="button" onClick={() => createMut.mutate(mant)} disabled={createMut.isPending || !mant.fecha} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {createMut.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Guardar
              </Button>
            </div>
          </div>
        )}

        {!isNew && isLoading && (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
        )}

        {!isNew && !isLoading && registros.length === 0 && !showForm && (
          <div className="text-center py-10 text-slate-400">
            <Wrench className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Sin registros de mantenimiento</p>
          </div>
        )}

        {!isNew && registros.length > 0 && (
          <div className="space-y-3">
            {registros.map((r, i) => (
              <div key={r.id || i} className="flex gap-4 p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center ${r.resultado === "Satisfactorio" ? "bg-emerald-100" : "bg-amber-100"}`}>
                    {r.resultado === "Satisfactorio"
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      : <AlertTriangle className="w-4 h-4 text-amber-600" />
                    }
                  </div>
                  {i < registros.length - 1 && <div className="w-0.5 flex-1 bg-slate-200 min-h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-slate-800">
                      {r.fecha ? new Date(r.fecha + "T00:00:00").toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                    </span>
                    <Badge className={`text-xs ${TIPO_COLORS[r.tipo] || "bg-slate-100 text-slate-600"}`}>{r.tipo}</Badge>
                    {r.resultado && <Badge className="text-xs bg-slate-100 text-slate-600">{r.resultado}</Badge>}
                  </div>
                  {r.tecnico && <p className="text-xs text-slate-500">Técnico: {r.tecnico}</p>}
                  {r.observaciones && <p className="text-xs text-slate-600 mt-1">{r.observaciones}</p>}
                  {r.costo && <p className="text-xs text-slate-500 mt-1">Costo: ${Number(r.costo).toLocaleString("es-CO")}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}