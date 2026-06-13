import { Clock, User, FileEdit } from "lucide-react";

export default function TabHistorial({ activo }) {
  if (!activo) return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
      <Clock className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm">Guarda el activo para ver el historial.</p>
    </div>
  );

  const eventos = [
    activo.fecha_modificacion && activo.modificado_por && {
      fecha: activo.fecha_modificacion,
      usuario: activo.modificado_por,
      accion: "Modificó el activo",
      tipo: "edit"
    },
    activo.fecha_creacion && activo.creado_por && {
      fecha: activo.fecha_creacion,
      usuario: activo.creado_por,
      accion: "Creó el activo",
      tipo: "create"
    },
  ].filter(Boolean);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div className="flex items-center gap-2 mb-6">
        <Clock className="w-4 h-4 text-slate-400" />
        <h3 className="font-semibold text-slate-700 text-sm">Historial de cambios</h3>
      </div>

      {eventos.length === 0
        ? <p className="text-sm text-slate-400 text-center py-8">Sin historial disponible.</p>
        : (
          <div className="relative">
            <div className="absolute left-4 top-2 bottom-2 w-px bg-slate-100" />
            <div className="space-y-4">
              {eventos.map((ev, idx) => (
                <div key={idx} className="relative flex gap-4">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center z-10 shrink-0 ${ev.tipo === "create" ? "bg-emerald-100" : "bg-blue-100"}`}>
                    {ev.tipo === "create"
                      ? <User className="w-4 h-4 text-emerald-600" />
                      : <FileEdit className="w-4 h-4 text-blue-500" />
                    }
                  </div>
                  <div className="flex-1 pb-2">
                    <p className="text-sm font-medium text-slate-700">{ev.usuario}</p>
                    <p className="text-xs text-slate-500">{ev.accion}</p>
                    <p className="text-xs text-slate-400 mt-1">{ev.fecha}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      }

      <div className="mt-6 p-4 bg-slate-50 rounded-xl text-xs text-slate-400">
        💡 En futuras versiones se registrarán todos los cambios por campo con valor anterior y nuevo.
      </div>
    </div>
  );
}