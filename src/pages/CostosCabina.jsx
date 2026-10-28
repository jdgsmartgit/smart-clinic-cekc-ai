import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Plus, Pencil, Trash2, Save, X, Settings2, MapPinned, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const blankArea = { nombre_area: "", tipo_area: "CABINA", area_m2: "", cantidad_camillas: "1", factor_utilizacion_pct: "60", asignar_costo_directo_area: true, incluir_en_distribucion_comun: true, activo: true };
const blankConfig = { nombre_configuracion: "Configuración de sede", area_total_m2: "", dias_operativos_mes: "26", horas_disponibles_dia: "8", metodo_asignacion_costos_compartidos: "MINUTOS_PRODUCTIVOS", incluir_areas_comunes: true, distribuir_costo_comun_entre_servicios: true, activo: true };
const fmt = n => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(Number(n) || 0);

export default function CostosCabina() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { tenant, empresa, sede, usuarioTenant, scopeData } = useTenant();
  const scope = useMemo(() => ({
    tenant_id: tenant?.id || usuarioTenant?.tenant_id,
    empresa_id: empresa?.id || usuarioTenant?.empresa_id,
    sede_id: sede?.id || usuarioTenant?.sede_id
  }), [tenant?.id, empresa?.id, sede?.id, usuarioTenant]);
  const scopeReady = Boolean(scope.tenant_id && scope.empresa_id && scope.sede_id);
  const [areaEditing, setAreaEditing] = useState(null);
  const [areaForm, setAreaForm] = useState(blankArea);
  const [configForm, setConfigForm] = useState(null);

  const { data: areas = [], isLoading: loadingAreas } = useQuery({
    queryKey: ["configuracion_areas_costeo", scope.tenant_id, scope.empresa_id, scope.sede_id],
    enabled: scopeReady,
    queryFn: async () => {
      const result = await base44.entities.ConfiguracionAreaCosteo.filter(scope, { sort: "nombre_area", limit: 200 });
      return result.items ?? result;
    }
  });
  const { data: configs = [], isLoading: loadingConfig } = useQuery({
    queryKey: ["configuracion_distribucion_costos", scope.tenant_id, scope.empresa_id, scope.sede_id],
    enabled: scopeReady,
    queryFn: async () => {
      const result = await base44.entities.ConfiguracionDistribucionCostos.filter(scope, { limit: 50 });
      return result.items ?? result;
    }
  });
  const config = configs.find(c => c.activo !== false) || configs[0] || null;

  const saveArea = useMutation({
    mutationFn: async () => {
      const data = {
        ...scope,
        nombre_area: areaForm.nombre_area.trim(),
        tipo_area: areaForm.tipo_area.trim() || "OTRA",
        area_m2: Number(areaForm.area_m2),
        cantidad_camillas: Number(areaForm.cantidad_camillas) || 0,
        factor_utilizacion_pct: Number(areaForm.factor_utilizacion_pct) || 0,
        asignar_costo_directo_area: Boolean(areaForm.asignar_costo_directo_area),
        incluir_en_distribucion_comun: Boolean(areaForm.incluir_en_distribucion_comun),
        activo: Boolean(areaForm.activo),
        modificado_por: usuarioTenant?.email || "Sistema",
        fecha_modificacion: new Date().toISOString()
      };
      if (!data.nombre_area || !(data.area_m2 > 0)) throw new Error("Indica nombre y área en m² mayor que cero.");
      if (areaEditing?.id) return base44.entities.ConfiguracionAreaCosteo.update(areaEditing.id, data);
      return base44.entities.ConfiguracionAreaCosteo.create({ ...data, creado_por: usuarioTenant?.email || "Sistema", fecha_creacion: new Date().toISOString() });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["configuracion_areas_costeo"] }); setAreaEditing(null); toast.success("Área guardada"); },
    onError: e => toast.error(e.message || "No se pudo guardar el área")
  });
  const saveConfig = useMutation({
    mutationFn: async () => {
      const current = configForm ?? config ?? blankConfig;
      const data = {
        ...scope,
        nombre_configuracion: current.nombre_configuracion || "Configuración de sede",
        area_total_m2: Number(current.area_total_m2) || 0,
        dias_operativos_mes: Number(current.dias_operativos_mes) || 0,
        horas_disponibles_dia: Number(current.horas_disponibles_dia) || 0,
        metodo_asignacion_costos_compartidos: current.metodo_asignacion_costos_compartidos || "MINUTOS_PRODUCTIVOS",
        incluir_areas_comunes: Boolean(current.incluir_areas_comunes),
        distribuir_costo_comun_entre_servicios: Boolean(current.distribuir_costo_comun_entre_servicios),
        activo: true,
        modificado_por: usuarioTenant?.email || "Sistema",
        fecha_modificacion: new Date().toISOString()
      };
      if (config?.id) return base44.entities.ConfiguracionDistribucionCostos.update(config.id, data);
      return base44.entities.ConfiguracionDistribucionCostos.create({ ...data, creado_por: usuarioTenant?.email || "Sistema", fecha_creacion: new Date().toISOString() });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["configuracion_distribucion_costos"] }); toast.success("Distribución guardada"); },
    onError: e => toast.error(e.message || "No se pudo guardar la configuración")
  });
  const deleteArea = useMutation({
    mutationFn: id => base44.entities.ConfiguracionAreaCosteo.update(id, { activo: false, modificado_por: usuarioTenant?.email || "Sistema", fecha_modificacion: new Date().toISOString() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["configuracion_areas_costeo"] }); toast.success("Área desactivada"); }
  });

  const startNewArea = () => { setAreaForm(blankArea); setAreaEditing({ mode: "new" }); };
  const startEditArea = a => { setAreaForm({ nombre_area: a.nombre_area || "", tipo_area: a.tipo_area || "CABINA", area_m2: String(a.area_m2 ?? ""), cantidad_camillas: String(a.cantidad_camillas ?? 0), factor_utilizacion_pct: String(a.factor_utilizacion_pct ?? 0), asignar_costo_directo_area: a.asignar_costo_directo_area !== false, incluir_en_distribucion_comun: a.incluir_en_distribucion_comun !== false, activo: a.activo !== false }); setAreaEditing(a); };

  if (!scopeReady) return <div className="p-8 text-sm text-amber-700 bg-amber-50 rounded-xl">Selecciona o asigna tenant, empresa y sede antes de configurar el costeo.</div>;
  const sumaAreas = areas.filter(a => a.activo !== false).reduce((s,a) => s + (Number(a.area_m2)||0),0);
  const areaTotal = Number(configForm?.area_total_m2 ?? config?.area_total_m2) || 0;

  return <div className="min-h-screen bg-slate-50 p-4 md:p-8 space-y-6">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
      <div><div className="flex items-center gap-2 text-teal-700"><Calculator className="w-5 h-5"/><span className="text-xs uppercase tracking-wide font-semibold">Motor de costos</span></div><h1 className="text-2xl font-bold text-slate-800 mt-1">Áreas y costos compartidos</h1><p className="text-sm text-slate-500 mt-1">Configuración por sede. Esta pantalla define parámetros; todavía no registra gastos ni recalcula servicios.</p></div>
      <div className="flex items-center gap-2"><Button variant="outline" onClick={()=>navigate("/ConfiguracionCosteoGastos")}>Configurar clasificación de gastos</Button><div className="text-sm text-slate-500">{empresa?.nombre || "Empresa"} · {sede?.nombre || "Sede"}</div></div>
    </div>
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex items-center gap-2"><Settings2 className="w-5 h-5 text-teal-600"/><h2 className="font-semibold text-slate-800">Parámetros de distribución</h2></div>
      {loadingConfig ? <p className="text-sm text-slate-400">Cargando...</p> : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div><Label>Nombre de configuración</Label><Input className="mt-1" value={(configForm ?? config ?? blankConfig).nombre_configuracion || ""} onChange={e=>setConfigForm(p=>({...((p ?? config) || blankConfig),nombre_configuracion:e.target.value}))}/></div>
        <div><Label>Área total del local (m²)</Label><Input className="mt-1" type="number" min="0" step="0.01" value={(configForm ?? config ?? blankConfig).area_total_m2 ?? ""} onChange={e=>setConfigForm(p=>({...((p ?? config) || blankConfig),area_total_m2:e.target.value}))}/></div>
        <div><Label>Días operativos al mes</Label><Input className="mt-1" type="number" min="0" value={(configForm ?? config ?? blankConfig).dias_operativos_mes ?? "26"} onChange={e=>setConfigForm(p=>({...((p ?? config) || blankConfig),dias_operativos_mes:e.target.value}))}/></div>
        <div><Label>Horas disponibles al día</Label><Input className="mt-1" type="number" min="0" step="0.5" value={(configForm ?? config ?? blankConfig).horas_disponibles_dia ?? "8"} onChange={e=>setConfigForm(p=>({...((p ?? config) || blankConfig),horas_disponibles_dia:e.target.value}))}/></div>
        <div><Label>Método de asignación</Label><Select value={(configForm ?? config ?? blankConfig).metodo_asignacion_costos_compartidos || "MINUTOS_PRODUCTIVOS"} onValueChange={v=>setConfigForm(p=>({...((p ?? config) || blankConfig),metodo_asignacion_costos_compartidos:v}))}><SelectTrigger className="mt-1"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="MINUTOS_PRODUCTIVOS">Minutos productivos</SelectItem><SelectItem value="AREA_M2">Proporción por área (m²)</SelectItem></SelectContent></Select></div>
        <div className="flex items-center justify-between border rounded-xl px-3 py-2"><Label>Incluir áreas comunes</Label><Switch checked={(configForm ?? config ?? blankConfig).incluir_areas_comunes !== false} onCheckedChange={v=>setConfigForm(p=>({...((p ?? config) || blankConfig),incluir_areas_comunes:v}))}/></div>
        <div className="flex items-center justify-between border rounded-xl px-3 py-2"><Label>Distribuir costo común entre servicios</Label><Switch checked={(configForm ?? config ?? blankConfig).distribuir_costo_comun_entre_servicios !== false} onCheckedChange={v=>setConfigForm(p=>({...((p ?? config) || blankConfig),distribuir_costo_comun_entre_servicios:v}))}/></div>
      </div>}
      <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">Los gastos reales (arriendo, energía y otros) se conectarán en la fase siguiente. No se capturan aquí para evitar duplicarlos contra el módulo Gastos.</div>
      <Button onClick={()=>saveConfig.mutate()} disabled={saveConfig.isPending || loadingConfig} className="bg-teal-600 hover:bg-teal-700 text-white"><Save className="w-4 h-4 mr-2"/>Guardar parámetros</Button>
    </section>
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><MapPinned className="w-5 h-5 text-teal-600"/><h2 className="font-semibold text-slate-800">Áreas de la sede</h2></div><Button onClick={startNewArea} className="bg-teal-600 hover:bg-teal-700 text-white"><Plus className="w-4 h-4 mr-1"/>Nueva área</Button></div>
      <p className="text-sm text-slate-500">Registra cada cabina y el área común. La utilización se usa como parámetro de capacidad productiva, no como gasto.</p>
      {areaEditing && <div className="border border-teal-100 rounded-xl bg-teal-50/40 p-4 space-y-4">
        <div className="flex items-center justify-between"><h3 className="font-semibold">{areaEditing.id ? "Editar área" : "Nueva área"}</h3><button onClick={()=>setAreaEditing(null)}><X className="w-4 h-4"/></button></div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><Label>Nombre del área</Label><Input className="mt-1" value={areaForm.nombre_area} onChange={e=>setAreaForm(p=>({...p,nombre_area:e.target.value}))} placeholder="Ej. Cabina facial"/></div>
          <div><Label>Tipo de área (configurable)</Label><Input className="mt-1" value={areaForm.tipo_area} onChange={e=>setAreaForm(p=>({...p,tipo_area:e.target.value}))} placeholder="CABINA / COMUN / OTRO"/></div>
          <div><Label>Área (m²)</Label><Input className="mt-1" type="number" min="0" step="0.01" value={areaForm.area_m2} onChange={e=>setAreaForm(p=>({...p,area_m2:e.target.value}))}/></div>
          <div><Label>Número de camillas / puestos</Label><Input className="mt-1" type="number" min="0" step="1" value={areaForm.cantidad_camillas} onChange={e=>setAreaForm(p=>({...p,cantidad_camillas:e.target.value}))}/></div>
          <div><Label>Factor de utilización (%)</Label><Input className="mt-1" type="number" min="0" max="100" value={areaForm.factor_utilizacion_pct} onChange={e=>setAreaForm(p=>({...p,factor_utilizacion_pct:e.target.value}))}/></div>
          <div className="flex items-center justify-between border rounded-xl px-3 py-2"><Label>Asignar costo propio del área</Label><Switch checked={areaForm.asignar_costo_directo_area} onCheckedChange={v=>setAreaForm(p=>({...p,asignar_costo_directo_area:v}))}/></div>
          <div className="flex items-center justify-between border rounded-xl px-3 py-2"><Label>Participa en distribución común</Label><Switch checked={areaForm.incluir_en_distribucion_comun} onCheckedChange={v=>setAreaForm(p=>({...p,incluir_en_distribucion_comun:v}))}/></div>
          <div className="flex items-center justify-between border rounded-xl px-3 py-2"><Label>Área activa</Label><Switch checked={areaForm.activo} onCheckedChange={v=>setAreaForm(p=>({...p,activo:v}))}/></div>
        </div>
        <div className="flex gap-2"><Button onClick={()=>saveArea.mutate()} disabled={saveArea.isPending} className="bg-teal-600 text-white"><Save className="w-4 h-4 mr-1"/>Guardar área</Button><Button variant="outline" onClick={()=>setAreaEditing(null)}>Cancelar</Button></div>
      </div>}
      {loadingAreas ? <p className="text-sm text-slate-400">Cargando áreas...</p> : areas.length===0 ? <p className="text-sm text-slate-400 text-center py-8">Aún no hay áreas configuradas.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-slate-500 border-b"><th className="p-2">Área</th><th className="p-2">Tipo</th><th className="p-2 text-right">m²</th><th className="p-2 text-right">Puestos</th><th className="p-2 text-right">Utilización</th><th className="p-2">Estado</th><th className="p-2"></th></tr></thead><tbody>{areas.map(a=><tr key={a.id} className={`border-b ${a.activo===false?"opacity-50":""}`}><td className="p-2 font-medium">{a.nombre_area}</td><td className="p-2">{a.tipo_area}</td><td className="p-2 text-right">{fmt(a.area_m2)}</td><td className="p-2 text-right">{fmt(a.cantidad_camillas)}</td><td className="p-2 text-right">{fmt(a.factor_utilizacion_pct)}%</td><td className="p-2">{a.activo===false?"Inactiva":"Activa"}</td><td className="p-2"><div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={()=>startEditArea(a)}><Pencil className="w-4 h-4"/></Button>{a.activo!==false && <Button size="sm" variant="ghost" onClick={()=>deleteArea.mutate(a.id)}><Trash2 className="w-4 h-4 text-red-500"/></Button>}</div></td></tr>)}</tbody></table></div>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Suma de áreas activas</p><p className="text-xl font-semibold">{fmt(sumaAreas)} m²</p></div>
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Área total configurada</p><p className="text-xl font-semibold">{fmt(areaTotal)} m²</p></div>
        <div className={`rounded-xl p-3 ${areaTotal>0 && sumaAreas>areaTotal?"bg-red-50 text-red-700":"bg-slate-50"}`}><p className="text-xs">Diferencia área total - áreas registradas</p><p className="text-xl font-semibold">{fmt(areaTotal-sumaAreas)} m²</p>{areaTotal>0 && sumaAreas>areaTotal && <p className="text-xs mt-1">Las áreas exceden el área total.</p>}</div>
      </div>
    </section>
  </div>;
}
