import React, { useState, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { ClipboardCheck, Save, Loader2, Plus, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";

const TREATMENT_AREAS_BY_ZONE = [
  {
    zone: "Rostro",
    areas: ["Rostro completo", "Frente", "Entrecejo", "Contorno de ojos", "Pómulos", "Nariz", "Labios", "Mentón", "Papada"]
  },
  {
    zone: "Cuello y escote",
    areas: ["Cuello", "Escote"]
  },
  {
    zone: "Tronco superior",
    areas: ["Brazos", "Espalda", "Escápulas"]
  },
  {
    zone: "Tronco medio",
    areas: ["Abdomen", "Flancos", "Cintura"]
  },
  {
    zone: "Tronco inferior",
    areas: ["Glúteos", "Cadera"]
  },
  {
    zone: "Piernas",
    areas: ["Muslos", "Rodillas", "Piernas", "Pantorrillas"]
  }
];

const ALL_TREATMENT_AREAS = TREATMENT_AREAS_BY_ZONE.flatMap(z => z.areas);

export default function InitialAssessmentSection({ patientId, assessment, onUpdate, professionalName, onSave }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [formData, setFormData] = useState({
    consultation_reason: "",
    patient_expectation: "",
    professional_evaluation: "",
    skin_type: "",
    body_biotype: "",
    treatment_areas: [],
    aesthetic_diagnosis: "",
    contraindications: "",
    initial_recommendations: "",
    assessment_date: format(new Date(), "yyyy-MM-dd"),
    professional_name: professionalName || ""
  });

  useEffect(() => {
    if (assessment) {
      setFormData({
        consultation_reason: assessment.consultation_reason || "",
        patient_expectation: assessment.patient_expectation || "",
        professional_evaluation: assessment.professional_evaluation || "",
        skin_type: assessment.skin_type || "",
        body_biotype: assessment.body_biotype || "",
        treatment_areas: assessment.treatment_areas || [],
        aesthetic_diagnosis: assessment.aesthetic_diagnosis || "",
        contraindications: assessment.contraindications || "",
        initial_recommendations: assessment.initial_recommendations || "",
        assessment_date: assessment.assessment_date || format(new Date(), "yyyy-MM-dd"),
        professional_name: assessment.professional_name || professionalName || ""
      });
    }
  }, [assessment, professionalName]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (assessment?.id) {
        return base44.entities.InitialAssessment.update(assessment.id, data);
      } else {
        return base44.entities.InitialAssessment.create({ ...data, patient_id: patientId, ...tenantScope });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["initialAssessment", patientId] });
      onUpdate?.();
      onSave?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const handleAreaChange = (area, checked) => {
    setFormData(prev => ({
      ...prev,
      treatment_areas: checked
        ? [...prev.treatment_areas, area]
        : prev.treatment_areas.filter(a => a !== area)
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-teal-600" />
            Valoración Inicial
          </h3>

          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-700">Fecha de valoración</Label>
                <Input
                  type="date"
                  value={formData.assessment_date}
                  onChange={(e) => setFormData(prev => ({ ...prev, assessment_date: e.target.value }))}
                  className="mt-2 rounded-xl"
                />
              </div>
              <div>
                <Label className="text-slate-700">Profesional</Label>
                <Input
                  value={formData.professional_name}
                  onChange={(e) => setFormData(prev => ({ ...prev, professional_name: e.target.value }))}
                  placeholder="Nombre del profesional"
                  className="mt-2 rounded-xl"
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700">Motivo de consulta</Label>
              <Textarea
                value={formData.consultation_reason}
                onChange={(e) => setFormData(prev => ({ ...prev, consultation_reason: e.target.value }))}
                placeholder="¿Qué lo/la trae a la consulta?"
                className="mt-2 rounded-xl"
                rows={3}
              />
            </div>

            <div>
              <Label className="text-slate-700">Expectativa del paciente</Label>
              <Textarea
                value={formData.patient_expectation}
                onChange={(e) => setFormData(prev => ({ ...prev, patient_expectation: e.target.value }))}
                placeholder="¿Qué espera lograr con el tratamiento?"
                className="mt-2 rounded-xl"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-slate-700">Tipo de piel</Label>
                <Select
                  value={formData.skin_type}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, skin_type: value }))}
                >
                  <SelectTrigger className="mt-2 rounded-xl">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Normal">Normal</SelectItem>
                    <SelectItem value="Seca">Seca</SelectItem>
                    <SelectItem value="Grasa">Grasa</SelectItem>
                    <SelectItem value="Mixta">Mixta</SelectItem>
                    <SelectItem value="Sensible">Sensible</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-slate-700">Biotipo corporal</Label>
                <Select
                  value={formData.body_biotype}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, body_biotype: value }))}
                >
                  <SelectTrigger className="mt-2 rounded-xl">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ectomorfo">Ectomorfo — delgado, huesos finos, metabolismo rápido</SelectItem>
                    <SelectItem value="Mesomorfo">Mesomorfo — musculoso, atlético, gana músculo fácilmente</SelectItem>
                    <SelectItem value="Endomorfo">Endomorfo — tendencia a acumular grasa, metabolismo lento</SelectItem>
                    <SelectItem value="Mixto">Mixto — combinación de características de varios biotipos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-slate-700 mb-3 block">Zonas a tratar</Label>
              <div className="space-y-4">
                {TREATMENT_AREAS_BY_ZONE.map(({ zone, areas }) => (
                  <div key={zone}>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">{zone}</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {areas.map((area) => (
                        <div key={area} className="flex items-center space-x-2">
                          <Checkbox
                            id={area}
                            checked={formData.treatment_areas.includes(area)}
                            onCheckedChange={(checked) => handleAreaChange(area, checked)}
                          />
                          <label htmlFor={area} className="text-sm text-slate-600 cursor-pointer">
                            {area}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {formData.treatment_areas.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  {formData.treatment_areas.map((area) => (
                    <Badge key={area} variant="secondary" className="bg-teal-100 text-teal-700">
                      {area}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div>
              <Label className="text-slate-700">Evaluación del profesional</Label>
              <Textarea
                value={formData.professional_evaluation}
                onChange={(e) => setFormData(prev => ({ ...prev, professional_evaluation: e.target.value }))}
                placeholder="Observaciones del profesional..."
                className="mt-2 rounded-xl"
                rows={3}
              />
            </div>

            <div>
              <Label className="text-slate-700">Diagnóstico estético</Label>
              <Textarea
                value={formData.aesthetic_diagnosis}
                onChange={(e) => setFormData(prev => ({ ...prev, aesthetic_diagnosis: e.target.value }))}
                placeholder="Diagnóstico estético inicial..."
                className="mt-2 rounded-xl"
                rows={3}
              />
            </div>

            <div>
              <Label className="text-slate-700">Contraindicaciones</Label>
              <Textarea
                value={formData.contraindications}
                onChange={(e) => setFormData(prev => ({ ...prev, contraindications: e.target.value }))}
                placeholder="Contraindicaciones identificadas..."
                className="mt-2 rounded-xl"
                rows={2}
              />
            </div>

            <div>
              <Label className="text-slate-700">Recomendaciones iniciales</Label>
              <Textarea
                value={formData.initial_recommendations}
                onChange={(e) => setFormData(prev => ({ ...prev, initial_recommendations: e.target.value }))}
                placeholder="Recomendaciones para el paciente..."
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
            Guardar Valoración
          </Button>
        </div>
      </form>
    </motion.div>
  );
}