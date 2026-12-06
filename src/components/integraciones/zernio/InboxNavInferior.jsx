import { MessageCircle, GitBranch, Megaphone, Bot, MessageSquareText, Bell } from "lucide-react";

const ITEMS = [
  { id: "bandeja", label: "Inbox", icon: MessageCircle, permiso: "bandeja" },
  { id: "respuestas", label: "Respuestas rápidas", icon: MessageSquareText, permiso: "respuestas" },
  { id: "pipeline", label: "Pipeline", icon: GitBranch, permiso: "pipeline" },
  { id: "notificaciones", label: "Notificaciones", icon: Bell, permiso: "notificaciones" },
  { id: "anuncios", label: "Catálogo de anuncios", icon: Megaphone, permiso: "anuncios" },
  { id: "automatizacion", label: "Automatización IA", icon: Bot, permiso: "automatizacion" },
];

// Navegación inferior solo-iconos para pantallas pequeñas y móvil.
export default function InboxNavInferior({ value, onChange, puedeRespuestasRapidas, puedePipeline, puedeNotificaciones, notificacionesPendientes = 0, puedeAnuncios, puedeAutomatizacionIA, ocultar }) {
  if (ocultar) return null;
  const permisosVisibles = { bandeja: true, respuestas: puedeRespuestasRapidas, pipeline: puedePipeline, notificaciones: puedeNotificaciones, anuncios: puedeAnuncios, automatizacion: puedeAutomatizacionIA };
  const visibles = ITEMS.filter((item) => permisosVisibles[item.permiso]);

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-stretch justify-around">
        {visibles.map(({ id, label, icon: Icon }) => {
          const activo = value === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-label={label}
              aria-current={activo ? "page" : undefined}
              title={label}
              className={`relative flex h-14 flex-1 items-center justify-center transition-colors ${
                activo ? "text-teal-700" : "text-slate-400 active:text-slate-600"
              }`}
            >
              <span className="relative"><Icon className={`h-[22px] w-[22px] transition-transform ${activo ? "scale-110" : ""}`} />{id === "notificaciones" && notificacionesPendientes > 0 && <span className="absolute -right-2 -top-2 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-semibold leading-4 text-white">{notificacionesPendientes > 9 ? "9+" : notificacionesPendientes}</span>}</span>
              <span
                className={`absolute bottom-1.5 h-1 w-1 rounded-full transition-opacity ${
                  activo ? "bg-teal-600 opacity-100" : "opacity-0"
                }`}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}