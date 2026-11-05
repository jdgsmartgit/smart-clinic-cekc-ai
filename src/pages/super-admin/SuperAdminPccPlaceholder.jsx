import React from "react";
import { ClipboardCheck } from "lucide-react";

export default function SuperAdminPccPlaceholder() {
  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
          <ClipboardCheck className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Project Control</h1>
          <p className="text-sm text-slate-500">Centro de control de proyectos de plataforma</p>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Este apartado queda reservado para integrar el Project Control Center. No se ha conectado a datos ni acciones de otro proyecto.
      </div>
    </div>
  );
}
