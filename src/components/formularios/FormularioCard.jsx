import React from "react";
import { FileText, Pencil, Trash2, Copy, Eye, Users, User, ClipboardCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TIPO_COLORS } from "./FormularioDashboard";

const APLICA_ICONS = { Paciente: User, Colaborador: Users, Proveedor: ClipboardCheck };

const ESTADO_COLORS = {
  Activo: "bg-green-100 text-green-700",
  Inactivo: "bg-slate-100 text-slate-500",
  Borrador: "bg-amber-100 text-amber-700"
};

export default function FormularioCard({ formulario, onEdit, onDelete, onDuplicate, onView, onDiligenciar }) {
  const aplicaA = formulario.aplica_a || [];
  const secciones = formulario.secciones || [];
  const totalCampos = secciones.reduce((s, sec) => s + (sec.campos || []).filter(c => c.tipo !== "separador" && c.tipo !== "texto_enriquecido").length, 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 p-5 flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-teal-500" />
          </div>
          <div className="min-w-0 overflow-hidden">
            <p className="font-semibold text-slate-800 truncate max-w-full">{formulario.nombre_formulario}</p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <Badge className={`text-xs ${TIPO_COLORS[formulario.tipo_formulario] || "bg-slate-100 text-slate-600"}`}>{formulario.tipo_formulario}</Badge>
              {formulario.version && <span className="text-xs text-slate-400">v{formulario.version}</span>}
            </div>
          </div>
        </div>
        <Badge className={`text-xs shrink-0 ${ESTADO_COLORS[formulario.estado] || "bg-slate-100 text-slate-500"}`}>{formulario.estado}</Badge>
      </div>

      {formulario.descripcion && (
        <p className="text-sm text-slate-500 line-clamp-2 mb-3">{formulario.descripcion}</p>
      )}

      <div className="flex items-center gap-3 text-xs text-slate-400 mb-4">
        <span>{secciones.length} sección{secciones.length !== 1 ? "es" : ""}</span>
        <span>·</span>
        <span>{totalCampos} campos</span>
        {formulario.requiere_firma && <><span>·</span><span className="text-blue-500">✍ Firma</span></>}
        {formulario.es_evaluacion && <><span>·</span><span className="text-purple-500">📊 Evaluación</span></>}
      </div>

      {aplicaA.length > 0 && (
        <div className="flex gap-1.5 flex-wrap mb-4">
          {aplicaA.map(a => {
            const Icon = APLICA_ICONS[a] || User;
            return (
              <span key={a} className="flex items-center gap-1 text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                <Icon className="w-3 h-3" /> {a}
              </span>
            );
          })}
        </div>
      )}

      <div className="flex gap-1.5 mt-auto flex-wrap">
        <button onClick={onView} className="flex items-center gap-1 text-xs text-slate-500 hover:text-teal-600 px-2 py-1.5 rounded-lg hover:bg-teal-50 transition-colors">
          <Eye className="w-3.5 h-3.5" /> Vista previa
        </button>
        <button onClick={onEdit} className="flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600 px-2 py-1.5 rounded-lg hover:bg-blue-50 transition-colors">
          <Pencil className="w-3.5 h-3.5" /> Editar
        </button>
        <button onClick={onDuplicate} className="flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 px-2 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors">
          <Copy className="w-3.5 h-3.5" /> Duplicar
        </button>
        <button onClick={onDelete} className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-500 px-2 py-1.5 rounded-lg hover:bg-red-50 transition-colors ml-auto">
          <Trash2 className="w-3.5 h-3.5" /> Eliminar
        </button>
      </div>
    </div>
  );
}