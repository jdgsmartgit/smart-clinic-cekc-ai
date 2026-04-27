import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, Scale, Droplets, Zap } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function PatientEvolucion() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [tab, setTab] = useState("mediciones");

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });

  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: mediciones = [] } = useQuery({
    queryKey: ["portal_mediciones", patient?.id],
    queryFn: () => base44.entities.BodyMeasurement.filter({ patient_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const { data: fotos = [] } = useQuery({
    queryKey: ["portal_fotos", patient?.id],
    queryFn: () => base44.entities.PhotoRecord.filter({ patient_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const medOrdenadas = mediciones.sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date));
  const ultima = medOrdenadas[medOrdenadas.length - 1];
  const primera = medOrdenadas[0];

  const calcIMC = (m) => m?.weight && m?.height ? (m.weight / Math.pow(m.height / 100, 2)).toFixed(1) : null;
  const imcActual = calcIMC(ultima);

  const chartData = medOrdenadas.map(m => ({
    fecha: format(new Date(m.measurement_date), "d MMM", { locale: es }),
    peso: m.weight,
    grasa: m.body_fat_percentage,
    musculo: m.muscle_mass_percentage,
  }));

  const fotosAntes = fotos.filter(f => f.photo_type === "Antes").sort((a, b) => new Date(a.photo_date) - new Date(b.photo_date));
  const fotosDespues = fotos.filter(f => f.photo_type === "Después").sort((a, b) => new Date(a.photo_date) - new Date(b.photo_date));

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Mi Evolución 📈</h2>

      {/* Tabs */}
      <div className="flex gap-2 bg-amber-100/60 rounded-2xl p-1">
        {[["mediciones", "Mediciones"], ["fotos", "Fotos antes/después"]].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${tab === key ? "bg-white text-amber-800 shadow-sm" : "text-amber-600"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "mediciones" && (
        <>
          {/* Indicadores clave */}
          {ultima && (
            <div className="grid grid-cols-2 gap-3">
              <IndicadorCard icon={<Scale className="w-5 h-5 text-amber-500" />} label="Peso actual" value={ultima.weight ? `${ultima.weight} kg` : "—"} sub={primera?.weight ? `Inicio: ${primera.weight} kg` : ""} color="bg-amber-50" />
              <IndicadorCard icon={<TrendingUp className="w-5 h-5 text-teal-500" />} label="IMC" value={imcActual || "—"} sub={imcActual < 18.5 ? "Bajo peso" : imcActual < 25 ? "Normal" : imcActual < 30 ? "Sobrepeso" : "Obesidad"} color="bg-teal-50" />
              <IndicadorCard icon={<Zap className="w-5 h-5 text-orange-400" />} label="% Grasa" value={ultima.body_fat_percentage ? `${ultima.body_fat_percentage}%` : "—"} color="bg-orange-50" />
              <IndicadorCard icon={<Droplets className="w-5 h-5 text-sky-400" />} label="% Agua" value={ultima.water_percentage ? `${ultima.water_percentage}%` : "—"} color="bg-sky-50" />
            </div>
          )}

          {/* Gráfica de peso */}
          {chartData.length > 1 && (
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
              <p className="text-sm font-semibold text-slate-700 mb-3">Evolución del peso</p>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#fef3c7" />
                  <XAxis dataKey="fecha" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} domain={["auto", "auto"]} />
                  <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #fde68a", fontSize: 12 }} />
                  <Line type="monotone" dataKey="peso" stroke="#f59e0b" strokeWidth={2} dot={{ fill: "#f59e0b", r: 4 }} name="Peso (kg)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Tabla mediciones */}
          {ultima && (
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
              <p className="text-sm font-semibold text-slate-700 mb-3">Última medición · {format(new Date(ultima.measurement_date), "d 'de' MMMM yyyy", { locale: es })}</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  ["Abdomen alto", ultima.abdomen_high, "cm"],
                  ["Abdomen medio", ultima.abdomen_mid, "cm"],
                  ["Abdomen bajo", ultima.abdomen_low, "cm"],
                  ["Cadera", ultima.hip, "cm"],
                  ["Muslo der.", ultima.thigh_right, "cm"],
                  ["Muslo izq.", ultima.thigh_left, "cm"],
                  ["Brazo der.", ultima.arm_right, "cm"],
                  ["Brazo izq.", ultima.arm_left, "cm"],
                ].filter(([_, v]) => v).map(([label, value, unit]) => (
                  <div key={label} className="bg-amber-50/60 rounded-xl p-2.5">
                    <p className="text-slate-400">{label}</p>
                    <p className="font-semibold text-slate-700">{value} {unit}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mediciones.length === 0 && (
            <div className="bg-white rounded-2xl p-8 text-center border border-amber-100">
              <Scale className="w-8 h-8 text-amber-200 mx-auto mb-2" />
              <p className="text-sm text-slate-400">Aún no tienes mediciones registradas</p>
            </div>
          )}
        </>
      )}

      {tab === "fotos" && (
        <div className="space-y-4">
          {fotosAntes.length === 0 && fotosDespues.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-amber-100">
              <p className="text-sm text-slate-400">Aún no hay fotos registradas</p>
            </div>
          ) : (
            <>
              {fotosAntes.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Antes</p>
                  <div className="grid grid-cols-2 gap-2">
                    {fotosAntes.map(f => (
                      <div key={f.id} className="rounded-2xl overflow-hidden bg-slate-100 aspect-square">
                        <img src={f.photo_url} alt="" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {fotosDespues.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Después</p>
                  <div className="grid grid-cols-2 gap-2">
                    {fotosDespues.map(f => (
                      <div key={f.id} className="rounded-2xl overflow-hidden bg-slate-100 aspect-square">
                        <img src={f.photo_url} alt="" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function IndicadorCard({ icon, label, value, sub, color }) {
  return (
    <div className={`rounded-2xl p-3 shadow-sm border border-amber-100 ${color || "bg-white"}`}>
      <div className="flex items-center gap-2 mb-1">{icon}<span className="text-xs text-slate-500">{label}</span></div>
      <p className="text-xl font-bold text-slate-800">{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
    </div>
  );
}