import React from "react";
import { CheckSquare, Circle } from "lucide-react";

export default function FormularioPreview({ formulario }) {
  if (!formulario) return null;
  const secciones = formulario.secciones || [];

  const renderCampo = (campo) => {
    const baseClass = campo.ancho === "half" ? "col-span-1" : campo.ancho === "third" ? "col-span-1" : "col-span-2";

    if (campo.tipo === "separador") return (
      <div key={campo.id} className="col-span-2"><hr className="border-slate-200 my-2" /></div>
    );

    if (campo.tipo === "texto_enriquecido") return (
      <div key={campo.id} className="col-span-2 bg-slate-50 rounded-xl p-4 text-sm text-slate-700 whitespace-pre-wrap border border-slate-200">
        {campo.contenido_texto || "(Bloque de texto vacío)"}
      </div>
    );

    return (
      <div key={campo.id} className={baseClass}>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          {campo.etiqueta || "(Sin etiqueta)"}
          {campo.requerido && <span className="text-red-500 ml-1">*</span>}
        </label>
        {(campo.tipo === "texto_corto" || campo.tipo === "numero" || campo.tipo === "fecha") && (
          <div className="h-9 bg-white border border-slate-300 rounded-lg px-3 flex items-center text-slate-400 text-sm">
            {campo.placeholder || ""}
          </div>
        )}
        {campo.tipo === "texto_largo" && (
          <div className="h-20 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-400 text-sm">
            {campo.placeholder || ""}
          </div>
        )}
        {campo.tipo === "si_no" && (
          <div className="flex gap-4 mt-1">
            <label className="flex items-center gap-2 text-sm"><Circle className="w-4 h-4 text-slate-300" /> Sí</label>
            <label className="flex items-center gap-2 text-sm"><Circle className="w-4 h-4 text-slate-300" /> No</label>
          </div>
        )}
        {(campo.tipo === "seleccion_unica") && (
          <div className="space-y-1.5 mt-1">
            {(campo.opciones || []).map((op, i) => (
              <label key={i} className="flex items-center gap-2 text-sm"><Circle className="w-4 h-4 text-slate-300" /> {op || `Opción ${i + 1}`}</label>
            ))}
          </div>
        )}
        {(campo.tipo === "seleccion_multiple") && (
          <div className="space-y-1.5 mt-1">
            {(campo.opciones || []).map((op, i) => (
              <label key={i} className="flex items-center gap-2 text-sm"><CheckSquare className="w-4 h-4 text-slate-300" /> {op || `Opción ${i + 1}`}</label>
            ))}
          </div>
        )}
        {campo.tipo === "lista_desplegable" && (
          <div className="h-9 bg-white border border-slate-300 rounded-lg px-3 flex items-center justify-between text-slate-400 text-sm">
            <span>Seleccionar...</span>
            <span>▾</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-500 to-teal-600 px-8 py-6 text-white">
        <h2 className="text-xl font-bold">{formulario.nombre_formulario || "Formulario sin título"}</h2>
        {formulario.descripcion && <p className="text-teal-100 text-sm mt-1">{formulario.descripcion}</p>}
        <div className="flex gap-2 mt-2 flex-wrap">
          {formulario.tipo_formulario && <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">{formulario.tipo_formulario}</span>}
          {formulario.version && <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">v{formulario.version}</span>}
        </div>
      </div>

      {/* Secciones */}
      <div className="p-8 space-y-8">
        {secciones.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            <p className="text-sm">El formulario no tiene secciones aún</p>
          </div>
        )}
        {secciones.map((sec, si) => (
          <div key={sec.id}>
            {sec.titulo && (
              <div className="mb-4">
                <h3 className="text-base font-semibold text-slate-800 border-b border-slate-200 pb-2">{sec.titulo}</h3>
                {sec.descripcion && <p className="text-sm text-slate-500 mt-1">{sec.descripcion}</p>}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              {(sec.campos || []).map(renderCampo)}
            </div>
          </div>
        ))}

        {formulario.requiere_firma && (
          <div className="border-t border-slate-200 pt-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Firma Digital</h3>
            <div className="h-28 border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center text-slate-400 text-sm bg-slate-50">
              Área de firma
            </div>
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div>
                <p className="text-xs text-slate-500">Nombre y apellido</p>
                <div className="h-9 bg-white border border-slate-300 rounded-lg mt-1"></div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Fecha</p>
                <div className="h-9 bg-white border border-slate-300 rounded-lg mt-1"></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}