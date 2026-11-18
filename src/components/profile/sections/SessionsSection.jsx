import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient, useMutation as useM } from "@tanstack/react-query";
import { formatBogota } from "../../../utils/timezone";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { CalendarDays, Save, Loader2, Plus, CheckCircle, PackageCheck, Info, Search, Trash2, X } from "lucide-react";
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
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import InsumoConsumoDialog from "./InsumoConsumoDialog";

const EMPTY_FORM = (professionalName) => ({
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
  professional_signature: false,
});

const EMPTY_MEASURES = {
  measurement_date: format(new Date(), "yyyy-MM-dd"),
  weight: "",
  height: "",
  body_fat_percentage: "",
  muscle_mass_percentage: "",
  water_percentage: "",
  abdomen_high: "",
  abdomen_mid: "",
  abdomen_low: "",
  hip: "",
  busto: "",
  neck: "",
  arm_right: "",
  arm_left: "",
  thigh_right: "",
  thigh_left: "",
  observations: "",
};

function MeasureInput({ label, field, measures, onChange }) {
  return (
    <div>
      <Label className="text-xs text-slate-600">{label}</Label>
      <Input
        type="number"
        step="0.1"
        min="0"
        value={measures[field]}
        onChange={(e) => onChange(field, e.target.value)}
        className="mt-1 rounded-xl h-8 text-sm"
      />
    </div>
  );
}

export default function SessionsSection({ patientId, sessions = [], treatments = [], onUpdate, onTreatmentsUpdate, professionalName, patient }) {
  const requestIdsRef = React.useRef(new Map());
  const getRequestId = (key) => {
    if (!requestIdsRef.current.has(key)) requestIdsRef.current.set(key, crypto.randomUUID());
    return requestIdsRef.current.get(key);
  };
  const clearRequestId = (key) => requestIdsRef.current.delete(key);
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("general");
  const [savedSession, setSavedSession] = useState(null); // sesión recién guardada para pestaña insumos
  const [formData, setFormData] = useState(EMPTY_FORM(professionalName));
  const [measures, setMeasures] = useState(EMPTY_MEASURES);
  const [insumoOpen, setInsumoOpen] = useState(false);
  const [insumoSession, setInsumoSession] = useState(null);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const cleanData = {
        ...data,
        patient_id: patientId,
        session_number: parseInt(data.session_number),
        equipment_used: data.equipment_used ? data.equipment_used.split(",").map(s => s.trim()) : [],
        products_used: data.products_used ? data.products_used.split(",").map(s => s.trim()) : [],
      };
      const session = await base44.entities.SessionEvolution.create(cleanData);

      // Sincronizar cita y actualizar estado del plan de tratamiento
      try {
        await base44.functions.invoke("sincronizarSesionCita", { action: "registrarEvolucion", session_id: session.id });
      } catch (err) {
        console.error("Error sincronizando sesión con cita:", err);
      }

      // Guardar medidas si hay algún valor
      const hasMeasures = Object.entries(measures).some(
        ([k, v]) => k !== "measurement_date" && k !== "observations" && v !== ""
      );
      if (hasMeasures) {
        const cleanMeasures = { measurement_date: measures.measurement_date, observations: measures.observations };
        Object.entries(measures).forEach(([k, v]) => {
          if (k !== "measurement_date" && k !== "observations" && v !== "") {
            cleanMeasures[k] = parseFloat(v);
          }
        });
        await base44.entities.BodyMeasurement.create({
          ...cleanMeasures,
          patient_id: patientId,
          treatment_plan_id: data.treatment_plan_id || "",
          session_evolution_id: session.id,
        });
      }

      return session;
    },
    onSuccess: (session) => {
      queryClient.invalidateQueries({ queryKey: ["sessions", patientId] });
      queryClient.invalidateQueries({ queryKey: ["treatments", patientId] });
      toast.success("Sesión registrada");
      setSavedSession(session);
      setActiveTab("insumos");
      onUpdate?.();
      onTreatmentsUpdate?.();
    },
    onError: () => toast.error("Error al guardar"),
  });

  const resetAndClose = () => {
    setIsOpen(false);
    setActiveTab("general");
    setSavedSession(null);
    setFormData(EMPTY_FORM(professionalName));
    setMeasures(EMPTY_MEASURES);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const currTreatment = getCurrentTreatment();
    if (currTreatment?.total_sessions) {
      const tomadas = sessions.filter(s => s.treatment_plan_id === currTreatment.id).length;
      if (tomadas >= currTreatment.total_sessions || currTreatment.status === "Completado") {
        toast.error(`Este tratamiento ya está completado (${tomadas}/${currTreatment.total_sessions} sesiones). No se pueden agregar más sesiones.`);
        return;
      }
    }
    saveMutation.mutate(formData);
  };

  const handleMeasureChange = (field, value) => {
    setMeasures((prev) => ({ ...prev, [field]: value }));
  };

  const getTreatmentName = (treatmentId) => {
    const treatment = treatments.find((t) => t.id === treatmentId);
    return treatment?.treatment_name || "Sin tratamiento asignado";
  };

  const getCurrentTreatment = () => {
    return treatments.find((t) => t.id === formData.treatment_plan_id) || null;
  };

  const sortedSessions = [...sessions].sort(
    (a, b) => new Date(b.session_date) - new Date(a.session_date)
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
          <Button
            onClick={() => setIsOpen(true)}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl"
          >
            <Plus className="w-4 h-4 mr-2" />
            Registrar Sesión
          </Button>
        </div>

        {/* Dialog principal con pestañas */}
        <Dialog open={isOpen} onOpenChange={(o) => { if (!o) resetAndClose(); }}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Registrar Nueva Sesión</DialogTitle>
            </DialogHeader>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-2">
              <TabsList className="grid grid-cols-3 w-full rounded-xl">
                <TabsTrigger value="general">General</TabsTrigger>
                <TabsTrigger value="medidas">Medidas Antrop.</TabsTrigger>
                <TabsTrigger value="insumos" disabled={!savedSession}>
                  Insumos
                </TabsTrigger>
              </TabsList>

              {/* ── Pestaña 1: General ── */}
              <TabsContent value="general">
                <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Fecha de sesión</Label>
                      <Input
                        type="date"
                        value={formData.session_date}
                        onChange={(e) => setFormData((p) => ({ ...p, session_date: e.target.value }))}
                        className="mt-1 rounded-xl"
                      />
                    </div>
                    <div>
                      <Label>Número de sesión</Label>
                      <Input
                        type="number"
                        min="1"
                        value={formData.session_number}
                        onChange={(e) => setFormData((p) => ({ ...p, session_number: e.target.value }))}
                        className="mt-1 rounded-xl"
                      />
                    </div>
                  </div>

                  {treatments.length > 0 && (
                    <div>
                      <Label>Tratamiento asociado</Label>
                      <Select
                        value={formData.treatment_plan_id}
                        onValueChange={(v) => setFormData((p) => ({ ...p, treatment_plan_id: v }))}
                      >
                        <SelectTrigger className="mt-1 rounded-xl">
                          <SelectValue placeholder="Seleccionar tratamiento" />
                        </SelectTrigger>
                        <SelectContent>
                          {treatments.map((t) => {
                            const tomadas = sessions.filter(s => s.treatment_plan_id === t.id).length;
                            const finalizado = (t.total_sessions > 0 && tomadas >= t.total_sessions) || t.status === "Completado";
                            return (
                              <SelectItem key={t.id} value={t.id} disabled={finalizado} className={finalizado ? "opacity-50 cursor-not-allowed" : ""}>
                                <div className="flex items-center justify-between gap-2 w-full">
                                  <span>{t.treatment_name}</span>
                                  {finalizado && <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">COMPLETADO</span>}
                                </div>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div>
                    <Label>Procedimiento realizado</Label>
                    <Textarea
                      value={formData.procedure_performed}
                      onChange={(e) => setFormData((p) => ({ ...p, procedure_performed: e.target.value }))}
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
                        onChange={(e) => setFormData((p) => ({ ...p, equipment_used: e.target.value }))}
                        placeholder="Separar por comas"
                        className="mt-1 rounded-xl"
                      />
                    </div>
                    <div>
                      <Label>Productos utilizados</Label>
                      <Input
                        value={formData.products_used}
                        onChange={(e) => setFormData((p) => ({ ...p, products_used: e.target.value }))}
                        placeholder="Separar por comas"
                        className="mt-1 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Reacción del paciente</Label>
                    <Textarea
                      value={formData.patient_reaction}
                      onChange={(e) => setFormData((p) => ({ ...p, patient_reaction: e.target.value }))}
                      placeholder="¿Cómo reaccionó el paciente durante y después del procedimiento?"
                      className="mt-1 rounded-xl"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label>Cambios observados</Label>
                    <Textarea
                      value={formData.observed_changes}
                      onChange={(e) => setFormData((p) => ({ ...p, observed_changes: e.target.value }))}
                      placeholder="Mejoras o cambios notados..."
                      className="mt-1 rounded-xl"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label>Recomendaciones post sesión</Label>
                    <Textarea
                      value={formData.post_session_recommendations}
                      onChange={(e) => setFormData((p) => ({ ...p, post_session_recommendations: e.target.value }))}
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
                        onChange={(e) => setFormData((p) => ({ ...p, professional_name: e.target.value }))}
                        className="mt-1 rounded-xl"
                      />
                    </div>
                    <div className="flex items-center gap-3 mt-6">
                      <Checkbox
                        id="signature"
                        checked={formData.professional_signature}
                        onCheckedChange={(checked) => setFormData((p) => ({ ...p, professional_signature: checked }))}
                      />
                      <label htmlFor="signature" className="text-sm text-slate-600 cursor-pointer">
                        Firmar sesión
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" onClick={resetAndClose} className="rounded-xl">
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={saveMutation.isPending}
                      className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
                    >
                      {saveMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      ) : (
                        <Save className="w-4 h-4 mr-2" />
                      )}
                      Guardar Sesión
                    </Button>
                  </div>
                </form>
              </TabsContent>

              {/* ── Pestaña 2: Medidas Antropométricas ── */}
              <TabsContent value="medidas">
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Fecha de medición</Label>
                      <Input
                        type="date"
                        value={measures.measurement_date}
                        onChange={(e) => handleMeasureChange("measurement_date", e.target.value)}
                        className="mt-1 rounded-xl"
                      />
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Composición corporal</p>
                  <div className="grid grid-cols-3 gap-3">
                    <MeasureInput label="Peso (kg)" field="weight" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Talla (cm)" field="height" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="% Grasa" field="body_fat_percentage" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="% Músculo" field="muscle_mass_percentage" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="% Agua" field="water_percentage" measures={measures} onChange={handleMeasureChange} />
                  </div>

                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Circunferencias (cm)</p>
                  <div className="grid grid-cols-3 gap-3">
                    <MeasureInput label="Abdomen alto" field="abdomen_high" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Abdomen medio" field="abdomen_mid" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Abdomen bajo" field="abdomen_low" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Cadera" field="hip" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Busto" field="busto" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Cuello" field="neck" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Brazo der." field="arm_right" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Brazo izq." field="arm_left" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Muslo der." field="thigh_right" measures={measures} onChange={handleMeasureChange} />
                    <MeasureInput label="Muslo izq." field="thigh_left" measures={measures} onChange={handleMeasureChange} />
                  </div>

                  <div>
                    <Label>Observaciones</Label>
                    <Textarea
                      value={measures.observations}
                      onChange={(e) => handleMeasureChange("observations", e.target.value)}
                      placeholder="Notas adicionales sobre las medidas..."
                      className="mt-1 rounded-xl"
                      rows={2}
                    />
                  </div>

                  <p className="text-xs text-slate-400 italic">
                    Las medidas se guardarán junto con la sesión al hacer clic en "Guardar Sesión" desde la pestaña General.
                  </p>
                </div>
              </TabsContent>

              {/* ── Pestaña 3: Insumos ── */}
              <TabsContent value="insumos">
                {savedSession ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700">
                      <CheckCircle className="w-4 h-4 shrink-0" />
                      Sesión #{savedSession.session_number} guardada. Ahora puedes gestionar los insumos.
                    </div>
                    {/* Contenido inline de insumos */}
                    <InsumoConsumoInline
                      session={savedSession}
                      treatment={getCurrentTreatment()}
                      patient={patient}
                      profesionalName={professionalName}
                    />
                    <div className="flex justify-end pt-2">
                      <Button onClick={resetAndClose} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                        Finalizar
                      </Button>
                    </div>
                  </div>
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

        {/* InsumoConsumoDialog standalone (desde tarjeta de sesión existente) */}
        {insumoOpen && insumoSession && (
          <InsumoConsumoDialog
            open={insumoOpen}
            onClose={() => { setInsumoOpen(false); setInsumoSession(null); }}
            session={insumoSession}
            treatment={treatments.find(t => t.id === insumoSession.treatment_plan_id)}
            patient={patient}
            profesionalName={professionalName}
          />
        )}

        {/* Lista de sesiones */}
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
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg text-xs gap-1"
                      onClick={() => { setInsumoSession(session); setInsumoOpen(true); }}
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      Insumos
                    </Button>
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

// ── Insumos inline dentro del dialog (reutiliza lógica de InsumoConsumoDialog sin Dialog wrapper) ──

const fmt = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function InsumoConsumoInline({ session, treatment, patient, profesionalName }) {
  const requestIdsRef = React.useRef(new Map());
  const getRequestId = (key) => {
    if (!requestIdsRef.current.has(key)) requestIdsRef.current.set(key, crypto.randomUUID());
    return requestIdsRef.current.get(key);
  };
  const clearRequestId = (key) => requestIdsRef.current.delete(key);
  const queryClient = useQueryClient();

  const { data: insumos = [], isLoading } = useQuery({
    queryKey: ["insumos_sesion", session?.id],
    queryFn: () => base44.entities.InsumoConsumo.filter({ session_evolution_id: session.id }),
    enabled: !!session?.id,
  });

  const { data: todasSesionesServicio = [] } = useQuery({
    queryKey: ["sesiones_servicio_para_tratamiento", treatment?.treatment_name],
    queryFn: async () => {
      const servicios = await base44.entities.Servicio.filter({ nombre: treatment.treatment_name });
      if (!servicios.length) return [];
      return base44.entities.SesionServicio.filter({ servicio_id: servicios[0].id });
    },
    enabled: !!treatment?.treatment_name,
  });

  const { data: componentesAutoAll = [] } = useQuery({
    queryKey: ["componentes_auto", todasSesionesServicio.map(s => s.id).join(",")],
    queryFn: async () => {
      if (!todasSesionesServicio.length) return [];
      const all = await base44.entities.ComponenteSesion.list();
      const ids = new Set(todasSesionesServicio.map(s => s.id));
      return all.filter(c => ids.has(c.sesion_id) && c.tipo_componente === "Insumo");
    },
    enabled: todasSesionesServicio.length > 0,
  });

  const componentesAutoSesion = React.useMemo(() => {
    if (!session?.session_number || !todasSesionesServicio.length) return [];
    const sesionConf = todasSesionesServicio.find(s => s.numero_sesion === session.session_number);
    if (!sesionConf) return componentesAutoAll;
    return componentesAutoAll.filter(c => c.sesion_id === sesionConf.id);
  }, [componentesAutoAll, todasSesionesServicio, session]);

  const hayAuto = componentesAutoSesion.length > 0;
  const yaCargoAuto = insumos.some(i => i.origen === "Automatico");

  const cargaAutoMutation = useM({
    mutationFn: async () => {
      const inventarioAll = await base44.entities.Inventario.list();
      const hoy = formatBogota(new Date(), "yyyy-MM-dd");
      const lineas = componentesAutoSesion.map(comp => {
        const inv = inventarioAll.find(i => i.nombre.toLowerCase() === comp.nombre_componente.toLowerCase());
        return { inventario_id: inv?.id || "", producto_nombre: inv?.nombre || comp.nombre_componente, cantidad_solicitada: comp.cantidad || 1, allow_partial: true };
      });
      const order = `OINS-${Date.now()}`;
      const result = await base44.functions.invoke("gestionarConsumoInsumos", {
        action: "consume", session_id: session.id, request_id: getRequestId(`consume:auto:${session.id}`),
        orden_insumo: order, lineas,
        record: { paciente_nombre: `${patient.first_name} ${patient.last_name}`, treatment_nombre: treatment?.treatment_name || "", sesion_numero: session.session_number, colaborador_nombre: profesionalName || "", origen: "Automatico" }
      });
      return result?.data?.registros?.map(r => r.producto_nombre) || lineas.map(l => l.producto_nombre);
    },
    onSuccess: (creados) => {
      clearRequestId(`consume:auto:${session.id}`);
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success(`${creados.length} insumo(s) cargados automáticamente`);
    },
    onError: (e) => toast.error("Error: " + e.message),
  });

  const [deletingId, setDeletingId] = useState(null);
  const deleteMutation = useM({
    mutationFn: async (insumo) => base44.functions.invoke("gestionarConsumoInsumos", {
      action: "return_one", session_id: session.id, insumo_id: insumo.id, request_id: getRequestId(`return:one:${session.id}:${insumo.id}`)
    }),
    onSuccess: (_result, insumo) => {
      clearRequestId(`return:one:${session.id}:${insumo.id}`);
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success("Insumo eliminado y stock restaurado");
      setDeletingId(null);
    },
    onError: (e) => toast.error("Error: " + e.message),
  });

  const addMutation = useM({
    mutationFn: async (data) => base44.functions.invoke("gestionarConsumoInsumos", {
      action: "consume", session_id: session.id, request_id: getRequestId(`consume:manual:${session.id}:${data.inventario_id}:${data.cantidad}`),
      orden_insumo: `OINS-${Date.now()}`,
      lineas: [{ inventario_id: data.inventario_id, cantidad_solicitada: data.cantidad, allow_partial: false }],
      record: { paciente_nombre: `${patient.first_name} ${patient.last_name}`, treatment_nombre: treatment?.treatment_name || "", sesion_numero: session.session_number, colaborador_nombre: profesionalName || "", origen: "Manual" }
    }),
    onSuccess: (_result, data) => {
      clearRequestId(`consume:manual:${session.id}:${data.inventario_id}:${data.cantidad}`);
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success("Insumo agregado");
    },
    onError: (e) => toast.error("Error: " + e.message),
  });

  const totalCosto = insumos.reduce((s, i) => s + (i.costo_total || 0), 0);

  return (
    <div className="space-y-3">
      {/* Carga automática */}
      {hayAuto && !yaCargoAuto && (
        <div className="flex items-start gap-3 p-3 bg-teal-50 border border-teal-200 rounded-xl">
          <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-teal-800">Insumos configurados disponibles</p>
            <p className="text-xs text-teal-600 mt-0.5">{componentesAutoSesion.map(c => c.nombre_componente).join(", ")}</p>
          </div>
          <Button size="sm" onClick={() => cargaAutoMutation.mutate()} disabled={cargaAutoMutation.isPending}
            className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg shrink-0">
            {cargaAutoMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "⚡ Cargar"}
          </Button>
        </div>
      )}
      {hayAuto && yaCargoAuto && (
        <div className="flex items-center gap-2 p-2.5 bg-green-50 border border-green-200 rounded-xl text-xs text-green-700">
          <CheckCircle className="w-4 h-4" /> Insumos automáticos ya cargados.
        </div>
      )}
      {!hayAuto && (
        <div className="flex items-center gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
          <Info className="w-4 h-4" /> No hay insumos configurados. Agrega manualmente.
        </div>
      )}

      {/* Lista */}
      {isLoading ? (
        <div className="flex items-center justify-center py-6 text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Cargando...
        </div>
      ) : insumos.length > 0 ? (
        <div className="border border-slate-100 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase">
            Insumos registrados ({insumos.length})
          </div>
          {insumos.map(ins => (
            <div key={ins.id} className="flex items-center justify-between px-3 py-2 border-b border-slate-50 text-sm hover:bg-slate-50 group">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-800">{ins.producto_nombre}</span>
                  <Badge className={ins.origen === "Automatico" ? "bg-teal-100 text-teal-700 text-xs" : "bg-violet-100 text-violet-700 text-xs"}>
                    {ins.origen === "Automatico" ? "⚙️ Auto" : "✍️ Manual"}
                  </Badge>
                </div>
                <p className="text-xs text-slate-400">{ins.cantidad} {ins.unidad || "ud"} · {fmt(ins.costo_total)}</p>
              </div>
              <button onClick={() => { setDeletingId(ins.id); deleteMutation.mutate(ins); }}
                disabled={deletingId === ins.id && deleteMutation.isPending}
                className="ml-2 p-1.5 rounded text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                {deletingId === ins.id && deleteMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          ))}
          <div className="flex justify-between px-3 py-2 bg-slate-50 border-t text-xs">
            <span className="text-slate-500 font-medium">Costo total</span>
            <span className="font-bold text-teal-700">{fmt(totalCosto)}</span>
          </div>
        </div>
      ) : (
        <div className="text-center py-4 text-slate-400 text-sm">No hay insumos registrados.</div>
      )}

      {/* Agregar manual */}
      <AddInsumoInline onAdd={(data) => addMutation.mutate(data)} isPending={addMutation.isPending} />
    </div>
  );
}

function AddInsumoInline({ onAdd, isPending }) {
  const [search, setSearch] = useState("");
  const [showDrop, setShowDrop] = useState(false);
  const [selected, setSelected] = useState(null);
  const [cantidad, setCantidad] = useState("1");

  const { data: inventario = [] } = useQuery({
    queryKey: ["inventario_insumos"],
    queryFn: () => base44.entities.Inventario.list("nombre"),
  });

  const filtrados = React.useMemo(() => {
    if (!search.trim()) return inventario.slice(0, 20);
    const s = search.toLowerCase();
    return inventario.filter(i => i.nombre.toLowerCase().includes(s) || (i.codigo || "").toLowerCase().includes(s)).slice(0, 20);
  }, [inventario, search]);

  const handleAdd = () => {
    if (!selected) { toast.error("Selecciona un insumo"); return; }
    const cant = parseFloat(cantidad);
    if (!cant || cant <= 0) { toast.error("Cantidad inválida"); return; }
    if (cant > (selected.stock_actual || 0)) { toast.error(`Stock insuficiente: ${selected.stock_actual || 0}`); return; }
    onAdd({
      inventario_id: selected.id, producto_nombre: selected.nombre, codigo: selected.codigo || "",
      cantidad: cant, unidad: selected.unidad || "", costo_unitario: selected.precio_compra || 0,
      costo_total: cant * (selected.precio_compra || 0), stock_al_consumo: selected.stock_actual || 0, origen: "Manual",
    });
    setSelected(null); setSearch(""); setCantidad("1");
  };

  return (
    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
      <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Agregar insumo</p>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
        <Input value={search} onChange={e => { setSearch(e.target.value); setShowDrop(true); setSelected(null); }}
          onFocus={() => setShowDrop(true)} placeholder="Buscar producto..." className="pl-8 h-8 text-sm rounded-lg" />
        {search && (
          <button onClick={() => { setSearch(""); setSelected(null); setShowDrop(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {showDrop && filtrados.length > 0 && !selected && (
          <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto">
            {filtrados.map(item => (
              <button key={item.id} type="button" onMouseDown={() => { setSelected(item); setSearch(item.nombre); setShowDrop(false); }}
                className="w-full flex items-center justify-between px-3 py-2 hover:bg-teal-50 text-left">
                <div>
                  <p className="text-sm font-medium text-slate-700">{item.nombre}</p>
                  <p className="text-xs text-slate-400">{item.codigo || ""} · Stock: {item.stock_actual || 0}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Input type="number" value={cantidad} onChange={e => setCantidad(e.target.value)}
          min="0.01" step="0.01" placeholder="Cantidad" className="h-8 text-sm rounded-lg flex-1" />
        <Button type="button" onClick={handleAdd} disabled={isPending || !selected} size="sm"
          className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg h-8 px-3 gap-1">
          {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Agregar
        </Button>
      </div>
    </div>
  );
}