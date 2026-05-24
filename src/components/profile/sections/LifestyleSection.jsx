import React, { useState, useEffect } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Leaf, Save, Loader2, Droplets, Utensils, Dumbbell, Moon, Brain, Wine, Cigarette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";

export default function LifestyleSection({ patientId, lifestyle, onUpdate, onSave }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [formData, setFormData] = useState({
    diet_quality: "",
    diet_notes: "",
    daily_water_intake: "",
    physical_activity: "",
    activity_type: "",
    sleep_quality: "",
    sleep_hours: "",
    stress_level: "",
    smoking: false,
    alcohol_consumption: "",
    observations: "",
    last_updated: format(new Date(), "yyyy-MM-dd")
  });

  useEffect(() => {
    if (lifestyle) {
      setFormData({
        diet_quality: lifestyle.diet_quality || "",
        diet_notes: lifestyle.diet_notes || "",
        daily_water_intake: lifestyle.daily_water_intake || "",
        physical_activity: lifestyle.physical_activity || "",
        activity_type: lifestyle.activity_type || "",
        sleep_quality: lifestyle.sleep_quality || "",
        sleep_hours: lifestyle.sleep_hours || "",
        stress_level: lifestyle.stress_level || "",
        smoking: lifestyle.smoking || false,
        alcohol_consumption: lifestyle.alcohol_consumption || "",
        observations: lifestyle.observations || "",
        last_updated: format(new Date(), "yyyy-MM-dd")
      });
    }
  }, [lifestyle]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (lifestyle?.id) {
        return base44.entities.LifestyleHabits.update(lifestyle.id, data);
      } else {
        return base44.entities.LifestyleHabits.create({ ...data, patient_id: patientId, ...tenantScope });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lifestyle", patientId] });
      onUpdate?.();
      onSave?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(formData);
  };

  const QualityIndicator = ({ value, colors }) => {
    const colorMap = {
      "Excelente": "bg-green-100 text-green-700",
      "Buena": "bg-blue-100 text-blue-700",
      "Regular": "bg-yellow-100 text-yellow-700",
      "Deficiente": "bg-red-100 text-red-700",
      "Bajo": "bg-green-100 text-green-700",
      "Moderado": "bg-yellow-100 text-yellow-700",
      "Alto": "bg-orange-100 text-orange-700",
      "Muy alto": "bg-red-100 text-red-700"
    };
    if (!value) return null;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${colorMap[value] || 'bg-slate-100 text-slate-700'}`}>
        {value}
      </span>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
            <Leaf className="w-5 h-5 text-green-600" />
            Hábitos y Estilo de Vida
          </h3>

          <div className="space-y-6">
            {/* Alimentación */}
            <div className="p-4 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2 mb-4">
                <Utensils className="w-5 h-5 text-orange-500" />
                <h4 className="font-medium text-slate-700">Alimentación</h4>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-slate-600">Calidad de alimentación</Label>
                  <Select
                    value={formData.diet_quality}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, diet_quality: value }))}
                  >
                    <SelectTrigger className="mt-1 rounded-xl bg-white">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Excelente">Excelente</SelectItem>
                      <SelectItem value="Buena">Buena</SelectItem>
                      <SelectItem value="Regular">Regular</SelectItem>
                      <SelectItem value="Deficiente">Deficiente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-slate-600">Notas sobre alimentación</Label>
                  <Textarea
                    value={formData.diet_notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, diet_notes: e.target.value }))}
                    placeholder="Tipo de dieta, restricciones..."
                    className="mt-1 rounded-xl bg-white"
                    rows={2}
                  />
                </div>
              </div>
            </div>

            {/* Hidratación */}
            <div className="p-4 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2 mb-4">
                <Droplets className="w-5 h-5 text-blue-500" />
                <h4 className="font-medium text-slate-700">Hidratación</h4>
              </div>
              <div>
                <Label className="text-slate-600">Consumo diario de agua</Label>
                <Select
                  value={formData.daily_water_intake}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, daily_water_intake: value }))}
                >
                  <SelectTrigger className="mt-1 rounded-xl bg-white w-full md:w-1/2">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Menos de 1L">Menos de 1L</SelectItem>
                    <SelectItem value="1-2L">1-2L</SelectItem>
                    <SelectItem value="2-3L">2-3L</SelectItem>
                    <SelectItem value="Más de 3L">Más de 3L</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Actividad Física */}
            <div className="p-4 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2 mb-4">
                <Dumbbell className="w-5 h-5 text-purple-500" />
                <h4 className="font-medium text-slate-700">Actividad Física</h4>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-slate-600">Nivel de actividad</Label>
                  <Select
                    value={formData.physical_activity}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, physical_activity: value }))}
                  >
                    <SelectTrigger className="mt-1 rounded-xl bg-white">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Sedentario">Sedentario</SelectItem>
                      <SelectItem value="Leve (1-2 días/semana)">Leve (1-2 días/semana)</SelectItem>
                      <SelectItem value="Moderado (3-4 días/semana)">Moderado (3-4 días/semana)</SelectItem>
                      <SelectItem value="Intenso (5+ días/semana)">Intenso (5+ días/semana)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-slate-600">Tipo de actividad</Label>
                  <Textarea
                    value={formData.activity_type}
                    onChange={(e) => setFormData(prev => ({ ...prev, activity_type: e.target.value }))}
                    placeholder="Gimnasio, yoga, caminata..."
                    className="mt-1 rounded-xl bg-white"
                    rows={1}
                  />
                </div>
              </div>
            </div>

            {/* Sueño */}
            <div className="p-4 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2 mb-4">
                <Moon className="w-5 h-5 text-indigo-500" />
                <h4 className="font-medium text-slate-700">Sueño</h4>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-slate-600">Calidad del sueño</Label>
                  <Select
                    value={formData.sleep_quality}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, sleep_quality: value }))}
                  >
                    <SelectTrigger className="mt-1 rounded-xl bg-white">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Excelente">Excelente</SelectItem>
                      <SelectItem value="Buena">Buena</SelectItem>
                      <SelectItem value="Regular">Regular</SelectItem>
                      <SelectItem value="Deficiente">Deficiente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-slate-600">Horas de sueño</Label>
                  <Select
                    value={formData.sleep_hours}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, sleep_hours: value }))}
                  >
                    <SelectTrigger className="mt-1 rounded-xl bg-white">
                      <SelectValue placeholder="Seleccionar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Menos de 5h">Menos de 5h</SelectItem>
                      <SelectItem value="5-6h">5-6h</SelectItem>
                      <SelectItem value="6-7h">6-7h</SelectItem>
                      <SelectItem value="7-8h">7-8h</SelectItem>
                      <SelectItem value="Más de 8h">Más de 8h</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Estrés */}
            <div className="p-4 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2 mb-4">
                <Brain className="w-5 h-5 text-pink-500" />
                <h4 className="font-medium text-slate-700">Nivel de Estrés</h4>
              </div>
              <Select
                value={formData.stress_level}
                onValueChange={(value) => setFormData(prev => ({ ...prev, stress_level: value }))}
              >
                <SelectTrigger className="rounded-xl bg-white w-full md:w-1/2">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bajo">Bajo</SelectItem>
                  <SelectItem value="Moderado">Moderado</SelectItem>
                  <SelectItem value="Alto">Alto</SelectItem>
                  <SelectItem value="Muy alto">Muy alto</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Hábitos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-50 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cigarette className="w-5 h-5 text-slate-500" />
                  <Label className="text-slate-700">Fumador</Label>
                </div>
                <Switch
                  checked={formData.smoking}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, smoking: checked }))}
                />
              </div>

              <div className="p-4 bg-slate-50 rounded-xl">
                <div className="flex items-center gap-2 mb-2">
                  <Wine className="w-5 h-5 text-red-400" />
                  <Label className="text-slate-700">Consumo de alcohol</Label>
                </div>
                <Select
                  value={formData.alcohol_consumption}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, alcohol_consumption: value }))}
                >
                  <SelectTrigger className="rounded-xl bg-white">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Nunca">Nunca</SelectItem>
                    <SelectItem value="Ocasional">Ocasional</SelectItem>
                    <SelectItem value="Frecuente">Frecuente</SelectItem>
                    <SelectItem value="Diario">Diario</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Observaciones */}
            <div>
              <Label className="text-slate-700">Observaciones generales</Label>
              <Textarea
                value={formData.observations}
                onChange={(e) => setFormData(prev => ({ ...prev, observations: e.target.value }))}
                placeholder="Otras observaciones relevantes sobre el estilo de vida..."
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
            Guardar Información
          </Button>
        </div>
      </form>
    </motion.div>
  );
}