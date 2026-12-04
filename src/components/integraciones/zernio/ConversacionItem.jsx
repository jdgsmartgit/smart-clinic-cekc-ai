import { useEffect, useState } from "react";
import { useRegional } from "@/lib/RegionalContext";
import { formatearFechaCorta, formatearHora } from "@/utils/fechaRegional";
import { CheckCircle2, UserRound, Megaphone, Leaf, Clock3 } from "lucide-react";
import { canalInfo, inicialDe } from "@/components/integraciones/zernio/canales.jsx";

// Hora si el mensaje es de hoy; fecha y hora si es anterior. Respeta la Config. Regional.
function selloFecha(valor, config) {
  if (!valor) return "";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  const zona = config?.zona_horaria || "America/Bogota";
  const dia = (d) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return dia(fecha) === dia(new Date()) ? formatearHora(valor, config) : formatearFechaCorta(valor, config);
}

export default function ConversacionItem({ conversacion, activa, onSeleccionar }) {
  const { config } = useRegional();
  const { Icon, nombre: nombreCanal } = canalInfo(conversacion.canal);
  const resuelta = conversacion.estado_seguimiento === "Resuelta";
  const origen = conversacion.origen_lead_tipo === "PAGADO" || conversacion.atribucion_meta ?
  "PAGADO" :
  conversacion.origen_lead_tipo === "ORGANICO" ? "ORGANICO" : "";
  const nombre = conversacion.contacto_nombre || "Contacto sin nombre";
  const sla = conversacion.sla_pendiente || null;
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    if (!sla?.fecha_inicio_espera) return undefined;
    const timer = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sla?.fecha_inicio_espera]);
  const inicioSla = Date.parse(sla?.fecha_inicio_espera || "");
  const esperaSegundos = Number.isFinite(inicioSla) ? Math.max(0, Math.floor((ahora - inicioSla) / 1000)) : 0;
  const factorUnidad = sla?.unidad_tiempo_snapshot === "SEGUNDOS" ? 1 : sla?.unidad_tiempo_snapshot === "HORAS" ? 3600 : 60;
  const esperaUnidades = esperaSegundos / factorUnidad;
  const estadoSla = esperaUnidades <= Number(sla?.umbral_verde_snapshot ?? 1) ? "VERDE"
    : esperaUnidades <= Number(sla?.umbral_naranja_snapshot ?? 2) ? "NARANJA" : "ROJO";
  const formatoEspera = String(Math.floor(esperaSegundos / 60)).padStart(2, "0") + ":" + String(esperaSegundos % 60).padStart(2, "0");
  const estiloSla = estadoSla === "VERDE" ? "text-emerald-700" : estadoSla === "NARANJA" ? "text-amber-700" : "text-rose-700";

  return (
    <button
      onClick={() => onSeleccionar(conversacion)}
      className={`w-full text-left px-3 py-2.5 sm:px-3.5 sm:py-3 transition-colors ${
      activa ? "bg-teal-50/70" : "hover:bg-slate-50 active:bg-slate-100"}`
      }>
      
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          {conversacion.contacto_avatar ?
          <img
            src={conversacion.contacto_avatar}
            alt={nombre}
            className="w-11 h-11 sm:w-9 sm:h-9 rounded-full object-cover border border-slate-100" /> :


          <div className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-sm sm:text-xs font-semibold text-slate-700">
              {inicialDe(nombre)}
            </div>
          }
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <p className="flex-1 min-w-0 text-[15px] sm:text-sm font-semibold text-slate-800 truncate">
              {nombre}
            </p>
            <span className="text-[11px] text-slate-400 shrink-0">
              {selloFecha(conversacion.ultima_actividad, config)}
            </span>
          </div>

          <div className="flex items-center gap-2 mt-0.5">
            <p className="flex-1 min-w-0 text-[13px] sm:text-xs text-slate-500 truncate">
              {conversacion.ultimo_mensaje || "Sin mensajes recientes"}
            </p>
            <span
              title={`Canal: ${nombreCanal}`}
              aria-label={`Canal: ${nombreCanal}`}
              className="inline-flex items-center justify-center w-5 h-5 shrink-0 text-slate-400">
              
              <Icon className="w-3 h-3" />
            </span>
          </div>

          {sla && (
            <div className={`mt-1 inline-flex items-center gap-1 text-[10px] font-semibold ${estiloSla}`} title="Tiempo desde el primer mensaje entrante sin respuesta">
              <Clock3 className="w-3 h-3" /> Espera {formatoEspera}
            </div>
          )}

          {(resuelta || origen || conversacion.asignado_nombre) &&
          <div className="flex items-center gap-2.5 mt-1 min-w-0">
              {resuelta &&
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-3 h-3" /> Resuelta
                </span>
            }
              {origen &&
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium shrink-0 ${
              origen === "PAGADO" ? "text-violet-700" : "text-sky-700"}`
              }>
              
                  {origen === "PAGADO" ? <Megaphone className="w-3 h-3" /> : <Leaf className="w-3 h-3" />}
                  {origen === "PAGADO" ? "Publicidad paga" : "Orgánico"}
                </span>
            }
              {conversacion.asignado_nombre &&
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 truncate">
                  <UserRound className="w-3 h-3 shrink-0" /> {conversacion.asignado_nombre}
                </span>
            }
            </div>
          }
        </div>
      </div>
    </button>);

}