import { useState } from "react";
import { ClipboardList, Loader2, ExternalLink, X, Send } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

export default function CrearWhatsAppFlowDraft({ conversacion, tenantId = "" }) {
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [diagnostico, setDiagnostico] = useState(null);
  const [enviandoPrueba, setEnviandoPrueba] = useState(false);
  const [envioPrueba, setEnvioPrueba] = useState(null);
  if (String(conversacion?.canal || "").toLowerCase() !== "whatsapp") return null;

  const enviarPrueba = async () => {
    if (enviandoPrueba || !resultado?.flow_id) return;
    setEnviandoPrueba(true);
    setEnvioPrueba(null);
    setDiagnostico(null);
    try {
      const response = await base44.functions.invoke("gestionarWhatsAppFlowLead", {
        action: "enviar_prueba",
        tenantId,
        conversationId: conversacion.id,
        flowId: resultado.flow_id,
        to: "+573145944620"
      });
      const data = response?.data || response;
      if (!data?.success || data?.status !== "DRAFT_SENT") {
        const failure = new Error(data?.error || "Zernio no confirmó el envío de prueba.");
        failure.flowDiagnostic = { code: data?.code || "TEST_SEND_FAILED", status: response?.status || null, details: data?.details || null };
        throw failure;
      }
      setEnvioPrueba(data);
      toast.success("Flow de prueba enviado al destinatario autorizado.");
    } catch (error) {
      const payload = error?.response?.data || error?.data || {};
      const diagnostic = error?.flowDiagnostic || { code: payload?.code || error?.code || "TEST_SEND_FAILED", status: error?.response?.status || error?.status || null, details: payload?.details || null };
      setDiagnostico({ message: payload?.error || error?.message || "No fue posible enviar el Flow de prueba.", ...diagnostic });
      toast.error(payload?.error || error?.message || "No fue posible enviar el Flow de prueba.");
    } finally {
      setEnviandoPrueba(false);
    }
  };

  const crear = async () => {
    if (loading) return;
    setLoading(true);
    setResultado(null);
    setDiagnostico(null);
    try {
      const response = await base44.functions.invoke("gestionarWhatsAppFlowLead", {
        action: "crear_borrador",
        tenantId,
        conversationId: conversacion.id
      });
      const data = response?.data || response;
      if (!data?.success || data?.status !== "DRAFT" || !data?.flow_id) {
        const failure = new Error(data?.error || data?.message || "La función no confirmó la creación del borrador.");
        failure.flowDiagnostic = { code: data?.code || "INVALID_FUNCTION_RESPONSE", status: response?.status || data?.statusCode || null, provider_status: data?.provider_status || null, details: data?.validation_errors || data?.details || null };
        throw failure;
      }
      setResultado(data);
      toast.success("Borrador de WhatsApp Flow creado y validado.");
    } catch (error) {
      const payload = error?.response?.data || error?.data || {};
      const diagnostic = error?.flowDiagnostic || { code: payload?.code || error?.code || "REQUEST_FAILED", status: error?.response?.status || error?.status || null, provider_status: payload?.provider_status || null, details: payload?.validation_errors || payload?.details || null };
      console.error("[WhatsApp Flow] Error al crear borrador", { diagnostic, error });
      const message = payload?.error || error?.message || "No fue posible crear el borrador.";
      setDiagnostico({ message, ...diagnostic });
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
      {diagnostico && (
        <div className="mt-2 max-w-sm rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-xs text-rose-900" role="alert">
          <p className="font-semibold">No se pudo crear el borrador</p>
          <p className="mt-1">{diagnostico.message}</p>
          <p className="mt-1">Código: {diagnostico.code}{diagnostico.status ? ` · HTTP ${diagnostico.status}` : ""}{diagnostico.provider_status ? ` · Proveedor HTTP ${diagnostico.provider_status}` : ""}</p>
          {diagnostico.details && <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-words rounded bg-white/70 p-2">{JSON.stringify(diagnostico.details, null, 2)}</pre>}
        </div>
      )}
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
            {envioPrueba && <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"><p className="font-semibold">Envío de prueba confirmado por Zernio</p><p className="mt-1">Destinatario: {envioPrueba.recipient}</p><p className="mt-1 break-all">Message ID: {envioPrueba.message_id || "No informado"}</p><p className="mt-1">El Flow continúa en estado DRAFT.</p></div>}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={enviarPrueba} disabled={enviandoPrueba || Boolean(envioPrueba)} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50">{enviandoPrueba ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar prueba a WhatsApp</button>
              {resultado.preview_url && <a href={resultado.preview_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Ver vista previa <ExternalLink className="h-4 w-4" /></a>}
              <button type="button" onClick={() => setResultado(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
