import React, { useState, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Save, Loader2, Scale, Target, Info, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { formatBogota } from "../../../../utils/timezone";

const EMPTY_FORM = {
  weight: "", height: "", waist: "", hip: "",
  body_fat_percentage: "", muscle_mass_percentage: "",
  visceral_fat: "", metabolic_age: "",
  physical_activity: "", diet_quality: "", sleep_hours: "",
  stress_level: "", hydration: "", medical_conditions: "",
  target_weight: "", professional_name: "",
  assessment_date: formatBogota(new Date(), "yyyy-MM-dd"),
};

const IMC_CATEGORIES = [
  { max: 18.5, label: "Bajo peso", color: "bg-blue-100 text-blue-700" },
  { max: 25, label: "Normal", color: "bg-green-100 text-green-700" },
  { max: 30, label: "Sobrepeso", color: "bg-yellow-100 text-yellow-700" },
  { max: 35, label: "Obesidad grado I", color: "bg-orange-100 text-orange-700" },
  { max: 40, label: "Obesidad grado II", color: "bg-red-100 text-red-700" },
  { max: Infinity, label: "Obesidad grado III", color: "bg-red-200 text-red-800" },
];

const getIMCCategory = (imc) => IMC_CATEGORIES.find(c => parseFloat(imc) < c.max) || null;

const getICCCategory = (icc, sex) => {
  const val = parseFloat(icc);
  if (sex === "Femenino") {
    if (val < 0.80) return { label: "Bajo riesgo", color: "bg-green-100 text-green-700" };
    if (val <= 0.85) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Alto riesgo", color: "bg-red-100 text-red-700" };
  } else {
    if (val < 0.95) return { label: "Bajo riesgo", color: "bg-green-100 text-green-700" };
    if (val <= 1.0) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Alto riesgo", color: "bg-red-100 text-red-700" };
  }
};

export default function WeightAssessmentTab({ patientId, assessment, onUpdate, professionalName, initialAssessment, lifestyle, latestMeasurement, patient }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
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

  const imcCat = imc ? getIMCCategory(imc) : null;
  const iccCat = icc ? getICCCategory(icc, patient?.sex || "Femenino") : null;

  const mutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId, ...(assessment ? {} : tenantScope) };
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

  // Datos adicionales desde medición corporal
  const m = latestMeasurement;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Banner de medición cargada */}
      {!assessment && m && (
        <div className="flex items-start gap-3 bg-teal-50 border border-teal-200 rounded-xl p-4 text-sm text-teal-800">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-teal-600" />
          <div>
            <p className="font-medium">Datos precargados desde Mediciones Corporales</p>
            <p className="text-teal-700 text-xs mt-0.5">Fecha de medición: {m.measurement_date}</p>
          </div>
        </div>
      )}
      {!assessment && !m && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
          <p>No existen mediciones corporales registradas para este paciente. Complete primero la sección de Mediciones Corporales o ingrese los datos manualmente.</p>
        </div>
      )}

      {/* Medidas principales */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-4 flex items-center gap-2">
          <Scale className="w-4 h-4 text-teal-600" /> Medidas Antropométricas
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {/* Peso */}
          <div>
            <Label className="text-xs text-slate-600">Peso (kg) *</Label>
            <Input type="number" step="0.1" value={form.weight} onChange={e => set("weight", e.target.value)} placeholder="70.5" className="mt-1 rounded-xl" />
          </div>
          {/* Talla - solo enteros en cm, sin punto */}
          <div>
            <Label className="text-xs text-slate-600">Talla (cm) *</Label>
            <Input
              type="number" step="1" min="50" max="250"
              value={form.height}
              onKeyDown={e => { if (e.key === "." || e.key === ",") e.preventDefault(); }}
              onChange={e => set("height", e.target.value.replace(/[.,]/g, ""))}
              placeholder="165"
              className="mt-1 rounded-xl"
            />
            {form.height && parseFloat(form.height) < 50 && (
              <p className="text-xs text-red-500 mt-1">Ingrese la talla en cm (ej: 165)</p>
            )}
          </div>
          {[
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

        {/* Datos adicionales de medición corporal */}
        {m && (
          <div className="mt-4 grid grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="col-span-3 text-xs font-semibold text-slate-500 uppercase mb-1">Perímetros (desde mediciones corporales)</p>
            {m.abdomen_high && <div className="text-center"><p className="text-xs text-slate-500">Abd. Alto</p><p className="font-bold text-slate-700">{m.abdomen_high} cm</p></div>}
            {m.abdomen_mid && <div className="text-center"><p className="text-xs text-slate-500">Abd. Medio</p><p className="font-bold text-slate-700">{m.abdomen_mid} cm</p></div>}
            {m.abdomen_low && <div className="text-center"><p className="text-xs text-slate-500">Abd. Bajo</p><p className="font-bold text-slate-700">{m.abdomen_low} cm</p></div>}
            {m.water_percentage && <div className="text-center"><p className="text-xs text-slate-500">% Agua</p><p className="font-bold text-slate-700">{m.water_percentage}%</p></div>}
          </div>
        )}

        {/* Cálculos automáticos */}
        {(imc || icc) && (
          <div className="mt-4 flex flex-wrap gap-3">
            {imc && (
              <div className="bg-teal-50 rounded-xl px-4 py-2 text-center">
                <p className="text-xs text-teal-600 font-medium">IMC calculado</p>
                <p className="text-xl font-bold text-teal-700">{imc}</p>
                {imcCat && <span className={`text-xs px-2 py-0.5 rounded-full ${imcCat.color}`}>{imcCat.label}</span>}
              </div>
            )}
            {icc && (
              <div className="bg-rose-50 rounded-xl px-4 py-2 text-center">
                <p className="text-xs text-rose-600 font-medium">ICC calculado</p>
                <p className="text-xl font-bold text-rose-700">{icc}</p>
                {iccCat && <span className={`text-xs px-2 py-0.5 rounded-full ${iccCat.color}`}>{iccCat.label}</span>}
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