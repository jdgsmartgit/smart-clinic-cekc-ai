import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { CalendarClock, Plus, RefreshCw, CheckCircle2, XCircle, Clock3, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

const ESTADOS = {
  PENDIENTE: {label:"Pendiente",className:"bg-amber-50 text-amber-700"},
  EN_GESTION: {label:"En gestión",className:"bg-sky-50 text-sky-700"},
  COMPLETADO: {label:"Completado",className:"bg-emerald-50 text-emerald-700"},
  CANCELADO: {label:"Cancelado",className:"bg-slate-100 text-slate-500"}
};
const errorText = e => e?.response?.data?.error || e?.message || "No fue posible completar la operación.";
const toLocalInput = value => {
  if (!value) return "";
  const d=new Date(value);
  const offset=d.getTimezoneOffset()*60000;
  return new Date(d.getTime()-offset).toISOString().slice(0,16);
};

export default function SeguimientosComerciales({conversation,equipo=[]}) {
  const {config}=useRegional();
  const [open,setOpen]=useState(false);
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [nota,setNota]=useState("");
  const [titulo,setTitulo]=useState("");
  const [responsable,setResponsable]=useState("");
  const [vencimiento,setVencimiento]=useState("");
  const [reprogramarId,setReprogramarId]=useState("");
  const [nuevoVencimiento,setNuevoVencimiento]=useState("");

  const invoke=useCallback(async(action,payload={})=>{
    const r=await base44.functions.invoke("gestionarSeguimientosComerciales",{action,...payload});
    return r?.data??r;
  },[]);
  const cargar=useCallback(async()=>{
    setLoading(true);
    try { const r=await invoke("listar",{conversationId:conversation.id}); setItems(r.seguimientos||[]); }
    catch(e){toast.error(errorText(e));}
    finally{setLoading(false);}
  },[conversation.id,invoke]);
  useEffect(()=>{if(open) void cargar();},[open,cargar]);

  const crear=async()=>{
    if(!nota.trim()||!vencimiento){toast.error("Completa el motivo y la fecha/hora.");return;}
    setSaving(true);
    try{
      const r=await invoke("crear",{
        conversationId:conversation.id,nota,titulo,
        responsable_user_id:responsable||conversation.asignado_user_id||"",
        vencimiento_at:new Date(vencimiento).toISOString(),
        zona_horaria:config?.zona_horaria||"America/Bogota"
      });
      setNota("");setTitulo("");setVencimiento("");setResponsable("");
      await cargar();
      toast.success(r.advertencia||"Seguimiento comercial creado.");
      if(r.advertencia) toast.warning(r.advertencia);
    }catch(e){toast.error(errorText(e));}
    finally{setSaving(false);}
  };
  const cambiarEstado=async(item,estado)=>{
    try{await invoke("estado",{seguimiento_id:item.id,estado});await cargar();toast.success("Estado actualizado.");}
    catch(e){toast.error(errorText(e));}
  };
  const guardarReprogramacion=async(item)=>{
    if(!nuevoVencimiento)return;
    try{await invoke("reprogramar",{seguimiento_id:item.id,vencimiento_at:new Date(nuevoVencimiento).toISOString()});setReprogramarId("");setNuevoVencimiento("");await cargar();toast.success("Seguimiento reprogramado.");}
    catch(e){toast.error(errorText(e));}
  };
  const fecha=value=>new Intl.DateTimeFormat("es-CO",{dateStyle:"medium",timeStyle:"short",timeZone:config?.zona_horaria||"America/Bogota"}).format(new Date(value));

  return <>
    <Button type="button" size="sm" title="Crear y consultar seguimientos comerciales" className="gap-1.5 shrink-0 bg-teal-700 text-white hover:bg-teal-800" onClick={()=>setOpen(true)}>
      <CalendarClock className="h-4 w-4"/> Seguimientos
    </Button>
    {open&&<div className="fixed inset-0 z-[120] bg-slate-950/40 flex items-center justify-center p-3" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false);}}>
      <section className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <div><h2 className="font-semibold text-slate-800">Seguimientos comerciales</h2><p className="text-xs text-slate-500">{conversation.contacto_nombre||"Conversación"} · {conversation.canal}</p></div>
          <button type="button" onClick={()=>setOpen(false)} className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100">Cerrar</button>
        </header>
        <div className="space-y-5 p-5">
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Plus className="h-4 w-4"/> Crear seguimiento</h3>
            <input value={titulo} onChange={e=>setTitulo(e.target.value)} placeholder="Título (opcional)" maxLength={160} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
            <textarea value={nota} onChange={e=>setNota(e.target.value)} placeholder="Motivo o nota del seguimiento" rows={3} maxLength={2000} className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-slate-500">Responsable
                <select value={responsable||conversation.asignado_user_id||""} onChange={e=>setResponsable(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                  <option value="">Usuario actual (si no hay asignación)</option>
                  {equipo.map(m=><option key={m.user_id} value={m.user_id}>{m.nombre}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs text-slate-500">Fecha y hora
                <input type="datetime-local" value={vencimiento} onChange={e=>setVencimiento(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"/>
              </label>
            </div>
            <p className="text-xs text-slate-500">Se validará la jornada de sede y responsable cuando exista configuración. Si falta, podrás registrar el horario manualmente.</p>
            <div className="flex justify-end"><Button type="button" onClick={crear} disabled={saving}>{saving?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Plus className="mr-2 h-4 w-4"/>}Crear seguimiento</Button></div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">Historial de seguimientos</h3><button type="button" onClick={cargar} className="text-xs text-teal-700 inline-flex items-center gap-1"><RefreshCw className="h-3 w-3"/>Actualizar</button></div>
            {loading?<div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400"/></div>:items.length===0?<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Todavía no hay seguimientos para esta conversación.</p>:items.map(item=>{
              const estado=ESTADOS[item.estado]||ESTADOS.PENDIENTE;
              return <article key={item.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-800">{item.titulo||"Seguimiento comercial"}</span><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${estado.className}`}>{estado.label}</span></div>
                <p className="whitespace-pre-wrap text-sm text-slate-600">{item.nota}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span><Clock3 className="mr-1 inline h-3 w-3"/>{fecha(item.vencimiento_at)}</span><span>Responsable: {item.responsable_nombre||"—"}</span></div>
                {!item.disponibilidad_validada&&item.estado!=="CANCELADO"&&<p className="flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="h-3 w-3"/>Jornada no validada: fecha/hora manual.</p>}
                {["PENDIENTE","EN_GESTION"].includes(item.estado)&&<div className="flex flex-wrap gap-2 pt-1">
                  {item.estado==="PENDIENTE"&&<Button size="sm" variant="outline" onClick={()=>cambiarEstado(item,"EN_GESTION")}>Iniciar gestión</Button>}
                  <Button size="sm" variant="outline" onClick={()=>{setReprogramarId(reprogramarId===item.id?"":item.id);setNuevoVencimiento(toLocalInput(item.vencimiento_at));}}>Reprogramar</Button>
                  <Button size="sm" variant="outline" onClick={()=>cambiarEstado(item,"COMPLETADO")}><CheckCircle2 className="mr-1 h-3 w-3"/>Completar</Button>
                  <Button size="sm" variant="ghost" className="text-slate-500" onClick={()=>cambiarEstado(item,"CANCELADO")}><XCircle className="mr-1 h-3 w-3"/>Cancelar</Button>
                </div>}
                {reprogramarId===item.id&&<div className="flex flex-wrap items-end gap-2 border-t pt-3"><label className="flex-1 space-y-1 text-xs text-slate-500">Nuevo vencimiento<input type="datetime-local" value={nuevoVencimiento} onChange={e=>setNuevoVencimiento(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm"/></label><Button size="sm" onClick={()=>guardarReprogramacion(item)}>Guardar</Button></div>}
              </article>;
            })}
          </div>
        </div>
      </section>
    </div>}
  </>;
}
