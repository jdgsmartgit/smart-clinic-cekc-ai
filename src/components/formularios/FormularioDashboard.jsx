import React from "react";
import { FileText, Users, ClipboardList, CheckCircle, TrendingUp, AlertCircle } from "lucide-react";

const TIPO_COLORS = {
  "Consentimiento informado": "bg-blue-100 text-blue-700",
  "Encuesta de satisfacción": "bg-yellow-100 text-yellow-700",
  "Formulario clínico": "bg-green-100 text-green-700",
  "Prueba cutánea": "bg-pink-100 text-pink-700",
  "Prueba de alergias": "bg-orange-100 text-orange-700",
  "Evaluación técnica": "bg-purple-100 text-purple-700",
  "Examen teórico": "bg-indigo-100 text-indigo-700",
  "Evaluación práctica": "bg-teal-100 text-teal-700",
  "Checklist clínico": "bg-cyan-100 text-cyan-700",
  "Formulario administrativo": "bg-slate-100 text-slate-700",
  "Formulario personalizado": "bg-rose-100 text-rose-700",
};

export { TIPO_COLORS };

export default function FormularioDashboard({ formularios = [], respuestas = [] }) {
  const activos = formularios.filter(f => f.estado === "Activo").length;
  const borradores = formularios.filter(f => f.estado === "Borrador").length;
  const firmados = respuestas.filter(r => r.firmado).length;
  const completados = respuestas.filter(r => r.estado === "Completado" || r.estado === "Firmado").length;

  const tiposCount = {};
  formularios.forEach(f => {
    tiposCount[f.tipo_formulario] = (tiposCount[f.tipo_formulario] || 0) + 1;
  });

  const topTipos = Object.entries(tiposCount).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center">
              <FileText className="w-4 h-4 text-teal-600" />
            </div>
            <span className="text-xs text-slate-500 uppercase font-medium">Total</span>
          </div>
          <p className="text-3xl font-bold text-slate-800">{formularios.length}</p>
          <p className="text-xs text-slate-400 mt-1">Formularios</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
              <CheckCircle className="w-4 h-4 text-green-600" />
            </div>
            <span className="text-xs text-slate-500 uppercase font-medium">Activos</span>
          </div>
          <p className="text-3xl font-bold text-slate-800">{activos}</p>
          <p className="text-xs text-slate-400 mt-1">Publicados</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center">
              <ClipboardList className="w-4 h-4 text-purple-600" />
            </div>
            <span className="text-xs text-slate-500 uppercase font-medium">Respuestas</span>
          </div>
          <p className="text-3xl font-bold text-slate-800">{completados}</p>
          <p className="text-xs text-slate-400 mt-1">Diligenciados</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-blue-600" />
            </div>
            <span className="text-xs text-slate-500 uppercase font-medium">Firmados</span>
          </div>
          <p className="text-3xl font-bold text-slate-800">{firmados}</p>
          <p className="text-xs text-slate-400 mt-1">Con firma digital</p>
        </div>
      </div>

      {/* Distribución por tipo */}
      {topTipos.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Distribución por tipo</h3>
          <div className="space-y-3">
            {topTipos.map(([tipo, count]) => (
              <div key={tipo} className="flex items-center gap-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TIPO_COLORS[tipo] || "bg-slate-100 text-slate-600"}`}>{tipo}</span>
                <div className="flex-1 bg-slate-100 rounded-full h-2">
                  <div
                    className="bg-teal-500 h-2 rounded-full"
                    style={{ width: `${(count / formularios.length) * 100}%` }}
                  />
                </div>
                <span className="text-xs font-bold text-slate-700 w-6 text-right">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {borradores > 0 && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <p className="text-sm text-amber-700">
            Tienes <strong>{borradores}</strong> formulario{borradores > 1 ? "s" : ""} en borrador. Actívalos para que estén disponibles.
          </p>
        </div>
      )}
    </div>
  );
}