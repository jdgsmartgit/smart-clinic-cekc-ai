import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Droplets, Apple, Dumbbell, Star, Shield, Heart } from "lucide-react";

const TIPO_ICON = { "Agua": Droplets, "Nutrición": Apple, "Ejercicio": Dumbbell, "General": Star, "Pre-Tratamiento": Shield, "Post-Tratamiento": Heart };
const TIPO_COLOR = { "Agua": "bg-sky-100 text-sky-600", "Nutrición": "bg-green-100 text-green-600", "Ejercicio": "bg-orange-100 text-orange-600", "General": "bg-amber-100 text-amber-600", "Pre-Tratamiento": "bg-purple-100 text-purple-600", "Post-Tratamiento": "bg-rose-100 text-rose-500" };

export default function PatientRecomendaciones() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [filtro, setFiltro] = useState("Todos");

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: recomendaciones = [] } = useQuery({
    queryKey: ["portal_recomendaciones", patient?.id],
    queryFn: () => base44.entities.RecomendacionPaciente.filter({ paciente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const tipos = ["Todos", ...new Set(recomendaciones.map(r => r.tipo))];
  const filtradas = filtro === "Todos"
    ? recomendaciones.filter(r => r.activa)
    : recomendaciones.filter(r => r.activa && r.tipo === filtro);

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Mis Recomendaciones 🌸</h2>

      {/* Filtros */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tipos.map(t => (
          <button key={t} onClick={() => setFiltro(t)}
            className={`shrink-0 text-xs px-3 py-1.5 rounded-full font-medium transition-all ${filtro === t ? "bg-rose-500 text-white" : "bg-white text-slate-500 border border-amber-100"}`}>
            {t}
          </button>
        ))}
      </div>

      {filtradas.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-amber-100">
          <Star className="w-8 h-8 text-amber-200 mx-auto mb-2" />
          <p className="text-sm text-slate-400">No hay recomendaciones activas</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtradas.map(rec => {
            const Icon = TIPO_ICON[rec.tipo] || Star;
            const colorClass = TIPO_COLOR[rec.tipo] || "bg-amber-100 text-amber-600";
            return (
              <div key={rec.id} className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${colorClass}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-semibold text-slate-700">{rec.titulo}</p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${colorClass}`}>{rec.tipo}</span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">{rec.contenido}</p>
                    {rec.asignado_por && (
                      <p className="text-[10px] text-slate-300 mt-1.5">Por: {rec.asignado_por}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}