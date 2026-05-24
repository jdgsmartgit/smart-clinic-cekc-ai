import React, { useState, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Heart, Save, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const PATHOLOGIES = [
  "Diabetes",
  "Hipertensión",
  "Cardiopatía",
  "Enfermedad renal",
  "Enfermedad hepática",
  "Cáncer",
  "VIH/SIDA",
  "Epilepsia",
  "Asma",
  "Artritis",
  "Problemas de coagulación",
  "Enfermedad tiroidea",
  "Dermatitis",
  "Psoriasis",
  "Lupus",
  "Ninguna"
];

export default function MedicalHistorySection({ patientId, medicalHistory, onUpdate, onSave }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [formData, setFormData] = useState({
    pathologies: [],
    pathologies_notes: "",
    surgical_history: "",
    allergies: "",
    current_medications: "",
    previous_aesthetic_history: "",
    pregnancy_lactation: "No aplica",
    has_pacemaker: false,
    has_metal_prosthesis: false,
    clinical_observations: ""
  });

  useEffect(() => {
    if (medicalHistory) {
      setFormData({
        pathologies: medicalHistory.pathologies || [],
        pathologies_notes: medicalHistory.pathologies_notes || "",
        surgical_history: medicalHistory.surgical_history || "",
        allergies: medicalHistory.allergies || "",
        current_medications: medicalHistory.current_medications || "",
        previous_aesthetic_history: medicalHistory.previous_aesthetic_history || "",
        pregnancy_lactation: medicalHistory.pregnancy_lactation || "No aplica",
        has_pacemaker: medicalHistory.has_pacemaker || false,
        has_metal_prosthesis: medicalHistory.has_metal_prosthesis || false,
        clinical_observations: medicalHistory.clinical_observations || ""
      });
    }
  }, [medicalHistory]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (medicalHistory?.id) {
        return base44.entities.MedicalHistory.update(medicalHistory.id, data);
      } else {
        return base44.entities.MedicalHistory.create({ ...data, patient_id: patientId, ...tenantScope });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["medicalHistory", patientId] });
      onUpdate?.();
      onSave?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const handlePathologyChange = (pathology, checked) => {
    setFormData(prev => ({
      ...prev,
      pathologies: checked
        ? [...prev.pathologies, pathology]
        : prev.pathologies.filter(p => p !== pathology)
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  const hasAlerts = formData.has_pacemaker || formData.has_metal_prosthesis || formData.allergies;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {hasAlerts && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-medium text-amber-800">Alertas Importantes</h4>
              <ul className="text-sm text-amber-700 mt-1 space-y-1">
                {formData.has_pacemaker && <li>• Tiene marcapasos</li>}
                {formData.has_metal_prosthesis && <li>• Tiene prótesis metálicas</li>}
                {formData.allergies && <li>• Alergias: {formData.allergies}</li>}
              </ul>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-500" />
            Antecedentes Personales
          </h3>

          <div className="space-y-6">
            <div>
              <Label className="text-slate-700 mb-3 block">Patologías</Label>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {PATHOLOGIES.map((pathology) => (
                  <div key={pathology} className="flex items-center space-x-2">
                    <Checkbox
                      id={pathology}
                      checked={formData.pathologies.includes(pathology)}
                      onCheckedChange={(checked) => handlePathologyChange(pathology, checked)}
                    />
                    <label htmlFor={pathology} className="text-sm text-slate-600 cursor-pointer">
                      {pathology}
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-slate-700">Notas sobre patologías</Label>
              <Textarea
                value={formData.pathologies_notes}
                onChange={(e) => setFormData(prev => ({ ...prev, pathologies_notes: e.target.value }))}
                placeholder="Detalles adicionales sobre las patologías..."
                className="mt-2 rounded-xl"
                rows={2}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-700">Antecedentes quirúrgicos</Label>
                <Textarea
                  value={formData.surgical_history}
                  onChange={(e) => setFormData(prev => ({ ...prev, surgical_history: e.target.value }))}
                  placeholder="Cirugías previas..."
                  className="mt-2 rounded-xl"
                  rows={3}
                />
              </div>

              <div>
                <Label className="text-slate-700">Alergias</Label>
                <Textarea
                  value={formData.allergies}
                  onChange={(e) => setFormData(prev => ({ ...prev, allergies: e.target.value }))}
                  placeholder="Alergias conocidas..."
                  className="mt-2 rounded-xl"
                  rows={3}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-700">Medicamentos actuales</Label>
                <Textarea
                  value={formData.current_medications}
                  onChange={(e) => setFormData(prev => ({ ...prev, current_medications: e.target.value }))}
                  placeholder="Medicamentos que toma actualmente..."
                  className="mt-2 rounded-xl"
                  rows={3}
                />
              </div>

              <div>
                <Label className="text-slate-700">Antecedentes estéticos previos</Label>
                <Textarea
                  value={formData.previous_aesthetic_history}
                  onChange={(e) => setFormData(prev => ({ ...prev, previous_aesthetic_history: e.target.value }))}
                  placeholder="Tratamientos estéticos anteriores..."
                  className="mt-2 rounded-xl"
                  rows={3}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label className="text-slate-700">Embarazo / Lactancia</Label>
                <Select
                  value={formData.pregnancy_lactation}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, pregnancy_lactation: value }))}
                >
                  <SelectTrigger className="mt-2 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="No aplica">No aplica</SelectItem>
                    <SelectItem value="Embarazo">Embarazo</SelectItem>
                    <SelectItem value="Lactancia">Lactancia</SelectItem>
                    <SelectItem value="Ninguno">Ninguno</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                <Label className="text-slate-700">Marcapasos</Label>
                <Switch
                  checked={formData.has_pacemaker}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, has_pacemaker: checked }))}
                />
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                <Label className="text-slate-700">Prótesis metálicas</Label>
                <Switch
                  checked={formData.has_metal_prosthesis}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, has_metal_prosthesis: checked }))}
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700">Observaciones clínicas</Label>
              <Textarea
                value={formData.clinical_observations}
                onChange={(e) => setFormData(prev => ({ ...prev, clinical_observations: e.target.value }))}
                placeholder="Observaciones generales..."
                className="mt-2 rounded-xl"
                rows={3}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={saveMutation.isPending}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl h-11 px-6"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
            ) : (
              <Save className="w-5 h-5 mr-2" />
            )}
            Guardar Antecedentes
          </Button>
        </div>
      </form>
    </motion.div>
  );
}