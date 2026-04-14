import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Save, Eye, Loader2, CheckCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import FormularioConstructor from "./FormularioConstructor";
import FormularioPreview from "./FormularioPreview";

const TIPOS = [
  "Consentimiento informado","Encuesta de satisfacción","Formulario clínico",
  "Prueba cutánea","Prueba de alergias","Evaluación técnica",
  "Examen teórico","Evaluación práctica","Checklist clínico",
  "Formulario administrativo","Formulario personalizado"
];
const APLICA_OPTIONS = ["Paciente","Colaborador","Proveedor","Otro"];

const emptyForm = {
  nombre_formulario: "", descripcion: "", tipo_formulario: "",
  aplica_a: ["Paciente"], version: "1.0", estado: "Borrador",
  secciones: [], requiere_firma: false, es_evaluacion: false, meta_aprobacion: ""
};

export default function FormularioEditor({ formularioExistente = null, onBack }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(formularioExistente ? {
    ...formularioExistente,
    meta_aprobacion: formularioExistente.meta_aprobacion || ""
  } : emptyForm);
  const [showPreview, setShowPreview] = useState(false);
  const [activeTab, setActiveTab] = useState("config");

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const payload = {
        ...data,
        meta_aprobacion: data.meta_aprobacion ? parseFloat(data.meta_aprobacion) : undefined,
      };
      if (formularioExistente?.id) {
        return base44.entities.Formulario.update(formularioExistente.id, payload);
      }
      return base44.entities.Formulario.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["formularios"] });
      toast.success(formularioExistente ? "Formulario actualizado" : "Formulario creado");
      onBack();
    },
    onError: () => toast.error("Error al guardar")
  });

  const toggleAplica = (opt) => {
    const current = form.aplica_a || [];
    if (current.includes(opt)) {
      setForm(p => ({ ...p, aplica_a: current.filter(x => x !== opt) }));
    } else {
      setForm(p => ({ ...p, aplica_a: [...current, opt] }));
    }
  };

  const tabs = [
    { id: "config", label: "Configuración" },
    { id: "constructor", label: "Constructor" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} className="rounded-xl">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-slate-800">
            {formularioExistente ? "Editar formulario" : "Nuevo formulario"}
          </h2>
          {form.nombre_formulario && <p className="text-sm text-slate-500 mt-0.5">{form.nombre_formulario}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowPreview(true)} className="rounded-xl gap-2">
            <Eye className="w-4 h-4" /> Vista previa
          </Button>
          <Button onClick={() => saveMutation.mutate(form)} disabled={saveMutation.isPending || !form.nombre_formulario || !form.tipo_formulario} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2">
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === t.id ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "config" && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5">
          <div className="grid grid-cols-2 gap-5">
            <div className="col-span-2">
              <Label>Nombre del formulario *</Label>
              <Input value={form.nombre_formulario} onChange={e => setForm(p => ({ ...p, nombre_formulario: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Consentimiento informado general" />
            </div>
            <div className="col-span-2">
              <Label>Descripción</Label>
              <Textarea value={form.descripcion || ""} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" rows={2} placeholder="Describe el propósito del formulario..." />
            </div>
            <div>
              <Label>Tipo de formulario *</Label>
              <Select value={form.tipo_formulario} onValueChange={v => setForm(p => ({ ...p, tipo_formulario: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger>
                <SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Estado</Label>
              <Select value={form.estado} onValueChange={v => setForm(p => ({ ...p, estado: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Borrador">Borrador</SelectItem>
                  <SelectItem value="Activo">Activo</SelectItem>
                  <SelectItem value="Inactivo">Inactivo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Versión</Label>
              <Input value={form.version || "1.0"} onChange={e => setForm(p => ({ ...p, version: e.target.value }))} className="mt-1 rounded-xl" placeholder="1.0" />
            </div>
          </div>

          {/* Aplica a */}
          <div>
            <Label className="mb-2 block">Aplica a</Label>
            <div className="flex gap-2 flex-wrap">
              {APLICA_OPTIONS.map(opt => {
                const selected = (form.aplica_a || []).includes(opt);
                return (
                  <button key={opt} type="button" onClick={() => toggleAplica(opt)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${selected ? "bg-teal-500 text-white border-teal-500" : "border-slate-200 text-slate-600 hover:border-teal-300"}`}>
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opciones */}
          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div>
                <p className="text-sm font-medium text-blue-800">✍️ Firma del paciente</p>
                <p className="text-xs text-blue-600">Requiere firma del paciente</p>
              </div>
              <Switch checked={!!form.requiere_firma} onCheckedChange={v => setForm(p => ({ ...p, requiere_firma: v }))} />
            </div>
            <div className="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-xl">
              <div>
                <p className="text-sm font-medium text-green-800">🩺 Firma del profesional</p>
                <p className="text-xs text-green-600">Requiere firma del profesional</p>
              </div>
              <Switch checked={!!form.requiere_firma_profesional} onCheckedChange={v => setForm(p => ({ ...p, requiere_firma_profesional: v }))} />
            </div>
            <div className="flex items-center justify-between p-4 bg-orange-50 border border-orange-200 rounded-xl">
              <div>
                <p className="text-sm font-medium text-orange-800">👤 Firma testigo / proveedor</p>
                <p className="text-xs text-orange-600">Requiere firma de testigo o proveedor</p>
              </div>
              <Switch checked={!!form.requiere_firma_testigo} onCheckedChange={v => setForm(p => ({ ...p, requiere_firma_testigo: v }))} />
            </div>
            <div className="flex items-center justify-between p-4 bg-purple-50 border border-purple-200 rounded-xl">
              <div>
                <p className="text-sm font-medium text-purple-800">Es evaluación con puntaje</p>
                <p className="text-xs text-purple-600">Calcula puntaje y resultado</p>
              </div>
              <Switch checked={!!form.es_evaluacion} onCheckedChange={v => setForm(p => ({ ...p, es_evaluacion: v }))} />
            </div>
          </div>

          {form.es_evaluacion && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
              <Label className="text-purple-800">Meta de aprobación (%)</Label>
              <Input type="number" min="0" max="100" value={form.meta_aprobacion || ""} onChange={e => setForm(p => ({ ...p, meta_aprobacion: e.target.value }))} className="mt-1 rounded-lg w-40" placeholder="Ej: 80" />
              <p className="text-xs text-purple-600 mt-1">Porcentaje mínimo para aprobar. Ej: 80 = 80%</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "constructor" && (
        <FormularioConstructor
          secciones={form.secciones || []}
          onChange={(secciones) => setForm(p => ({ ...p, secciones }))}
          esEvaluacion={!!form.es_evaluacion}
        />
      )}

      {/* Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Vista previa — {form.nombre_formulario}</DialogTitle></DialogHeader>
          <FormularioPreview formulario={form} />
        </DialogContent>
      </Dialog>
    </div>
  );
}