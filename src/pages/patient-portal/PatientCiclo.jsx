import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Moon, Save, Loader2, ClipboardList, ChevronDown, ChevronUp } from "lucide-react";
import CicloSugerencias from "@/components/patient-portal/CicloSugerencias";
import RecordatorioCiclo from "@/components/patient-portal/RecordatorioCiclo";
import RegistroDiarioForm from "@/components/patient-portal/RegistroDiarioForm";
import { addDays, differenceInDays, format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { PieChart, Pie, Cell, ResponsiveContainer, Customized } from "recharts";

const FASES = [
  { nombre: "Menstruación", emoji: "🔴", color: "bg-red-100 text-red-700", descripcion: "Período menstrual. Descansa y cuídate mucho.", hex: "#fca5a5", textColor: "#b91c1c" },
  { nombre: "Folicular",    emoji: "🌱", color: "bg-green-100 text-green-700", descripcion: "Energía creciente. Buen momento para ejercicio moderado.", hex: "#86efac", textColor: "#15803d" },
  { nombre: "Ovulación",    emoji: "✨", color: "bg-yellow-100 text-yellow-700", descripcion: "Pico de energía. Es el mejor momento para tratamientos estéticos.", hex: "#fde047", textColor: "#a16207" },
  { nombre: "Lútea",        emoji: "🌙", color: "bg-purple-100 text-purple-700", descripcion: "Prepárate para descansar. Evita procedimientos invasivos.", hex: "#d8b4fe", textColor: "#7e22ce" },
];

// Returns durations in days for each phase given cycle length and period length
function calcularDuraciones(duracionCiclo, duracionMenstruacion) {
  const mens = duracionMenstruacion || 5;
  const folic = 14 - mens;           // Folicular: del fin de mens hasta ovulación ~día14
  const ovul = 3;                    // Ovulación: ~3 días
  const lutea = duracionCiclo - mens - folic - ovul;
  return [mens, Math.max(folic, 1), ovul, Math.max(lutea, 1)];
}

// Builds phase date ranges from the last menstruation date
function calcularFechasFases(fechaUltima, duracionCiclo, duracionMenstruacion) {
  if (!fechaUltima) return [];
  const inicio = new Date(fechaUltima + "T00:00:00");
  const durs = calcularDuraciones(duracionCiclo, duracionMenstruacion);
  const result = [];
  let cursor = inicio;
  for (let i = 0; i < FASES.length; i++) {
    const start = cursor;
    const end = addDays(cursor, durs[i] - 1);
    result.push({ ...FASES[i], duracion: durs[i], inicio: start, fin: end });
    cursor = addDays(end, 1);
  }
  return result;
}

// Custom label rendered outside the donut
function DonutLabel({ cx, cy, midAngle, outerRadius, fase, index }) {
  const RADIAN = Math.PI / 180;
  const LINE_LEN = 28;
  const TAG_OFFSET = 6;
  const mx = cx + (outerRadius + LINE_LEN) * Math.cos(-midAngle * RADIAN);
  const my = cy + (outerRadius + LINE_LEN) * Math.sin(-midAngle * RADIAN);
  const ex = mx + (Math.cos(-midAngle * RADIAN) >= 0 ? 1 : -1) * TAG_OFFSET;
  const ey = my;
  const anchor = Math.cos(-midAngle * RADIAN) >= 0 ? "start" : "end";
  const lx = cx + outerRadius * Math.cos(-midAngle * RADIAN);
  const ly = cy + outerRadius * Math.sin(-midAngle * RADIAN);

  return (
    <g>
      <line x1={lx} y1={ly} x2={mx} y2={my} stroke={fase.hex} strokeWidth={1.5} />
      <line x1={mx} y1={my} x2={ex} y2={ey} stroke={fase.hex} strokeWidth={1.5} />
      <text x={ex + (anchor === "start" ? 4 : -4)} y={ey - 9} textAnchor={anchor} fill={fase.textColor} fontSize={9} fontWeight="700">
        {fase.emoji} {fase.nombre}
      </text>
      <text x={ex + (anchor === "start" ? 4 : -4)} y={ey + 1} textAnchor={anchor} fill="#64748b" fontSize={8}>
        {format(fase.inicio, "d MMM", { locale: es })}
      </text>
      <text x={ex + (anchor === "start" ? 4 : -4)} y={ey + 11} textAnchor={anchor} fill="#94a3b8" fontSize={8}>
        → {format(fase.fin, "d MMM", { locale: es })}
      </text>
    </g>
  );
}

function calcularFase(fechaUltima, duracionCiclo, duracionMenstruacion) {
  if (!fechaUltima) return null;
  const inicio = new Date(fechaUltima + "T00:00:00");
  const hoy = new Date();
  const dias = differenceInDays(hoy, inicio) % (duracionCiclo || 28);
  const [mens, folic, ovul] = calcularDuraciones(duracionCiclo || 28, duracionMenstruacion || 5);
  if (dias < mens) return { ...FASES[0], dia: dias + 1 };
  if (dias < mens + folic) return { ...FASES[1], dia: dias + 1 };
  if (dias < mens + folic + ovul) return { ...FASES[2], dia: dias + 1 };
  return { ...FASES[3], dia: dias + 1 };
}

export default function PatientCiclo() {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [form, setForm] = useState({ fecha_ultima_menstruacion: "", duracion_ciclo_dias: 28, duracion_menstruacion_dias: 5 });
  const [registroAbierto, setRegistroAbierto] = useState(false);
  const registroRef = useRef(null);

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

  const faseActual = calcularFase(form.fecha_ultima_menstruacion, form.duracion_ciclo_dias || 28, form.duracion_menstruacion_dias || 5);
  const proximaMenstruacion = form.fecha_ultima_menstruacion
    ? addDays(new Date(form.fecha_ultima_menstruacion + "T00:00:00"), form.duracion_ciclo_dias || 28)
    : null;
  const fasesConFechas = calcularFechasFases(form.fecha_ultima_menstruacion, form.duracion_ciclo_dias || 28, form.duracion_menstruacion_dias || 5);
  const duraciones = calcularDuraciones(form.duracion_ciclo_dias || 28, form.duracion_menstruacion_dias || 5);
  const donutData = FASES.map((f, i) => ({ name: f.nombre, value: duraciones[i] }));

  const handleAbrirRegistro = () => {
    setRegistroAbierto(true);
    setTimeout(() => registroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Ciclo Menstrual 🌙</h2>

      {/* Recordatorio diario */}
      {patient && (
        <RecordatorioCiclo patientId={patient.id} onRegistrar={handleAbrirRegistro} />
      )}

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

      {/* Gráfico de anillo de fases */}
      {form.fecha_ultima_menstruacion && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
          <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Distribución del ciclo</p>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  dataKey="value"
                  startAngle={90}
                  endAngle={-270}
                  labelLine={false}
                  label={(props) => {
                    const fase = fasesConFechas[props.index];
                    return fase ? <DonutLabel {...props} fase={fase} /> : null;
                  }}
                >
                  {donutData.map((_, i) => (
                    <Cell key={i} fill={FASES[i].hex} stroke="white" strokeWidth={2} />
                  ))}
                </Pie>
                {/* Aguja de dial via Customized */}
                <Customized component={(props) => {
                  if (!faseActual) return null;
                  const { width, height } = props;
                  const cx = width / 2;
                  const cy = height / 2;
                  const totalDias = form.duracion_ciclo_dias || 28;
                  const diaActual = faseActual.dia - 1;
                  const angleDeg = 90 - (diaActual / totalDias) * 360;
                  const angleRad = (angleDeg * Math.PI) / 180;
                  const needleLen = 46;
                  const nx = cx + needleLen * Math.cos(angleRad);
                  const ny = cy - needleLen * Math.sin(angleRad);
                  const faseColor = faseActual.hex;
                  return (
                    <g>
                      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={faseColor} strokeWidth={3} strokeLinecap="round" />
                      <circle cx={cx} cy={cy} r={6} fill={faseColor} stroke="white" strokeWidth={2} />
                      <circle cx={cx} cy={cy} r={2} fill="white" />
                    </g>
                  );
                }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Centro del donut: día actual */}
          <div className="flex justify-center -mt-4 mb-2">
            {faseActual && (
              <span className="text-xs text-slate-500">
                Día <strong className="text-slate-700">{faseActual.dia}</strong> de {form.duracion_ciclo_dias || 28}
              </span>
            )}
          </div>
        </div>
      )}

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

      {/* Registro diario */}
      {patient && (
        <div ref={registroRef} className="bg-white rounded-2xl shadow-sm border border-rose-100 overflow-hidden">
          <button
            onClick={() => setRegistroAbierto(a => !a)}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-rose-500" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-bold text-slate-700">Registro diario</p>
              <p className="text-xs text-slate-400">Síntomas, ánimo, actividad y más</p>
            </div>
            {registroAbierto
              ? <ChevronUp className="w-4 h-4 text-slate-400" />
              : <ChevronDown className="w-4 h-4 text-slate-400" />
            }
          </button>
          {registroAbierto && (
            <div className="px-4 pb-4 border-t border-rose-50">
              <div className="pt-3">
                <RegistroDiarioForm
                  pacienteId={patient.id}
                  onGuardado={() => setRegistroAbierto(false)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Banco de sugerencias */}
      {faseActual && (
        <CicloSugerencias faseActual={faseActual} fasesConFechas={fasesConFechas} />
      )}
    </div>
  );
}