import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Save, Loader2, Scale, Target } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const EMPTY_FORM = {
  weight: "", height: "", waist: "", hip: "",
  body_fat_percentage: "", muscle_mass_percentage: "",
  visceral_fat: "", metabolic_age: "",
  physical_activity: "", diet_quality: "", sleep_hours: "",
  stress_level: "", hydration: "", medical_conditions: "",
  target_weight: "", professional_name: "",
  assessment_date: format(new Date(), "yyyy-MM-dd"),
};

export default function WeightAssessmentTab({ patientId, assessment, onUpdate, professionalName, initialAssessment, lifestyle, latestMeasurement }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    if (assessment) {
      setForm({ ...EMPTY_FORM, ...assessment });
    } else {
      const preload = { ...EMPTY_FORM, professional_name: professionalName || "" };
      // Autocarga desde última medición corporal
      if (latestMeasurement) {
        if (latestMeasurement.weight) preload.weight = String(latestMeasurement.weight);
        if (latestMeasurement.height) preload.height = String(latestMeasurement.height);
        if (latestMeasurement.abdomen_mid) preload.waist = String(latestMeasurement.abdomen_mid);
        if (latestMeasurement.hip) preload.hip = String(latestMeasurement.hip);
        if (latestMeasurement.body_fat_percentage) preload.body_fat_percentage = String(latestMeasurement.body_fat_percentage);
        if (latestMeasurement.muscle_mass_percentage) preload.muscle_mass_percentage = String(latestMeasurement.muscle_mass_percentage);
      }
      if (lifestyle) {
        const actMap = { "Sedentario": "Sedentario", "Leve (1-2 días/semana)": "Leve", "Moderado (3-4 días/semana)": "Moderado", "Intenso (5+ días/semana)": "Intenso" };
        const dietMap = { "Excelente": "Excelente", "Buena": "Buena", "Regular": "Regular", "Deficiente": "Deficiente" };
        if (lifestyle.physical_activity) preload.physical_activity = actMap[lifestyle.physical_activity] || "";
        if (lifestyle.diet_quality) preload.diet_quality = dietMap[lifestyle.diet_quality] || "";
        if (lifestyle.sleep_hours) preload.sleep_hours = lifestyle.sleep_hours;
        if (lifestyle.stress_level) preload.stress_level = lifestyle.stress_level;
        if (lifestyle.daily_water_intake) preload.hydration = lifestyle.daily_water_intake;
      }
      setForm(preload);
    }
  }, [assessment, professionalName, initialAssessment, lifestyle, latestMeasurement]);

  const imc = form.weight && form.height
    ? (parseFloat(form.weight) / Math.pow(parseFloat(form.height) / 100, 2)).toFixed(1)
    : null;

  const icc = form.waist && form.hip
    ? (parseFloat(form.waist) / parseFloat(form.hip)).toFixed(2)
    : null;

  const mutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId };
      return assessment
        ? base44.entities.WeightControlAssessment.update(assessment.id, payload)
        : base44.entities.WeightControlAssessment.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weightAssessment", patientId] });
      toast.success("Valoración guardada");
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar"),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.weight || !form.height) { toast.error("Peso y talla son obligatorios"); return; }
    const payload = { ...form };
    ["weight","height","waist","hip","body_fat_percentage","muscle_mass_percentage","visceral_fat","metabolic_age","target_weight"].forEach(k => {
      if (payload[k]) payload[k] = parseFloat(payload[k]);
    });
    mutation.mutate(payload);
  };

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Medidas principales */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">
          <Scale className="w-4 h-4 text-teal-600" /> Medidas Antropométricas
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: "Peso (kg) *", key: "weight", placeholder: "70.5" },
            { label: "Talla (cm) *", key: "height", placeholder: "165" },
            { label: "Circunferencia cintura (cm)", key: "waist", placeholder: "88" },
            { label: "Circunferencia cadera (cm)", key: "hip", placeholder: "100" },
            { label: "% Grasa corporal", key: "body_fat_percentage", placeholder: "28" },
            { label: "% Masa muscular", key: "muscle_mass_percentage", placeholder: "35" },
            { label: "Grasa visceral (nivel)", key: "visceral_fat", placeholder: "8" },
            { label: "Edad metabólica", key: "metabolic_age", placeholder: "42" },
            { label: "Peso meta (kg)", key: "target_weight", placeholder: "65" },
          ].map(({ label, key, placeholder }) => (
            <div key={key}>
              <Label className="text-xs text-slate-600">{label}</Label>
              <Input
                type="number" step="0.1"
                value={form[key]}
                onChange={e => set(key, e.target.value)}
                placeholder={placeholder}
                className="mt-1 rounded-xl"
              />
            </div>
          ))}
        </div>

        {/* Cálculos automáticos */}
        {(imc || icc) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {imc && (
              <div className="bg-teal-50 rounded-xl px-4 py-2 text-center">
                <p className="text-xs text-teal-600 font-medium">IMC calculado</p>
                <p className="text-xl font-bold text-teal-700">{imc}</p>
              </div>
            )}
            {icc && (
              <div className="bg-rose-50 rounded-xl px-4 py-2 text-center">
                <p className="text-xs text-rose-600 font-medium">ICC calculado</p>
                <p className="text-xl font-bold text-rose-700">{icc}</p>
              </div>
            )}
            {form.weight && form.target_weight && (
              <div className="bg-purple-50 rounded-xl px-4 py-2 text-center">
                <p className="text-xs text-purple-600 font-medium">Kg a perder</p>
                <p className="text-xl font-bold text-purple-700">
                  {(parseFloat(form.weight) - parseFloat(form.target_weight)).toFixed(1)}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hábitos */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-4">Hábitos y Estilo de Vida</h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: "Actividad física", key: "physical_activity", opts: ["Sedentario","Leve","Moderado","Intenso"] },
            { label: "Calidad de dieta", key: "diet_quality", opts: ["Deficiente","Regular","Buena","Excelente"] },
            { label: "Horas de sueño", key: "sleep_hours", opts: ["Menos de 5h","5-6h","6-7h","7-8h","Más de 8h"] },
            { label: "Nivel de estrés", key: "stress_level", opts: ["Bajo","Moderado","Alto","Muy alto"] },
            { label: "Hidratación diaria", key: "hydration", opts: ["Menos de 1L","1-2L","2-3L","Más de 3L"] },
          ].map(({ label, key, opts }) => (
            <div key={key}>
              <Label className="text-xs text-slate-600">{label}</Label>
              <Select value={form[key]} onValueChange={v => set(key, v)}>
                <SelectTrigger className="mt-1 rounded-xl">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </div>

      {/* Condiciones médicas + fecha */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-slate-600">Condiciones médicas relevantes</Label>
            <Textarea
              value={form.medical_conditions}
              onChange={e => set("medical_conditions", e.target.value)}
              placeholder="Diabetes, hipotiroidismo, HTA..."
              className="mt-1 rounded-xl" rows={3}
            />
          </div>
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-slate-600">Fecha de valoración</Label>
              <Input type="date" value={form.assessment_date} onChange={e => set("assessment_date", e.target.value)} className="mt-1 rounded-xl" />
            </div>
            <div>
              <Label className="text-xs text-slate-600">Profesional</Label>
              <Input value={form.professional_name} onChange={e => set("professional_name", e.target.value)} className="mt-1 rounded-xl" />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={mutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
          {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          Guardar Valoración
        </Button>
      </div>
    </form>
  );
}