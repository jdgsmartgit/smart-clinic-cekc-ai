import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronLeft, Loader2, AlertTriangle, Wrench, Droplets, FileText, Info, Cpu, AlertCircle, Camera, Clock, MapPin } from "lucide-react";
import InfoGeneralTab from "@/components/activos/hoja-vida/InfoGeneralTab";
import InfoTecnicaTab from "@/components/activos/hoja-vida/InfoTecnicaTab";
import MantenimientoTab from "@/components/activos/hoja-vida/MantenimientoTab";
import LimpiezaTab from "@/components/activos/hoja-vida/LimpiezaTab";
import IncidentesTab from "@/components/activos/hoja-vida/IncidentesTab";
import DocumentosTab from "@/components/activos/hoja-vida/DocumentosTab";
import { toast } from "sonner";

const STATE_COLORS = {
  "Operativo": "bg-green-100 text-green-700 border-green-200",
  "En mantenimiento": "bg-yellow-100 text-yellow-700 border-yellow-200",
  "Fuera de servicio": "bg-red-100 text-red-700 border-red-200",
  "Dado de baja": "bg-slate-100 text-slate-500 border-slate-200",
  "Pendiente instalación": "bg-blue-100 text-blue-700 border-blue-200",
};

function AlertasPanel({ activo }) {
  const alertas = [];
  const hoy = new Date();

  if (activo.proximo_mantenimiento) {
    const diff = (new Date(activo.proximo_mantenimiento) - hoy) / (1000 * 60 * 60 * 24);
    if (diff < 0) alertas.push({ nivel: "rojo", msg: `Mantenimiento vencido desde ${activo.proximo_mantenimiento}`, icon: Wrench });
    else if (diff <= 15) alertas.push({ nivel: "amarillo", msg: `Mantenimiento próximo el ${activo.proximo_mantenimiento} (${Math.round(diff)} días)`, icon: Wrench });
  }

  if (activo.meses_garantia && activo.fecha_adquisicion) {
    const fechaGarantia = new Date(activo.fecha_adquisicion);
    fechaGarantia.setMonth(fechaGarantia.getMonth() + Number(activo.meses_garantia));
    const diff = (fechaGarantia - hoy) / (1000 * 60 * 60 * 24);
    if (diff < 0) alertas.push({ nivel: "gris", msg: `Garantía vencida (${fechaGarantia.toLocaleDateString("es-CO")})`, icon: AlertCircle });
    else if (diff <= 30) alertas.push({ nivel: "amarillo", msg: `Garantía próxima a vencer el ${fechaGarantia.toLocaleDateString("es-CO")}`, icon: AlertCircle });
  }

  if (activo.estado === "Fuera de servicio") {
    alertas.push({ nivel: "rojo", msg: "Equipo fuera de servicio — revisar agenda relacionada", icon: AlertTriangle });
  }

  if (alertas.length === 0) return null;

  return (
    <div className="space-y-2">
      {alertas.map((a, i) => (
        <div key={i} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium ${a.nivel === "rojo" ? "bg-red-50 text-red-700 border border-red-200" : a.nivel === "amarillo" ? "bg-yellow-50 text-yellow-700 border border-yellow-200" : "bg-slate-50 text-slate-500 border border-slate-200"}`}>
          <a.icon className="w-3.5 h-3.5 shrink-0" />
          {a.msg}
        </div>
      ))}
    </div>
  );
}

export default function ActivoHojaVida() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const activoId = urlParams.get("id");

  const { data: activo, isLoading } = useQuery({
    queryKey: ["activo", activoId],
    queryFn: () => base44.entities.ActivoFijo.filter({ id: activoId }).then(r => r[0]),
    enabled: !!activoId,
  });

  const queryClient = useQueryClient();
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const fotoInputRef = useState(null);

  const updateFotoMutation = useMutation({
    mutationFn: (url) => base44.entities.ActivoFijo.update(activoId, { foto_url: url }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activo", activoId] });
      toast.success("Foto actualizada");
    }
  });

  const handleFotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      updateFotoMutation.mutate(file_url);
    } catch { toast.error("Error al subir foto"); }
    finally { setUploadingFoto(false); }
  };

  if (!activoId) return (
    <div className="flex flex-col items-center justify-center h-64 gap-4">
      <AlertTriangle className="w-12 h-12 text-slate-300" />
      <p className="text-slate-500">No se especificó el activo</p>
      <Link to="/ActivosFijos"><Button variant="outline" className="rounded-xl">Volver a Activos</Button></Link>
    </div>
  );

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
    </div>
  );

  if (!activo) return (
    <div className="flex flex-col items-center justify-center h-64 gap-4">
      <AlertTriangle className="w-12 h-12 text-slate-300" />
      <p className="text-slate-500">Activo no encontrado</p>
      <Link to="/ActivosFijos"><Button variant="outline" className="rounded-xl">Volver a Activos</Button></Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50/50">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-slate-100 px-6 py-3 flex items-center gap-2">
        <Link to="/ActivosFijos" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 transition-colors">
          <ChevronLeft className="w-4 h-4" /> Activos Fijos
        </Link>
        <span className="text-slate-300">/</span>
        <span className="text-sm text-slate-800 font-medium">{activo.nombre}</span>
        {activo.codigo_interno && <span className="text-xs text-slate-400">· {activo.codigo_interno}</span>}
      </div>

      {/* Header del activo */}
      <div className="bg-white border-b border-slate-100 px-6 py-5">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-5 items-start">
          {/* Foto del equipo */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-teal-50 to-slate-100 border border-slate-200 flex items-center justify-center">
              {activo.foto_url
                ? <img src={activo.foto_url} alt={activo.nombre} className="w-full h-full object-cover" />
                : <Cpu className="w-8 h-8 text-slate-300" />
              }
            </div>
            <label className="absolute -bottom-1 -right-1 w-6 h-6 bg-teal-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-teal-600 transition-colors">
              {uploadingFoto ? <Loader2 className="w-3 h-3 animate-spin text-white" /> : <Camera className="w-3 h-3 text-white" />}
              <input type="file" accept="image/*" className="hidden" onChange={handleFotoUpload} />
            </label>
          </div>

          {/* Info principal */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-xl font-bold text-slate-800">{activo.nombre}</h1>
              <Badge className={`text-xs border ${STATE_COLORS[activo.estado] || "bg-slate-100 text-slate-600"}`}>
                {activo.estado}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
              {activo.marca && <span><span className="text-slate-400">Marca:</span> <span className="font-medium text-slate-600">{activo.marca}</span></span>}
              {activo.modelo && <span><span className="text-slate-400">Modelo:</span> <span className="font-medium text-slate-600">{activo.modelo}</span></span>}
              {activo.serial && <span><span className="text-slate-400">Serial:</span> <span className="font-medium text-slate-600">{activo.serial}</span></span>}
              {activo.ubicacion && <span><span className="text-slate-400">Ubicación:</span> <span className="font-medium text-slate-600">{activo.ubicacion}</span></span>}
              {activo.tipo_equipo && <span><span className="text-slate-400">Tipo:</span> <span className="font-medium text-slate-600">{activo.tipo_equipo}</span></span>}
            </div>
            {activo.proximo_mantenimiento && (
              <div className="flex items-center gap-1.5 mt-2 text-xs text-teal-600">
                <Clock className="w-3.5 h-3.5" />
                Próximo mantenimiento: <span className="font-medium">{activo.proximo_mantenimiento}</span>
              </div>
            )}
          </div>

          {/* Alertas */}
          <div className="md:w-72 w-full">
            <AlertasPanel activo={activo} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-6">
        <Tabs defaultValue="general">
          <div className="overflow-x-auto pb-1 -mx-1 px-1">
            <TabsList className="flex w-max min-w-full gap-1 bg-white border border-slate-200 rounded-2xl p-1 mb-6">
              {[
                { value: "general", label: "General", icon: Info },
                { value: "tecnica", label: "Técnica", icon: Cpu },
                { value: "mantenimiento", label: "Mantenimiento", icon: Wrench },
                { value: "limpieza", label: "Limpieza", icon: Droplets },
                { value: "incidentes", label: "Incidentes", icon: AlertTriangle },
                { value: "documentos", label: "Documentos", icon: FileText },
              ].map(({ value, label, icon: TabIcon }) => (
                <TabsTrigger key={value} value={value} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap data-[state=active]:bg-teal-500 data-[state=active]:text-white data-[state=active]:shadow-sm">
                  <TabIcon className="w-3.5 h-3.5" />{label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
            <TabsContent value="general" className="mt-0"><InfoGeneralTab activo={activo} /></TabsContent>
            <TabsContent value="tecnica" className="mt-0"><InfoTecnicaTab activo={activo} /></TabsContent>
            <TabsContent value="mantenimiento" className="mt-0"><MantenimientoTab activo={activo} /></TabsContent>
            <TabsContent value="limpieza" className="mt-0"><LimpiezaTab activo={activo} /></TabsContent>
            <TabsContent value="incidentes" className="mt-0"><IncidentesTab activo={activo} /></TabsContent>
            <TabsContent value="documentos" className="mt-0"><DocumentosTab activo={activo} /></TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}