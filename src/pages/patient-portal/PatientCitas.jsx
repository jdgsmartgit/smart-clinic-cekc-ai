import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock, CheckCircle, RotateCcw, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { format, isAfter, isBefore } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";

const ESTADO_COLOR = {
  "Programada": "bg-blue-100 text-blue-700",
  "Confirmada": "bg-green-100 text-green-700",
  "Completada": "bg-slate-100 text-slate-600",
  "Cancelada": "bg-red-100 text-red-600",
  "No asistió": "bg-orange-100 text-orange-600",
};

export default function PatientCitas() {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [showReagendar, setShowReagendar] = useState(null);
  const [form, setForm] = useState({ motivo: "", fecha_sugerida: "", hora_sugerida: "" });

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });

  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: citas = [] } = useQuery({
    queryKey: ["portal_citas", patient?.id],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const today = new Date();
  const proximas = citas
    .filter(c => c.fecha && isAfter(new Date(c.fecha + "T00:00:00"), today) && c.estado !== "Cancelada")
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  const pasadas = citas
    .filter(c => c.fecha && isBefore(new Date(c.fecha + "T00:00:00"), today))
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const confirmarMutation = useMutation({
    mutationFn: (id) => base44.entities.Cita.update(id, { estado: "Confirmada" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portal_citas"] });
      toast.success("Cita confirmada ✅");
    }
  });

  const reagendarMutation = useMutation({
    mutationFn: (cita) => base44.entities.SolicitudReagendamiento.create({
      cita_id: cita.id,
      paciente_id: patient.id,
      paciente_nombre: `${patient.first_name} ${patient.last_name}`,
      motivo: form.motivo,
      fecha_sugerida: form.fecha_sugerida,
      hora_sugerida: form.hora_sugerida,
      estado: "Pendiente"
    }),
    onSuccess: () => {
      toast.success("Solicitud enviada. Tu asesora te contactará pronto 📩");
      setShowReagendar(null);
      setForm({ motivo: "", fecha_sugerida: "", hora_sugerida: "" });
    }
  });

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Mis Citas 📅</h2>

      {/* Próximas citas */}
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Próximas</p>
        {proximas.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center border border-amber-100">
            <CalendarDays className="w-8 h-8 text-amber-200 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No tienes citas programadas</p>
          </div>
        ) : (
          <div className="space-y-3">
            {proximas.map(cita => (
              <div key={cita.id} className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-bold text-teal-700 capitalize">
                      {format(new Date(cita.fecha + "T00:00:00"), "EEEE d 'de' MMMM", { locale: es })}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {cita.hora} · {cita.servicio || "Consulta"}
                    </p>
                    {cita.profesional && <p className="text-xs text-slate-400 mt-0.5">Con {cita.profesional}</p>}
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ESTADO_COLOR[cita.estado] || "bg-slate-100 text-slate-600"}`}>
                    {cita.estado}
                  </span>
                </div>
                <div className="flex gap-2 mt-3">
                  {cita.estado === "Programada" && (
                    <button
                      onClick={() => confirmarMutation.mutate(cita.id)}
                      disabled={confirmarMutation.isPending}
                      className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-teal-100 text-teal-700 hover:bg-teal-200 rounded-xl py-2 font-medium transition-colors"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Confirmar asistencia
                    </button>
                  )}
                  <button
                    onClick={() => setShowReagendar(showReagendar === cita.id ? null : cita.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-amber-100 text-amber-700 hover:bg-amber-200 rounded-xl py-2 font-medium transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Solicitar reagendamiento
                    {showReagendar === cita.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {/* Formulario reagendamiento */}
                {showReagendar === cita.id && (
                  <div className="mt-3 bg-amber-50 rounded-xl p-3 space-y-2 border border-amber-200">
                    <p className="text-xs font-semibold text-amber-800">Solicitar cambio de cita</p>
                    <textarea
                      value={form.motivo}
                      onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))}
                      placeholder="Motivo del reagendamiento *"
                      rows={2}
                      className="w-full border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-300 bg-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input type="date" value={form.fecha_sugerida}
                        onChange={e => setForm(f => ({ ...f, fecha_sugerida: e.target.value }))}
                        className="border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-300 bg-white" />
                      <input type="time" value={form.hora_sugerida}
                        onChange={e => setForm(f => ({ ...f, hora_sugerida: e.target.value }))}
                        className="border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-300 bg-white" />
                    </div>
                    <button
                      onClick={() => { if (!form.motivo) return toast.error("Escribe un motivo"); reagendarMutation.mutate(cita); }}
                      disabled={reagendarMutation.isPending}
                      className="w-full text-xs bg-rose-500 hover:bg-rose-600 text-white rounded-xl py-2 font-medium transition-colors flex items-center justify-center gap-1.5"
                    >
                      {reagendarMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      Enviar solicitud
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historial */}
      {pasadas.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Historial</p>
          <div className="space-y-2">
            {pasadas.map(cita => (
              <div key={cita.id} className="bg-white rounded-xl p-3 shadow-sm border border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-700">
                    {format(new Date(cita.fecha + "T00:00:00"), "d MMM yyyy", { locale: es })} · {cita.hora}
                  </p>
                  <p className="text-xs text-slate-400">{cita.servicio || "Consulta"}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ESTADO_COLOR[cita.estado] || "bg-slate-100 text-slate-600"}`}>
                  {cita.estado}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}