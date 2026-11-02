import { useRegional } from "@/lib/RegionalContext";
import { formatearFechaCorta } from "@/utils/fechaRegional";
import { CheckCircle2, Clock, UserRound, Megaphone, Leaf } from "lucide-react";
import { canalInfo, inicialDe } from "./canales";

export default function ConversacionItem({ conversacion, activa, onSeleccionar }) {
  const { config } = useRegional();
  const { Icon } = canalInfo(conversacion.canal);
  const resuelta = conversacion.estado_seguimiento === "Resuelta";
  const origen = conversacion.origen_lead_tipo === "PAGADO" || conversacion.atribucion_meta
    ? "PAGADO"
    : conversacion.origen_lead_tipo === "ORGANICO" ? "ORGANICO" : "";

  return (
    <button
      onClick={() => onSeleccionar(conversacion)}
      className={`w-full text-left p-3 transition-colors ${
        activa ? "bg-teal-50/70" : "hover:bg-slate-50"
      } ${resuelta ? "opacity-80" : ""}`}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0">
          {conversacion.contacto_avatar ? (
            <img
              src={conversacion.contacto_avatar}
              alt={conversacion.contacto_nombre}
              className="w-9 h-9 rounded-full object-cover border border-slate-100"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">
              {inicialDe(conversacion.contacto_nombre)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 truncate">{conversacion.contacto_nombre}</p>
            <span className="text-[10px] text-slate-400 shrink-0">
              {formatearFechaCorta(conversacion.ultima_actividad, config)}
            </span>
          </div>

          <p className="text-xs text-slate-500 truncate mt-0.5">
            {conversacion.ultimo_mensaje || "Sin mensajes recientes"}
          </p>

          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span
              title={`Canal: ${conversacion.canal || "No identificado"}`}
              aria-label={`Canal: ${conversacion.canal || "No identificado"}`}
              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-600"
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
            <span
              title={resuelta ? "Resuelta" : "Pendiente"}
              aria-label={resuelta ? "Resuelta" : "Pendiente"}
              className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
                resuelta ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {resuelta ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            </span>
            {origen && (
              <span
                title={origen === "PAGADO" ? "Publicidad paga" : "Orgánico"}
                aria-label={origen === "PAGADO" ? "Publicidad paga" : "Orgánico"}
                className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${origen === "PAGADO" ? "bg-violet-50 text-violet-700" : "bg-sky-50 text-sky-700"}`}
              >
                {origen === "PAGADO" ? <Megaphone className="w-3.5 h-3.5" /> : <Leaf className="w-3.5 h-3.5" />}
              </span>
            )}
            {conversacion.asignado_nombre && (
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 truncate max-w-[130px]">
                <UserRound className="w-2.5 h-2.5" /> {conversacion.asignado_nombre}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}