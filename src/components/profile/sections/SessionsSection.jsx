import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { CalendarDays, Save, Loader2, Plus, CheckCircle } from "lucide-react";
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
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function SessionsSection({ patientId, sessions = [], treatments = [], onUpdate, onTreatmentsUpdate, professionalName }) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    treatment_plan_id: "",
    session_date: format(new Date(), "yyyy-MM-dd"),
    session_number: 1,
    procedure_performed: "",
    equipment_used: "",
    products_used: "",
    patient_reaction: "",
    observed_changes: "",
    post_session_recommendations: "",
    professional_name: professionalName || "",
    professional_signature: false
  });

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const cleanData = {
        ...data,
        patient_id: patientId,
        session_number: parseInt(data.session_number),
        equipment_used: data.equipment_used ? data.equipment_used.split(",").map(s => s.trim()) : [],
        products_used: data.products_used ? data.products_used.split(",").map(s => s.trim()) : []
      };
      return base44.entities.SessionEvolution.create(cleanData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions", patientId] });
      queryClient.invalidateQueries({ queryKey: ["treatments", patientId] });
      toast.success("Sesión registrada");
      setIsOpen(false);
      resetForm();
      onUpdate?.();
      onTreatmentsUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const resetForm = () => {
    setFormData({
      treatment_plan_id: "",
      session_date: format(new Date(), "yyyy-MM-dd"),
      session_number: 1,
      procedure_performed: "",
      equipment_used: "",
      products_used: "",
      patient_reaction: "",
      observed_changes: "",
      post_session_recommendations: "",
      professional_name: professionalName || "",
      professional_signature: false
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  const getTreatmentName = (treatmentId) => {
    const treatment = treatments.find(t => t.id === treatmentId);
    return treatment?.treatment_name || "Sin tratamiento asignado";
  };

  const sortedSessions = [...sessions].sort((a, b) => 
    new Date(b.session_date) - new Date(a.session_date)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-teal-600" />
            Evolución por Sesión
          </h3>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Registrar Sesión
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Registrar Nueva Sesión</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Fecha de sesión</Label>
                    <Input
                      type="date"
                      value={formData.session_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, session_date: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Número de sesión</Label>
                    <Input
                      type="number"
                      min="1"
                      value={formData.session_number}
                      onChange={(e) => setFormData(prev => ({ ...prev, session_number: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                {treatments.length > 0 && (
                  <div>
                    <Label>Tratamiento asociado</Label>
                    <Select
                      value={formData.treatment_plan_id}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, treatment_plan_id: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar tratamiento" />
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
                  <Label>Procedimiento realizado</Label>
                  <Textarea
                    value={formData.procedure_performed}
                    onChange={(e) => setFormData(prev => ({ ...prev, procedure_performed: e.target.value }))}
                    placeholder="Describe el procedimiento realizado..."
                    className="mt-1 rounded-xl"
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Aparatología utilizada</Label>
                    <Input
                      value={formData.equipment_used}
                      onChange={(e) => setFormData(prev => ({ ...prev, equipment_used: e.target.value }))}
                      placeholder="Separar por comas"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Productos utilizados</Label>
                    <Input
                      value={formData.products_used}
                      onChange={(e) => setFormData(prev => ({ ...prev, products_used: e.target.value }))}
                      placeholder="Separar por comas"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <Label>Reacción del paciente</Label>
                  <Textarea
                    value={formData.patient_reaction}
                    onChange={(e) => setFormData(prev => ({ ...prev, patient_reaction: e.target.value }))}
                    placeholder="¿Cómo reaccionó el paciente durante y después del procedimiento?"
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div>
                  <Label>Cambios observados</Label>
                  <Textarea
                    value={formData.observed_changes}
                    onChange={(e) => setFormData(prev => ({ ...prev, observed_changes: e.target.value }))}
                    placeholder="Mejoras o cambios notados..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div>
                  <Label>Recomendaciones post sesión</Label>
                  <Textarea
                    value={formData.post_session_recommendations}
                    onChange={(e) => setFormData(prev => ({ ...prev, post_session_recommendations: e.target.value }))}
                    placeholder="Indicaciones para el paciente..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Profesional</Label>
                    <Input
                      value={formData.professional_name}
                      onChange={(e) => setFormData(prev => ({ ...prev, professional_name: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div className="flex items-center gap-3 mt-6">
                    <Checkbox
                      id="signature"
                      checked={formData.professional_signature}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, professional_signature: checked }))}
                    />
                    <label htmlFor="signature" className="text-sm text-slate-600 cursor-pointer">
                      Firmar sesión
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Guardar Sesión
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {sortedSessions.length === 0 ? (
          <div className="text-center py-12">
            <CalendarDays className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay sesiones registradas</p>
          </div>
        ) : (
          <div className="space-y-4">
            {sortedSessions.map((session) => (
              <div
                key={session.id}
                className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-100 to-teal-200 flex items-center justify-center">
                      <span className="font-bold text-teal-700">{session.session_number}</span>
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-800">Sesión #{session.session_number}</h4>
                      <p className="text-sm text-slate-500">
                        {format(new Date(session.session_date), "d 'de' MMMM 'de' yyyy", { locale: es })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {session.treatment_plan_id && (
                      <Badge variant="secondary" className="bg-slate-100">
                        {getTreatmentName(session.treatment_plan_id)}
                      </Badge>
                    )}
                    {session.professional_signature && (
                      <Badge className="bg-green-100 text-green-700">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Firmado
                      </Badge>
                    )}
                  </div>
                </div>

                {session.procedure_performed && (
                  <div className="mb-3">
                    <p className="text-sm font-medium text-slate-600">Procedimiento:</p>
                    <p className="text-sm text-slate-700">{session.procedure_performed}</p>
                  </div>
                )}

                {session.observed_changes && (
                  <div className="mb-3">
                    <p className="text-sm font-medium text-slate-600">Cambios observados:</p>
                    <p className="text-sm text-slate-700">{session.observed_changes}</p>
                  </div>
                )}

                {session.professional_name && (
                  <div className="pt-3 border-t border-slate-100 text-sm text-slate-500">
                    Realizado por: {session.professional_name}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}