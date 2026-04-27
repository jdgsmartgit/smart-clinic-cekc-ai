import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Star, Gift, Award, TrendingUp } from "lucide-react";

const BENEFICIOS = [
  { puntos: 100, label: "Descuento 5%", icon: "🎁", descripcion: "En tu próximo tratamiento" },
  { puntos: 250, label: "Sesión gratis", icon: "✨", descripcion: "Una sesión complementaria" },
  { puntos: 500, label: "Kit de productos", icon: "💝", descripcion: "Kit de cuidado en casa" },
];

export default function PatientFidelizacion() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: facturas = [] } = useQuery({
    queryKey: ["portal_facturas", patient?.id],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  // Cálculo básico de puntos: 1 punto por cada $1,000 COP pagados
  const totalPagado = facturas.reduce((s, f) => s + ((f.total || 0) - (f.saldo || 0)), 0);
  const puntos = Math.floor(totalPagado / 1000);
  const proximoBeneficio = BENEFICIOS.find(b => b.puntos > puntos);

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Mi Fidelización ⭐</h2>

      {/* Puntos */}
      <div className="bg-gradient-to-br from-amber-400 to-rose-400 rounded-3xl p-6 text-white text-center shadow-lg">
        <p className="text-xs font-medium opacity-80 uppercase mb-2">Tus puntos acumulados</p>
        <p className="text-5xl font-black mb-1">{puntos}</p>
        <p className="text-sm opacity-80">puntos ✨</p>
        {proximoBeneficio && (
          <div className="mt-4 bg-white/20 rounded-2xl p-3">
            <p className="text-xs">Faltan {proximoBeneficio.puntos - puntos} puntos para</p>
            <p className="text-sm font-bold">{proximoBeneficio.emoji} {proximoBeneficio.label}</p>
          </div>
        )}
      </div>

      {/* Progreso */}
      {proximoBeneficio && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-600">Progreso hacia próximo beneficio</span>
            <span className="text-xs text-amber-600 font-bold">{Math.round((puntos / proximoBeneficio.puntos) * 100)}%</span>
          </div>
          <div className="bg-amber-100 rounded-full h-3">
            <div
              className="bg-gradient-to-r from-amber-400 to-rose-400 h-3 rounded-full transition-all"
              style={{ width: `${Math.min(100, (puntos / proximoBeneficio.puntos) * 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-[10px] text-slate-400">{puntos} pts</span>
            <span className="text-[10px] text-slate-400">{proximoBeneficio.puntos} pts</span>
          </div>
        </div>
      )}

      {/* Beneficios */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-slate-500 uppercase">Beneficios disponibles</p>
        {BENEFICIOS.map(b => {
          const desbloqueado = puntos >= b.puntos;
          return (
            <div key={b.puntos} className={`bg-white rounded-2xl p-4 shadow-sm border flex items-center gap-3 ${desbloqueado ? "border-amber-300" : "border-amber-100 opacity-60"}`}>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl ${desbloqueado ? "bg-amber-100" : "bg-slate-100"}`}>
                {b.icon}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-700">{b.label}</p>
                <p className="text-xs text-slate-400">{b.descripcion}</p>
                <p className="text-xs text-amber-600 font-medium mt-0.5">{b.puntos} puntos</p>
              </div>
              {desbloqueado && (
                <span className="text-xs bg-green-100 text-green-700 rounded-full px-2 py-0.5 font-medium">¡Disponible!</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100">
        <p className="text-xs text-amber-700 font-medium">💡 ¿Cómo acumulas puntos?</p>
        <p className="text-xs text-amber-600 mt-1">Ganas 1 punto por cada $1,000 COP en tratamientos y servicios pagados. ¡Sigue cuidándote!</p>
      </div>
    </div>
  );
}