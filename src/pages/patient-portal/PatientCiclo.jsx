import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Moon, Save, Loader2 } from "lucide-react";
import { addDays, differenceInDays, format, isWithinInterval } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";

const FASES = [
  { nombre: "Menstruación", emoji: "🔴", color: "bg-red-100 text-red-700", descripcion: "Período menstrual. Descansa y cuídate mucho." },
  { nombre: "Folicular", emoji: "🌱", color: "bg-green-100 text-green-700", descripcion: "Energía creciente. Buen momento para ejercicio moderado." },
  { nombre: "Ovulación", emoji: "✨", color: "bg-yellow-100 text-yellow-700", descripcion: "Pico de energía. Es el mejor momento para tratamientos estéticos." },
  { nombre: "Lútea", emoji: "🌙", color: "bg-purple-100 text-purple-700", descripcion: "Prepárate para descansar. Evita procedimientos invasivos." },
];

function calcularFase(fechaUltima, duracionCiclo) {
  if (!fechaUltima) return null;
  const inicio = new Date(fechaUltima + "T00:00:00");
  const hoy = new Date();
  const dias = differenceInDays(hoy, inicio) % duracionCiclo;
  if (dias < 5) return { ...FASES[0], dia: dias + 1 };
  if (dias < 14) return { ...FASES[1], dia: dias + 1 };
  if (dias < 17) return { ...FASES[2], dia: dias + 1 };
  return { ...FASES[3], dia: dias + 1 };
}

export default function PatientCiclo() {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [form, setForm] = useState({ fecha_ultima_menstruacion: "", duracion_ciclo_dias: 28, duracion_menstruacion_dias: 5 });

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: ciclos = [] } = useQuery({
    queryKey: ["portal_ciclo", patient?.id],
    queryFn: () => base44.entities.CicloMenstrual.filter({ paciente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const ciclo = ciclos[0];
  useEffect(() => {
    if (ciclo) setForm({
      fecha_ultima_menstruacion: ciclo.fecha_ultima_menstruacion || "",
      duracion_ciclo_dias: ciclo.duracion_ciclo_dias || 28,
      duracion_menstruacion_dias: ciclo.duracion_menstruacion_dias || 5,
    });
  }, [ciclo]);

  const saveMutation = useMutation({
    mutationFn: () => ciclo
      ? base44.entities.CicloMenstrual.update(ciclo.id, { ...form, paciente_id: patient.id })
      : base44.entities.CicloMenstrual.create({ ...form, paciente_id: patient.id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portal_ciclo"] });
      toast.success("Ciclo guardado correctamente 🌙");
    }
  });

  const faseActual = calcularFase(form.fecha_ultima_menstruacion, form.duracion_ciclo_dias || 28);
  const proximaMenstruacion = form.fecha_ultima_menstruacion
    ? addDays(new Date(form.fecha_ultima_menstruacion + "T00:00:00"), form.duracion_ciclo_dias || 28)
    : null;

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Ciclo Menstrual 🌙</h2>

      {/* Fase actual */}
      {faseActual && (
        <div className={`rounded-3xl p-5 border ${faseActual.color}`}>
          <p className="text-xs font-semibold uppercase mb-1 opacity-70">Fase actual · Día {faseActual.dia}</p>
          <p className="text-2xl font-bold mb-1">{faseActual.emoji} {faseActual.nombre}</p>
          <p className="text-sm opacity-80">{faseActual.descripcion}</p>
          {proximaMenstruacion && (
            <p className="text-xs mt-3 opacity-60">
              Próxima menstruación: {format(proximaMenstruacion, "d 'de' MMMM", { locale: es })}
            </p>
          )}
        </div>
      )}

      {/* Formulario */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100 space-y-4">
        <p className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <Moon className="w-4 h-4 text-indigo-400" /> Registrar mi ciclo
        </p>
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Fecha última menstruación</label>
          <input type="date" value={form.fecha_ultima_menstruacion}
            onChange={e => setForm(f => ({ ...f, fecha_ultima_menstruacion: e.target.value }))}
            className="border border-amber-200 rounded-xl px-3 py-2 text-sm w-full focus:outline-none focus:ring-1 focus:ring-amber-300" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Duración del ciclo (días)</label>
            <input type="number" min={21} max={45} value={form.duracion_ciclo_dias}
              onChange={e => setForm(f => ({ ...f, duracion_ciclo_dias: Number(e.target.value) }))}
              className="border border-amber-200 rounded-xl px-3 py-2 text-sm w-full focus:outline-none focus:ring-1 focus:ring-amber-300" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Duración período (días)</label>
            <input type="number" min={2} max={10} value={form.duracion_menstruacion_dias}
              onChange={e => setForm(f => ({ ...f, duracion_menstruacion_dias: Number(e.target.value) }))}
              className="border border-amber-200 rounded-xl px-3 py-2 text-sm w-full focus:outline-none focus:ring-1 focus:ring-amber-300" />
          </div>
        </div>
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || !form.fecha_ultima_menstruacion}
          className="w-full bg-rose-500 hover:bg-rose-600 text-white rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar
        </button>
      </div>

      {/* Fases del ciclo */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
        <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Fases del ciclo</p>
        <div className="space-y-2">
          {FASES.map(f => (
            <div key={f.nombre} className={`flex items-center gap-3 p-2.5 rounded-xl ${faseActual?.nombre === f.nombre ? f.color : "bg-slate-50"}`}>
              <span className="text-lg">{f.emoji}</span>
              <div>
                <p className="text-xs font-semibold text-slate-700">{f.nombre}</p>
                <p className="text-xs text-slate-400">{f.descripcion}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}