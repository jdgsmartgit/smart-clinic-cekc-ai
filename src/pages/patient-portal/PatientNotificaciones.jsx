import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Droplets, Apple, CalendarDays, Shield, CheckCheck } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const TIPO_ICON = {
  "Cita": CalendarDays,
  "Tratamiento": Shield,
  "Administrativo": Bell,
  "Agua": Droplets,
  "Nutrición": Apple,
  "Motivación": Bell,
};
const TIPO_COLOR = {
  "Cita": "bg-teal-100 text-teal-600",
  "Tratamiento": "bg-purple-100 text-purple-600",
  "Administrativo": "bg-slate-100 text-slate-600",
  "Agua": "bg-sky-100 text-sky-600",
  "Nutrición": "bg-green-100 text-green-600",
  "Motivación": "bg-rose-100 text-rose-600",
};

export default function PatientNotificaciones() {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: notificaciones = [] } = useQuery({
    queryKey: ["portal_notifs", patient?.id],
    queryFn: () => base44.entities.NotificacionPaciente.filter({ paciente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const marcarLeidaMutation = useMutation({
    mutationFn: (id) => base44.entities.NotificacionPaciente.update(id, { leido: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["portal_notifs"] })
  });

  const marcarTodasMutation = useMutation({
    mutationFn: async () => {
      const noLeidas = notificaciones.filter(n => !n.leido);
      await Promise.all(noLeidas.map(n => base44.entities.NotificacionPaciente.update(n.id, { leido: true })));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["portal_notifs"] })
  });

  const ordenadas = [...notificaciones].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
  const noLeidas = ordenadas.filter(n => !n.leido).length;

  return (
    <div className="px-4 py-5 space-y-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-amber-900">Notificaciones 🔔</h2>
        {noLeidas > 0 && (
          <button
            onClick={() => marcarTodasMutation.mutate()}
            className="flex items-center gap-1.5 text-xs text-teal-600 hover:text-teal-800"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Marcar todas como leídas
          </button>
        )}
      </div>

      {ordenadas.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-amber-100">
          <Bell className="w-8 h-8 text-amber-200 mx-auto mb-2" />
          <p className="text-sm text-slate-400">No tienes notificaciones</p>
        </div>
      ) : (
        <div className="space-y-2">
          {ordenadas.map(n => {
            const Icon = TIPO_ICON[n.tipo] || Bell;
            const colorClass = TIPO_COLOR[n.tipo] || "bg-slate-100 text-slate-600";
            return (
              <div
                key={n.id}
                onClick={() => !n.leido && marcarLeidaMutation.mutate(n.id)}
                className={`flex gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${n.leido ? "bg-white border-slate-100" : "bg-rose-50 border-rose-100"}`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${colorClass}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">{n.titulo}</p>
                    {!n.leido && <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{n.mensaje}</p>
                  <p className="text-[10px] text-slate-300 mt-1">
                    {n.created_date ? format(new Date(n.created_date), "d MMM · HH:mm", { locale: es }) : ""}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}