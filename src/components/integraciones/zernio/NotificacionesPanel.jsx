import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { Bell, CalendarClock, Check, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const mensajeError = (e) => e?.response?.data?.error || e?.message || "No fue posible cargar las notificaciones.";

export default function NotificacionesPanel({ onOpenConversation }) {
  const navigate = useNavigate();
  const { config } = useRegional();
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState("pendientes");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await base44.functions.invoke("gestionarSeguimientosComerciales", { action: "notificaciones" });
      setItems((r?.data ?? r)?.notificaciones || []);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const abrir = async (item) => {
    if (!item.leida) {
      try {
        await base44.functions.invoke("gestionarSeguimientosComerciales", { action: "notificacion.leida", notificacion_id: item.id });
      } catch (e) {
        setError(mensajeError(e));
        return;
      }
    }
    onOpenConversation?.();
    navigate(`/CRM?conversationId=${encodeURIComponent(item.conversacion_id)}&seguimientoId=${encodeURIComponent(item.seguimiento_id)}`);
  };

  const visible = items.filter((n) => tab === "pendientes" ? !n.leida : tab === "leidas" ? n.leida : true);
  const fecha = (value) => new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium", timeStyle: "short", timeZone: config?.zona_horaria || "America/Bogota",
  }).format(new Date(value));

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div><h2 className="text-lg font-semibold text-slate-800">Notificaciones</h2><p className="text-sm text-slate-500">Alertas internas y seguimientos comerciales.</p></div>
        <Button variant="outline" size="sm" onClick={cargar} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </header>
      <div className="flex shrink-0 gap-2 border-b border-slate-200 px-3">
        {[[ "pendientes", "Pendientes" ], [ "leidas", "Leídas" ], [ "todas", "Todas" ]].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`border-b-2 px-3 py-2 text-sm ${tab === id ? "border-teal-600 font-semibold text-teal-700" : "border-transparent text-slate-500"}`}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="m-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {loading ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
          : visible.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center"><Bell className="mx-auto mb-3 h-8 w-8 text-slate-300" /><p className="text-sm text-slate-500">No hay notificaciones en esta vista.</p></div>
          : <div className="space-y-2">{visible.map((item) => (
            <button key={item.id} type="button" onClick={() => abrir(item)} className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-200 hover:bg-teal-50/30">
              <span className="mt-0.5 rounded-lg bg-teal-50 p-2 text-teal-700"><CalendarClock className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">{item.titulo || "Notificación"}{!item.leida && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">Nueva</span>}</span><span className="mt-1 block text-sm text-slate-600">{item.resumen || "Seguimiento comercial pendiente."}</span><span className="mt-2 block text-xs text-slate-400">{fecha(item.creada_at)}</span></span>
              {item.leida && <Check className="h-4 w-4 text-slate-300" />}
            </button>
          ))}</div>}
      </div>
    </section>
  );
}
