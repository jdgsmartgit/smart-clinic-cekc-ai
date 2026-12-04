import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { CalendarClock, Plus, RefreshCw, CheckCircle2, XCircle, Clock3, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import SeccionColapsable from "./SeccionColapsable";

const ESTADOS = {
  PENDIENTE: { label: "Pendiente", className: "bg-amber-50 text-amber-700" },
  EN_GESTION: { label: "En gestión", className: "bg-sky-50 text-sky-700" },
  COMPLETADO: { label: "Completado", className: "bg-emerald-50 text-emerald-700" },
  CANCELADO: { label: "Cancelado", className: "bg-slate-100 text-slate-500" }
};
const errorText = e => e?.response?.data?.error || e?.message || "No fue posible completar la operación.";
const toLocalInput = value => {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function SeguimientosComerciales({ conversation, equipo = [], onCountChange }) {
  const { config } = useRegional();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nota, setNota] = useState("");
  const [titulo, setTitulo] = useState("");
  const [responsable, setResponsable] = useState("");
  const [vencimiento, setVencimiento] = useState("");
  const [reprogramarId, setReprogramarId] = useState("");
  const [nuevoVencimiento, setNuevoVencimiento] = useState("");

  const invoke = useCallback(async (action, payload = {}) => {
    const r = await base44.functions.invoke("gestionarSeguimientosComerciales", { action, ...payload });
    return r?.data ?? r;
  }, []);
  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await invoke("listar", { conversationId: conversation.id });
      setItems(r.seguimientos || []);
    } catch (e) { toast.error(errorText(e)); }
    finally { setLoading(false); }
  }, [conversation.id, invoke]);
  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => { onCountChange?.(items.filter(item => ["PENDIENTE", "EN_GESTION"].includes(item.estado)).length); }, [items, onCountChange]);

  const crear = async () => {
    if (!nota.trim() || !vencimiento) { toast.error("Completa el motivo y la fecha/hora."); return; }
    setSaving(true);
    try {
      const r = await invoke("crear", {
        conversationId: conversation.id, nota, titulo,
        responsable_user_id: responsable || conversation.asignado_user_id || "",
        vencimiento_at: new Date(vencimiento).toISOString(),
        zona_horaria: config?.zona_horaria || "America/Bogota"
      });
      setNota(""); setTitulo(""); setVencimiento(""); setResponsable("");
      await cargar();
      toast.success(r.advertencia || "Seguimiento comercial creado.");
      if (r.advertencia) toast.warning(r.advertencia);
    } catch (e) { toast.error(errorText(e)); }
    finally { setSaving(false); }
  };
  const cambiarEstado = async (item, estado) => {
    try { await invoke("estado", { seguimiento_id: item.id, estado }); await cargar(); toast.success("Estado actualizado."); }
    catch (e) { toast.error(errorText(e)); }
  };
  const guardarReprogramacion = async item => {
    if (!nuevoVencimiento) return;
    try {
      await invoke("reprogramar", { seguimiento_id: item.id, vencimiento_at: new Date(nuevoVencimiento).toISOString() });
      setReprogramarId(""); setNuevoVencimiento(""); await cargar(); toast.success("Seguimiento reprogramado.");
    } catch (e) { toast.error(errorText(e)); }
  };
  const fecha = value => new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: config?.zona_horaria || "America/Bogota" }).format(new Date(value));

  return (
    <SeccionColapsable sectionId="crm-section-seguimiento" icon={CalendarClock} titulo="Seguimiento" badge={items.filter(item => ["PENDIENTE", "EN_GESTION"].includes(item.estado)).length ? <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">{items.filter(item => ["PENDIENTE", "EN_GESTION"].includes(item.estado)).length}</span> : null}>
      <div className="space-y-2.5">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-700"><Plus className="h-3.5 w-3.5" /> Crear seguimiento</h3>
        <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Título (opcional)" maxLength={160} className="w-full rounded-lg border border-sage-200 px-2.5 py-2 text-xs" />
        <textarea value={nota} onChange={e => setNota(e.target.value)} placeholder="Motivo o nota del seguimiento" rows={3} maxLength={2000} className="w-full resize-y rounded-lg border border-sage-200 px-2.5 py-2 text-xs" />
        <label className="block space-y-1 text-[11px] text-slate-500">Responsable
          <select value={responsable || conversation.asignado_user_id || ""} onChange={e => setResponsable(e.target.value)} className="w-full rounded-lg border border-sage-200 bg-white px-2.5 py-2 text-xs text-slate-700">
            <option value="">Usuario actual (si no hay asignación)</option>
            {equipo.map(m => <option key={m.user_id} value={m.user_id}>{m.nombre}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-[11px] text-slate-500">Fecha y hora
          <input type="datetime-local" value={vencimiento} onChange={e => setVencimiento(e.target.value)} className="w-full rounded-lg border border-sage-200 px-2.5 py-2 text-xs text-slate-700" />
        </label>
        <p className="text-[10px] leading-relaxed text-slate-500">Se validará la jornada de sede y responsable cuando exista configuración. Si falta, podrás registrar el horario manualmente.</p>
        <div className="flex justify-end"><Button type="button" size="sm" onClick={crear} disabled={saving} className="h-8 text-xs">{saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}Crear</Button></div>
      </div>
      <div className="border-t border-sage-100 pt-3 space-y-2.5">
        <div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-slate-700">Historial de seguimientos</h3><button type="button" onClick={cargar} className="inline-flex items-center gap-1 text-[11px] text-teal-700"><RefreshCw className="h-3 w-3" />Actualizar</button></div>
        {loading ? <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-slate-400" /></div> : items.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Todavía no hay seguimientos para esta conversación.</p> : items.map(item => {
          const estado = ESTADOS[item.estado] || ESTADOS.PENDIENTE;
          return <article key={item.id} className="rounded-lg border border-sage-200 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-xs font-semibold text-slate-800">{item.titulo || "Seguimiento comercial"}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${estado.className}`}>{estado.label}</span></div>
            <p className="whitespace-pre-wrap text-xs text-slate-600">{item.nota}</p>
            <div className="space-y-1 text-[10px] text-slate-500"><p><Clock3 className="mr-1 inline h-3 w-3" />{fecha(item.vencimiento_at)}</p><p>Responsable: {item.responsable_nombre || "—"}</p></div>
            {!item.disponibilidad_validada && item.estado !== "CANCELADO" && <p className="flex items-center gap-1 text-[10px] text-amber-700"><AlertTriangle className="h-3 w-3" />Jornada no validada: fecha/hora manual.</p>}
            {["PENDIENTE", "EN_GESTION"].includes(item.estado) && <div className="flex flex-wrap gap-1.5 pt-1">
              {item.estado === "PENDIENTE" && <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={() => cambiarEstado(item, "EN_GESTION")}>Iniciar</Button>}
              <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={() => { setReprogramarId(reprogramarId === item.id ? "" : item.id); setNuevoVencimiento(toLocalInput(item.vencimiento_at)); }}>Reprogramar</Button>
              <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" onClick={() => cambiarEstado(item, "COMPLETADO")}><CheckCircle2 className="mr-1 h-3 w-3" />Completar</Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-slate-500" onClick={() => cambiarEstado(item, "CANCELADO")}><XCircle className="mr-1 h-3 w-3" />Cancelar</Button>
            </div>}
            {reprogramarId === item.id && <div className="flex flex-wrap items-end gap-2 border-t pt-2"><label className="min-w-0 flex-1 space-y-1 text-[10px] text-slate-500">Nuevo vencimiento<input type="datetime-local" value={nuevoVencimiento} onChange={e => setNuevoVencimiento(e.target.value)} className="w-full rounded-lg border px-2 py-1.5 text-xs" /></label><Button size="sm" className="h-7 text-[10px]" onClick={() => guardarReprogramacion(item)}>Guardar</Button></div>}
          </article>;
        })}
      </div>
    </SeccionColapsable>
  );
}
