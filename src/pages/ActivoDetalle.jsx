import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Loader2, ArrowLeft, Save, MoreHorizontal, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useTenant } from "@/lib/TenantContext";

import ActivoTabInfoGeneral from "@/components/activos/tabs/ActivoTabInfoGeneral";
import ActivoTabTecnica from "@/components/activos/tabs/ActivoTabTecnica";
import ActivoTabMantenimiento from "@/components/activos/tabs/ActivoTabMantenimiento";
import ActivoTabLimpieza from "@/components/activos/tabs/ActivoTabLimpieza";
import ActivoTabIncidentes from "@/components/activos/tabs/ActivoTabIncidentes";
import ActivoTabDocumentos from "@/components/activos/tabs/ActivoTabDocumentos";
import ActivoTabHistorial from "@/components/activos/tabs/ActivoTabHistorial";

const STATE_COLORS = {
  "Operativo": "bg-emerald-100 text-emerald-700 border-emerald-200",
  "En mantenimiento": "bg-amber-100 text-amber-700 border-amber-200",
  "Fuera de servicio": "bg-red-100 text-red-700 border-red-200",
  "Dado de baja": "bg-slate-100 text-slate-500 border-slate-200"
};

const TABS = [
  { id: "general", label: "Información General" },
  { id: "tecnica", label: "Información Técnica" },
  { id: "mantenimiento", label: "Mantenimiento" },
  { id: "limpieza", label: "Limpieza y Desinfección" },
  { id: "incidentes", label: "Incidentes" },
  { id: "documentos", label: "Documentos" },
  { id: "historial", label: "Historial" },
];

const emptyForm = {
  nombre: "", categoria: "", marca: "", modelo: "", serial: "",
  invima: "", proveedor_nombre: "",
  fecha_adquisicion: "", valor_adquisicion: "", vida_util_años: "",
  meses_garantia: "", frecuencia_mantenimientos: "",
  estado: "Operativo", ubicacion: "", notas: "",
  docs_factura: false, docs_garantia: false, docs_hoja_vida_biomedico: false,
  docs_certificado_propiedad: false, docs_manual_equipo: false,
  docs_certificado_capacitacion: false, docs_hoja_mantenimientos: false,
  archivos_documentos: [],
  // Técnica
  voltaje: "", potencia: "", frecuencia_electrica: "", consumo_electrico: "",
  clasificacion_sanitaria: "", contraindicaciones: "", recomendaciones_fabricante: "",
  archivos_tecnicos: [],
};

export default function ActivoDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { sedeActual, empresaActual, tenantId } = useTenant();
  const [activeTab, setActiveTab] = useState("general");
  const [form, setForm] = useState(emptyForm);
  const isNew = !id || id === "nuevo";

  const { data: activo, isLoading } = useQuery({
    queryKey: ["activo", id],
    queryFn: () => base44.entities.ActivoFijo.filter({ id }),
    enabled: !isNew,
    select: (data) => data?.[0] || null,
  });

  useEffect(() => {
    if (activo) {
      setForm({ ...emptyForm, ...activo });
    }
  }, [activo]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const now = new Date().toISOString().slice(0, 16).replace("T", " ");
      const user = await base44.auth.me();
      const auditData = {
        ...data,
        tenant_id: tenantId,
        empresa_id: empresaActual?.id,
        sede_id: sedeActual?.id,
        modificado_por: user?.full_name || user?.email,
        fecha_modificacion: now,
      };
      if (isNew) {
        auditData.creado_por = user?.full_name || user?.email;
        auditData.fecha_creacion = now;
        return base44.entities.ActivoFijo.create(auditData);
      }
      return base44.entities.ActivoFijo.update(id, auditData);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["activos"] });
      toast.success(isNew ? "Activo creado correctamente" : "Cambios guardados");
      if (isNew && result?.id) {
        navigate(`/activos/${result.id}`, { replace: true });
      }
    },
    onError: () => toast.error("Error al guardar el activo"),
  });

  const handleSave = () => {
    if (!form.nombre?.trim()) {
      toast.error("El nombre del activo es requerido");
      setActiveTab("general");
      return;
    }
    saveMutation.mutate({
      ...form,
      valor_adquisicion: Number(form.valor_adquisicion) || undefined,
      vida_util_años: Number(form.vida_util_años) || undefined,
      meses_garantia: Number(form.meses_garantia) || undefined,
      frecuencia_mantenimientos: Number(form.frecuencia_mantenimientos) || undefined,
    });
  };

  if (!isNew && isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">

      {/* ── HEADER ── */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-4">
          <div className="flex items-start gap-4">

            {/* Back + icon */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => navigate("/ActivosFijos")}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-700 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-100 to-teal-200 flex items-center justify-center shadow-sm shrink-0">
                <Cpu className="w-6 h-6 text-teal-600" />
              </div>
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl font-bold text-slate-800 truncate">
                  {form.nombre || "Nuevo Activo"}
                </h1>
                {form.estado && (
                  <Badge className={`text-xs border ${STATE_COLORS[form.estado] || "bg-slate-100 text-slate-500"}`}>
                    {form.estado}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {form.marca && <span>{form.marca}</span>}
                {form.modelo && <span>· {form.modelo}</span>}
                {form.serial && <span>· S/N: {form.serial}</span>}
                {form.ubicacion && <span>· 📍 {form.ubicacion}</span>}
                {sedeActual?.nombre && <span>· 🏢 {sedeActual.nombre}</span>}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 shrink-0 mt-1">
              <Button
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2 hidden sm:flex"
              >
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isNew ? "Crear Activo" : "Guardar"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" className="rounded-xl">
                    <MoreHorizontal className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={handleSave} className="sm:hidden">
                    <Save className="w-4 h-4 mr-2" /> {isNew ? "Crear" : "Guardar"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => navigate("/ActivosFijos")}
                    className="text-slate-600"
                  >
                    <ArrowLeft className="w-4 h-4 mr-2" /> Volver al listado
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* ── TABS ── */}
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="flex overflow-x-auto scrollbar-hide border-b border-transparent -mb-px gap-0">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition-colors shrink-0 ${
                  activeTab === tab.id
                    ? "border-teal-500 text-teal-600"
                    : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── CONTENT ── */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 md:px-6 py-6">
        {activeTab === "general" && (
          <ActivoTabInfoGeneral form={form} setForm={setForm} activo={activo} isNew={isNew} />
        )}
        {activeTab === "tecnica" && (
          <ActivoTabTecnica form={form} setForm={setForm} />
        )}
        {activeTab === "mantenimiento" && (
          <ActivoTabMantenimiento activoId={id} isNew={isNew} form={form} setForm={setForm} />
        )}
        {activeTab === "limpieza" && (
          <ActivoTabLimpieza activoId={id} isNew={isNew} />
        )}
        {activeTab === "incidentes" && (
          <ActivoTabIncidentes activoId={id} isNew={isNew} />
        )}
        {activeTab === "documentos" && (
          <ActivoTabDocumentos form={form} setForm={setForm} />
        )}
        {activeTab === "historial" && (
          <ActivoTabHistorial activo={activo} isNew={isNew} />
        )}
      </div>

      {/* ── STICKY MOBILE SAVE ── */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-3 z-30">
        <Button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="w-full bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
        >
          {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          {isNew ? "Crear Activo" : "Guardar Cambios"}
        </Button>
      </div>
    </div>
  );
}