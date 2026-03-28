import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Save, Loader2, Plus, Calendar, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../../utils/timezone";

const EMPTY = {
  tracking_date: formatBogota(new Date(), "yyyy-MM-dd"),
  week_number: "",
  weight: "", body_fat_percentage: "", muscle_mass_percentage: "",
  waist: "", hip: "",
  diet_compliance: "", exercise_compliance: "", motivation_level: "",
  symptoms: "", observations: "", professional_name: ""
};

const complianceColor = { Excelente: "bg-green-100 text-green-700", Bueno: "bg-blue-100 text-blue-700", Regular: "bg-yellow-100 text-yellow-700", Deficiente: "bg-red-100 text-red-700" };
const motivationColor = { "Muy alta": "bg-green-100 text-green-700", Alta: "bg-teal-100 text-teal-700", Media: "bg-yellow-100 text-yellow-700", Baja: "bg-red-100 text-red-700" };

export default function WeightTrackingTab({ patientId, trackings = [], assessment, onUpdate, professionalName }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY, professional_name: professionalName || "", week_number: trackings.length + 1 });

  const mutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId };
      ["weight","body_fat_percentage","muscle_mass_percentage","waist","hip","week_number"].forEach(k => {
        if (payload[k]) payload[k] = parseFloat(payload[k]);
      });
      return base44.entities.WeightControlTracking.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weightTrackings", patientId] });
      toast.success("Seguimiento registrado");
      setOpen(false);
      setForm({ ...EMPTY, professional_name: professionalName || "", week_number: trackings.length + 2 });
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar"),
  });

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const initialWeight = assessment?.weight;
  const sorted = [...trackings].sort((a, b) => new Date(a.tracking_date) - new Date(b.tracking_date));

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{trackings.length} seguimiento(s) registrado(s)</p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              <Plus className="w-4 h-4 mr-2" /> Nuevo Seguimiento
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Registrar Seguimiento Semanal</DialogTitle>
            </DialogHeader>
            <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }} className="space-y-4 mt-3">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs">Fecha *</Label>
                  <Input type="date" value={form.tracking_date} onChange={e => set("tracking_date", e.target.value)} className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">Semana N°</Label>
                  <Input type="number" value={form.week_number} onChange={e => set("week_number", e.target.value)} className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">Peso (kg) *</Label>
                  <Input type="number" step="0.1" value={form.weight} onChange={e => set("weight", e.target.value)} placeholder="70.5" className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">% Grasa</Label>
                  <Input type="number" step="0.1" value={form.body_fat_percentage} onChange={e => set("body_fat_percentage", e.target.value)} className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">% Músculo</Label>
                  <Input type="number" step="0.1" value={form.muscle_mass_percentage} onChange={e => set("muscle_mass_percentage", e.target.value)} className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">Cintura (cm)</Label>
                  <Input type="number" step="0.1" value={form.waist} onChange={e => set("waist", e.target.value)} className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label className="text-xs">Cadera (cm)</Label>
                  <Input type="number" step="0.1" value={form.hip} onChange={e => set("hip", e.target.value)} className="mt-1 rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[
                  { label: "Cumplimiento dieta", key: "diet_compliance", opts: ["Excelente","Bueno","Regular","Deficiente"] },
                  { label: "Cumplimiento ejercicio", key: "exercise_compliance", opts: ["Excelente","Bueno","Regular","Deficiente"] },
                  { label: "Motivación", key: "motivation_level", opts: ["Muy alta","Alta","Media","Baja"] },
                ].map(({ label, key, opts }) => (
                  <div key={key}>
                    <Label className="text-xs">{label}</Label>
                    <Select value={form[key]} onValueChange={v => set(key, v)}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs">Síntomas</Label>
                  <Textarea value={form.symptoms} onChange={e => set("symptoms", e.target.value)} className="mt-1 rounded-xl" rows={2} />
                </div>
                <div>
                  <Label className="text-xs">Observaciones clínicas</Label>
                  <Textarea value={form.observations} onChange={e => set("observations", e.target.value)} className="mt-1 rounded-xl" rows={2} />
                </div>
              </div>
              <div>
                <Label className="text-xs">Profesional</Label>
                <Input value={form.professional_name} onChange={e => set("professional_name", e.target.value)} className="mt-1 rounded-xl" />
              </div>
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancelar</Button>
                <Button type="submit" disabled={mutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                  {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                  Guardar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {trackings.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-sm">
          <Calendar className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-500">No hay seguimientos registrados</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((t, idx) => {
            const prev = idx > 0 ? sorted[idx - 1] : null;
            const weightDiff = initialWeight ? (t.weight - initialWeight).toFixed(1) : null;
            const weeklyDiff = prev && prev.weight ? (t.weight - prev.weight).toFixed(1) : null;
            return (
              <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <span className="text-xs text-slate-400">Semana {t.week_number} • </span>
                    <span className="text-xs text-slate-500">{formatBogota(t.tracking_date, "dd/MM/yyyy")}</span>
                  </div>
                  <div className="flex gap-2 flex-wrap justify-end">
                    {t.diet_compliance && <Badge className={complianceColor[t.diet_compliance] || "bg-slate-100"}>{t.diet_compliance} dieta</Badge>}
                    {t.motivation_level && <Badge className={motivationColor[t.motivation_level] || "bg-slate-100"}>Motivación: {t.motivation_level}</Badge>}
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="text-center p-3 bg-slate-50 rounded-xl">
                    <p className="text-xs text-slate-400">Peso</p>
                    <p className="text-xl font-bold text-slate-800">{t.weight} <span className="text-sm font-normal">kg</span></p>
                    {weightDiff !== null && (
                      <p className={`text-xs flex items-center justify-center gap-1 ${parseFloat(weightDiff) < 0 ? "text-green-600" : "text-red-500"}`}>
                        {parseFloat(weightDiff) < 0 ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                        {weightDiff} kg desde inicio
                      </p>
                    )}
                  </div>
                  {t.body_fat_percentage && (
                    <div className="text-center p-3 bg-slate-50 rounded-xl">
                      <p className="text-xs text-slate-400">% Grasa</p>
                      <p className="text-xl font-bold text-slate-800">{t.body_fat_percentage}<span className="text-sm font-normal">%</span></p>
                    </div>
                  )}
                  {t.waist && (
                    <div className="text-center p-3 bg-slate-50 rounded-xl">
                      <p className="text-xs text-slate-400">Cintura</p>
                      <p className="text-xl font-bold text-slate-800">{t.waist} <span className="text-sm font-normal">cm</span></p>
                    </div>
                  )}
                  {weeklyDiff !== null && (
                    <div className="text-center p-3 bg-slate-50 rounded-xl">
                      <p className="text-xs text-slate-400">vs semana anterior</p>
                      <p className={`text-xl font-bold ${parseFloat(weeklyDiff) < 0 ? "text-green-600" : "text-red-500"}`}>{weeklyDiff} kg</p>
                    </div>
                  )}
                </div>
                {t.observations && <p className="mt-3 text-sm text-slate-600 bg-slate-50 rounded-xl p-3">{t.observations}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}