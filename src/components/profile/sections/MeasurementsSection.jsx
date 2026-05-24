import React, { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Ruler, Save, Loader2, Plus, TrendingUp, TrendingDown, Minus, Pencil, Trash2, BarChart2, Flame, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";
import ResultadosTab from "./measurements/ResultadosTab";
import CaloriasTab from "./measurements/CaloriasTab";

const EMPTY_FORM = {
  measurement_date: "", weight: "", height: "",
  body_fat_percentage: "", muscle_mass_percentage: "", water_percentage: "",
  abdomen_high: "", abdomen_mid: "", abdomen_low: "",
  hip: "", busto: "", neck: "", perimetro_muneca: "",
  arm_right: "", arm_left: "", thigh_right: "", thigh_left: "",
  observations: ""
};

export default function MeasurementsSection({ patientId, measurements = [], patient, onUpdate, onSave }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [formData, setFormData] = useState({
    measurement_date: formatBogota(new Date(), "yyyy-MM-dd"),
    weight: "", height: "",
    body_fat_percentage: "", muscle_mass_percentage: "", water_percentage: "",
    abdomen_high: "", abdomen_mid: "", abdomen_low: "",
    hip: "", busto: "", neck: "", perimetro_muneca: "",
    arm_right: "", arm_left: "", thigh_right: "", thigh_left: "",
    observations: ""
  });

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId, ...(editingId ? {} : tenantScope) };
      return editingId
        ? base44.entities.BodyMeasurement.update(editingId, payload)
        : base44.entities.BodyMeasurement.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["measurements", patientId] });
      setIsOpen(false);
      setEditingId(null);
      setFormData({ ...EMPTY_FORM, measurement_date: formatBogota(new Date(), "yyyy-MM-dd") });
      onUpdate?.();
      onSave?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.BodyMeasurement.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["measurements", patientId] });
      toast.success("Medición eliminada");
      setDeleteId(null);
      onUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const openEdit = (m) => {
    setEditingId(m.id);
    const f = {};
    Object.keys({ ...EMPTY_FORM }).forEach(k => { f[k] = (m[k] !== undefined && m[k] !== null) ? String(m[k]) : ""; });
    setFormData(f);
    setIsOpen(true);
  };

  const openNew = () => {
    setEditingId(null);
    setFormData({ ...EMPTY_FORM, measurement_date: formatBogota(new Date(), "yyyy-MM-dd") });
    setIsOpen(true);
  };

  const calculateIMC = (weight, height) => {
    if (!weight || !height) return null;
    const h = height / 100;
    return parseFloat((weight / (h * h)).toFixed(1));
  };

  const getIMCCategory = (imc) => {
    if (!imc) return null;
    if (imc < 18.5) return { label: "Bajo peso", color: "bg-blue-100 text-blue-700" };
    if (imc < 25) return { label: "Normal", color: "bg-green-100 text-green-700" };
    if (imc < 30) return { label: "Sobrepeso", color: "bg-yellow-100 text-yellow-700" };
    if (imc < 35) return { label: "Obesidad grado I", color: "bg-orange-100 text-orange-700" };
    if (imc < 40) return { label: "Obesidad grado II", color: "bg-red-100 text-red-700" };
    return { label: "Obesidad grado III", color: "bg-red-200 text-red-800" };
  };

  const calculateICC = (abdomenMid, hip) => {
    if (!abdomenMid || !hip) return null;
    return parseFloat((abdomenMid / hip).toFixed(2));
  };

  const getICCCategory = (icc, sex) => {
    if (!icc) return null;
    const isFemale = sex === "Femenino";
    if (isFemale) {
      if (icc < 0.80) return { label: "Bajo riesgo", color: "bg-green-100 text-green-700" };
      if (icc <= 0.85) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
      return { label: "Alto riesgo", color: "bg-red-100 text-red-700" };
    } else {
      if (icc < 0.95) return { label: "Bajo riesgo", color: "bg-green-100 text-green-700" };
      if (icc <= 1.0) return { label: "Riesgo moderado", color: "bg-yellow-100 text-yellow-700" };
      return { label: "Alto riesgo", color: "bg-red-100 text-red-700" };
    }
  };

  const calculateNavyBodyFat = (abdomenMid, hip, neck, height, sex) => {
    if (!abdomenMid || !neck || !height) return null;
    const isFemale = sex === "Femenino";
    let fat;
    if (isFemale) {
      if (!hip) return null;
      const value = abdomenMid + hip - neck;
      if (value <= 0) return null;
      fat = 495 / (1.29579 - 0.35004 * Math.log10(value) + 0.22100 * Math.log10(height)) - 450;
    } else {
      const value = abdomenMid - neck;
      if (value <= 0) return null;
      fat = 495 / (1.0324 - 0.19077 * Math.log10(value) + 0.15456 * Math.log10(height)) - 450;
    }
    if (fat < 5) fat = 5;
    if (fat > 55) fat = 55;
    return parseFloat(fat.toFixed(1));
  };

  const calcAgeFromBirthDate = (birthDate) => {
    if (!birthDate) return null;
    const today = new Date();
    const dob = new Date(birthDate);
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age;
  };

  const calculateWatsonWater = (weight, height, sex, age) => {
    if (!weight || !height) return null;
    const isFemale = sex === "Femenino";
    let tbw;
    if (isFemale) {
      tbw = -2.097 + 0.1069 * height + 0.2466 * weight;
    } else {
      if (age === null) return null;
      tbw = 2.447 - 0.09156 * age + 0.1074 * height + 0.3362 * weight;
    }
    return parseFloat(((tbw / weight) * 100).toFixed(1));
  };

  const getNavyComposition = (fd, patientSex) => {
    const fat = calculateNavyBodyFat(
      parseFloat(fd.abdomen_mid), parseFloat(fd.hip),
      parseFloat(fd.neck), parseFloat(fd.height), patientSex
    );
    if (fat === null) return null;
    const age = calcAgeFromBirthDate(patient?.birth_date);
    const water = calculateWatsonWater(parseFloat(fd.weight), parseFloat(fd.height), patientSex, age);
    const muscle = water !== null ? parseFloat((100 - fat - water).toFixed(1)) : null;
    return { fat, water, muscle };
  };

  const getFatCategory = (fat, sex) => {
    if (!fat) return null;
    const f = parseFloat(fat);
    const isFemale = sex === "Femenino";
    if (isFemale) {
      if (f <= 13) return { label: "Grasa esencial", color: "bg-blue-100 text-blue-700" };
      if (f <= 20) return { label: "Atlético", color: "bg-green-100 text-green-700" };
      if (f <= 24) return { label: "Fitness", color: "bg-teal-100 text-teal-700" };
      if (f <= 31) return { label: "Normal", color: "bg-yellow-100 text-yellow-700" };
      if (f <= 38) return { label: "Sobrepeso", color: "bg-orange-100 text-orange-700" };
      return { label: "Obesidad", color: "bg-red-100 text-red-700" };
    } else {
      if (f <= 5) return { label: "Grasa esencial", color: "bg-blue-100 text-blue-700" };
      if (f <= 13) return { label: "Atlético", color: "bg-green-100 text-green-700" };
      if (f <= 17) return { label: "Fitness", color: "bg-teal-100 text-teal-700" };
      if (f <= 24) return { label: "Normal", color: "bg-yellow-100 text-yellow-700" };
      if (f <= 30) return { label: "Sobrepeso", color: "bg-orange-100 text-orange-700" };
      return { label: "Obesidad", color: "bg-red-100 text-red-700" };
    }
  };

  const getMuscleCategory = (muscle, sex) => {
    if (!muscle) return null;
    const m = parseFloat(muscle);
    const isFemale = sex === "Femenino";
    if (isFemale) {
      if (m < 30) return { label: "Bajo", color: "bg-red-100 text-red-700" };
      if (m <= 35) return { label: "Normal", color: "bg-yellow-100 text-yellow-700" };
      if (m <= 40) return { label: "Bueno", color: "bg-teal-100 text-teal-700" };
      return { label: "Alto", color: "bg-green-100 text-green-700" };
    } else {
      if (m < 33) return { label: "Bajo", color: "bg-red-100 text-red-700" };
      if (m <= 39) return { label: "Normal", color: "bg-yellow-100 text-yellow-700" };
      if (m <= 44) return { label: "Bueno", color: "bg-teal-100 text-teal-700" };
      return { label: "Alto", color: "bg-green-100 text-green-700" };
    }
  };

  const getWaterCategory = (water, sex) => {
    if (!water) return null;
    const w = parseFloat(water);
    const isFemale = sex === "Femenino";
    if (isFemale) {
      if (w < 45) return { label: "Bajo", color: "bg-red-100 text-red-700" };
      if (w <= 55) return { label: "Normal", color: "bg-green-100 text-green-700" };
      return { label: "Alto", color: "bg-blue-100 text-blue-700" };
    } else {
      if (w < 50) return { label: "Bajo", color: "bg-red-100 text-red-700" };
      if (w <= 60) return { label: "Normal", color: "bg-green-100 text-green-700" };
      return { label: "Alto", color: "bg-blue-100 text-blue-700" };
    }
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
    // Auto-inject Navy body composition if calculable
    const navyComp = getNavyComposition(formData, sex);
    if (navyComp) {
      cleanData.body_fat_percentage = navyComp.fat;
      cleanData.water_percentage = navyComp.water;
      cleanData.muscle_mass_percentage = navyComp.muscle;
    }
    // Classifications
    const fatVal = cleanData.body_fat_percentage;
    const muscleVal = cleanData.muscle_mass_percentage;
    const waterVal = cleanData.water_percentage;
    if (fatVal) { const c = getFatCategory(fatVal, sex); if (c) cleanData.clasificacion_grasa = c.label; }
    if (muscleVal) { const c = getMuscleCategory(muscleVal, sex); if (c) cleanData.clasificacion_musculo = c.label; }
    if (waterVal) { const c = getWaterCategory(waterVal, sex); if (c) cleanData.clasificacion_agua = c.label; }
    saveMutation.mutate(cleanData);
  };

  const getTrend = (current, previous) => {
    if (!current || !previous) return null;
    const diff = current - previous;
    if (Math.abs(diff) < 0.1) return <Minus className="w-4 h-4 text-slate-400" />;
    if (diff > 0) return <TrendingUp className="w-4 h-4 text-red-500" />;
    return <TrendingDown className="w-4 h-4 text-green-500" />;
  };

  // Only show global (baseline) measurements — not linked to any treatment
  const sorted = [...(Array.isArray(measurements) ? measurements : [])]
    .filter(m => !m.treatment_plan_id)
    .sort((a, b) => new Date(b.measurement_date) - new Date(a.measurement_date));
  const latest = sorted[0];
  const previous = sorted[1];
  const sex = patient?.sex || "Femenino";

  const currentIMC = latest ? calculateIMC(latest.weight, latest.height) : null;
  const imcCategory = getIMCCategory(currentIMC);
  const currentICC = latest ? calculateICC(latest.abdomen_mid, latest.hip) : null;
  const iccCategory = getICCCategory(currentICC, sex);

  const chartData = [...sorted].reverse().slice(-10).map(m => ({
    date: formatBogota(m.measurement_date, "dd/MM"),
    Peso: m.weight,
    IMC: calculateIMC(m.weight, m.height),
    "Abd. Medio": m.abdomen_mid
  }));

  const compositionChartData = [...sorted].reverse().slice(-10).map(m => ({
    date: formatBogota(m.measurement_date, "dd/MM"),
    "% Grasa": m.body_fat_percentage ?? null,
    "% Músculo": m.muscle_mass_percentage ?? null,
    "% Agua": m.water_percentage ?? null
  })).filter(d => d["% Grasa"] !== null || d["% Músculo"] !== null || d["% Agua"] !== null);

  const TABS = [
    { id: "mediciones", label: "Mediciones", icon: <Scale className="w-4 h-4" /> },
    { id: "resultados", label: "Resultados", icon: <BarChart2 className="w-4 h-4" /> },
    { id: "calorias", label: "Calorías", icon: <Flame className="w-4 h-4" /> },
  ];
  const [activeTab, setActiveTab] = useState("mediciones");

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      {/* Tab Bar */}
      <div className="flex gap-1 bg-slate-100 rounded-2xl p-1">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all ${
              activeTab === t.id ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* Mediciones Tab */}
      {activeTab === "mediciones" && (
        <div className="space-y-6">
          {/* Última medición */}
          {latest && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                  <Ruler className="w-5 h-5 text-teal-600" />
                  Última Medición
                </h3>
                <span className="text-sm text-slate-500">
                  {formatBogota(latest.measurement_date, "d 'de' MMMM yyyy", { locale: es })}
                </span>
              </div>
              {/* Datos generales */}
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Datos Generales</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {latest.weight && (
                    <div className="bg-slate-50 rounded-xl p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Peso (kg)</span>
                        {getTrend(latest.weight, previous?.weight)}
                      </div>
                      <p className="text-xl font-bold text-slate-800">{latest.weight}</p>
                    </div>
                  )}
                  {latest.height && (
                    <div className="bg-slate-50 rounded-xl p-3">
                      <span className="text-xs text-slate-500">Talla (cm)</span>
                      <p className="text-xl font-bold text-slate-800">{latest.height}</p>
                    </div>
                  )}
                  {(() => { const imc = latest.weight && latest.height ? parseFloat((latest.weight / Math.pow(latest.height/100,2)).toFixed(1)) : null; const cat = getIMCCategory(imc); return imc ? (
                    <div className="bg-slate-50 rounded-xl p-3">
                      <span className="text-xs text-slate-500">IMC</span>
                      <p className="text-xl font-bold text-slate-800">{imc}</p>
                      {cat && <Badge className={`mt-1 text-xs ${cat.color}`}>{cat.label}</Badge>}
                    </div>
                  ) : null; })()}
                  {(() => { const icc = calculateICC(latest.abdomen_mid, latest.hip); const cat = getICCCategory(icc, sex); return icc ? (
                    <div className="bg-slate-50 rounded-xl p-3">
                      <span className="text-xs text-slate-500">ICC</span>
                      <p className="text-xl font-bold text-slate-800">{icc}</p>
                      {cat && <Badge className={`mt-1 text-xs ${cat.color}`}>{cat.label}</Badge>}
                    </div>
                  ) : null; })()}
                </div>
              </div>
              {/* Tren Superior */}
              {(latest.neck || latest.busto || latest.arm_right || latest.arm_left || latest.perimetro_muneca) && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Tren Superior</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {latest.neck && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Cuello (cm)</span><p className="text-lg font-bold text-slate-800">{latest.neck}</p></div>}
                    {latest.busto && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Busto (cm)</span><p className="text-lg font-bold text-slate-800">{latest.busto}</p></div>}
                    {(latest.arm_right || latest.arm_left) && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Brazos (cm)</span><p className="text-lg font-bold text-slate-800">{latest.arm_right || latest.arm_left}</p></div>}
                    {latest.perimetro_muneca && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Muñeca (cm)</span><p className="text-lg font-bold text-slate-800">{latest.perimetro_muneca}</p></div>}
                  </div>
                </div>
              )}
              {/* Tren Medio (Abdomen) */}
              {(latest.abdomen_high || latest.abdomen_mid || latest.abdomen_low) && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Tren Medio (Abdomen)</p>
                  <div className="grid grid-cols-3 gap-3">
                    {latest.abdomen_high && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Abdomen Alto (cm)</span><p className="text-lg font-bold text-slate-800">{latest.abdomen_high}</p></div>}
                    {latest.abdomen_mid && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Abdomen Medio (cm)</span><p className="text-lg font-bold text-slate-800">{latest.abdomen_mid}</p></div>}
                    {latest.abdomen_low && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Abdomen Bajo (cm)</span><p className="text-lg font-bold text-slate-800">{latest.abdomen_low}</p></div>}
                  </div>
                </div>
              )}
              {/* Tren Inferior */}
              {(latest.hip || latest.thigh_right || latest.thigh_left) && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Tren Inferior</p>
                  <div className="grid grid-cols-3 gap-3">
                    {latest.hip && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Cadera (cm)</span><p className="text-lg font-bold text-slate-800">{latest.hip}</p></div>}
                    {latest.thigh_right && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Pierna Derecha (muslo, cm)</span><p className="text-lg font-bold text-slate-800">{latest.thigh_right}</p></div>}
                    {latest.thigh_left && <div className="bg-slate-50 rounded-xl p-3"><span className="text-xs text-slate-500">Pierna Izquierda (muslo, cm)</span><p className="text-lg font-bold text-slate-800">{latest.thigh_left}</p></div>}
                  </div>
                </div>
              )}
              {/* Composición */}
              {(latest.body_fat_percentage || latest.muscle_mass_percentage || latest.water_percentage) && (
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {latest.body_fat_percentage && (() => { const c = getFatCategory(latest.body_fat_percentage, sex); return (
                    <div className="bg-orange-50 rounded-xl p-3 text-center">
                      <span className="text-xs text-orange-600 uppercase font-medium">% GRASA</span>
                      <p className="text-2xl font-black text-orange-700">{latest.body_fat_percentage}%</p>
                      {c && <span className={`text-xs px-2 py-0.5 rounded-full ${c.color}`}>{c.label}</span>}
                    </div>
                  ); })()}
                  {latest.muscle_mass_percentage && (() => { const c = getMuscleCategory(latest.muscle_mass_percentage, sex); return (
                    <div className="bg-purple-50 rounded-xl p-3 text-center">
                      <span className="text-xs text-purple-600 uppercase font-medium">% MÚSCULO</span>
                      <p className="text-2xl font-black text-purple-700">{latest.muscle_mass_percentage}%</p>
                      {c && <span className={`text-xs px-2 py-0.5 rounded-full ${c.color}`}>{c.label}</span>}
                    </div>
                  ); })()}
                  {latest.water_percentage && (() => { const c = getWaterCategory(latest.water_percentage, sex); return (
                    <div className="bg-blue-50 rounded-xl p-3 text-center">
                      <span className="text-xs text-blue-600 uppercase font-medium">% AGUA</span>
                      <p className="text-2xl font-black text-blue-700">{latest.water_percentage}%</p>
                      {c && <span className={`text-xs px-2 py-0.5 rounded-full ${c.color}`}>{c.label}</span>}
                    </div>
                  ); })()}
                </div>
              )}
            </div>
          )}

          {/* Historial */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-800">Historial de Mediciones</h3>
              <Button onClick={openNew} className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />Nueva Medición
              </Button>
            </div>

            <Dialog open={isOpen} onOpenChange={(o) => { if (!o) { setIsOpen(false); setEditingId(null); } else setIsOpen(true); }}>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>{editingId ? "Editar Medición" : "Registrar Nueva Medición"}</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                  <div>
                    <Label>Fecha de medición</Label>
                    <Input type="date" value={formData.measurement_date}
                      onChange={(e) => setFormData(p => ({ ...p, measurement_date: e.target.value }))}
                      className="mt-1 rounded-xl" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Peso (kg)</Label>
                      <Input type="number" step="0.1" value={formData.weight}
                        onChange={(e) => setFormData(p => ({ ...p, weight: e.target.value }))}
                        placeholder="Ej: 65.5" className="mt-1 rounded-xl" />
                    </div>
                    <div>
                      <Label>Talla (cm)</Label>
                      <Input type="number" step="1" min="50" max="250"
                        value={formData.height}
                        onKeyDown={e => { if (e.key === "." || e.key === ",") e.preventDefault(); }}
                        onChange={(e) => setFormData(p => ({ ...p, height: e.target.value.replace(/[.,]/g, "") }))}
                        placeholder="Ej: 165" className="mt-1 rounded-xl" />
                      {formData.height && parseFloat(formData.height) < 50 && (
                        <p className="text-xs text-red-500 mt-1">Ingrese la talla en cm (ej: 165)</p>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const comp = getNavyComposition(formData, sex);
                    if (!comp) return null;
                    return (
                      <div className="rounded-xl bg-teal-50 border border-teal-200 p-4">
                        <p className="text-xs font-semibold text-teal-700 uppercase mb-3">Composición corporal calculada (Fórmula Navy) — se guardará automáticamente</p>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="text-center"><p className="text-xs text-teal-600">% Grasa</p><p className="text-2xl font-bold text-teal-800">{comp.fat}%</p></div>
                          <div className="text-center"><p className="text-xs text-blue-600">% Agua</p><p className="text-2xl font-bold text-blue-800">{comp.water}%</p></div>
                          <div className="text-center"><p className="text-xs text-purple-600">% Músculo</p><p className="text-2xl font-bold text-purple-800">{comp.muscle}%</p></div>
                        </div>
                      </div>
                    );
                  })()}
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Tren Superior</p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      <div><Label>Cuello (cm)</Label><Input type="number" step="0.1" value={formData.neck} onChange={(e) => setFormData(p => ({ ...p, neck: e.target.value }))} placeholder="Ej: 34" className="mt-1 rounded-xl" /></div>
                      <div><Label>Busto (cm)</Label><Input type="number" step="0.1" value={formData.busto} onChange={(e) => setFormData(p => ({ ...p, busto: e.target.value }))} placeholder="Ej: 90" className="mt-1 rounded-xl" /></div>
                      <div><Label>Brazo Der. (cm)</Label><Input type="number" step="0.1" value={formData.arm_right} onChange={(e) => setFormData(p => ({ ...p, arm_right: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Brazo Izq. (cm)</Label><Input type="number" step="0.1" value={formData.arm_left} onChange={(e) => setFormData(p => ({ ...p, arm_left: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Muñeca (cm)</Label><Input type="number" step="0.1" value={formData.perimetro_muneca} onChange={(e) => setFormData(p => ({ ...p, perimetro_muneca: e.target.value }))} placeholder="Ej: 16" className="mt-1 rounded-xl" /></div>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Abdomen</p>
                    <div className="grid grid-cols-3 gap-4">
                      <div><Label>Abdomen alto (cm)</Label><Input type="number" step="0.1" value={formData.abdomen_high} onChange={(e) => setFormData(p => ({ ...p, abdomen_high: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Abdomen medio (cm)</Label><Input type="number" step="0.1" value={formData.abdomen_mid} onChange={(e) => setFormData(p => ({ ...p, abdomen_mid: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Abdomen bajo (cm)</Label><Input type="number" step="0.1" value={formData.abdomen_low} onChange={(e) => setFormData(p => ({ ...p, abdomen_low: e.target.value }))} className="mt-1 rounded-xl" /></div>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Tren Inferior</p>
                    <div className="grid grid-cols-3 gap-4">
                      <div><Label>Cadera (cm)</Label><Input type="number" step="0.1" value={formData.hip} onChange={(e) => setFormData(p => ({ ...p, hip: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Muslo Der. (cm)</Label><Input type="number" step="0.1" value={formData.thigh_right} onChange={(e) => setFormData(p => ({ ...p, thigh_right: e.target.value }))} className="mt-1 rounded-xl" /></div>
                      <div><Label>Muslo Izq. (cm)</Label><Input type="number" step="0.1" value={formData.thigh_left} onChange={(e) => setFormData(p => ({ ...p, thigh_left: e.target.value }))} className="mt-1 rounded-xl" /></div>
                    </div>
                  </div>
                  <div>
                    <Label>Observaciones</Label>
                    <Textarea value={formData.observations} onChange={(e) => setFormData(p => ({ ...p, observations: e.target.value }))} className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div className="flex justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" onClick={() => { setIsOpen(false); setEditingId(null); }} className="rounded-xl">Cancelar</Button>
                    <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                      {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                      {editingId ? "Actualizar" : "Guardar"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            {sorted.length === 0 ? (
              <div className="text-center py-8 text-slate-400">No hay mediciones registradas</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="text-left py-3 px-2 font-medium text-slate-600">Fecha</th>
                      <th className="text-right py-3 px-2 font-medium text-slate-600">Peso</th>
                      <th className="text-right py-3 px-2 font-medium text-slate-600">IMC</th>
                      <th className="text-right py-3 px-2 font-medium text-slate-600 hidden md:table-cell">% Grasa</th>
                      <th className="text-right py-3 px-2 font-medium text-slate-600 hidden lg:table-cell">% Músculo</th>
                      <th className="py-3 px-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((m) => {
                      const imc = calculateIMC(m.weight, m.height);
                      const imcCat = getIMCCategory(imc);
                      return (
                        <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50">
                          <td className="py-3 px-2">{formatBogota(m.measurement_date, "dd/MM/yyyy")}</td>
                          <td className="text-right py-3 px-2">{m.weight ? `${m.weight} kg` : "-"}</td>
                          <td className="text-right py-3 px-2 font-medium">{imc || "-"}</td>
                          <td className="text-right py-3 px-2 hidden md:table-cell">{m.body_fat_percentage ? `${m.body_fat_percentage}%` : "-"}</td>
                          <td className="text-right py-3 px-2 hidden lg:table-cell">{m.muscle_mass_percentage ? `${m.muscle_mass_percentage}%` : "-"}</td>
                          <td className="py-2 px-2">
                            <div className="flex gap-1 justify-end">
                              <button onClick={() => openEdit(m)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600 transition-colors" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                              <button onClick={() => setDeleteId(m.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Resultados Tab */}
      {activeTab === "resultados" && <ResultadosTab latest={latest} sex={sex} />}

      {/* Calorías Tab */}
      {activeTab === "calorias" && <CaloriasTab latest={latest} sex={sex} />}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar medición?</AlertDialogTitle>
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