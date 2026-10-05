import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { toast } from "sonner";
import {
  ArrowLeft, Save, Loader2, CheckCircle2, AlertTriangle,
  Cpu, MapPin, Calendar, Wrench, ChevronRight, MoreHorizontal,
  Camera, Badge as BadgeIcon
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

import TabGeneralInfo from "@/components/activos/detalle/TabGeneralInfo";
import TabTecnica from "@/components/activos/detalle/TabTecnica";
import TabMantenimiento from "@/components/activos/detalle/TabMantenimiento";
import TabLimpieza from "@/components/activos/detalle/TabLimpieza";
import TabIncidentes from "@/components/activos/detalle/TabIncidentes";
import TabDocumentos from "@/components/activos/detalle/TabDocumentos";
import TabHistorial from "@/components/activos/detalle/TabHistorial";

const STATE_COLORS = {
  "Operativo": "bg-emerald-100 text-emerald-700 border-emerald-200",
  "En mantenimiento": "bg-amber-100 text-amber-700 border-amber-200",
  "Fuera de servicio": "bg-red-100 text-red-700 border-red-200",
  "Dado de baja": "bg-slate-100 text-slate-500 border-slate-200"
};

const TABS = [
  { id: "general", label: "Información General", requiredFields: ["nombre", "categoria", "estado"] },
  { id: "tecnica", label: "Información Técnica", requiredFields: [] },
  { id: "mantenimiento", label: "Mantenimiento", requiredFields: [] },
  { id: "limpieza", label: "Limpieza y Desinfección", requiredFields: [] },
  { id: "incidentes", label: "Incidentes", requiredFields: [] },
  { id: "documentos", label: "Documentos", requiredFields: [] },
  { id: "historial", label: "Historial", requiredFields: [] },
];

const empty = {
  nombre: "", codigo_interno: "", categoria: "", tipo_equipo: "",
  marca: "", modelo: "", serial: "", fabricante: "",
  invima: "", clasificacion_sanitaria: "", proveedor_nombre: "",
  fecha_adquisicion: "", valor_adquisicion: "", vida_util_años: "",
  costo_instalacion: "", costo_adecuacion: "", otros_costos_iniciales: "", mantenimiento_estimado_vida_util: "", otros_costos_propiedad: "", valor_residual: "",
  dias_operativos_mes: "", horas_disponibles_dia: "", factor_utilizacion: "",
  meses_garantia: "", frecuencia_mantenimientos: "",
  tipo_mantenimiento: "Preventivo", ultimo_mantenimiento: "", proximo_mantenimiento: "",
  estado: "Operativo", ubicacion: "", responsable_nombre: "",
  voltaje: "", potencia_watts: "", frecuencia_hz: "", consumo_electrico: "",
  contraindicaciones: "", recomendaciones_fabricante: "",
  protocolo_limpieza: "", frecuencia_limpieza: "",
  notas: "", foto_url: "",
  docs_factura: false, docs_garantia: false, docs_hoja_vida_biomedico: false,
  docs_certificado_propiedad: false, docs_manual_equipo: false,
  docs_certificado_capacitacion: false, docs_hoja_mantenimientos: false,
  archivos_documentos: []
};

export default function ActivoDetalle() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { scopeData, filtroSede, sede } = useTenant();
  const { config } = useRegional();

  const urlParams = new URLSearchParams(window.location.search);
  const activoId = urlParams.get("id");
  const mode = activoId ? "edit" : "create";

  const [form, setForm] = useState(empty);
  const [activeTab, setActiveTab] = useState("general");
  const [isDirty, setIsDirty] = useState(false);
  const [tabCounts, setTabCounts] = useState({});
  const tabsRef = useRef(null);

  // Cargar activo existente
  const { data: activoData, isLoading: loadingActivo } = useQuery({
    queryKey: ["activo", activoId],
    queryFn: () => base44.entities.ActivoFijo.filter({ id: activoId }),
    enabled: !!activoId,
  });

  // Contadores para badges de tabs
  const { data: mantenimientos = [] } = useQuery({
    queryKey: ["mantenimientos_activo", activoId],
    queryFn: () => base44.entities.MantenimientoActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });
  const { data: limpiezas = [] } = useQuery({
    queryKey: ["limpiezas_activo", activoId],
    queryFn: () => base44.entities.LimpiezaActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });
  const { data: incidentes = [] } = useQuery({
    queryKey: ["incidentes_activo", activoId],
    queryFn: () => base44.entities.IncidenteActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });
  const { data: documentos = [] } = useQuery({
    queryKey: ["documentos_activo", activoId],
    queryFn: () => base44.entities.DocumentoActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });

  useEffect(() => {
    if (activoData && activoData.length > 0) {
      const a = activoData[0];
      setForm({
        nombre: a.nombre || "", codigo_interno: a.codigo_interno || "",
        categoria: a.categoria || "", tipo_equipo: a.tipo_equipo || "",
        marca: a.marca || "", modelo: a.modelo || "", serial: a.serial || "",
        fabricante: a.fabricante || "", invima: a.invima || "",
        clasificacion_sanitaria: a.clasificacion_sanitaria || "",
        proveedor_nombre: a.proveedor_nombre || "",
        fecha_adquisicion: a.fecha_adquisicion || "",
        valor_adquisicion: a.valor_adquisicion || "",
        vida_util_años: a.vida_util_años || "",
        costo_instalacion: a.costo_instalacion ?? "", costo_adecuacion: a.costo_adecuacion ?? "", otros_costos_iniciales: a.otros_costos_iniciales ?? "", mantenimiento_estimado_vida_util: a.mantenimiento_estimado_vida_util ?? "", otros_costos_propiedad: a.otros_costos_propiedad ?? "", valor_residual: a.valor_residual ?? "",
        dias_operativos_mes: a.dias_operativos_mes ?? "", horas_disponibles_dia: a.horas_disponibles_dia ?? "", factor_utilizacion: a.factor_utilizacion ?? "",
        meses_garantia: a.meses_garantia || "",
        frecuencia_mantenimientos: a.frecuencia_mantenimientos || "",
        tipo_mantenimiento: a.tipo_mantenimiento || "Preventivo",
        ultimo_mantenimiento: a.ultimo_mantenimiento || "",
        proximo_mantenimiento: a.proximo_mantenimiento || "",
        estado: a.estado || "Operativo",
        ubicacion: a.ubicacion || "",
        responsable_nombre: a.responsable_nombre || "",
        voltaje: a.voltaje || "", potencia_watts: a.potencia_watts || "",
        frecuencia_hz: a.frecuencia_hz || "", consumo_electrico: a.consumo_electrico || "",
        contraindicaciones: a.contraindicaciones || "",
        recomendaciones_fabricante: a.recomendaciones_fabricante || "",
        protocolo_limpieza: a.protocolo_limpieza || "",
        frecuencia_limpieza: a.frecuencia_limpieza || "",
        notas: a.notas || "", foto_url: a.foto_url || "",
        docs_factura: !!a.docs_factura, docs_garantia: !!a.docs_garantia,
        docs_hoja_vida_biomedico: !!a.docs_hoja_vida_biomedico,
        docs_certificado_propiedad: !!a.docs_certificado_propiedad,
        docs_manual_equipo: !!a.docs_manual_equipo,
        docs_certificado_capacitacion: !!a.docs_certificado_capacitacion,
        docs_hoja_mantenimientos: !!a.docs_hoja_mantenimientos,
        archivos_documentos: a.archivos_documentos || []
      });
    }
  }, [activoData]);

  useEffect(() => {
    setTabCounts({
      mantenimiento: mantenimientos.length,
      limpieza: limpiezas.length,
      incidentes: incidentes.length,
      documentos: documentos.length,
    });
  }, [mantenimientos, limpiezas, incidentes, documentos]);

  const handleFormChange = (updates) => {
    setForm(prev => ({ ...prev, ...updates }));
    setIsDirty(true);
  };

  // Progreso del formulario (solo tab General)
  const progressFields = ["nombre", "categoria", "estado", "marca", "modelo", "serial",
    "fecha_adquisicion", "valor_adquisicion", "vida_util_años", "ubicacion"];
  const completedFields = progressFields.filter(f => form[f] && String(form[f]).trim() !== "");
  const progressPct = Math.round((completedFields.length / progressFields.length) * 100);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toLocaleString("es-CO", { timeZone: config.zona_horaria || "America/Bogota" }).slice(0, 16);
      const scope = scopeData();
      const camposNumericos = ["valor_adquisicion", "vida_util_años", "costo_instalacion", "costo_adecuacion", "otros_costos_iniciales", "mantenimiento_estimado_vida_util", "otros_costos_propiedad", "valor_residual", "dias_operativos_mes", "horas_disponibles_dia", "factor_utilizacion", "meses_garantia", "frecuencia_mantenimientos", "potencia_watts"];
      const payload = { ...data, ...scope };
      camposNumericos.forEach((campo) => { payload[campo] = data[campo] === "" ? null : Number(data[campo]); });
      if (!payload.codigo_interno) {
        const sigla = (payload.categoria || "ACT").substring(0, 3).toUpperCase();
        payload.codigo_interno = `${sigla}-${Date.now().toString().slice(-5)}`;
      }
      const response = await base44.functions.invoke("recalcularCostoMinutoActivo", { activoId: mode === "edit" ? activoId : null, datos: payload, configuracionRegional: config });
      if (response.data?.calculo?.residualExcedeCostos) toast.warning("El valor residual supera los costos acumulados; el TCO se guardó en 0");
      return response.data.activo;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["activos"] });
      queryClient.invalidateQueries({ queryKey: ["activo", activoId] });
      setIsDirty(false);
      toast.success(mode === "create" ? "Activo creado correctamente" : "Activo actualizado correctamente");
      if (mode === "create" && result?.id) {
        navigate(`/ActivoDetalle?id=${result.id}`);
      }
    },
    onError: () => toast.error("Error al guardar el activo")
  });

  const handleSave = () => {
    if (!form.nombre.trim()) {
      toast.error("El nombre del activo es obligatorio");
      setActiveTab("general");
      return;
    }
    saveMutation.mutate(form);
  };

  const getTabStatus = (tab) => {
    if (tab.id === "general") {
      const required = ["nombre", "categoria"];
      const missing = required.filter(f => !form[f] || String(form[f]).trim() === "");
      return missing.length > 0 ? "warning" : "ok";
    }
    return "neutral";
  };

  const activo = activoData?.[0];

  if (loadingActivo && activoId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col">
      {/* ─── STICKY HEADER ─── */}
      <div className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
        {/* Top bar */}
        <div className="px-4 md:px-6 py-3 flex items-center justify-between gap-4">
          {/* Left: back + identity */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate("/ActivosFijos")}
              className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-500 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {/* Foto del equipo */}
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-100 to-cyan-100 border border-teal-200 flex items-center justify-center shrink-0 overflow-hidden">
              {form.foto_url
                ? <img src={form.foto_url} alt="" className="w-full h-full object-cover" />
                : <Cpu className="w-5 h-5 text-teal-500" />
              }
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-semibold text-slate-800 text-base truncate">
                  {form.nombre || "Nuevo equipo"}
                </h1>
                {form.codigo_interno && (
                  <span className="text-xs text-slate-400 font-mono hidden sm:block">{form.codigo_interno}</span>
                )}
                {form.estado && (
                  <Badge className={`text-xs border ${STATE_COLORS[form.estado]} hidden sm:flex`}>
                    {form.estado}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                {form.ubicacion && (
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {form.ubicacion}
                  </span>
                )}
                {form.proximo_mantenimiento && (
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Wrench className="w-3 h-3" />
                    Próx. mant: {form.proximo_mantenimiento}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: progress + actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Progress indicator */}
            <div className="hidden md:flex items-center gap-2">
              <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-teal-400 to-teal-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-xs text-slate-400">{progressPct}%</span>
            </div>

            {isDirty && (
              <span className="text-xs text-amber-500 hidden sm:block">● Sin guardar</span>
            )}

            <Button
              onClick={handleSave}
              disabled={saveMutation.isPending}
              size="sm"
              className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"
            >
              {saveMutation.isPending
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Save className="w-3.5 h-3.5" />
              }
              <span className="hidden sm:block">Guardar</span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="rounded-xl">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => navigate("/ActivosFijos")}>
                  Volver al listado
                </DropdownMenuItem>
                {activoId && (
                  <DropdownMenuItem
                    className="text-red-600"
                    onClick={async () => {
                      if (confirm("¿Eliminar este activo?")) {
                        await base44.entities.ActivoFijo.delete(activoId);
                        queryClient.invalidateQueries({ queryKey: ["activos"] });
                        navigate("/ActivosFijos");
                        toast.success("Activo eliminado");
                      }
                    }}
                  >
                    Eliminar activo
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* ─── TABS ─── */}
        <div
          ref={tabsRef}
          className="flex overflow-x-auto scrollbar-hide border-t border-slate-100 px-4 md:px-6"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const status = getTabStatus(tab);
            const count = tabCounts[tab.id];

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3 md:px-4 py-3 text-sm font-medium whitespace-nowrap transition-all border-b-2 -mb-px ${
                  isActive
                    ? "text-teal-600 border-teal-500"
                    : "text-slate-500 border-transparent hover:text-slate-700 hover:border-slate-200"
                }`}
              >
                {status === "ok" && tab.id === "general" && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                )}
                {status === "warning" && tab.id === "general" && (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                )}
                {tab.label}
                {count > 0 && (
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                    isActive ? "bg-teal-100 text-teal-600" : "bg-slate-100 text-slate-500"
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── TAB CONTENT ─── */}
      <div className="flex-1 px-4 md:px-6 lg:px-8 py-6 max-w-6xl mx-auto w-full">
        {activeTab === "general" && (
          <TabGeneralInfo
            form={form}
            onChange={handleFormChange}
            activo={activo}
            mode={mode}
          />
        )}
        {activeTab === "tecnica" && (
          <TabTecnica
            form={form}
            onChange={handleFormChange}
            activoId={activoId}
          />
        )}
        {activeTab === "mantenimiento" && (
          <TabMantenimiento
            activoId={activoId}
            activoNombre={form.nombre}
            form={form}
            onChange={handleFormChange}
          />
        )}
        {activeTab === "limpieza" && (
          <TabLimpieza
            activoId={activoId}
            activoNombre={form.nombre}
            form={form}
            onChange={handleFormChange}
          />
        )}
        {activeTab === "incidentes" && (
          <TabIncidentes
            activoId={activoId}
            activoNombre={form.nombre}
          />
        )}
        {activeTab === "documentos" && (
          <TabDocumentos
            activoId={activoId}
            activoNombre={form.nombre}
          />
        )}
        {activeTab === "historial" && (
          <TabHistorial
            activo={activo}
          />
        )}
      </div>

      {/* ─── MOBILE STICKY SAVE ─── */}
      <div className="md:hidden sticky bottom-0 bg-white border-t border-slate-200 p-3 flex gap-2">
        <Button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="flex-1 bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          Guardar
        </Button>
      </div>
    </div>
  );
}