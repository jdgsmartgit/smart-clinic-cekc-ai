import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import {
  FileCheck, Loader2, Plus, CheckCircle, AlertCircle,
  Pencil, Trash2, Eye, FileText, ClipboardList
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";
import DiligenciarFormulario from "../../formularios/DiligenciarFormulario";

const ESTADO_COLORS = {
  Firmado: "bg-green-100 text-green-700",
  Completado: "bg-blue-100 text-blue-700",
  Borrador: "bg-slate-100 text-slate-600",
};

export default function ConsentsSection({ patientId, patientName, onUpdate }) {
  const queryClient = useQueryClient();

  // Step: "selector" | "form" | null
  const [step, setStep] = useState(null);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [viewingRespuesta, setViewingRespuesta] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  // Load formularios activos de tipo consentimiento
  const { data: formularios = [], isLoading: isLoadingForms } = useQuery({
    queryKey: ["formularios_consentimiento_activos"],
    queryFn: () => base44.entities.Formulario.filter({ estado: "Activo" }),
  });

  // Load respuestas del paciente (todas, para mostrar en sección consentimientos)
  const { data: respuestas = [], isLoading: isLoadingResp } = useQuery({
    queryKey: ["formulario_respuestas_paciente", patientId],
    queryFn: () => base44.entities.FormularioRespuesta.filter({ entidad_id: patientId, entidad_tipo: "Paciente" }, "-created_date"),
    enabled: !!patientId,
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.FormularioRespuesta.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["formulario_respuestas_paciente", patientId] });
      toast.success("Registro eliminado");
      setDeleteId(null);
      onUpdate?.();
    },
    onError: () => toast.error("Error al eliminar"),
  });

  const handleSelectTemplate = (form) => {
    setSelectedTemplate(form);
    setStep("form");
  };

  const handleFormSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ["formulario_respuestas_paciente", patientId] });
    setStep(null);
    setSelectedTemplate(null);
    toast.success("Formulario guardado en la historia clínica");
    onUpdate?.();
  };

  const handleClose = () => {
    setStep(null);
    setSelectedTemplate(null);
  };

  const isLoading = isLoadingForms || isLoadingResp;

  // Filtrar solo consentimientos para mostrar (tipo consentimiento informado)
  const consentimientos = respuestas.filter(r =>
    r.formulario_tipo === "Consentimiento informado" || !r.formulario_tipo
  );
  const otrosFormularios = respuestas.filter(r =>
    r.formulario_tipo && r.formulario_tipo !== "Consentimiento informado"
  );

  const hasGeneralConsent = respuestas.some(r =>
    (r.formulario_nombre || "").toLowerCase().includes("general") && r.firmado
  );

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

      {!hasGeneralConsent && !isLoading && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-amber-800">Consentimiento General Pendiente</h4>
            <p className="text-sm text-amber-700 mt-1">
              El paciente aún no tiene un consentimiento general firmado.
            </p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-teal-600" />
            Consentimientos y Formularios Clínicos
          </h3>
          <Button
            onClick={() => setStep("selector")}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl"
          >
            <Plus className="w-4 h-4 mr-2" />
            Nuevo Consentimiento
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
        ) : respuestas.length === 0 ? (
          <div className="text-center py-12">
            <FileCheck className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay formularios registrados</p>
            <p className="text-sm text-slate-400 mt-1">Usa el botón para diligenciar un formulario de consentimiento</p>
          </div>
        ) : (
          <div className="space-y-3">
            {respuestas.map((resp) => (
              <div
                key={resp.id}
                className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${resp.firmado ? "bg-green-100" : "bg-slate-100"}`}>
                    {resp.firmado
                      ? <CheckCircle className="w-5 h-5 text-green-600" />
                      : <ClipboardList className="w-5 h-5 text-slate-400" />
                    }
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-medium text-slate-800 truncate">{resp.formulario_nombre || "Formulario"}</h4>
                      <Badge className={ESTADO_COLORS[resp.estado] || "bg-slate-100 text-slate-600"}>
                        {resp.estado}
                      </Badge>
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5">
                      {resp.formulario_tipo && <span className="mr-2">{resp.formulario_tipo}</span>}
                      {formatBogota(resp.created_date, "d 'de' MMMM 'de' yyyy", { locale: es })}
                    </p>
                    {resp.fecha_firma && (
                      <p className="text-xs text-green-600 mt-0.5">
                        Firmado el {formatBogota(resp.fecha_firma, "d 'de' MMMM yyyy", { locale: es })}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => { setSelectedTemplate(null); setViewingRespuesta(resp); }}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600 transition-colors"
                    title="Ver / Editar"
                  >
                    {resp.firmado ? <Eye className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setDeleteId(resp.id)}
                    className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selector de plantilla */}
      <Dialog open={step === "selector"} onOpenChange={(o) => !o && handleClose()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Seleccionar Plantilla de Formulario</DialogTitle>
          </DialogHeader>
          {isLoadingForms ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
          ) : formularios.length === 0 ? (
            <p className="text-center text-slate-500 py-8">No hay formularios activos disponibles. Crea plantillas en la sección Formularios.</p>
          ) : (
            <div className="grid gap-2 max-h-96 overflow-y-auto pr-1">
              {formularios.map((form) => (
                <button
                  key={form.id}
                  onClick={() => handleSelectTemplate(form)}
                  className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl hover:border-teal-400 hover:bg-teal-50 transition-all text-left w-full"
                >
                  <div className="w-9 h-9 rounded-lg bg-teal-100 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-4 h-4 text-teal-600" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-800 text-sm">{form.nombre_formulario}</p>
                    <p className="text-xs text-slate-500">{form.tipo_formulario} {form.version ? `· v${form.version}` : ""}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Diligenciar formulario */}
      <Dialog open={step === "form" && !!selectedTemplate} onOpenChange={(o) => !o && handleClose()}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Diligenciar — {selectedTemplate?.nombre_formulario}</DialogTitle>
          </DialogHeader>
          {selectedTemplate && (
            <DiligenciarFormulario
              formulario={selectedTemplate}
              entidadTipo="Paciente"
              entidadId={patientId}
              entidadNombre={patientName}
              onSuccess={handleFormSuccess}
              onCancel={handleClose}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Ver/Editar respuesta existente */}
      {viewingRespuesta && (
        <Dialog open={!!viewingRespuesta} onOpenChange={(o) => !o && setViewingRespuesta(null)}>
          <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{viewingRespuesta.firmado ? "Ver" : "Completar"} — {viewingRespuesta.formulario_nombre}</DialogTitle>
            </DialogHeader>
            <ViewRespuestaWrapper
              respuesta={viewingRespuesta}
              patientId={patientId}
              patientName={patientName}
              onSuccess={() => {
                queryClient.invalidateQueries({ queryKey: ["formulario_respuestas_paciente", patientId] });
                setViewingRespuesta(null);
                onUpdate?.();
              }}
              onCancel={() => setViewingRespuesta(null)}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Confirmar eliminación */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este registro?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deleteId)} className="bg-red-500 hover:bg-red-600">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}

// Sub-componente para ver/completar una respuesta existente cargando el formulario base
function ViewRespuestaWrapper({ respuesta, patientId, patientName, onSuccess, onCancel }) {
  const { data: formularios = [], isLoading } = useQuery({
    queryKey: ["formulario_by_id", respuesta.formulario_id],
    queryFn: () => base44.entities.Formulario.filter({ id: respuesta.formulario_id }),
    enabled: !!respuesta.formulario_id,
  });

  const formulario = formularios[0];

  if (isLoading) return <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>;
  if (!formulario) return <p className="text-slate-500 text-center py-8">No se encontró la plantilla del formulario.</p>;

  return (
    <DiligenciarFormulario
      formulario={formulario}
      entidadTipo="Paciente"
      entidadId={patientId}
      entidadNombre={patientName}
      respuestaExistente={respuesta}
      onSuccess={onSuccess}
      onCancel={onCancel}
    />
  );
}