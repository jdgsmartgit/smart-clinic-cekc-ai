import { Clock, User, FileEdit } from "lucide-react";

export default function ActivoTabHistorial({ activo, isNew }) {
  if (isNew) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-10 text-center">
        <Clock className="w-10 h-10 mx-auto mb-3 text-slate-200" />
        <p className="text-slate-500 text-sm">El historial estará disponible una vez guardado el activo</p>
      </div>
    );
  }

  const entries = [
    activo?.fecha_modificacion && activo?.modificado_por && {
      date: activo.fecha_modificacion,
      user: activo.modificado_por,
      action: "Última modificación del registro",
      type: "update",
    },
    activo?.fecha_creacion && activo?.creado_por && {
      date: activo.fecha_creacion,
      user: activo.creado_por,
      action: "Activo creado en el sistema",
      type: "create",
    },
  ].filter(Boolean);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-5 flex items-center gap-2">
        <span className="w-1.5 h-4 bg-slate-400 rounded-full inline-block" />
        Historial de Auditoría
      </h3>

      {entries.length === 0 ? (
        <div className="text-center py-8 text-slate-400">
          <Clock className="w-8 h-8 mx-auto mb-2 text-slate-200" />
          <p className="text-sm">Sin registros de auditoría disponibles</p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map((entry, i) => (
            <div key={i} className="flex gap-4">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                  entry.type === "create" ? "bg-emerald-100" : "bg-blue-100"
                }`}>
                  {entry.type === "create"
                    ? <User className="w-4 h-4 text-emerald-600" />
                    : <FileEdit className="w-4 h-4 text-blue-600" />
                  }
                </div>
                {i < entries.length - 1 && <div className="w-0.5 flex-1 bg-slate-100 min-h-4" />}
              </div>
              <div className="flex-1 pb-4">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <span className="text-sm font-semibold text-slate-800">{entry.user}</span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs text-slate-400">{entry.date}</span>
                </div>
                <p className="text-sm text-slate-600">{entry.action}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Info cards */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100">
        <div className="p-4 bg-slate-50 rounded-xl">
          <p className="text-xs text-slate-400 mb-1">Creado por</p>
          <p className="text-sm font-semibold text-slate-700">{activo?.creado_por || "—"}</p>
          <p className="text-xs text-slate-400 mt-0.5">{activo?.fecha_creacion || ""}</p>
        </div>
        <div className="p-4 bg-slate-50 rounded-xl">
          <p className="text-xs text-slate-400 mb-1">Última modificación</p>
          <p className="text-sm font-semibold text-slate-700">{activo?.modificado_por || "—"}</p>
          <p className="text-xs text-slate-400 mt-0.5">{activo?.fecha_modificacion || ""}</p>
        </div>
      </div>
    </div>
  );
}