import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarDays, TrendingUp, CreditCard, Bell, ChevronRight, Droplets, Apple, Dumbbell, Star } from "lucide-react";
import { format, isAfter } from "date-fns";
import { es } from "date-fns/locale";
import { usePortalPatient } from "@/lib/PortalPatientContext";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const motivationalMessages = [
  "¡Cada día eres una versión mejor de ti! 💪",
  "Tu constancia es tu mayor fortaleza 🌸",
  "Pequeños pasos generan grandes cambios ✨",
  "¡Vas por buen camino, sigue adelante! 🌟",
  "Tu bienestar es tu mejor inversión 💖",
];

export default function PatientDashboard() {
  const { session } = usePortalPatient();
  const [patient, setPatient] = useState(null);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_id", session?.patientId],
    queryFn: () => base44.entities.Patient.filter({ id: session?.patientId }),
    enabled: !!session?.patientId,
  });

  useEffect(() => {
    if (patients.length > 0) setPatient(patients[0]);
  }, [patients]);

  const patientId = patient?.id;

  const { data: citas = [] } = useQuery({
    queryKey: ["portal_citas", patientId],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: facturas = [] } = useQuery({
    queryKey: ["portal_facturas", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: notificaciones = [] } = useQuery({
    queryKey: ["portal_notifs", patientId],
    queryFn: () => base44.entities.NotificacionPaciente.filter({ paciente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: recomendaciones = [] } = useQuery({
    queryKey: ["portal_recomendaciones", patientId],
    queryFn: () => base44.entities.RecomendacionPaciente.filter({ paciente_id: patientId, activa: true }),
    enabled: !!patientId,
  });

  const { data: mediciones = [] } = useQuery({
    queryKey: ["portal_mediciones", patientId],
    queryFn: () => base44.entities.BodyMeasurement.filter({ patient_id: patientId }),
    enabled: !!patientId,
  });

  const today = new Date();
  const proximaCita = citas
    .filter(c => c.fecha && isAfter(new Date(c.fecha), today) && c.estado !== "Cancelada")
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))[0];

  const saldoPendiente = facturas
    .filter(f => f.estado_pago !== "Pagada Total")
    .reduce((s, f) => s + (f.saldo || 0), 0);

  const ultimaMedicion = mediciones.sort((a, b) => new Date(b.measurement_date) - new Date(a.measurement_date))[0];
  const noLeidas = notificaciones.filter(n => !n.leido).length;
  const motivacion = motivationalMessages[today.getDay() % motivationalMessages.length];

  const tipoIcono = { "Agua": Droplets, "Nutrición": Apple, "Ejercicio": Dumbbell };

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      {/* Saludo */}
      <div className="bg-gradient-to-br from-rose-100 to-amber-100 rounded-3xl p-5 shadow-sm">
        <p className="text-xs text-rose-500 font-medium uppercase tracking-wide mb-1">
          {format(today, "EEEE, d 'de' MMMM", { locale: es })}
        </p>
        <h1 className="text-xl font-bold text-amber-900">
          Hola, {patient?.first_name || session?.patientNombre?.split(" ")[0] || "bienvenida"} 👋
        </h1>
        <p className="text-sm text-amber-700 mt-1">{motivacion}</p>
      </div>

      {/* Próxima cita */}
      <Link to="/portal/citas" className="block bg-white rounded-2xl p-4 shadow-sm border border-amber-100 hover:shadow-md transition-shadow">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-100 flex items-center justify-center">
              <CalendarDays className="w-4 h-4 text-teal-600" />
            </div>
            <span className="text-sm font-semibold text-slate-700">Próxima Cita</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </div>
        {proximaCita ? (
          <div>
            <p className="text-base font-bold text-teal-700">
              {format(new Date(proximaCita.fecha), "EEEE d 'de' MMMM", { locale: es })}
            </p>
            <p className="text-sm text-slate-500">{proximaCita.hora} · {proximaCita.servicio || "Consulta"}</p>
            {proximaCita.profesional && (
              <p className="text-xs text-slate-400 mt-0.5">Con {proximaCita.profesional}</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No tienes citas programadas</p>
        )}
      </Link>

      {/* Indicadores rápidos */}
      <div className="grid grid-cols-3 gap-3">
        <Link to="/portal/evolucion" className="bg-white rounded-2xl p-3 shadow-sm border border-amber-100 text-center hover:shadow-md transition-shadow">
          <p className="text-xs text-slate-400 mb-1">Peso</p>
          <p className="text-lg font-bold text-amber-700">{ultimaMedicion?.weight ? `${ultimaMedicion.weight}kg` : "—"}</p>
          <TrendingUp className="w-4 h-4 text-amber-400 mx-auto mt-1" />
        </Link>
        <Link to="/portal/cuenta" className="bg-white rounded-2xl p-3 shadow-sm border border-amber-100 text-center hover:shadow-md transition-shadow">
          <p className="text-xs text-slate-400 mb-1">Saldo</p>
          <p className="text-base font-bold text-orange-600">{fmt(saldoPendiente)}</p>
          <CreditCard className="w-4 h-4 text-orange-300 mx-auto mt-1" />
        </Link>
        <Link to="/portal/notificaciones" className="bg-white rounded-2xl p-3 shadow-sm border border-amber-100 text-center hover:shadow-md transition-shadow">
          <p className="text-xs text-slate-400 mb-1">Avisos</p>
          <p className="text-lg font-bold text-rose-500">{noLeidas}</p>
          <Bell className="w-4 h-4 text-rose-300 mx-auto mt-1" />
        </Link>
      </div>

      {/* Recomendaciones activas */}
      {recomendaciones.length > 0 && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-slate-700">Recomendaciones activas</span>
            <Link to="/portal/recomendaciones" className="text-xs text-rose-500">Ver todas</Link>
          </div>
          <div className="space-y-2">
            {recomendaciones.slice(0, 3).map((rec) => {
              const Icon = tipoIcono[rec.tipo] || Star;
              return (
                <div key={rec.id} className="flex items-start gap-3 p-2.5 bg-amber-50 rounded-xl">
                  <div className="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-700">{rec.titulo}</p>
                    <p className="text-xs text-slate-500 line-clamp-2">{rec.contenido}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Notificaciones recientes */}
      {notificaciones.length > 0 && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-slate-700">Notificaciones recientes</span>
            <Link to="/portal/notificaciones" className="text-xs text-rose-500">Ver todas</Link>
          </div>
          <div className="space-y-2">
            {notificaciones.slice(0, 3).map((n) => (
              <div key={n.id} className={`flex gap-2.5 p-2.5 rounded-xl ${n.leido ? "bg-slate-50" : "bg-rose-50"}`}>
                <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.leido ? "text-slate-300" : "text-rose-400"}`} />
                <div>
                  <p className="text-xs font-semibold text-slate-700">{n.titulo}</p>
                  <p className="text-xs text-slate-500 line-clamp-1">{n.mensaje}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hidratación motivacional */}
      <div className="bg-gradient-to-r from-sky-100 to-teal-50 rounded-2xl p-4 flex items-center gap-4 border border-sky-100">
        <Droplets className="w-10 h-10 text-sky-400 shrink-0" />
        <div>
          <p className="text-sm font-semibold text-sky-800">¡Recuerda hidratarte!</p>
          <p className="text-xs text-sky-600">Bebe al menos 8 vasos de agua hoy 💧</p>
        </div>
      </div>
    </div>
  );
}