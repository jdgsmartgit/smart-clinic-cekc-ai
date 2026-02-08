import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Sparkles, Save, Loader2, Plus, Calendar, User, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const treatmentTypeColors = {
  "Facial": "bg-pink-100 text-pink-700",
  "Corporal": "bg-purple-100 text-purple-700",
  "Sueroterapia": "bg-blue-100 text-blue-700",
  "Médico-estético": "bg-teal-100 text-teal-700",
  "Combinado": "bg-amber-100 text-amber-700"
};

const statusColors = {
  "Activo": "bg-green-100 text-green-700",
  "Completado": "bg-blue-100 text-blue-700",
  "Pausado": "bg-yellow-100 text-yellow-700",
  "Cancelado": "bg-red-100 text-red-700"
};

export default function TreatmentsSection({ patientId, treatments = [], sessions = [], onUpdate, professionalName }) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    treatment_name: "",
    treatment_type: "",
    objective: "",
    total_sessions: "",
    frequency: "",
    equipment_used: "",
    products_used: "",
    home_recommendations: "",
    start_date: format(new Date(), "yyyy-MM-dd"),
    end_date: "",
    responsible_professional: professionalName || "",
    status: "Activo",
    completed_sessions: 0
  });

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const cleanData = {
        ...data,
        patient_id: patientId,
        total_sessions: data.total_sessions ? parseInt(data.total_sessions) : null,
        equipment_used: data.equipment_used ? data.equipment_used.split(",").map(s => s.trim()) : [],
        products_used: data.products_used ? data.products_used.split(",").map(s => s.trim()) : []
      };
      return base44.entities.TreatmentPlan.create(cleanData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["treatments", patientId] });
      toast.success("Tratamiento creado");
      setIsOpen(false);
      resetForm();
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const resetForm = () => {
    setFormData({
      treatment_name: "",
      treatment_type: "",
      objective: "",
      total_sessions: "",
      frequency: "",
      equipment_used: "",
      products_used: "",
      home_recommendations: "",
      start_date: format(new Date(), "yyyy-MM-dd"),
      end_date: "",
      responsible_professional: professionalName || "",
      status: "Activo",
      completed_sessions: 0
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.treatment_name || !formData.treatment_type) {
      toast.error("Completa los campos obligatorios");
      return;
    }
    saveMutation.mutate(formData);
  };

  const getCompletedSessions = (treatmentId) => {
    return sessions.filter(s => s.treatment_plan_id === treatmentId).length;
  };

  const getProgress = (treatmentId, total) => {
    if (!total) return 0;
    const completed = getCompletedSessions(treatmentId);
    return Math.round((completed / total) * 100);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-600" />
            Planes de Tratamiento
          </h3>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Nuevo Tratamiento
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Crear Plan de Tratamiento</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Nombre del tratamiento *</Label>
                    <Input
                      value={formData.treatment_name}
                      onChange={(e) => setFormData(prev => ({ ...prev, treatment_name: e.target.value }))}
                      placeholder="Ej: Radiofrecuencia Facial"
                      className="mt-1 rounded-xl"
                      required
                    />
                  </div>
                  <div>
                    <Label>Tipo de tratamiento *</Label>
                    <Select
                      value={formData.treatment_type}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, treatment_type: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Facial">Facial</SelectItem>
                        <SelectItem value="Corporal">Corporal</SelectItem>
                        <SelectItem value="Sueroterapia">Sueroterapia</SelectItem>
                        <SelectItem value="Médico-estético">Médico-estético</SelectItem>
                        <SelectItem value="Combinado">Combinado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>Objetivo del tratamiento</Label>
                  <Textarea
                    value={formData.objective}
                    onChange={(e) => setFormData(prev => ({ ...prev, objective: e.target.value }))}
                    placeholder="¿Qué se busca lograr con este tratamiento?"
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Número de sesiones</Label>
                    <Input
                      type="number"
                      value={formData.total_sessions}
                      onChange={(e) => setFormData(prev => ({ ...prev, total_sessions: e.target.value }))}
                      placeholder="Ej: 10"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Frecuencia</Label>
                    <Input
                      value={formData.frequency}
                      onChange={(e) => setFormData(prev => ({ ...prev, frequency: e.target.value }))}
                      placeholder="Ej: 2 veces por semana"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <Label>Aparatología utilizada</Label>
                  <Input
                    value={formData.equipment_used}
                    onChange={(e) => setFormData(prev => ({ ...prev, equipment_used: e.target.value }))}
                    placeholder="Separar por comas: Radiofrecuencia, Ultrasonido"
                    className="mt-1 rounded-xl"
                  />
                </div>

                <div>
                  <Label>Productos utilizados</Label>
                  <Input
                    value={formData.products_used}
                    onChange={(e) => setFormData(prev => ({ ...prev, products_used: e.target.value }))}
                    placeholder="Separar por comas: Sérum Vitamina C, Ácido Hialurónico"
                    className="mt-1 rounded-xl"
                  />
                </div>

                <div>
                  <Label>Recomendaciones en casa</Label>
                  <Textarea
                    value={formData.home_recommendations}
                    onChange={(e) => setFormData(prev => ({ ...prev, home_recommendations: e.target.value }))}
                    placeholder="Cuidados que debe seguir el paciente..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Fecha inicio</Label>
                    <Input
                      type="date"
                      value={formData.start_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, start_date: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Fecha fin estimada</Label>
                    <Input
                      type="date"
                      value={formData.end_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, end_date: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Profesional responsable</Label>
                    <Input
                      value={formData.responsible_professional}
                      onChange={(e) => setFormData(prev => ({ ...prev, responsible_professional: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Crear Tratamiento
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {treatments.length === 0 ? (
          <div className="text-center py-12">
            <Sparkles className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay tratamientos registrados</p>
          </div>
        ) : (
          <div className="space-y-4">
            {treatments.map((treatment) => {
              const completedSessions = getCompletedSessions(treatment.id);
              const progress = getProgress(treatment.id, treatment.total_sessions);
              return (
                <div
                  key={treatment.id}
                  className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h4 className="font-semibold text-slate-800">{treatment.treatment_name}</h4>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <Badge className={treatmentTypeColors[treatment.treatment_type] || "bg-slate-100"}>
                          {treatment.treatment_type}
                        </Badge>
                        <Badge className={statusColors[treatment.status] || "bg-slate-100"}>
                          {treatment.status}
                        </Badge>
                      </div>
                    </div>
                    {treatment.start_date && (
                      <div className="text-sm text-slate-500 flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {format(new Date(treatment.start_date), "dd/MM/yyyy")}
                      </div>
                    )}
                  </div>

                  {treatment.objective && (
                    <p className="text-sm text-slate-600 mb-3">{treatment.objective}</p>
                  )}

                  {treatment.total_sessions && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500">
                          Sesión {completedSessions} de {treatment.total_sessions}
                        </span>
                        <span className="font-medium text-teal-600">{progress}%</span>
                      </div>
                      <Progress value={progress} className="h-2" />
                    </div>
                  )}

                  {treatment.responsible_professional && (
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-sm text-slate-500">
                      <User className="w-4 h-4" />
                      {treatment.responsible_professional}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}