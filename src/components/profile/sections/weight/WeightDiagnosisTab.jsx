import React from "react";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, Info, TrendingDown } from "lucide-react";

const getIMCClass = (imc) => {
  if (imc < 18.5) return { label: "Bajo peso", color: "bg-blue-100 text-blue-700", risk: "Bajo", icon: Info };
  if (imc < 25) return { label: "Peso normal", color: "bg-green-100 text-green-700", risk: "Normal", icon: CheckCircle2 };
  if (imc < 30) return { label: "Sobrepeso", color: "bg-yellow-100 text-yellow-700", risk: "Moderado", icon: AlertTriangle };
  if (imc < 35) return { label: "Obesidad I", color: "bg-orange-100 text-orange-700", risk: "Alto", icon: AlertTriangle };
  if (imc < 40) return { label: "Obesidad II", color: "bg-red-100 text-red-700", risk: "Muy alto", icon: AlertTriangle };
  return { label: "Obesidad III", color: "bg-red-200 text-red-800", risk: "Extremo", icon: AlertTriangle };
};

const getICCRisk = (icc, sex) => {
  const isFemale = !sex || sex === "Femenino";
  if (isFemale) {
    if (icc < 0.80) return { label: "Sin riesgo", color: "bg-green-100 text-green-700" };
    if (icc < 0.86) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Riesgo alto", color: "bg-red-100 text-red-700" };
  } else {
    if (icc < 0.95) return { label: "Sin riesgo", color: "bg-green-100 text-green-700" };
    if (icc < 1.00) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Riesgo alto", color: "bg-red-100 text-red-700" };
  }
};

const DiagCard = ({ title, value, label, color, icon: Icon, description }) => (
  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
    <p className="text-xs text-slate-500 font-medium mb-1">{title}</p>
    <div className="flex items-end gap-3 mb-3">
      <span className="text-4xl font-bold text-slate-800">{value}</span>
      {label && (
        <Badge className={`${color} mb-1`}>{label}</Badge>
      )}
    </div>
    {description && <p className="text-xs text-slate-500">{description}</p>}
  </div>
);

export default function WeightDiagnosisTab({ assessment, patient }) {
  if (!assessment) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-sm">
        <Info className="w-12 h-12 text-slate-200 mx-auto mb-3" />
        <p className="text-slate-500 font-medium">Sin valoración inicial</p>
        <p className="text-sm text-slate-400 mt-1">Completa la valoración inicial para ver el diagnóstico automático.</p>
      </div>
    );
  }

  const imc = assessment.weight && assessment.height
    ? parseFloat((assessment.weight / Math.pow(assessment.height / 100, 2)).toFixed(1))
    : null;

  const icc = assessment.waist && assessment.hip
    ? parseFloat((assessment.waist / assessment.hip).toFixed(2))
    : null;

  const imcInfo = imc ? getIMCClass(imc) : null;
  const iccInfo = icc ? getICCRisk(icc, patient?.sex) : null;

  const idealWeightMin = assessment.height ? ((18.5 * Math.pow(assessment.height / 100, 2)).toFixed(1)) : null;
  const idealWeightMax = assessment.height ? ((24.9 * Math.pow(assessment.height / 100, 2)).toFixed(1)) : null;

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-teal-50 to-teal-100/30 rounded-2xl p-5 border border-teal-100">
        <h4 className="font-semibold text-teal-800 flex items-center gap-2 mb-1">
          <TrendingDown className="w-5 h-5" />
          Diagnóstico Automático
        </h4>
        <p className="text-sm text-teal-600">Calculado a partir de la valoración inicial registrada.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {imc && imcInfo && (
          <DiagCard
            title="Índice de Masa Corporal (IMC)"
            value={imc}
            label={imcInfo.label}
            color={imcInfo.color}
            description={`Riesgo: ${imcInfo.risk}. Rango saludable: 18.5 – 24.9`}
          />
        )}

        {icc && iccInfo && (
          <DiagCard
            title="Índice Cintura/Cadera (ICC)"
            value={icc}
            label={iccInfo.label}
            color={iccInfo.color}
            description={`Relación entre cintura y cadera. Indicador de riesgo cardiovascular.`}
          />
        )}

        {assessment.body_fat_percentage && (
          <DiagCard
            title="% Grasa Corporal"
            value={`${assessment.body_fat_percentage}%`}
            description="Porcentaje de masa grasa sobre el peso total."
          />
        )}

        {idealWeightMin && (
          <DiagCard
            title="Rango de Peso Saludable"
            value={`${idealWeightMin} – ${idealWeightMax} kg`}
            description={`Para una talla de ${assessment.height} cm. Basado en IMC 18.5–24.9.`}
          />
        )}
      </div>

      {/* Riesgo metabólico consolidado */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <h4 className="font-semibold text-slate-700 mb-4">Resumen de Riesgo Metabólico</h4>
        <div className="space-y-3">
          {[
            { label: "Actividad física", value: assessment.physical_activity, risk: { Sedentario: "alto", Leve: "moderado", Moderado: "normal", Intenso: "bajo" } },
            { label: "Calidad de dieta", value: assessment.diet_quality, risk: { Deficiente: "alto", Regular: "moderado", Buena: "normal", Excelente: "bajo" } },
            { label: "Nivel de estrés", value: assessment.stress_level, risk: { "Muy alto": "alto", Alto: "alto", Moderado: "moderado", Bajo: "normal" } },
            { label: "Hidratación", value: assessment.hydration, risk: { "Menos de 1L": "alto", "1-2L": "moderado", "2-3L": "normal", "Más de 3L": "bajo" } },
          ].filter(f => f.value).map(({ label, value, risk }) => {
            const colorMap = { alto: "bg-red-100 text-red-700", moderado: "bg-yellow-100 text-yellow-700", normal: "bg-blue-100 text-blue-700", bajo: "bg-green-100 text-green-700" };
            const riskKey = risk[value] || "normal";
            return (
              <div key={label} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                <span className="text-sm text-slate-600">{label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-700">{value}</span>
                  <Badge className={colorMap[riskKey] || "bg-slate-100 text-slate-600"}>
                    {riskKey}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}