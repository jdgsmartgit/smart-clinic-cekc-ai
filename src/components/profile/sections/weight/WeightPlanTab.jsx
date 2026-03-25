import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, Loader2, ClipboardList, X, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";

const TREATMENTS_SUGGESTIONS = [
  "Drenaje linfático", "Cavitación", "Radiofrecuencia", "Lipolaser",
  "Presoterapia", "Electroestimulación", "Mesoterapia", "Carboxiterapia",
  "Criofrecuencia", "Ultrasonido focalizado"
];

const EMPTY = {
  plan_type: "", duration_weeks: "", sessions_per_week: "",
  treatments_included: [], expected_goal: "",
  start_date: format(new Date(), "yyyy-MM-dd"),
  professional_name: "", notes: ""
};

export default function WeightPlanTab({ patientId, plan, onUpdate, professionalName }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [newTreatment, setNewTreatment] = useState("");

  useEffect(() => {
    if (plan) setForm({ ...EMPTY, ...plan });
    else setForm({ ...EMPTY, professional_name: professionalName || "" });
  }, [plan, professionalName]);

  const mutation = useMutation({
    mutationFn: (data) => {
      const payload = {
        ...data, patient_id: patientId,
        duration_weeks: data.duration_weeks ? parseInt(data.duration_weeks) : null,
        sessions_per_week: data.sessions_per_week ? parseInt(data.sessions_per_week) : null,
      };
      return plan
        ? base44.entities.WeightControlPlan.update(plan.id, payload)
        : base44.entities.WeightControlPlan.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weightPlan", patientId] });
      toast.success("Plan guardado");
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar"),
  });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const addTreatment = (t) => {
    const val = t || newTreatment.trim();
    if (!val || form.treatments_included.includes(val)) return;
    set("treatments_included", [...form.treatments_included, val]);
    setNewTreatment("");
  };

  const removeTreatment = (t) => set("treatments_included", form.treatments_included.filter(x => x !== t));

  return (
    <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }} className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-teal-600" /> Configuración del Plan
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs text-slate-600">Tipo de plan *</Label>
            <Select value={form.plan_type} onValueChange={v => set("plan_type", v)}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue placeholder="Seleccionar" />
              </SelectTrigger>
              <SelectContent>
                {["Pérdida de peso","Recomposición corporal","Control de peso","Ganancia muscular"].map(o =>
                  <SelectItem key={o} value={o}>{o}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-600">Duración (semanas)</Label>
            <Input type="number" value={form.duration_weeks} onChange={e => set("duration_weeks", e.target.value)} placeholder="12" className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label className="text-xs text-slate-600">Sesiones por semana</Label>
            <Input type="number" value={form.sessions_per_week} onChange={e => set("sessions_per_week", e.target.value)} placeholder="2" className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label className="text-xs text-slate-600">Fecha de inicio</Label>
            <Input type="date" value={form.start_date} onChange={e => set("start_date", e.target.value)} className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label className="text-xs text-slate-600">Profesional</Label>
            <Input value={form.professional_name} onChange={e => set("professional_name", e.target.value)} className="mt-1 rounded-xl" />
          </div>
        </div>
      </div>

      {/* Tratamientos */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-3">Tratamientos Incluidos</h4>
        <div className="flex gap-2 mb-3">
          <Input
            value={newTreatment}
            onChange={e => setNewTreatment(e.target.value)}
            placeholder="Agregar tratamiento..."
            className="rounded-xl"
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTreatment(); }}}
          />
          <Button type="button" onClick={() => addTreatment()} variant="outline" className="rounded-xl">
            <Plus className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {form.treatments_included.map(t => (
            <Badge key={t} className="bg-teal-100 text-teal-700 pr-1 flex items-center gap-1">
              {t}
              <button type="button" onClick={() => removeTreatment(t)} className="hover:text-red-500">
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
        <p className="text-xs text-slate-400 mb-2">Sugerencias:</p>
        <div className="flex flex-wrap gap-2">
          {TREATMENTS_SUGGESTIONS.filter(t => !form.treatments_included.includes(t)).map(t => (
            <button
              key={t} type="button"
              onClick={() => addTreatment(t)}
              className="text-xs px-3 py-1 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              + {t}
            </button>
          ))}
        </div>
      </div>

      {/* Meta y notas */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-slate-600">Meta esperada</Label>
            <Textarea value={form.expected_goal} onChange={e => set("expected_goal", e.target.value)} placeholder="Ej: Reducir 8 kg en 12 semanas..." className="mt-1 rounded-xl" rows={3} />
          </div>
          <div>
            <Label className="text-xs text-slate-600">Notas del plan</Label>
            <Textarea value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Indicaciones adicionales..." className="mt-1 rounded-xl" rows={3} />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={mutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
          {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          Guardar Plan
        </Button>
      </div>
    </form>
  );
}