import React from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TrendingDown, Target, Clock, Scale, Award, BarChart3 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { format, differenceInWeeks } from "date-fns";
import { es } from "date-fns/locale";

export default function WeightResultsTab({ assessment, plan, trackings = [] }) {
  if (!assessment) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-100 shadow-sm">
        <BarChart3 className="w-12 h-12 text-slate-200 mx-auto mb-3" />
        <p className="text-slate-500 font-medium">Sin datos suficientes</p>
        <p className="text-sm text-slate-400 mt-1">Completa la valoración inicial y registra seguimientos para ver los resultados.</p>
      </div>
    );
  }

  const sorted = [...trackings].sort((a, b) => new Date(a.tracking_date) - new Date(b.tracking_date));
  const latest = sorted[sorted.length - 1];

  const initialWeight = assessment.weight;
  const currentWeight = latest?.weight || initialWeight;
  const targetWeight = assessment.target_weight;
  const kgLost = (initialWeight - currentWeight).toFixed(1);
  const kgToGo = targetWeight ? (currentWeight - targetWeight).toFixed(1) : null;
  const progressPercent = targetWeight && initialWeight !== targetWeight
    ? Math.max(0, Math.min(100, Math.round(((initialWeight - currentWeight) / (initialWeight - targetWeight)) * 100)))
    : 0;

  const startDate = plan?.start_date || assessment.assessment_date || assessment.created_date;
  const weeksElapsed = startDate ? differenceInWeeks(new Date(), new Date(startDate)) : 0;

  const chartData = [
    { label: "Inicio", weight: initialWeight, fat: assessment.body_fat_percentage },
    ...sorted.map(t => ({
      label: `Sem ${t.week_number || ""}`,
      weight: t.weight,
      fat: t.body_fat_percentage,
      muscle: t.muscle_mass_percentage,
    }))
  ];

  const initialFat = assessment.body_fat_percentage;
  const currentFat = latest?.body_fat_percentage;
  const fatLost = initialFat && currentFat ? (initialFat - currentFat).toFixed(1) : null;

  return (
    <div className="space-y-5">
      {/* Resumen ejecutivo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-teal-50 to-teal-100/50 rounded-2xl p-4 text-center border border-teal-100">
          <Scale className="w-5 h-5 text-teal-600 mx-auto mb-2" />
          <p className="text-xs text-teal-600 font-medium">Peso inicial</p>
          <p className="text-2xl font-bold text-teal-800">{initialWeight} <span className="text-sm font-normal">kg</span></p>
        </div>
        <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-2xl p-4 text-center border border-blue-100">
          <Scale className="w-5 h-5 text-blue-600 mx-auto mb-2" />
          <p className="text-xs text-blue-600 font-medium">Peso actual</p>
          <p className="text-2xl font-bold text-blue-800">{currentWeight} <span className="text-sm font-normal">kg</span></p>
        </div>
        <div className={`rounded-2xl p-4 text-center border ${parseFloat(kgLost) > 0 ? "bg-gradient-to-br from-green-50 to-green-100/50 border-green-100" : "bg-gradient-to-br from-rose-50 to-rose-100/50 border-rose-100"}`}>
          <TrendingDown className={`w-5 h-5 mx-auto mb-2 ${parseFloat(kgLost) > 0 ? "text-green-600" : "text-rose-600"}`} />
          <p className={`text-xs font-medium ${parseFloat(kgLost) > 0 ? "text-green-600" : "text-rose-600"}`}>Kg perdidos</p>
          <p className={`text-2xl font-bold ${parseFloat(kgLost) > 0 ? "text-green-800" : "text-rose-800"}`}>{kgLost} <span className="text-sm font-normal">kg</span></p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 rounded-2xl p-4 text-center border border-purple-100">
          <Clock className="w-5 h-5 text-purple-600 mx-auto mb-2" />
          <p className="text-xs text-purple-600 font-medium">Semanas</p>
          <p className="text-2xl font-bold text-purple-800">{weeksElapsed}</p>
        </div>
      </div>

      {/* Progreso hacia la meta */}
      {targetWeight && (
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-slate-700 flex items-center gap-2">
              <Target className="w-4 h-4 text-teal-600" /> Progreso hacia la meta
            </h4>
            <span className="text-sm font-medium text-teal-600">{progressPercent}%</span>
          </div>
          <Progress value={progressPercent} className="h-3 mb-3" />
          <div className="flex justify-between text-xs text-slate-500">
            <span>Inicio: {initialWeight} kg</span>
            {kgToGo !== null && parseFloat(kgToGo) > 0 && <span>Faltan: {kgToGo} kg</span>}
            <span>Meta: {targetWeight} kg</span>
          </div>
          {progressPercent >= 100 && (
            <div className="mt-3 flex items-center gap-2 bg-green-50 rounded-xl p-3">
              <Award className="w-5 h-5 text-green-600" />
              <span className="text-sm font-medium text-green-700">¡Meta alcanzada! Excelente progreso.</span>
            </div>
          )}
        </div>
      )}

      {/* Indicadores adicionales */}
      {(fatLost !== null || latest?.muscle_mass_percentage) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fatLost !== null && (
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
              <p className="text-xs text-slate-500 mb-1">% Grasa perdida</p>
              <p className={`text-2xl font-bold ${parseFloat(fatLost) > 0 ? "text-green-700" : "text-rose-700"}`}>
                {fatLost}%
              </p>
              <p className="text-xs text-slate-400 mt-1">{initialFat}% inicial → {currentFat}% actual</p>
            </div>
          )}
          {latest?.muscle_mass_percentage && assessment.muscle_mass_percentage && (
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
              <p className="text-xs text-slate-500 mb-1">Cambio en % músculo</p>
              <p className={`text-2xl font-bold ${(latest.muscle_mass_percentage - assessment.muscle_mass_percentage) > 0 ? "text-blue-700" : "text-slate-700"}`}>
                {(latest.muscle_mass_percentage - assessment.muscle_mass_percentage).toFixed(1)}%
              </p>
              <p className="text-xs text-slate-400 mt-1">{assessment.muscle_mass_percentage}% inicial → {latest.muscle_mass_percentage}% actual</p>
            </div>
          )}
        </div>
      )}

      {/* Gráfica de evolución */}
      {chartData.length > 1 && (
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <h4 className="font-semibold text-slate-700 mb-4">Evolución del Peso</h4>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
              <Line type="monotone" dataKey="weight" stroke="#14b8a6" strokeWidth={2} dot={{ r: 4 }} name="Peso (kg)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {chartData.length > 1 && chartData.some(d => d.fat) && (
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <h4 className="font-semibold text-slate-700 mb-4">Evolución de Composición Corporal</h4>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="fat" stroke="#f43f5e" strokeWidth={2} dot={{ r: 4 }} name="% Grasa" />
              <Line type="monotone" dataKey="muscle" stroke="#6366f1" strokeWidth={2} dot={{ r: 4 }} name="% Músculo" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}