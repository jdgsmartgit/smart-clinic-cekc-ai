import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { FileCheck, Save, Loader2, Plus, CheckCircle, AlertCircle, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";

const consentTypes = [
  "General",
  "Tratamiento facial",
  "Tratamiento corporal",
  "Sueroterapia",
  "Médico-estético",
  "Uso de imagen"
];

export default function ConsentsSection({ patientId, consents = [], treatments = [], patientName, onUpdate }) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [formData, setFormData] = useState({
    consent_type: "",
    treatment_plan_id: "",
    consent_date: formatBogota(new Date(), "yyyy-MM-dd"),
    digital_acceptance: false,
    signature_name: patientName || "",
    notes: ""
  });

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId };
      return editingId
        ? base44.entities.Consent.update(editingId, payload)
        : base44.entities.Consent.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consents", patientId] });
      toast.success(editingId ? "Consentimiento actualizado" : "Consentimiento guardado");
      setIsOpen(false);
      setEditingId(null);
      resetForm();
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Consent.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["consents", patientId] });
      toast.success("Consentimiento eliminado");
      setDeleteId(null);
      onUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const openEdit = (c) => {
    setEditingId(c.id);
    setFormData({ consent_type: c.consent_type || "", treatment_plan_id: c.treatment_plan_id || "", consent_date: c.consent_date || formatBogota(new Date(), "yyyy-MM-dd"), digital_acceptance: c.digital_acceptance || false, signature_name: c.signature_name || "", notes: c.notes || "" });
    setIsOpen(true);
  };

  const resetForm = () => {
    setFormData({
      consent_type: "",
      treatment_plan_id: "",
      consent_date: formatBogota(new Date(), "yyyy-MM-dd"),
      digital_acceptance: false,
      signature_name: patientName || "",
      notes: ""
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.consent_type || !formData.digital_acceptance) {
      toast.error("Selecciona el tipo de consentimiento y acepta digitalmente");
      return;
    }
    saveMutation.mutate(formData);
  };

  const getTreatmentName = (treatmentId) => {
    const treatment = treatments.find(t => t.id === treatmentId);
    return treatment?.treatment_name || "";
  };

  const sortedConsents = [...consents].sort((a, b) => 
    new Date(b.consent_date) - new Date(a.consent_date)
  );

  // Check if general consent exists
  const hasGeneralConsent = consents.some(c => c.consent_type === "General" && c.digital_acceptance);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {!hasGeneralConsent && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-amber-800">Consentimiento General Pendiente</h4>
            <p className="text-sm text-amber-700 mt-1">
              El paciente aún no ha firmado el consentimiento general. Es recomendable obtenerlo antes de iniciar tratamientos.
            </p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-teal-600" />
            Consentimientos Informados
          </h3>
          <Dialog open={isOpen} onOpenChange={(o) => { if (!o) { setIsOpen(false); setEditingId(null); resetForm(); } }}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Nuevo Consentimiento
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{editingId ? "Editar Consentimiento" : "Registrar Consentimiento"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div>
                  <Label>Tipo de consentimiento *</Label>
                  <Select
                    value={formData.consent_type}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, consent_type: value }))}
                  >
                    <SelectTrigger className="mt-1 rounded-xl">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      {consentTypes.map((type) => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {treatments.length > 0 && formData.consent_type !== "General" && formData.consent_type !== "Uso de imagen" && (
                  <div>
                    <Label>Tratamiento asociado</Label>
                    <Select
                      value={formData.treatment_plan_id}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, treatment_plan_id: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar (opcional)" />
                      </SelectTrigger>
                      <SelectContent>
                        {treatments.map((t) => (
                          <SelectItem key={t.id} value={t.id}>{t.treatment_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div>
                  <Label>Fecha del consentimiento</Label>
                  <Input
                    type="date"
                    value={formData.consent_date}
                    onChange={(e) => setFormData(prev => ({ ...prev, consent_date: e.target.value }))}
                    className="mt-1 rounded-xl"
                  />
                </div>

                <div>
                  <Label>Nombre de quien firma</Label>
                  <Input
                    value={formData.signature_name}
                    onChange={(e) => setFormData(prev => ({ ...prev, signature_name: e.target.value }))}
                    placeholder="Nombre completo"
                    className="mt-1 rounded-xl"
                  />
                </div>

                <div>
                  <Label>Notas adicionales</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Observaciones..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="bg-slate-50 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="digital_acceptance"
                      checked={formData.digital_acceptance}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, digital_acceptance: checked }))}
                    />
                    <div>
                      <label htmlFor="digital_acceptance" className="text-sm font-medium text-slate-700 cursor-pointer">
                        Aceptación Digital *
                      </label>
                      <p className="text-xs text-slate-500 mt-1">
                        El paciente ha leído, entendido y acepta los términos del consentimiento informado.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending || !formData.digital_acceptance} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    {editingId ? "Actualizar" : "Guardar"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {sortedConsents.length === 0 ? (
          <div className="text-center py-12">
            <FileCheck className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay consentimientos registrados</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedConsents.map((consent) => (
              <div
                key={consent.id}
                className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors flex items-center justify-between"
              >
                <div className="flex items-start gap-4 flex-1">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${consent.digital_acceptance ? 'bg-green-100' : 'bg-slate-100'}`}>
                    {consent.digital_acceptance ? (
                      <CheckCircle className="w-5 h-5 text-green-600" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium text-slate-800">{consent.consent_type}</h4>
                      {consent.digital_acceptance && (
                        <Badge className="bg-green-100 text-green-700 text-xs">Firmado</Badge>
                      )}
                    </div>
                    <p className="text-sm text-slate-500">
                      {formatBogota(consent.consent_date, "d 'de' MMMM 'de' yyyy", { locale: es })}
                      {consent.signature_name && <span> • {consent.signature_name}</span>}
                    </p>
                    {consent.treatment_plan_id && (
                      <p className="text-xs text-slate-400 mt-1">
                        Tratamiento: {getTreatmentName(consent.treatment_plan_id)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 ml-2">
                  <button onClick={() => openEdit(consent)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600 transition-colors" title="Editar"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => setDeleteId(consent.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors" title="Eliminar"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar consentimiento?</AlertDialogTitle>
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