import { useState } from "react";
import { ClipboardList, Loader2, ExternalLink, X } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

export default function CrearWhatsAppFlowDraft({ conversacion, tenantId = "" }) {
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);
  if (String(conversacion?.canal || "").toLowerCase() !== "whatsapp") return null;

  const crear = async () => {
    if (loading) return;
    setLoading(true);
    setResultado(null);
    try {
      const response = await base44.functions.invoke("gestionarWhatsAppFlowLead", {
        action: "crear_borrador",
        tenantId,
        conversationId: conversacion.id
      });
      const data = response?.data || response;
      if (!data?.success || data?.status !== "DRAFT" || !data?.flow_id) {
        throw new Error(data?.error || data?.message || "No fue posible crear el borrador.");
      }
      setResultado(data);
      toast.success("Borrador de WhatsApp Flow creado y validado.");
    } catch (error) {
      console.error("[WhatsApp Flow] Error al crear borrador", error?.response?.data || error?.data || error);
      const message = error?.response?.data?.error || error?.data?.error || error?.message || "No fue posible crear el borrador.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={crear}
        disabled={loading}
        title="Crear o actualizar el borrador del formulario nativo de WhatsApp"
        aria-label="Crear borrador WhatsApp Flow"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />}
      </button>
      {resultado && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="whatsapp-flow-draft-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="whatsapp-flow-draft-title" className="text-base font-semibold text-slate-900">Borrador de WhatsApp Flow</h2>
                <p className="mt-1 text-sm text-slate-500">El formulario quedó cargado en Zernio. Todavía no está publicado ni enviado.</p>
              </div>
              <button type="button" onClick={() => setResultado(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Cerrar"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm">
              <p className="font-medium text-emerald-900">Validación de carga: correcta</p>
              <p className="mt-1 break-all text-xs text-emerald-800">Flow ID: {resultado.flow_id}</p>
              <p className="mt-1 text-xs text-emerald-800">Estado: DRAFT · Sin publicar</p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {resultado.preview_url && <a href={resultado.preview_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800">Ver vista previa <ExternalLink className="h-4 w-4" /></a>}
              <button type="button" onClick={() => setResultado(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
