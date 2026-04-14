import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Save, Loader2, CheckCircle } from "lucide-react";
import FirmaDigital from "./FirmaDigital";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

function calcularPuntaje(formulario, respuestas) {
  let obtenido = 0, total = 0;
  (formulario.secciones || []).forEach(sec => {
    (sec.campos || []).forEach(campo => {
      if (campo.puntaje) {
        total += campo.puntaje;
        const resp = respuestas[campo.id];
        if (campo.respuesta_correcta && resp === campo.respuesta_correcta) {
          obtenido += campo.puntaje;
        } else if (!campo.respuesta_correcta && resp) {
          obtenido += campo.puntaje;
        }
      }
    });
  });
  return { obtenido, total, porcentaje: total > 0 ? Math.round((obtenido / total) * 100) : 0 };
}

function getEstadoEval(porcentaje, meta) {
  if (!meta) return null;
  if (porcentaje >= meta) return "Aprobado";
  if (porcentaje >= meta * 0.6) return "En entrenamiento";
  return "No aprobado";
}

export default function DiligenciarFormulario({ formulario, entidadTipo, entidadId, entidadNombre, onSuccess, onCancel, respuestaExistente = null }) {
  const queryClient = useQueryClient();
  const [respuestas, setRespuestas] = useState(respuestaExistente?.respuestas || {});
  const [firmaPaciente, setFirmaPaciente] = useState(respuestaExistente?.firma_paciente || respuestaExistente?.firma_digital || null);
  const [firmaProfesional, setFirmaProfesional] = useState(respuestaExistente?.firma_profesional || null);
  const [firmaTestigo, setFirmaTestigo] = useState(respuestaExistente?.firma_testigo || null);
  const [nombreProfesional, setNombreProfesional] = useState(respuestaExistente?.nombre_profesional || "");
  const [nombreTestigo, setNombreTestigo] = useState(respuestaExistente?.nombre_testigo || "");
  const yaFirmado = !!respuestaExistente?.firmado;

  const setResp = (campoId, valor) => setRespuestas(p => ({ ...p, [campoId]: valor }));

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (respuestaExistente?.id) {
        return base44.entities.FormularioRespuesta.update(respuestaExistente.id, data);
      }
      return base44.entities.FormularioRespuesta.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["formulario_respuestas"] });
      toast.success(firmaPaciente ? "Formulario firmado y guardado" : "Formulario guardado");
      onSuccess?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const firmasRequeridas = () => {
    if (formulario.requiere_firma && !firmaPaciente) return false;
    if (formulario.requiere_firma_profesional && !firmaProfesional) return false;
    if (formulario.requiere_firma_testigo && !firmaTestigo) return false;
    return true;
  };

  const handleSubmit = (firmando = false) => {
    const { obtenido, total, porcentaje } = formulario.es_evaluacion ? calcularPuntaje(formulario, respuestas) : {};
    const estado = firmando ? "Firmado" : "Completado";
    const estadoEval = formulario.es_evaluacion ? getEstadoEval(porcentaje, formulario.meta_aprobacion) : undefined;

    saveMutation.mutate({
      formulario_id: formulario.id,
      formulario_nombre: formulario.nombre_formulario,
      formulario_tipo: formulario.tipo_formulario,
      entidad_tipo: entidadTipo,
      entidad_id: entidadId,
      entidad_nombre: entidadNombre,
      respuestas,
      firma_paciente: firmaPaciente || undefined,
      firma_profesional: firmaProfesional || undefined,
      firma_testigo: firmaTestigo || undefined,
      nombre_profesional: nombreProfesional || undefined,
      nombre_testigo: nombreTestigo || undefined,
      firma_digital: firmaPaciente || undefined,
      firmado: firmando,
      fecha_firma: firmando ? new Date().toISOString().split("T")[0] : undefined,
      estado,
      version_formulario: formulario.version,
      puntaje_obtenido: obtenido,
      puntaje_total: total,
      porcentaje,
      estado_evaluacion: estadoEval,
    });
  };

  const { obtenido, total, porcentaje } = formulario.es_evaluacion ? calcularPuntaje(formulario, respuestas) : {};

  const renderCampo = (campo) => {
    const colClass = campo.ancho === "half" ? "col-span-1" : campo.ancho === "third" ? "col-span-1" : "col-span-2";
    const val = respuestas[campo.id] || "";
    const disabled = yaFirmado;

    if (campo.tipo === "separador") return <div key={campo.id} className="col-span-2"><hr className="border-slate-200" /></div>;

    if (campo.tipo === "texto_enriquecido") return (
      <div key={campo.id} className="col-span-2 bg-slate-50 rounded-xl p-4 text-sm text-slate-700 whitespace-pre-wrap border border-slate-200">
        {campo.contenido_texto}
      </div>
    );

    return (
      <div key={campo.id} className={colClass}>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          {campo.etiqueta}
          {campo.requerido && <span className="text-red-500 ml-1">*</span>}
        </label>
        {campo.tipo === "texto_corto" && (
          <Input disabled={disabled} value={val} onChange={e => setResp(campo.id, e.target.value)} placeholder={campo.placeholder} className="rounded-lg" />
        )}
        {campo.tipo === "numero" && (
          <Input type="number" disabled={disabled} value={val} onChange={e => setResp(campo.id, e.target.value)} placeholder={campo.placeholder} className="rounded-lg" />
        )}
        {campo.tipo === "fecha" && (
          <Input type="date" disabled={disabled} value={val} onChange={e => setResp(campo.id, e.target.value)} className="rounded-lg" />
        )}
        {campo.tipo === "texto_largo" && (
          <Textarea disabled={disabled} value={val} onChange={e => setResp(campo.id, e.target.value)} placeholder={campo.placeholder} className="rounded-lg" rows={3} />
        )}
        {campo.tipo === "si_no" && (
          <div className="flex gap-4 mt-1">
            {["Sí", "No"].map(op => (
              <label key={op} className={`flex items-center gap-2 text-sm cursor-pointer px-4 py-2 rounded-lg border transition-colors ${val === op ? "border-teal-400 bg-teal-50 text-teal-700" : "border-slate-200 hover:border-teal-200"}`}>
                <input type="radio" className="sr-only" disabled={disabled} checked={val === op} onChange={() => !disabled && setResp(campo.id, op)} />
                {op}
              </label>
            ))}
          </div>
        )}
        {(campo.tipo === "seleccion_unica") && (
          <div className="space-y-2 mt-1">
            {(campo.opciones || []).map((op, i) => (
              <label key={i} className={`flex items-center gap-2 text-sm cursor-pointer px-3 py-2 rounded-lg border transition-colors ${val === op ? "border-teal-400 bg-teal-50 text-teal-700 font-medium" : "border-slate-200 hover:border-teal-200"}`}>
                <input type="radio" className="sr-only" disabled={disabled} checked={val === op} onChange={() => !disabled && setResp(campo.id, op)} />
                {op}
              </label>
            ))}
          </div>
        )}
        {campo.tipo === "seleccion_multiple" && (
          <div className="space-y-2 mt-1">
            {(campo.opciones || []).map((op, i) => {
              const selected = Array.isArray(val) ? val.includes(op) : false;
              return (
                <label key={i} className={`flex items-center gap-2 text-sm cursor-pointer px-3 py-2 rounded-lg border transition-colors ${selected ? "border-teal-400 bg-teal-50 text-teal-700 font-medium" : "border-slate-200 hover:border-teal-200"}`}>
                  <input type="checkbox" className="sr-only" disabled={disabled} checked={selected} onChange={() => {
                    if (disabled) return;
                    const prev = Array.isArray(val) ? val : [];
                    setResp(campo.id, selected ? prev.filter(x => x !== op) : [...prev, op]);
                  }} />
                  {op}
                </label>
              );
            })}
          </div>
        )}
        {campo.tipo === "lista_desplegable" && (
          <Select disabled={disabled} value={val} onValueChange={v => setResp(campo.id, v)}>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder={campo.placeholder || "Seleccionar..."} /></SelectTrigger>
            <SelectContent>{(campo.opciones || []).map((op, i) => <SelectItem key={i} value={op}>{op}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-500 to-teal-600 rounded-2xl px-6 py-5 text-white">
        <h2 className="text-lg font-bold">{formulario.nombre_formulario}</h2>
        <div className="flex gap-2 mt-1.5 flex-wrap">
          <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">{formulario.tipo_formulario}</span>
          {formulario.version && <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">v{formulario.version}</span>}
          {entidadNombre && <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">{entidadNombre}</span>}
        </div>
      </div>

      {/* Resultado evaluación en tiempo real */}
      {formulario.es_evaluacion && total > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-center gap-4">
          <div>
            <p className="text-xs text-purple-500 font-medium uppercase">Puntaje actual</p>
            <p className="text-2xl font-bold text-purple-800">{obtenido} / {total}</p>
          </div>
          <div>
            <p className="text-xs text-purple-500 font-medium uppercase">Porcentaje</p>
            <p className="text-2xl font-bold text-purple-800">{porcentaje}%</p>
          </div>
          {formulario.meta_aprobacion && (
            <div>
              <p className="text-xs text-purple-500 font-medium uppercase">Estado</p>
              <Badge className={
                getEstadoEval(porcentaje, formulario.meta_aprobacion) === "Aprobado" ? "bg-green-100 text-green-700" :
                getEstadoEval(porcentaje, formulario.meta_aprobacion) === "En entrenamiento" ? "bg-yellow-100 text-yellow-700" :
                "bg-red-100 text-red-700"
              }>{getEstadoEval(porcentaje, formulario.meta_aprobacion)}</Badge>
            </div>
          )}
        </div>
      )}

      {yaFirmado && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl p-3">
          <CheckCircle className="w-4 h-4 text-green-600" />
          <p className="text-sm text-green-700 font-medium">Este formulario ya fue firmado y no puede editarse.</p>
        </div>
      )}

      {/* Secciones */}
      {(formulario.secciones || []).map(sec => (
        <div key={sec.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          {sec.titulo && (
            <div className="mb-4 pb-2 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800">{sec.titulo}</h3>
              {sec.descripcion && <p className="text-sm text-slate-500 mt-0.5">{sec.descripcion}</p>}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            {(sec.campos || []).map(renderCampo)}
          </div>
        </div>
      ))}

      {/* Firmas */}
      {(formulario.requiere_firma || formulario.requiere_firma_profesional || formulario.requiere_firma_testigo) && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-6">
          <h3 className="font-semibold text-slate-800 text-base border-b border-slate-100 pb-2">Firmas</h3>

          {formulario.requiere_firma && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-3">✍️ Firma del paciente</p>
              <FirmaDigital onFirma={setFirmaPaciente} firmaExistente={firmaPaciente} disabled={yaFirmado} />
            </div>
          )}

          {formulario.requiere_firma_profesional && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">🩺 Firma del profesional</p>
              <Input
                placeholder="Nombre del profesional"
                value={nombreProfesional}
                onChange={e => setNombreProfesional(e.target.value)}
                disabled={yaFirmado}
                className="rounded-lg mb-3 max-w-xs"
              />
              <FirmaDigital onFirma={setFirmaProfesional} firmaExistente={firmaProfesional} disabled={yaFirmado} />
            </div>
          )}

          {formulario.requiere_firma_testigo && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">👤 Firma del testigo / proveedor</p>
              <Input
                placeholder="Nombre del testigo o proveedor"
                value={nombreTestigo}
                onChange={e => setNombreTestigo(e.target.value)}
                disabled={yaFirmado}
                className="rounded-lg mb-3 max-w-xs"
              />
              <FirmaDigital onFirma={setFirmaTestigo} firmaExistente={firmaTestigo} disabled={yaFirmado} />
            </div>
          )}
        </div>
      )}

      {/* Botones */}
      {!yaFirmado && (
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={onCancel} className="rounded-xl">Cancelar</Button>
          <Button variant="outline" onClick={() => handleSubmit(false)} disabled={saveMutation.isPending} className="rounded-xl">
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Guardar borrador
          </Button>
          {(formulario.requiere_firma || formulario.requiere_firma_profesional || formulario.requiere_firma_testigo) ? (
            <Button onClick={() => handleSubmit(true)} disabled={saveMutation.isPending || !firmasRequeridas()} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              <CheckCircle className="w-4 h-4 mr-2" /> Firmar y guardar
            </Button>
          ) : (
            <Button onClick={() => handleSubmit(false)} disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              <CheckCircle className="w-4 h-4 mr-2" /> Completar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}