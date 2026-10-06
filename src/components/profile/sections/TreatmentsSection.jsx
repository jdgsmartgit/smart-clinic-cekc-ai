import React, { useState, useRef, useEffect } from "react";
import heic2any from "heic2any";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import {
  Sparkles, Save, Loader2, Plus, Calendar, User, ChevronRight, ArrowLeft,
  CalendarDays, Camera, CheckCircle, Trash2, Upload, X, Eye, Image, Pencil,
  TrendingUp, TrendingDown, Minus, Star, FileText, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import InsumoConsumoDialog from "./InsumoConsumoDialog";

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
const photoTypeColors = {
  "Antes": "bg-amber-100 text-amber-700",
  "Durante": "bg-blue-100 text-blue-700",
  "Después": "bg-green-100 text-green-700"
};

// ─── Treatment Detail View ────────────────────────────────────────────────────
// ─── Body Composition Calculations ──────────────────────────────────────────
function calcNavyBodyFat(abdomenMid, hip, neck, height, sex) {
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
}

function calcAgeFromBirthDate(birthDate) {
  if (!birthDate) return null;
  const today = new Date();
  const dob = new Date(birthDate);
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

function calcWatsonWater(weight, height, sex, age) {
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
}

function getIMCCategory(imc) {
  if (!imc) return null;
  if (imc < 18.5) return { label: "Bajo peso", color: "text-blue-500" };
  if (imc < 25) return { label: "Normal", color: "text-green-500" };
  if (imc < 30) return { label: "Sobrepeso", color: "text-yellow-500" };
  if (imc < 35) return { label: "Ob. I", color: "text-orange-500" };
  if (imc < 40) return { label: "Ob. II", color: "text-red-500" };
  return { label: "Ob. III", color: "text-red-700" };
}
function getFatCategory(fat, sex) {
  if (!fat) return null;
  const f = parseFloat(fat);const isFemale = sex === "Femenino";
  if (isFemale) {
    if (f <= 13) return { label: "Esencial", color: "text-blue-500" };if (f <= 20) return { label: "Atlético", color: "text-green-500" };
    if (f <= 24) return { label: "Fitness", color: "text-teal-500" };if (f <= 31) return { label: "Normal", color: "text-yellow-500" };
    if (f <= 38) return { label: "Sobrepeso", color: "text-orange-500" };return { label: "Obesidad", color: "text-red-500" };
  } else {
    if (f <= 5) return { label: "Esencial", color: "text-blue-500" };if (f <= 13) return { label: "Atlético", color: "text-green-500" };
    if (f <= 17) return { label: "Fitness", color: "text-teal-500" };if (f <= 24) return { label: "Normal", color: "text-yellow-500" };
    if (f <= 30) return { label: "Sobrepeso", color: "text-orange-500" };return { label: "Obesidad", color: "text-red-500" };
  }
}
function getMuscleCategory(muscle, sex) {
  if (!muscle) return null;
  const m = parseFloat(muscle);const isFemale = sex === "Femenino";
  if (isFemale) {if (m < 30) return { label: "Bajo", color: "text-red-500" };if (m <= 35) return { label: "Normal", color: "text-yellow-500" };if (m <= 40) return { label: "Bueno", color: "text-teal-500" };return { label: "Alto", color: "text-green-500" };} else
  {if (m < 33) return { label: "Bajo", color: "text-red-500" };if (m <= 39) return { label: "Normal", color: "text-yellow-500" };if (m <= 44) return { label: "Bueno", color: "text-teal-500" };return { label: "Alto", color: "text-green-500" };}
}
function getWaterCategory(water, sex) {
  if (!water) return null;
  const w = parseFloat(water);const isFemale = sex === "Femenino";
  if (isFemale) {if (w < 45) return { label: "Bajo", color: "text-red-500" };if (w <= 55) return { label: "Normal", color: "text-green-500" };return { label: "Alto", color: "text-blue-500" };} else
  {if (w < 50) return { label: "Bajo", color: "text-red-500" };if (w <= 60) return { label: "Normal", color: "text-green-500" };return { label: "Alto", color: "text-blue-500" };}
}

function WeightTrend({ current, previous }) {
  if (!current || !previous) return <Minus className="w-3 h-3 text-slate-300" />;
  const diff = current - previous;
  if (Math.abs(diff) < 0.05) return <Minus className="w-3 h-3 text-yellow-500" />;
  if (diff > 0) return <TrendingUp className="w-3 h-3 text-red-500" />;
  return <TrendingDown className="w-3 h-3 text-green-500" />;
}

function ClassIcon({ cat }) {
  if (!cat) return <span className="text-slate-300">—</span>;
  return <span className={`text-xs font-medium ${cat.color}`}>{cat.label}</span>;
}

// ─── Pestaña Insumos (modo consulta + acceso a gestión) ──────────────────────
function InsumosTabContent({ session, onAbrirGestion, onFinalizar, isNewSession }) {
  const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

  const { data: insumos = [], isLoading } = useQuery({
    queryKey: ["insumos_sesion", session?.id],
    queryFn: () => base44.entities.InsumoConsumo.filter({ session_evolution_id: session.id }),
    enabled: !!session?.id
  });

  const totalCosto = insumos.reduce((s, i) => s + (i.costo_total || 0), 0);

  return (
    <div className="mt-4 space-y-4">
      {/* Botones de acción */}
      <div className="flex gap-3 flex-wrap">
        <Button
          onClick={onAbrirGestion}
          className="bg-violet-500 hover:bg-violet-600 text-white rounded-xl gap-2"
        >
          <PackageCheck className="w-4 h-4" />
          {insumos.length > 0 ? "Gestionar insumos" : "Agregar insumos"}
        </Button>
        {isNewSession && (
          <Button variant="outline" onClick={onFinalizar} className="rounded-xl">
            Finalizar sin insumos
          </Button>
        )}
      </div>

      {/* Lista en modo consulta */}
      {isLoading ? (
        <div className="flex items-center justify-center py-6 text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Cargando insumos...
        </div>
      ) : insumos.length > 0 ? (
        <div className="border border-slate-100 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Insumos registrados ({insumos.length})
          </div>
          {insumos.map(ins => {
            const pendiente = ins.cantidad === 0 || ins.pendiente_cantidad;
            return (
              <div key={ins.id} className={`flex items-center justify-between px-3 py-2 border-b text-sm ${pendiente ? "bg-amber-50 border-amber-100" : "border-slate-50"}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-medium truncate ${pendiente ? "text-amber-800" : "text-slate-800"}`}>{ins.producto_nombre}</span>
                    {ins.codigo && <span className="text-xs text-slate-400">{ins.codigo}</span>}
                    {ins.orden_insumo && (
                      <span className="text-xs font-mono bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">{ins.orden_insumo}</span>
                    )}
                    <Badge className={ins.origen === "Automatico" ? "bg-teal-100 text-teal-700 text-xs" : "bg-violet-100 text-violet-700 text-xs"}>
                      {ins.origen === "Automatico" ? "⚙️ Auto" : "✍️ Manual"}
                    </Badge>
                    {pendiente && (
                      <Badge className="bg-amber-100 text-amber-700 text-xs border border-amber-300">
                        ⚠️ Pendiente
                      </Badge>
                    )}
                  </div>
                  <div className={`text-xs mt-0.5 ${pendiente ? "text-amber-600 font-medium" : "text-slate-400"}`}>
                    {pendiente
                      ? `Cargado: ${ins.cantidad} ${ins.unidad || "ud"} (stock insuficiente)`
                      : `${ins.cantidad} ${ins.unidad || "ud"} · ${fmt(ins.costo_unitario)}/ud · Total: ${fmt(ins.costo_total)}`
                    }
                  </div>
                </div>
              </div>
            );
          })}
          <div className="flex justify-between items-center px-3 py-2 bg-slate-50 border-t border-slate-100">
            <span className="text-xs text-slate-500 font-medium">Costo total insumos</span>
            <span className="text-sm font-bold text-teal-700">{fmt(totalCosto)}</span>
          </div>
        </div>
      ) : (
        <div className="text-center py-6 text-slate-400">
          <PackageCheck className="w-8 h-8 mx-auto mb-2 text-slate-200" />
          <p className="text-sm">No hay insumos registrados en esta sesión.</p>
        </div>
      )}
    </div>
  );
}

function TreatmentDetailView({ treatment, sessions, photos, measurements = [], patientId, patient, professionalName, onBack, onSessionsUpdate, onPhotosUpdate, onTreatmentUpdate }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const [sessionDialogOpen, setSessionDialogOpen] = useState(false);
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [deleteSessionId, setDeleteSessionId] = useState(null);
  const [editingSession, setEditingSession] = useState(null);
  const [viewingSession, setViewingSession] = useState(null);
  const [insumoSession, setInsumoSession] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const previewObjectUrlRef = useRef(null);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [deletePhotoId, setDeletePhotoId] = useState(null);
  const [activeTab, setActiveTab] = useState("sessions");
  const [sessionTabActive, setSessionTabActive] = useState("general");
  const [sessionSaved, setSessionSaved] = useState(null);

  const EMPTY_SESSION_FORM = {
    session_date: formatBogota(new Date(), "yyyy-MM-dd"),
    session_number: sessions.length + 1,
    treated_area: "",
    procedure_performed: "",
    equipment_params: "",
    patient_reaction: "",
    observed_changes: "",
    post_session_recommendations: "",
    professional_name: professionalName || "",
    professional_signature: false,
    // Measurement fields
    m_weight: "", m_height: "", m_neck: "", m_busto: "", m_perimetro_muneca: "",
    m_arm_right: "", m_arm_left: "",
    m_abdomen_high: "", m_abdomen_mid: "", m_abdomen_low: "",
    m_hip: "", m_thigh_right: "", m_thigh_left: "",
    m_observations: ""
  };

  const [sessionForm, setSessionForm] = useState({
    session_date: formatBogota(new Date(), "yyyy-MM-dd"),
    session_number: sessions.length + 1,
    treated_area: "",
    procedure_performed: "",
    equipment_params: "",
    patient_reaction: "",
    observed_changes: "",
    post_session_recommendations: "",
    professional_name: professionalName || "",
    professional_signature: false,
    m_weight: "", m_height: "", m_neck: "", m_busto: "", m_perimetro_muneca: "",
    m_arm_right: "", m_arm_left: "",
    m_abdomen_high: "", m_abdomen_mid: "", m_abdomen_low: "",
    m_hip: "", m_thigh_right: "", m_thigh_left: "",
    m_observations: ""
  });

  const [photoForm, setPhotoForm] = useState({
    photo_url: "", photo_type: "",
    photo_date: formatBogota(new Date(), "yyyy-MM-dd"),
    body_area: "", notes: "", image_consent: false
  });

  const resetPhotoForm = () => {
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPhotoForm({ photo_url: "", photo_type: "", photo_date: formatBogota(new Date(), "yyyy-MM-dd"), body_area: "", notes: "", image_consent: false });
  };

  const handlePhotoDialogChange = (open) => {
    setPhotoDialogOpen(open);
    if (!open) resetPhotoForm();
  };

  useEffect(() => () => {
    if (previewObjectUrlRef.current) URL.revokeObjectURL(previewObjectUrlRef.current);
  }, []);

  const openEditSession = async (session) => {
    // Load existing measurement for this session if any
    let measurement = null;
    try {
      const allM = await base44.entities.BodyMeasurement.filter({ session_evolution_id: session.id });
      if (allM.length) measurement = allM[0];
    } catch {}
    // Parse treated_area and procedure from combined field (format: "area | procedure")
    const pipeIdx = (session.procedure_performed || "").indexOf(" | ");
    const treated_area = pipeIdx >= 0 ? session.procedure_performed.substring(0, pipeIdx) : "";
    const procedure_performed = pipeIdx >= 0 ? session.procedure_performed.substring(pipeIdx + 3) : (session.procedure_performed || "");
    setSessionForm({
      session_date: session.session_date || formatBogota(new Date(), "yyyy-MM-dd"),
      session_number: session.session_number || "",
      treated_area,
      procedure_performed,
      equipment_params: Array.isArray(session.equipment_used) ? session.equipment_used.join(", ") : (session.equipment_used || ""),
      patient_reaction: session.patient_reaction || "",
      observed_changes: session.observed_changes || "",
      post_session_recommendations: session.post_session_recommendations || "",
      professional_name: session.professional_name || professionalName || "",
      professional_signature: session.professional_signature || false,
      m_weight: measurement?.weight != null ? String(measurement.weight) : "",
      m_height: measurement?.height != null ? String(measurement.height) : "",
      m_neck: measurement?.neck != null ? String(measurement.neck) : "",
      m_busto: measurement?.busto != null ? String(measurement.busto) : "",
      m_perimetro_muneca: measurement?.perimetro_muneca != null ? String(measurement.perimetro_muneca) : "",
      m_arm_right: measurement?.arm_right != null ? String(measurement.arm_right) : "",
      m_arm_left: measurement?.arm_left != null ? String(measurement.arm_left) : "",
      m_abdomen_high: measurement?.abdomen_high != null ? String(measurement.abdomen_high) : "",
      m_abdomen_mid: measurement?.abdomen_mid != null ? String(measurement.abdomen_mid) : "",
      m_abdomen_low: measurement?.abdomen_low != null ? String(measurement.abdomen_low) : "",
      m_hip: measurement?.hip != null ? String(measurement.hip) : "",
      m_thigh_right: measurement?.thigh_right != null ? String(measurement.thigh_right) : "",
      m_thigh_left: measurement?.thigh_left != null ? String(measurement.thigh_left) : "",
      m_observations: measurement?.observations || "",
      _measurementId: measurement?.id || null
    });
    setEditingSession({ session, measurementId: measurement?.id || null });
    setSessionDialogOpen(true);
  };

  const sessionMutation = useMutation({
    mutationFn: async (data) => {
      const isEdit = !!editingSession;
      const sessionPayload = {
        patient_id: patientId,
        treatment_plan_id: treatment.id,
        session_number: parseInt(data.session_number),
        session_date: data.session_date,
        procedure_performed: [data.treated_area, data.procedure_performed].filter(Boolean).join(" | "),
        equipment_used: data.equipment_params ? [data.equipment_params] : [],
        products_used: [],
        patient_reaction: data.patient_reaction,
        observed_changes: data.observed_changes,
        post_session_recommendations: data.post_session_recommendations,
        professional_name: data.professional_name,
        professional_signature: data.professional_signature,
        ...scopeData()
      };
      const user = await base44.auth.me();
      const timestamp = formatBogota(new Date(), "yyyy-MM-dd HH:mm");
      sessionPayload.creado_por = isEdit ? editingSession.session.creado_por : (user.full_name || user.email || "");
      sessionPayload.fecha_creacion = isEdit ? editingSession.session.fecha_creacion : timestamp;
      sessionPayload.modificado_por = user.full_name || user.email || "";
      sessionPayload.fecha_modificacion = timestamp;
      const session = isEdit ?
      await base44.entities.SessionEvolution.update(editingSession.session.id, sessionPayload) :
      await base44.entities.SessionEvolution.create(sessionPayload);
      const sessionId = isEdit ? editingSession.session.id : session.id;
      await base44.functions.invoke("sincronizarSesionCita", { action: "registrarEvolucion", session_id: sessionId });
      // Handle measurements
      const measurementFields = { weight: data.m_weight, height: data.m_height, neck: data.m_neck, busto: data.m_busto,
        perimetro_muneca: data.m_perimetro_muneca, arm_right: data.m_arm_right, arm_left: data.m_arm_left,
        abdomen_high: data.m_abdomen_high, abdomen_mid: data.m_abdomen_mid, abdomen_low: data.m_abdomen_low,
        hip: data.m_hip, thigh_right: data.m_thigh_right, thigh_left: data.m_thigh_left };
      const hasMeasurement = Object.values(measurementFields).some((v) => v !== "");
      if (hasMeasurement) {
        const sex = patient?.sex || "Femenino";
        const cleanMeasure = { patient_id: patientId, treatment_plan_id: treatment.id, session_evolution_id: sessionId, measurement_date: data.session_date };
        Object.entries(measurementFields).forEach(([k, v]) => {if (v !== "") cleanMeasure[k] = parseFloat(v);});
        if (data.m_observations) cleanMeasure.observations = data.m_observations;
        // Calculate body composition
        const fat = calcNavyBodyFat(cleanMeasure.abdomen_mid, cleanMeasure.hip, cleanMeasure.neck, cleanMeasure.height, sex);
        if (fat != null) {
          cleanMeasure.body_fat_percentage = fat;
          const fatCat = getFatCategory(fat, sex);
          if (fatCat) cleanMeasure.clasificacion_grasa = fatCat.label;
          const patientAge = calcAgeFromBirthDate(patient?.birth_date);
          const water = calcWatsonWater(cleanMeasure.weight, cleanMeasure.height, sex, patientAge);
          const muscle = water !== null ? parseFloat((100 - fat - water).toFixed(1)) : null;
          if (water != null) {
            cleanMeasure.water_percentage = water;
            const waterCat = getWaterCategory(water, sex);
            if (waterCat) cleanMeasure.clasificacion_agua = waterCat.label;
          }
          if (muscle != null) {
            cleanMeasure.muscle_mass_percentage = muscle;
            const muscleCat = getMuscleCategory(muscle, sex);
            if (muscleCat) cleanMeasure.clasificacion_musculo = muscleCat.label;
          }
        }
        if (isEdit && editingSession.measurementId) {
          await base44.entities.BodyMeasurement.update(editingSession.measurementId, cleanMeasure);
        } else {
          await base44.entities.BodyMeasurement.create(cleanMeasure);
        }
      }
      return session;
    },
    onSuccess: (session) => {
      queryClient.invalidateQueries({ queryKey: ["sessions", patientId] });
      queryClient.invalidateQueries({ queryKey: ["measurements", patientId] });
      toast.success(editingSession ? "Sesión actualizada" : "Sesión registrada");
      if (editingSession) {
        // En edición, sólo cerrar
        setSessionDialogOpen(false);
        setEditingSession(null);
        setSessionTabActive("general");
        setSessionSaved(null);
      } else {
        // En nueva sesión, pasar a pestaña insumos
        setSessionSaved(session);
        setSessionTabActive("insumos");
      }
      setSessionForm((p) => ({ ...p, session_number: sessions.length + 2, treated_area: "", procedure_performed: "", equipment_params: "", patient_reaction: "", observed_changes: "", post_session_recommendations: "", professional_signature: false, m_weight: "", m_height: "", m_neck: "", m_busto: "", m_perimetro_muneca: "", m_arm_right: "", m_arm_left: "", m_abdomen_high: "", m_abdomen_mid: "", m_abdomen_low: "", m_hip: "", m_thigh_right: "", m_thigh_left: "", m_observations: "" }));
      onSessionsUpdate?.();
      onTreatmentUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteSessionMutation = useMutation({
    mutationFn: async (id) => {
      // 1. Obtener insumos registrados para esta sesión
      const insumos = await base44.entities.InsumoConsumo.filter({ session_evolution_id: id });

      // 2. Por cada insumo con cantidad > 0, devolver stock al inventario
      const lineasTx = [];
      for (const insumo of insumos) {
        if (!insumo.inventario_id || !insumo.cantidad || insumo.cantidad <= 0) continue;
        try {
          const inv = await base44.entities.Inventario.get(insumo.inventario_id);
          const nuevoStock = (inv?.stock_actual || 0) + insumo.cantidad;
          await base44.entities.Inventario.update(insumo.inventario_id, { stock_actual: nuevoStock });
          lineasTx.push({
            inventario_id: insumo.inventario_id,
            cantidad: insumo.cantidad,
            precio_unitario: insumo.costo_unitario || 0,
            nuevo_stock: nuevoStock
          });
        } catch (_) {}
        // Eliminar el registro de InsumoConsumo
        await base44.entities.InsumoConsumo.delete(insumo.id);
      }

      // 3. Registrar transacciones de ingreso (reversa) si hay líneas
      if (lineasTx.length > 0) {
        const ordenInsumo = insumos.find(i => i.orden_insumo)?.orden_insumo || "";
        await base44.functions.invoke("registrarTransaccion", {
          tipo_movimiento: "Orden Insumo",
          documento: ordenInsumo,
          documento_id: id,
          lineas: lineasTx,
          tipo_forzado: "Ingreso",
          usuario: "",
          fecha_override: new Date().toISOString()
        });
      }

      // 4. Eliminar la sesión y restaurar la cita vinculada
      await base44.functions.invoke("sincronizarSesionCita", { action: "eliminarEvolucion", session_id: id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sessions", patientId] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      queryClient.invalidateQueries({ queryKey: ["inventario_insumos"] });
      toast.success("Sesión eliminada e insumos devueltos al inventario");
      setDeleteSessionId(null);
      onSessionsUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const photoMutation = useMutation({
    mutationFn: (data) => base44.entities.PhotoRecord.create({ ...data, patient_id: patientId, treatment_plan_id: treatment.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["photos", patientId] });
      toast.success("Foto guardada");
      setPhotoDialogOpen(false);
      resetPhotoForm();
      onPhotosUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const updatePhotoMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.PhotoRecord.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["photos", patientId] });
      toast.success("Foto actualizada");
      setEditingPhoto(null);
      onPhotosUpdate?.();
    },
    onError: () => toast.error("Error al actualizar")
  });

  const deletePhotoMutation = useMutation({
    mutationFn: (id) => base44.entities.PhotoRecord.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["photos", patientId] });
      toast.success("Foto eliminada");
      setDeletePhotoId(null);
      onPhotosUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    let localPreviewUrl = null;
    try {
      const isHeic = file.type === "image/heic" || file.type === "image/heif" || /\.hei[cf]$/i.test(file.name);
      let imageFile = file;
      if (isHeic) {
        const conversion = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
        const jpegBlob = Array.isArray(conversion) ? conversion[0] : conversion;
        imageFile = new File([jpegBlob], file.name.replace(/\.hei[cf]$/i, ".jpg"), { type: "image/jpeg" });
      }

      if (previewObjectUrlRef.current) URL.revokeObjectURL(previewObjectUrlRef.current);
      localPreviewUrl = URL.createObjectURL(imageFile);
      previewObjectUrlRef.current = localPreviewUrl;
      setPreviewUrl(localPreviewUrl);

      const { file_url } = await base44.integrations.Core.UploadFile({ file: imageFile });
      setPhotoForm((p) => ({ ...p, photo_url: file_url }));
      toast.success("Imagen subida");
    } catch {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
      if (previewObjectUrlRef.current === localPreviewUrl) previewObjectUrlRef.current = null;
      setPreviewUrl(null);
      toast.error("No se pudo procesar o subir la imagen");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const sortedSessions = [...sessions].sort((a, b) => new Date(b.session_date) - new Date(a.session_date));
  const completedCount = sessions.length;
  const progress = treatment.total_sessions ? Math.round(completedCount / treatment.total_sessions * 100) : 0;

  // Measurements filtered and sorted for charts
  const treatmentMeasurements = [...measurements].
  filter((m) => m.treatment_plan_id === treatment.id).
  sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date));

  const calculateIMC = (weight, height) => {
    if (!weight || !height) return null;
    const h = height / 100;
    return parseFloat((weight / (h * h)).toFixed(1));
  };

  const weightChartData = treatmentMeasurements.map((m) => ({
    date: formatBogota(m.measurement_date, "dd/MM"),
    Peso: m.weight ?? null,
    IMC: calculateIMC(m.weight, m.height)
  })).filter((d) => d.Peso !== null);

  const compChartData = treatmentMeasurements.map((m) => ({
    date: formatBogota(m.measurement_date, "dd/MM"),
    "% Grasa": m.body_fat_percentage ?? null,
    "% Músculo": m.muscle_mass_percentage ?? null,
    "% Agua": m.water_percentage ?? null
  })).filter((d) => d["% Grasa"] !== null || d["% Músculo"] !== null);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <Button variant="ghost" size="sm" onClick={onBack} className="mt-0.5 text-slate-500 rounded-xl">
              <ArrowLeft className="w-4 h-4 mr-1" /> Volver
            </Button>
            <div>
              <h3 className="font-bold text-slate-800 text-lg">{treatment.treatment_name}</h3>
              <div className="flex flex-wrap gap-2 mt-1">
                <Badge className={treatmentTypeColors[treatment.treatment_type] || "bg-slate-100"}>{treatment.treatment_type}</Badge>
                <Badge className={statusColors[treatment.status] || "bg-slate-100"}>{treatment.status}</Badge>
                {treatment.start_date &&
                <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />{formatBogota(treatment.start_date, "dd/MM/yyyy")}
                  </span>
                }
              </div>
            </div>
          </div>
        </div>
        {treatment.objective && <p className="text-sm text-slate-600 mt-3">{treatment.objective}</p>}
        <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-400">
          {treatment.origen && (
            <span className={`px-2 py-0.5 rounded-md font-medium ${treatment.origen === "Venta" ? "bg-blue-50 text-blue-600" : "bg-violet-50 text-violet-600"}`}>
              {treatment.origen === "Venta" ? "🛒 Origen: Venta" : "➕ Origen: Manual"}
            </span>
          )}
          {treatment.creado_por && <span title="Creado por">👤 Creado por: {treatment.creado_por}</span>}
          {treatment.modificado_por && <span title="Modificado por">✏️ Modificado por: {treatment.modificado_por}</span>}
        </div>
        {treatment.total_sessions &&
        <div className="mt-3 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">Sesión {completedCount} de {treatment.total_sessions}</span>
              <span className="font-medium text-teal-600">{progress}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        }
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button onClick={() => setActiveTab("sessions")}
        className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "sessions" ? "bg-teal-500 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
          <CalendarDays className="w-4 h-4 inline mr-1" />Sesiones ({sessions.length})
        </button>
        <button onClick={() => setActiveTab("photos")}
        className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "photos" ? "bg-teal-500 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
          <Camera className="w-4 h-4 inline mr-1" />Fotografías ({photos.length})
        </button>
      </div>

      {/* Sessions Tab */}
      <Dialog open={sessionDialogOpen} onOpenChange={(o) => {if (!o) {setEditingSession(null); setSessionTabActive("general");}setSessionDialogOpen(o);}}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editingSession ? `Editar Sesión #${editingSession.session.session_number}` : `Registrar Sesión - ${treatment.treatment_name}`}</DialogTitle></DialogHeader>

          <Tabs value={sessionTabActive} onValueChange={setSessionTabActive} className="mt-2">
            <TabsList className="grid grid-cols-3 w-full rounded-xl">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="medidas">Medidas Antrop.</TabsTrigger>
              <TabsTrigger value="insumos" disabled={!editingSession && !sessionSaved}>Insumos</TabsTrigger>
            </TabsList>

            {/* ── Pestaña 1: General ── */}
            <TabsContent value="general">
              <form onSubmit={(e) => {
                  e.preventDefault();
                  if (!editingSession && ((treatment.total_sessions && sessions.length >= treatment.total_sessions) || treatment.status === "Completado")) {
                    toast.error(`Este tratamiento ya está completado (${sessions.length}/${treatment.total_sessions || sessions.length} sesiones). Está bloqueado para nuevas sesiones.`);
                    return;
                  }
                  sessionMutation.mutate(sessionForm);
                }} className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Fecha de sesión</Label>
                      <Input type="date" value={sessionForm.session_date}
                      onChange={(e) => setSessionForm((p) => ({ ...p, session_date: e.target.value }))}
                      className="mt-1 rounded-xl" />
                    </div>
                    <div>
                      <Label>N° de sesión</Label>
                      <Input type="number" min="1" value={sessionForm.session_number}
                      onChange={(e) => setSessionForm((p) => ({ ...p, session_number: e.target.value }))}
                      className="mt-1 rounded-xl" />
                    </div>
                  </div>
                  <div>
                    <Label>Área tratada</Label>
                    <Input value={sessionForm.treated_area}
                    onChange={(e) => setSessionForm((p) => ({ ...p, treated_area: e.target.value }))}
                    placeholder="Ej: Abdomen, Rostro..." className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Procedimiento realizado</Label>
                    <Textarea value={sessionForm.procedure_performed}
                    onChange={(e) => setSessionForm((p) => ({ ...p, procedure_performed: e.target.value }))}
                    placeholder="Describe el procedimiento..." className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div>
                    <Label>Parámetros del equipo</Label>
                    <Input value={sessionForm.equipment_params}
                    onChange={(e) => setSessionForm((p) => ({ ...p, equipment_params: e.target.value }))}
                    placeholder="Ej: Radiofrecuencia 40W, 10min..." className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Reacción del paciente</Label>
                    <Textarea value={sessionForm.patient_reaction}
                    onChange={(e) => setSessionForm((p) => ({ ...p, patient_reaction: e.target.value }))}
                    className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div>
                    <Label>Cambios observados</Label>
                    <Textarea value={sessionForm.observed_changes}
                    onChange={(e) => setSessionForm((p) => ({ ...p, observed_changes: e.target.value }))}
                    className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div>
                    <Label>Recomendaciones post sesión</Label>
                    <Textarea value={sessionForm.post_session_recommendations}
                    onChange={(e) => setSessionForm((p) => ({ ...p, post_session_recommendations: e.target.value }))}
                    className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div className="flex items-center gap-4 pt-2">
                    <div className="flex-1">
                      <Label>Profesional</Label>
                      <Input value={sessionForm.professional_name}
                      onChange={(e) => setSessionForm((p) => ({ ...p, professional_name: e.target.value }))}
                      className="mt-1 rounded-xl" />
                    </div>
                    <div className="flex items-center gap-2 mt-6">
                      <Checkbox id="sig" checked={sessionForm.professional_signature}
                      onCheckedChange={(v) => setSessionForm((p) => ({ ...p, professional_signature: v }))} />
                      <label htmlFor="sig" className="text-sm cursor-pointer">Firmar</label>
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={() => setSessionDialogOpen(false)} className="rounded-xl">Cancelar</Button>
                    <Button type="submit" disabled={sessionMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                      {sessionMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                      {editingSession ? "Actualizar Sesión" : "Guardar Sesión"}
                    </Button>
                  </div>
              </form>
            </TabsContent>

            {/* ── Pestaña 2: Medidas Antropométricas ── */}
            <TabsContent value="medidas">
              <div className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label className="text-xs">Peso (kg)</Label><Input type="number" step="0.1" value={sessionForm.m_weight} onChange={(e) => setSessionForm((p) => ({ ...p, m_weight: e.target.value }))} placeholder="Ej: 65.5" className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Talla (cm)</Label><Input type="number" step="1" value={sessionForm.m_height} onChange={(e) => setSessionForm((p) => ({ ...p, m_height: e.target.value }))} placeholder="Ej: 165" className="mt-1 rounded-xl" /></div>
                </div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Tren Superior</p>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label className="text-xs">Cuello</Label><Input type="number" step="0.1" value={sessionForm.m_neck} onChange={(e) => setSessionForm((p) => ({ ...p, m_neck: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Busto</Label><Input type="number" step="0.1" value={sessionForm.m_busto} onChange={(e) => setSessionForm((p) => ({ ...p, m_busto: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Muñeca</Label><Input type="number" step="0.1" value={sessionForm.m_perimetro_muneca} onChange={(e) => setSessionForm((p) => ({ ...p, m_perimetro_muneca: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Brazo Der.</Label><Input type="number" step="0.1" value={sessionForm.m_arm_right} onChange={(e) => setSessionForm((p) => ({ ...p, m_arm_right: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Brazo Izq.</Label><Input type="number" step="0.1" value={sessionForm.m_arm_left} onChange={(e) => setSessionForm((p) => ({ ...p, m_arm_left: e.target.value }))} className="mt-1 rounded-xl" /></div>
                </div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Abdomen</p>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label className="text-xs">Alto</Label><Input type="number" step="0.1" value={sessionForm.m_abdomen_high} onChange={(e) => setSessionForm((p) => ({ ...p, m_abdomen_high: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Medio</Label><Input type="number" step="0.1" value={sessionForm.m_abdomen_mid} onChange={(e) => setSessionForm((p) => ({ ...p, m_abdomen_mid: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Bajo</Label><Input type="number" step="0.1" value={sessionForm.m_abdomen_low} onChange={(e) => setSessionForm((p) => ({ ...p, m_abdomen_low: e.target.value }))} className="mt-1 rounded-xl" /></div>
                </div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Tren Inferior</p>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label className="text-xs">Cadera</Label><Input type="number" step="0.1" value={sessionForm.m_hip} onChange={(e) => setSessionForm((p) => ({ ...p, m_hip: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Muslo Der.</Label><Input type="number" step="0.1" value={sessionForm.m_thigh_right} onChange={(e) => setSessionForm((p) => ({ ...p, m_thigh_right: e.target.value }))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Muslo Izq.</Label><Input type="number" step="0.1" value={sessionForm.m_thigh_left} onChange={(e) => setSessionForm((p) => ({ ...p, m_thigh_left: e.target.value }))} className="mt-1 rounded-xl" /></div>
                </div>
                <div>
                  <Label className="text-xs">Observaciones de medición</Label>
                  <Textarea value={sessionForm.m_observations} onChange={(e) => setSessionForm((p) => ({ ...p, m_observations: e.target.value }))} className="mt-1 rounded-xl" rows={2} />
                </div>
                <p className="text-xs text-slate-400 italic">Las medidas se guardan al hacer clic en "Guardar Sesión" desde la pestaña General.</p>
              </div>
            </TabsContent>

            {/* ── Pestaña 3: Insumos ── */}
            <TabsContent value="insumos">
              {(editingSession || sessionSaved) ? (
                <InsumosTabContent
                  session={editingSession?.session || sessionSaved}
                  onAbrirGestion={() => {
                    setInsumoSession(editingSession?.session || sessionSaved);
                    setSessionDialogOpen(false);
                    setSessionTabActive("general");
                    setSessionSaved(null);
                    setEditingSession(null);
                  }}
                  onFinalizar={() => { setSessionDialogOpen(false); setSessionTabActive("general"); setSessionSaved(null); setEditingSession(null); }}
                  isNewSession={!editingSession}
                />
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <PackageCheck className="w-10 h-10 mb-3 text-slate-200" />
                  <p className="text-sm">Primero guarda la sesión para gestionar insumos.</p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {activeTab === "sessions" &&
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-semibold text-slate-800">Evolución por Sesión</h4>
            {(treatment.total_sessions && sessions.length >= treatment.total_sessions) || treatment.status === "Completado" ? (
              <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl font-medium flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                Tratamiento completado ({sessions.length}/{treatment.total_sessions || sessions.length})
              </span>
            ) : (
              <Button onClick={() => setSessionDialogOpen(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl" size="sm">
                <Plus className="w-4 h-4 mr-1" />Nueva Sesión
              </Button>
            )}
          </div>

          {sortedSessions.length === 0 ?
        <div className="text-center py-8 text-slate-400">
              <CalendarDays className="w-10 h-10 mx-auto mb-2 text-slate-200" />
              No hay sesiones registradas
            </div> :

        <div className="space-y-3">
              {sortedSessions.map((session) =>
          <div key={session.id} className="p-4 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-100 to-teal-200 flex items-center justify-center">
                        <span className="font-bold text-teal-700 text-sm">{session.session_number}</span>
                      </div>
                      <div>
                        <p className="font-medium text-slate-800">Sesión #{session.session_number}</p>
                        <p className="text-xs text-slate-500">{formatBogota(session.session_date, "d 'de' MMMM yyyy", { locale: es })}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {session.professional_signature &&
                <Badge className="bg-green-100 text-green-700 text-xs">
                          <CheckCircle className="w-3 h-3 mr-1" />Firmado
                        </Badge>
                }
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-violet-500 hover:text-violet-700 hover:bg-violet-50 rounded-lg gap-1"
                onClick={() => setInsumoSession(session)} title="Insumos consumidos">
                        <PackageCheck className="w-3.5 h-3.5" />Insumos
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                onClick={() => setViewingSession(session)} title="Ver detalle">
                        <FileText className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-teal-400 hover:text-teal-600 hover:bg-teal-50"
                onClick={() => openEditSession(session)} title="Editar">
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600 hover:bg-red-50"
                onClick={() => setDeleteSessionId(session.id)} title="Eliminar">
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  {session.procedure_performed &&
            <p className="text-sm text-slate-600 mt-2"><span className="font-medium">Procedimiento: </span>{session.procedure_performed}</p>
            }
                  {session.observed_changes &&
            <p className="text-sm text-slate-600 mt-1"><span className="font-medium">Cambios: </span>{session.observed_changes}</p>
            }
                  {session.post_session_recommendations &&
            <p className="text-sm text-slate-500 mt-1"><span className="font-medium">Recomendaciones: </span>{session.post_session_recommendations}</p>
            }
                  {session.professional_name &&
            <p className="text-xs text-slate-400 mt-2 border-t border-slate-50 pt-2">Realizado por: {session.professional_name}</p>
            }
                </div>
          )}
            </div>
        }
        </div>
      }

      {/* Photos Tab */}
      {activeTab === "photos" &&
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-semibold text-slate-800">Registro Fotográfico</h4>
            <Dialog open={photoDialogOpen} onOpenChange={handlePhotoDialogChange}>
              <DialogTrigger asChild>
                <Button className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl" size="sm">
                  <Plus className="w-4 h-4 mr-1" />Agregar Foto
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Agregar Fotografía</DialogTitle></DialogHeader>
                <form onSubmit={(e) => {e.preventDefault();if (!photoForm.photo_url || !photoForm.photo_type) {toast.error("Sube una foto y selecciona el tipo");return;}photoMutation.mutate(photoForm);}} className="space-y-4 mt-4">
                  <div>
                    <Label>Imagen</Label>
                    <div className="mt-2">
                      {previewUrl ?
                    <div className="relative">
                          <img src={previewUrl} alt="Preview" className="w-full h-48 object-cover rounded-xl" />
                          <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-8 w-8"
                      onClick={resetPhotoForm}>
                            <X className="w-4 h-4" />
                          </Button>
                        </div> :

                    <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                          {uploading ? <Loader2 className="w-8 h-8 text-slate-400 animate-spin" /> :
                      <><Upload className="w-7 h-7 text-slate-400 mb-1" /><span className="text-sm text-slate-500">Subir imagen</span></>
                      }
                          <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" disabled={uploading} />
                        </label>
                    }
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Tipo de foto *</Label>
                      <Select value={photoForm.photo_type} onValueChange={(v) => setPhotoForm((p) => ({ ...p, photo_type: v }))}>
                        <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Antes">Antes</SelectItem>
                          <SelectItem value="Durante">Durante</SelectItem>
                          <SelectItem value="Después">Después</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Fecha</Label>
                      <Input type="date" value={photoForm.photo_date}
                    onChange={(e) => setPhotoForm((p) => ({ ...p, photo_date: e.target.value }))}
                    className="mt-1 rounded-xl" />
                    </div>
                  </div>
                  <div>
                    <Label>Área del cuerpo</Label>
                    <Input value={photoForm.body_area}
                  onChange={(e) => setPhotoForm((p) => ({ ...p, body_area: e.target.value }))}
                  placeholder="Ej: Abdomen, Rostro..." className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Notas</Label>
                    <Textarea value={photoForm.notes}
                  onChange={(e) => setPhotoForm((p) => ({ ...p, notes: e.target.value }))}
                  className="mt-1 rounded-xl" rows={2} />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                    <Label className="text-slate-700 text-sm">Autorización uso de imagen</Label>
                    <Switch checked={photoForm.image_consent} onCheckedChange={(v) => setPhotoForm((p) => ({ ...p, image_consent: v }))} />
                  </div>
                  <div className="flex justify-end gap-3">
                    <Button type="button" variant="outline" onClick={() => handlePhotoDialogChange(false)} className="rounded-xl">Cancelar</Button>
                    <Button type="submit" disabled={photoMutation.isPending || !photoForm.photo_url} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                      {photoMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                      Guardar
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          {photos.length === 0 ?
        <div className="text-center py-8 text-slate-400">
              <Image className="w-10 h-10 mx-auto mb-2 text-slate-200" />
              No hay fotografías registradas
            </div> :

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {photos.map((photo) =>
          <div key={photo.id} className="relative group cursor-pointer">
                  <img src={photo.photo_url} alt={photo.photo_type} onClick={() => setSelectedPhoto(photo)} className="w-full h-36 object-cover rounded-xl" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-2">
                    <button onClick={() => setSelectedPhoto(photo)} className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg transition-colors">
                      <Eye className="w-4 h-4 text-white" />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); setEditingPhoto(photo); }} className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg transition-colors">
                      <Pencil className="w-4 h-4 text-white" />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); setDeletePhotoId(photo.id); }} className="p-1.5 bg-red-500/70 hover:bg-red-500/90 rounded-lg transition-colors">
                      <Trash2 className="w-4 h-4 text-white" />
                    </button>
                  </div>
                  <Badge className={`absolute top-2 left-2 text-xs ${photoTypeColors[photo.photo_type]}`}>{photo.photo_type}</Badge>
                  <p className="absolute bottom-2 left-2 right-2 text-xs text-white bg-black/50 px-1.5 py-0.5 rounded">
                    {formatBogota(photo.photo_date, "dd/MM/yyyy")}
                  </p>
                </div>
          )}
            </div>
        }
        </div>
      }

      {/* 3. Gráfica Evolución de Peso */}
      {weightChartData.length > 1 &&
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h4 className="text-base font-semibold text-slate-800 mb-4">Evolución de Peso</h4>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={weightChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="Peso" stroke="#14b8a6" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="IMC" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      }

      {/* 4. Gráfica Evolución de Composición Corporal */}
      {compChartData.length > 1 &&
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h4 className="text-base font-semibold text-slate-800 mb-4">Evolución de Composición Corporal</h4>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={compChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="%" domain={[0, 100]} />
              <Tooltip formatter={(v) => v !== null ? `${v}%` : "-"} />
              <Line type="monotone" dataKey="% Grasa" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="% Músculo" stroke="#a855f7" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              <Line type="monotone" dataKey="% Agua" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
          <div className="flex gap-4 mt-2 justify-center">
            <span className="flex items-center gap-1 text-xs text-slate-500"><span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span>% Grasa</span>
            <span className="flex items-center gap-1 text-xs text-slate-500"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span>% Músculo</span>
            <span className="flex items-center gap-1 text-xs text-slate-500"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span>% Agua</span>
          </div>
        </div>
      }

      {/* 5. Historial de Medición del Tratamiento */}
      {treatmentMeasurements.length > 0 &&
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <h4 className="text-base font-semibold text-slate-800 mb-4">Historial de Medición</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500 font-medium">
                  <th className="text-left py-2 px-1 whitespace-nowrap">Fecha</th>
                  <th className="text-right py-2 px-1">Peso</th>
                  <th className="py-2 px-1"></th>
                  <th className="text-right py-2 px-1">IMC</th>
                  <th className="text-left py-2 px-1">Clasif.</th>
                  <th className="text-right py-2 px-1">%Grasa</th>
                  <th className="py-2 px-1"></th>
                  <th className="text-right py-2 px-1">%Músc.</th>
                  <th className="py-2 px-1"></th>
                  <th className="text-right py-2 px-1">%Agua</th>
                  <th className="py-2 px-1"></th>
                </tr>
              </thead>
              <tbody>
                {treatmentMeasurements.map((m, idx) => {
                  const prev = treatmentMeasurements[idx - 1];
                  const imc = m.weight && m.height ? parseFloat((m.weight / Math.pow(m.height / 100, 2)).toFixed(1)) : null;
                  const imcCat = getIMCCategory(imc);
                  const fatCat = getFatCategory(m.body_fat_percentage, patient?.sex);
                  const muscleCat = getMuscleCategory(m.muscle_mass_percentage, patient?.sex);
                  const waterCat = getWaterCategory(m.water_percentage, patient?.sex);
                  return (
                    <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="py-1.5 px-1 whitespace-nowrap">
                       {formatBogota(m.measurement_date, "dd/MM/yy")}
                       {m.created_date && <span className="ml-1 text-slate-400">{formatBogota(m.created_date, "HH:mm")}</span>}
                      </td>
                      <td className="text-right py-1.5 px-1 font-medium">{m.weight ? `${m.weight}` : "—"}</td>
                      <td className="py-1.5 px-1"><WeightTrend current={m.weight} previous={prev?.weight} /></td>
                      <td className="text-right py-1.5 px-1 font-medium">{imc ?? "—"}</td>
                      <td className="py-1.5 px-1"><ClassIcon cat={imcCat} /></td>
                      <td className="text-right py-1.5 px-1">{m.body_fat_percentage ? `${m.body_fat_percentage}%` : "—"}</td>
                      <td className="py-1.5 px-1"><ClassIcon cat={fatCat} /></td>
                      <td className="text-right py-1.5 px-1">{m.muscle_mass_percentage ? `${m.muscle_mass_percentage}%` : "—"}</td>
                      <td className="py-1.5 px-1"><ClassIcon cat={muscleCat} /></td>
                      <td className="text-right py-1.5 px-1">{m.water_percentage ? `${m.water_percentage}%` : "—"}</td>
                      <td className="py-1.5 px-1"><ClassIcon cat={waterCat} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      }

      {/* View Session Dialog */}
      <Dialog open={!!viewingSession} onOpenChange={(o) => !o && setViewingSession(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              Sesión #{viewingSession?.session_number}
            </DialogTitle>
          </DialogHeader>
          {viewingSession && (
            <div className="space-y-3 mt-2 text-sm">
              <div className="flex items-center gap-2 text-slate-500">
                <Calendar className="w-4 h-4" />
                <span>{formatBogota(viewingSession.session_date, "d 'de' MMMM yyyy", { locale: es })}</span>
              </div>
              {viewingSession.procedure_performed && (
                <div className="p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Procedimiento</p>
                  <p className="text-slate-700">{viewingSession.procedure_performed}</p>
                </div>
              )}
              {Array.isArray(viewingSession.equipment_used) && viewingSession.equipment_used.length > 0 && (
                <div className="p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Aparatología / Parámetros</p>
                  <p className="text-slate-700">{viewingSession.equipment_used.join(", ")}</p>
                </div>
              )}
              {viewingSession.patient_reaction && (
                <div className="p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Reacción del paciente</p>
                  <p className="text-slate-700">{viewingSession.patient_reaction}</p>
                </div>
              )}
              {viewingSession.observed_changes && (
                <div className="p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Cambios observados</p>
                  <p className="text-slate-700">{viewingSession.observed_changes}</p>
                </div>
              )}
              {viewingSession.post_session_recommendations && (
                <div className="p-3 bg-teal-50 rounded-xl">
                  <p className="text-xs font-semibold text-teal-600 uppercase tracking-wide mb-1">Recomendaciones post sesión</p>
                  <p className="text-slate-700">{viewingSession.post_session_recommendations}</p>
                </div>
              )}
              {viewingSession.professional_name && (
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-slate-500">
                  <User className="w-4 h-4" />
                  <span>{viewingSession.professional_name}</span>
                  {viewingSession.professional_signature && (
                    <Badge className="bg-green-100 text-green-700 text-xs ml-auto">
                      <CheckCircle className="w-3 h-3 mr-1" />Firmado
                    </Badge>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Insumos Dialog */}
      {insumoSession && (
        <InsumoConsumoDialog
          open={!!insumoSession}
          onClose={() => setInsumoSession(null)}
          session={insumoSession}
          treatment={treatment}
          patient={patient}
          profesionalName={professionalName}
        />
      )}

      {/* Delete session confirm */}
      <AlertDialog open={!!deleteSessionId} onOpenChange={() => setDeleteSessionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar sesión?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteSessionMutation.mutate(deleteSessionId)} className="bg-red-500 hover:bg-red-600">
              {deleteSessionMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Photo Dialog */}
      {editingPhoto && (
        <Dialog open={!!editingPhoto} onOpenChange={(o) => !o && setEditingPhoto(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Editar datos de fotografía</DialogTitle></DialogHeader>
            <form onSubmit={(e) => {
              e.preventDefault();
              updatePhotoMutation.mutate({ id: editingPhoto.id, data: {
                photo_type: editingPhoto.photo_type,
                photo_date: editingPhoto.photo_date,
                body_area: editingPhoto.body_area || "",
                notes: editingPhoto.notes || "",
                image_consent: !!editingPhoto.image_consent,
              }});
            }} className="space-y-4 mt-4">
              <div>
                <img src={editingPhoto.photo_url} alt="foto" className="w-full h-40 object-cover rounded-xl mb-4" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Tipo de foto *</Label>
                  <Select value={editingPhoto.photo_type} onValueChange={(v) => setEditingPhoto(p => ({ ...p, photo_type: v }))}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Antes">Antes</SelectItem>
                      <SelectItem value="Durante">Durante</SelectItem>
                      <SelectItem value="Después">Después</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Fecha</Label>
                  <Input type="date" value={editingPhoto.photo_date} onChange={(e) => setEditingPhoto(p => ({ ...p, photo_date: e.target.value }))} className="mt-1 rounded-xl" />
                </div>
              </div>
              <div>
                <Label>Área del cuerpo</Label>
                <Input value={editingPhoto.body_area || ""} onChange={(e) => setEditingPhoto(p => ({ ...p, body_area: e.target.value }))} placeholder="Ej: Abdomen, Rostro..." className="mt-1 rounded-xl" />
              </div>
              <div>
                <Label>Notas</Label>
                <Textarea value={editingPhoto.notes || ""} onChange={(e) => setEditingPhoto(p => ({ ...p, notes: e.target.value }))} className="mt-1 rounded-xl" rows={2} />
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                <Label className="text-slate-700 text-sm">Autorización uso de imagen</Label>
                <Switch checked={!!editingPhoto.image_consent} onCheckedChange={(v) => setEditingPhoto(p => ({ ...p, image_consent: v }))} />
              </div>
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setEditingPhoto(null)} className="rounded-xl">Cancelar</Button>
                <Button type="submit" disabled={updatePhotoMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                  {updatePhotoMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                  Guardar cambios
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Photo Confirm */}
      <AlertDialog open={!!deletePhotoId} onOpenChange={() => setDeletePhotoId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar fotografía?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deletePhotoMutation.mutate(deletePhotoId)} className="bg-red-500 hover:bg-red-600">
              {deletePhotoMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Photo preview */}
      <Dialog open={!!selectedPhoto} onOpenChange={() => setSelectedPhoto(null)}>
        <DialogContent className="max-w-2xl">
          {selectedPhoto &&
          <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Badge className={photoTypeColors[selectedPhoto.photo_type]}>{selectedPhoto.photo_type}</Badge>
                  {selectedPhoto.body_area && <span>- {selectedPhoto.body_area}</span>}
                </DialogTitle>
              </DialogHeader>
              <img src={selectedPhoto.photo_url} alt="Foto" className="w-full max-h-[60vh] object-contain rounded-xl" />
              {selectedPhoto.notes && <p className="text-sm text-slate-600"><strong>Notas:</strong> {selectedPhoto.notes}</p>}
            </>
          }
        </DialogContent>
      </Dialog>
    </div>);

}

// ─── Treatments List ──────────────────────────────────────────────────────────
export default function TreatmentsSection({ patientId, patient, measurements = [], treatments = [], sessions = [], photos = [], onUpdate, onSessionsUpdate, onPhotosUpdate, professionalName }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [currentUser, setCurrentUser] = useState(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUser(u)).catch(() => {});
  }, []);
  const [servicioSearch, setServicioSearch] = useState("");
  const [servicioDropOpen, setServicioDropOpen] = useState(false);
  const servicioRef = React.useRef(null);

  const { data: servicios = [] } = useQuery({
    queryKey: ["servicios"],
    queryFn: () => base44.entities.Servicio.list()
  });

  useEffect(() => {
    const handleClick = (e) => {
      if (servicioRef.current && !servicioRef.current.contains(e.target)) {
        setServicioDropOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const [selectedTreatmentId, setSelectedTreatmentId] = useState(null);
  const [deleteTreatmentId, setDeleteTreatmentId] = useState(null);
  const [formData, setFormData] = useState({
    treatment_name: "", treatment_type: "", objective: "",
    total_sessions: "", frequency: "", equipment_used: "", products_used: "",
    home_recommendations: "", start_date: formatBogota(new Date(), "yyyy-MM-dd"), end_date: "",
    responsible_professional: professionalName || "", status: "Activo", is_invasive: false
  });

  const saveMutation = useMutation({
    mutationFn: (data) => base44.entities.TreatmentPlan.create({
      ...data,
      patient_id: patientId,
      total_sessions: data.total_sessions ? parseInt(data.total_sessions) : null,
      equipment_used: data.equipment_used ? data.equipment_used.split(",").map((s) => s.trim()) : [],
      products_used: data.products_used ? data.products_used.split(",").map((s) => s.trim()) : [],
      origen: "Manual",
      creado_por: currentUser?.full_name || currentUser?.email || "",
      modificado_por: currentUser?.full_name || currentUser?.email || "",
      ...tenantScope,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["treatments", patientId] });
      toast.success("Tratamiento creado");
      setIsOpen(false);
      setFormData({ treatment_name: "", treatment_type: "", objective: "", total_sessions: "", frequency: "", equipment_used: "", products_used: "", home_recommendations: "", start_date: formatBogota(new Date(), "yyyy-MM-dd"), end_date: "", responsible_professional: professionalName || "", status: "Activo", is_invasive: false });
      onUpdate?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.TreatmentPlan.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["treatments", patientId] });
      toast.success("Plan eliminado");
      setDeleteTreatmentId(null);
      onUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const selectedTreatment = treatments.find((t) => t.id === selectedTreatmentId);

  if (selectedTreatment) {
    return (
      <TreatmentDetailView
        treatment={selectedTreatment}
        sessions={sessions.filter((s) => s.treatment_plan_id === selectedTreatmentId)}
        photos={photos.filter((p) => p.treatment_plan_id === selectedTreatmentId)}
        measurements={measurements}
        patientId={patientId}
        patient={patient}
        professionalName={professionalName}
        onBack={() => setSelectedTreatmentId(null)}
        onSessionsUpdate={onSessionsUpdate}
        onPhotosUpdate={onPhotosUpdate}
        onTreatmentUpdate={onUpdate} />);


  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-600" />
            Planes de Tratamiento
          </h3>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />Nuevo Tratamiento
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Crear Plan de Tratamiento</DialogTitle></DialogHeader>
              <form onSubmit={(e) => {e.preventDefault();if (!formData.treatment_name || !formData.treatment_type) {toast.error("Completa los campos obligatorios");return;}saveMutation.mutate(formData);}} className="space-y-4 mt-4">
                {servicios.length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-xl" ref={servicioRef}>
                    <Label className="text-xs text-slate-500">Cargar desde servicio (opcional)</Label>
                    <div className="relative mt-1">
                      <Input
                        value={servicioSearch}
                        onChange={e => { setServicioSearch(e.target.value); setServicioDropOpen(true); }}
                        onFocus={() => setServicioDropOpen(true)}
                        placeholder="Buscar servicio..."
                        className="rounded-xl pr-8"
                      />
                      {servicioSearch && (
                        <button type="button" onClick={() => { setServicioSearch(""); setServicioDropOpen(false); }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      {servicioDropOpen && (
                        <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                          {servicios
                            .filter(s => s.nombre.toLowerCase().includes(servicioSearch.toLowerCase()))
                            .map(s => (
                              <button
                                key={s.id}
                                type="button"
                                className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 hover:text-teal-700 transition-colors flex items-center justify-between"
                                onMouseDown={e => {
                                  e.preventDefault();
                                  setFormData(p => ({ ...p, treatment_name: s.nombre, treatment_type: s.tipo_servicio || p.treatment_type, is_invasive: !!s.is_invasive }));
                                  setServicioSearch(s.nombre);
                                  setServicioDropOpen(false);
                                }}
                              >
                                <span>{s.nombre}</span>
                                {s.is_invasive && <span className="text-xs text-orange-500">⚡ Invasivo</span>}
                              </button>
                            ))}
                          {servicios.filter(s => s.nombre.toLowerCase().includes(servicioSearch.toLowerCase())).length === 0 && (
                            <p className="px-3 py-2 text-sm text-slate-400">Sin resultados</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Nombre *</Label>
                    <Input value={formData.treatment_name}
                    onChange={(e) => setFormData((p) => ({ ...p, treatment_name: e.target.value }))}
                    placeholder="Ej: Radiofrecuencia Facial" className="mt-1 rounded-xl" required />
                  </div>
                  <div>
                    <Label>Tipo *</Label>
                    <Select value={formData.treatment_type} onValueChange={(v) => setFormData((p) => ({ ...p, treatment_type: v }))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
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
                  <Label>Objetivo</Label>
                  <Textarea value={formData.objective}
                  onChange={(e) => setFormData((p) => ({ ...p, objective: e.target.value }))}
                  className="mt-1 rounded-xl" rows={2} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>N° de sesiones</Label>
                    <Input type="number" value={formData.total_sessions}
                    onChange={(e) => setFormData((p) => ({ ...p, total_sessions: e.target.value }))}
                    placeholder="Ej: 10" className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Frecuencia</Label>
                    <Input value={formData.frequency}
                    onChange={(e) => setFormData((p) => ({ ...p, frequency: e.target.value }))}
                    placeholder="Ej: 2 veces/semana" className="mt-1 rounded-xl" />
                  </div>
                </div>
                <div>
                  <Label>Aparatología</Label>
                  <Input value={formData.equipment_used}
                  onChange={(e) => setFormData((p) => ({ ...p, equipment_used: e.target.value }))}
                  placeholder="Separar por comas" className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label>Recomendaciones en casa</Label>
                  <Textarea value={formData.home_recommendations}
                  onChange={(e) => setFormData((p) => ({ ...p, home_recommendations: e.target.value }))}
                  className="mt-1 rounded-xl" rows={2} />
                </div>
                <div className="flex items-center gap-3 p-3 bg-orange-50 border border-orange-200 rounded-xl">
                  <input
                    type="checkbox"
                    id="is_invasive"
                    checked={!!formData.is_invasive}
                    onChange={(e) => setFormData((p) => ({ ...p, is_invasive: e.target.checked }))}
                    className="w-4 h-4 accent-orange-500 cursor-pointer"
                  />
                  <Label htmlFor="is_invasive" className="cursor-pointer text-orange-800 font-medium">Invasivo</Label>
                  <span className="text-xs text-orange-600">Marcar si el tratamiento implica procedimientos invasivos</span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Fecha inicio</Label>
                    <Input type="date" value={formData.start_date}
                    onChange={(e) => setFormData((p) => ({ ...p, start_date: e.target.value }))}
                    className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Fecha fin</Label>
                    <Input type="date" value={formData.end_date}
                    onChange={(e) => setFormData((p) => ({ ...p, end_date: e.target.value }))}
                    className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Profesional</Label>
                    <Input value={formData.responsible_professional}
                    onChange={(e) => setFormData((p) => ({ ...p, responsible_professional: e.target.value }))}
                    className="mt-1 rounded-xl" />
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">Cancelar</Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Crear
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {treatments.length === 0 ?
        <div className="text-center py-12">
            <Sparkles className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay tratamientos registrados</p>
          </div> :

        <div className="space-y-3">
            {treatments.map((treatment) => {
            const completedSessions = sessions.filter((s) => s.treatment_plan_id === treatment.id).length;
            const treatmentPhotos = photos.filter((p) => p.treatment_plan_id === treatment.id).length;
            const progress = treatment.total_sessions ? Math.round(completedSessions / treatment.total_sessions * 100) : 0;
            return (
              <div key={treatment.id}
              className="p-4 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50/30 transition-all cursor-pointer group"
              onClick={() => setSelectedTreatmentId(treatment.id)}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-slate-800 group-hover:text-teal-700 transition-colors">{treatment.treatment_name}</h4>
                         <Badge className={treatmentTypeColors[treatment.treatment_type] || "bg-slate-100"}>{treatment.treatment_type}</Badge>
                         <Badge className={statusColors[treatment.status] || "bg-slate-100"}>{treatment.status}</Badge>
                         {treatment.is_invasive
                           ? <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" title="Tratamiento invasivo" />
                           : <Star className="w-4 h-4 text-slate-300" title="No invasivo" />}
                      </div>
                      <div className="flex items-center gap-4 mt-2 text-xs text-slate-500 flex-wrap">
                        {treatment.start_date &&
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatBogota(treatment.start_date, "dd/MM/yyyy")}</span>
                      }
                        <span className="flex items-center gap-1"><CalendarDays className="w-3 h-3" />{completedSessions} sesiones</span>
                        <span className="flex items-center gap-1"><Camera className="w-3 h-3" />{treatmentPhotos} fotos</span>
                        {treatment.origen && (
                          <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium ${treatment.origen === "Venta" ? "bg-blue-50 text-blue-600" : "bg-violet-50 text-violet-600"}`}>
                            {treatment.origen === "Venta" ? "🛒 Venta" : "➕ Manual"}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-slate-400">
                        {treatment.creado_por && (
                          <span title="Creado por">👤 {treatment.creado_por}</span>
                        )}
                        {treatment.modificado_por && treatment.modificado_por !== treatment.creado_por && (
                          <span title="Modificado por">✏️ {treatment.modificado_por}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {e.stopPropagation();setDeleteTreatmentId(treatment.id);}}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                      <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-teal-500 transition-colors" />
                    </div>
                  </div>
                  {treatment.total_sessions &&
                <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Sesión {completedSessions}/{treatment.total_sessions}</span>
                        <span className="text-teal-600 font-medium">{progress}%</span>
                      </div>
                      <Progress value={progress} className="h-1.5" />
                    </div>
                }
                </div>);

          })}
          </div>
        }
      </div>

      {/* Delete treatment confirm */}
      <AlertDialog open={!!deleteTreatmentId} onOpenChange={() => setDeleteTreatmentId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plan de tratamiento?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará el plan. Las sesiones y fotos asociadas permanecerán. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deleteTreatmentId)} className="bg-red-500 hover:bg-red-600">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>);

}