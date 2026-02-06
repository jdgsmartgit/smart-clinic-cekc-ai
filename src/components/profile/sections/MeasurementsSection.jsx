import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Ruler, Save, Loader2, Plus, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

export default function MeasurementsSection({ patientId, measurements = [], onUpdate }) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    measurement_date: format(new Date(), "yyyy-MM-dd"),
    weight: "",
    height: "",
    body_fat_percentage: "",
    muscle_mass_percentage: "",
    water_percentage: "",
    waist: "",
    hip: "",
    abdomen: "",
    arm_right: "",
    arm_left: "",
    thigh_right: "",
    thigh_left: "",
    observations: ""
  });

  const saveMutation = useMutation({
    mutationFn: (data) => base44.entities.BodyMeasurement.create({ ...data, patient_id: patientId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["measurements", patientId] });
      toast.success("Medición registrada");
      setIsOpen(false);
      resetForm();
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const resetForm = () => {
    setFormData({
      measurement_date: format(new Date(), "yyyy-MM-dd"),
      weight: "",
      height: "",
      body_fat_percentage: "",
      muscle_mass_percentage: "",
      water_percentage: "",
      waist: "",
      hip: "",
      abdomen: "",
      arm_right: "",
      arm_left: "",
      thigh_right: "",
      thigh_left: "",
      observations: ""
    });
  };

  const calculateIMC = (weight, height) => {
    if (!weight || !height) return null;
    const heightM = height / 100;
    return (weight / (heightM * heightM)).toFixed(1);
  };

  const getIMCCategory = (imc) => {
    if (!imc) return null;
    if (imc < 18.5) return { label: "Bajo peso", color: "bg-blue-100 text-blue-700" };
    if (imc < 25) return { label: "Normal", color: "bg-green-100 text-green-700" };
    if (imc < 30) return { label: "Sobrepeso", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Obesidad", color: "bg-red-100 text-red-700" };
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanData = {};
    Object.keys(formData).forEach(key => {
      if (formData[key] !== "" && formData[key] !== null) {
        cleanData[key] = key === "measurement_date" || key === "observations" 
          ? formData[key] 
          : parseFloat(formData[key]) || formData[key];
      }
    });
    saveMutation.mutate(cleanData);
  };

  const getTrend = (current, previous) => {
    if (!current || !previous) return null;
    const diff = current - previous;
    if (Math.abs(diff) < 0.1) return <Minus className="w-4 h-4 text-slate-400" />;
    if (diff > 0) return <TrendingUp className="w-4 h-4 text-red-500" />;
    return <TrendingDown className="w-4 h-4 text-green-500" />;
  };

  const sortedMeasurements = [...measurements].sort((a, b) => 
    new Date(b.measurement_date) - new Date(a.measurement_date)
  );

  const latestMeasurement = sortedMeasurements[0];
  const previousMeasurement = sortedMeasurements[1];
  const currentIMC = latestMeasurement ? calculateIMC(latestMeasurement.weight, latestMeasurement.height) : null;
  const imcCategory = getIMCCategory(currentIMC);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Summary Card */}
      {latestMeasurement && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Ruler className="w-5 h-5 text-teal-600" />
              Última Medición
            </h3>
            <span className="text-sm text-slate-500">
              {format(new Date(latestMeasurement.measurement_date), "d 'de' MMMM 'de' yyyy", { locale: es })}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {latestMeasurement.weight && (
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 uppercase">Peso</span>
                  {getTrend(latestMeasurement.weight, previousMeasurement?.weight)}
                </div>
                <p className="text-2xl font-bold text-slate-800">{latestMeasurement.weight} <span className="text-sm font-normal">kg</span></p>
              </div>
            )}
            {latestMeasurement.height && (
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-xs text-slate-500 uppercase">Talla</span>
                <p className="text-2xl font-bold text-slate-800">{latestMeasurement.height} <span className="text-sm font-normal">cm</span></p>
              </div>
            )}
            {currentIMC && (
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-xs text-slate-500 uppercase">IMC</span>
                <p className="text-2xl font-bold text-slate-800">{currentIMC}</p>
                {imcCategory && (
                  <Badge className={`mt-1 ${imcCategory.color}`}>{imcCategory.label}</Badge>
                )}
              </div>
            )}
            {latestMeasurement.body_fat_percentage && (
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 uppercase">% Grasa</span>
                  {getTrend(latestMeasurement.body_fat_percentage, previousMeasurement?.body_fat_percentage)}
                </div>
                <p className="text-2xl font-bold text-slate-800">{latestMeasurement.body_fat_percentage}%</p>
              </div>
            )}
            {latestMeasurement.muscle_mass_percentage && (
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-xs text-slate-500 uppercase">% Músculo</span>
                <p className="text-2xl font-bold text-slate-800">{latestMeasurement.muscle_mass_percentage}%</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add New Measurement */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800">Historial de Mediciones</h3>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Nueva Medición
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Registrar Nueva Medición</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div>
                  <Label>Fecha de medición</Label>
                  <Input
                    type="date"
                    value={formData.measurement_date}
                    onChange={(e) => setFormData(prev => ({ ...prev, measurement_date: e.target.value }))}
                    className="mt-1 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Peso (kg)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.weight}
                      onChange={(e) => setFormData(prev => ({ ...prev, weight: e.target.value }))}
                      placeholder="Ej: 65.5"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Talla (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.height}
                      onChange={(e) => setFormData(prev => ({ ...prev, height: e.target.value }))}
                      placeholder="Ej: 165"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>% Grasa corporal</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.body_fat_percentage}
                      onChange={(e) => setFormData(prev => ({ ...prev, body_fat_percentage: e.target.value }))}
                      placeholder="Ej: 25"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>% Masa muscular</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.muscle_mass_percentage}
                      onChange={(e) => setFormData(prev => ({ ...prev, muscle_mass_percentage: e.target.value }))}
                      placeholder="Ej: 35"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>% Agua corporal</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.water_percentage}
                      onChange={(e) => setFormData(prev => ({ ...prev, water_percentage: e.target.value }))}
                      placeholder="Ej: 55"
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Cintura (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.waist}
                      onChange={(e) => setFormData(prev => ({ ...prev, waist: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Cadera (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.hip}
                      onChange={(e) => setFormData(prev => ({ ...prev, hip: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Abdomen (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.abdomen}
                      onChange={(e) => setFormData(prev => ({ ...prev, abdomen: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  <div>
                    <Label>Brazo Der. (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.arm_right}
                      onChange={(e) => setFormData(prev => ({ ...prev, arm_right: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Brazo Izq. (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.arm_left}
                      onChange={(e) => setFormData(prev => ({ ...prev, arm_left: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Muslo Der. (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.thigh_right}
                      onChange={(e) => setFormData(prev => ({ ...prev, thigh_right: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                  <div>
                    <Label>Muslo Izq. (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={formData.thigh_left}
                      onChange={(e) => setFormData(prev => ({ ...prev, thigh_left: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <Label>Observaciones</Label>
                  <Textarea
                    value={formData.observations}
                    onChange={(e) => setFormData(prev => ({ ...prev, observations: e.target.value }))}
                    placeholder="Notas adicionales..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Guardar
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {sortedMeasurements.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            No hay mediciones registradas
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left py-3 px-2 font-medium text-slate-600">Fecha</th>
                  <th className="text-right py-3 px-2 font-medium text-slate-600">Peso</th>
                  <th className="text-right py-3 px-2 font-medium text-slate-600">IMC</th>
                  <th className="text-right py-3 px-2 font-medium text-slate-600">% Grasa</th>
                  <th className="text-right py-3 px-2 font-medium text-slate-600">Cintura</th>
                  <th className="text-right py-3 px-2 font-medium text-slate-600">Cadera</th>
                </tr>
              </thead>
              <tbody>
                {sortedMeasurements.map((m) => (
                  <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="py-3 px-2">{format(new Date(m.measurement_date), "dd/MM/yyyy")}</td>
                    <td className="text-right py-3 px-2">{m.weight ? `${m.weight} kg` : "-"}</td>
                    <td className="text-right py-3 px-2">{calculateIMC(m.weight, m.height) || "-"}</td>
                    <td className="text-right py-3 px-2">{m.body_fat_percentage ? `${m.body_fat_percentage}%` : "-"}</td>
                    <td className="text-right py-3 px-2">{m.waist ? `${m.waist} cm` : "-"}</td>
                    <td className="text-right py-3 px-2">{m.hip ? `${m.hip} cm` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}