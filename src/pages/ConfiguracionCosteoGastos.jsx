import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const defaults = {
  estados_costeo: [{codigo:"PENDIENTE_CLASIFICAR",nombre:"Pendiente de clasificar"},{codigo:"INCLUIR",nombre:"Incluir en costeo"},{codigo:"EXCLUIR",nombre:"Excluir del costeo"}],
  naturalezas: [{codigo:"DIRECTO",nombre:"Costo directo"},{codigo:"INDIRECTO_COMPARTIDO",nombre:"Indirecto compartido"},{codigo:"OTRO",nombre:"Otro / requiere revisión"}],
  metodos_distribucion: [{codigo:"DIRECTO_AREA",nombre:"Asignación directa a área"},{codigo:"AREA_M2",nombre:"Por metros cuadrados"},{codigo:"MINUTOS_PRODUCTIVOS",nombre:"Por minutos productivos"}]
};
const toLines = items => (items || []).map(x => x.codigo + " | " + x.nombre).join("\n");
const fromLines = value => value.split("\n").map(s=>s.trim()).filter(Boolean).map(line=>{const i=line.indexOf("|"); if(i<1) throw new Error("Usa el formato CODIGO | Nombre en cada línea."); return {codigo:line.slice(0,i).trim(),nombre:line.slice(i+1).trim()};}).filter(x=>x.codigo && x.nombre);

export default function ConfiguracionCosteoGastos(){
 const qc=useQueryClient();
 const {tenant,empresa,sede,usuarioTenant}=useTenant();
 const scope=useMemo(()=>({tenant_id:tenant?.id||usuarioTenant?.tenant_id,empresa_id:empresa?.id||usuarioTenant?.empresa_id,sede_id:sede?.id||usuarioTenant?.sede_id}),[tenant?.id,empresa?.id,sede?.id,usuarioTenant]);
 const ready=Object.values(scope).every(Boolean);
 const {data:records=[]}=useQuery({queryKey:["config_costeo_gasto",scope],enabled:ready,queryFn:async()=>{const r=await base44.entities.ConfiguracionCosteoGasto.filter(scope,{limit:20});return r.items??r;}});
 const current=records.find(x=>x.activo!==false)||records[0]||null;
 const [values,setValues]=useState(null);
 const source=values||current||defaults;
 const fields=[["estados_costeo","Estados de clasificación"],["naturalezas","Naturalezas del gasto"],["metodos_distribucion","Métodos de distribución"]];
 const save=useMutation({mutationFn:async()=>{const data={...scope,nombre_configuracion:"Clasificación de gastos",activo:true,estados_costeo:fromLines(values?.estados_costeo_text??toLines(source.estados_costeo||defaults.estados_costeo)),naturalezas:fromLines(values?.naturalezas_text??toLines(source.naturalezas||defaults.naturalezas)),metodos_distribucion:fromLines(values?.metodos_distribucion_text??toLines(source.metodos_distribucion||defaults.metodos_distribucion)),modificado_por:usuarioTenant?.email||"Sistema",fecha_modificacion:new Date().toISOString()}; if(current?.id)return base44.entities.ConfiguracionCosteoGasto.update(current.id,data);return base44.entities.ConfiguracionCosteoGasto.create({...data,creado_por:usuarioTenant?.email||"Sistema",fecha_creacion:new Date().toISOString()});},onSuccess:()=>{qc.invalidateQueries({queryKey:["config_costeo_gasto"]});qc.invalidateQueries({queryKey:["config_costeo_gastos_form"]});setValues(null);toast.success("Reglas de costeo guardadas");},onError:e=>toast.error(e.message||"No se pudo guardar")});
 if(!ready)return <div className="p-8">Selecciona tenant, empresa y sede antes de configurar las reglas.</div>;
 return <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6"><header><h1 className="text-2xl font-bold">Configuración de costeo de gastos</h1><p className="text-sm text-slate-500 mt-1">Administra las opciones disponibles en el formulario de gastos para esta sede. Una línea por opción, formato CODIGO | Nombre. Los códigos existentes en gastos no se modifican al cambiar estas listas.</p></header>
 {fields.map(([key,label])=>{const textKey=key+"_text";const val=values?.[textKey]??toLines(source[key]||defaults[key]);return <section key={key} className="bg-white border rounded-xl p-4 space-y-2"><Label>{label}</Label><textarea className="w-full min-h-28 rounded-lg border p-3 text-sm font-mono" value={val} onChange={e=>setValues(p=>({...p,[textKey]:e.target.value}))}/></section>;})}
 <div className="flex gap-2"><Button onClick={()=>save.mutate()} disabled={save.isPending}>Guardar configuración</Button><Button variant="outline" onClick={()=>{setValues(null);}}>Restablecer cambios no guardados</Button></div></div>;
}
