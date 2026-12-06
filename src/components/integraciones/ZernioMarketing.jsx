import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { usePermisos } from "@/lib/PermisosContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  MessageCircle,
  RefreshCw,
  Link2,
  Send,
  CheckCircle2,
  Loader2,
  Instagram,
  Facebook,
  Youtube,
  Linkedin,
  Music2,
  AlertCircle,
  Twitter,
  AtSign,
  Pin,
  Store,
  ShieldAlert,
  Megaphone,
  GitBranch,
  Bot,
  MessageSquareText,
  Bell } from
"lucide-react";
import ZernioBandeja from "@/components/integraciones/zernio/ZernioBandeja";
import RespuestasRapidasPanel from "@/components/integraciones/zernio/auto/RespuestasRapidasPanel";
import AutoRespuestaPanel from "@/components/integraciones/zernio/auto/AutoRespuestaPanel";
import CatalogoAnuncios from "@/components/integraciones/zernio/CatalogoAnuncios";
import InboxNavInferior from "@/components/integraciones/zernio/InboxNavInferior";
import NotificacionesPanel from "@/components/integraciones/zernio/NotificacionesPanel";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ROLES_ADMIN = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];

const PLATFORMS = [
{ id: "instagram", label: "Instagram", icon: Instagram },
{ id: "facebook", label: "Facebook", icon: Facebook },
{ id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
{ id: "tiktok", label: "TikTok", icon: Music2 },
{ id: "youtube", label: "YouTube", icon: Youtube },
{ id: "linkedin", label: "LinkedIn", icon: Linkedin },
{ id: "twitter", label: "X (Twitter)", icon: Twitter },
{ id: "threads", label: "Threads", icon: AtSign },
{ id: "pinterest", label: "Pinterest", icon: Pin },
{ id: "googlebusiness", label: "Google Business", icon: Store },
{ id: "telegram", label: "Telegram", icon: Send }];


const rows = (value, key) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.[key])) return value[key];
  if (Array.isArray(value?.data?.[key])) return value.data[key];
  if (Array.isArray(value?.data)) return value.data;
  return [];
};

const mensajeError = (e) =>
e?.response?.data?.error || e?.message || "No fue posible consultar Zernio.";

export default function ZernioMarketing({ view = "all" }) {
  const { usuarioTenant, tenant } = useTenant();
  const { isAdmin, hasPermiso } = usePermisos();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || "";
  const esAdminMarketing = isAdmin || ROLES_ADMIN.includes(usuarioTenant?.rol);
  const puedeBandeja = esAdminMarketing || hasPermiso("marketing:mensajeria");
  const puedeNotificaciones = puedeBandeja;
  const puedePipeline = esAdminMarketing || hasPermiso("marketing:pipeline");
  const puedeAnuncios = esAdminMarketing || hasPermiso("marketing:anuncios");
  const puedeAutomatizacionIA = esAdminMarketing || hasPermiso("marketing:automatizacion_ia");

  const [workspace, setWorkspace] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [seccionInbox, setSeccionInbox] = useState("bandeja");
  const [notificacionesPendientes, setNotificacionesPendientes] = useState(0);
  const [chatMovil, setChatMovil] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState(null);
  const [auditError, setAuditError] = useState("");
  const [messageAuditLoading, setMessageAuditLoading] = useState(false);
  const [messageAuditResult, setMessageAuditResult] = useState(null);
  const [messageAuditError, setMessageAuditError] = useState("");
  const [pageAuditLoading, setPageAuditLoading] = useState(false);
  const [pageAuditResult, setPageAuditResult] = useState(null);
  const [pageAuditError, setPageAuditError] = useState("");
  const [webhookAuditLoading, setWebhookAuditLoading] = useState(false);
  const [webhookAuditResult, setWebhookAuditResult] = useState(null);
  const [webhookAuditError, setWebhookAuditError] = useState("");
  const [julianaVerifyLoading, setJulianaVerifyLoading] = useState(false);
  const [julianaVerifyResult, setJulianaVerifyResult] = useState(null);
  const [julianaVerifyError, setJulianaVerifyError] = useState("");
  const [julianaDetailLoading, setJulianaDetailLoading] = useState(false);
  const [julianaDetailResult, setJulianaDetailResult] = useState(null);
  const [julianaDetailError, setJulianaDetailError] = useState("");
  const [julianaRecoveryLoading, setJulianaRecoveryLoading] = useState(false);
  const [julianaRecoveryResult, setJulianaRecoveryResult] = useState(null);
  const [julianaRecoveryError, setJulianaRecoveryError] = useState("");
  const [indexAuditLoading, setIndexAuditLoading] = useState(false);
  const [indexAuditResult, setIndexAuditResult] = useState(null);
  const [indexAuditError, setIndexAuditError] = useState("");
  const [contactAvatarDiagLoading, setContactAvatarDiagLoading] = useState(false);
  const [contactAvatarDiagResult, setContactAvatarDiagResult] = useState(null);
  const [contactAvatarDiagError, setContactAvatarDiagError] = useState("");

  const invoke = useCallback(async (action, extra = {}) => {
    const response = await base44.functions.invoke("zernioMarketing", { action, ...extra });
    return response?.data ?? response;
  }, []);

  const ejecutarAuditoriaAtribucion = async () => {
    setAuditLoading(true);
    setAuditError("");
    const erroresPrevios = Array.isArray(auditResult?.errors) ? auditResult.errors : [];
    const conversationIds = erroresPrevios
      .map((item) => String(item.conversation_id || "").trim())
      .filter(Boolean);
    try {
      const result = await invoke("inbox.audit_attribution", conversationIds.length ? { conversationIds } : {});
      if (!result?.read_only || !result?.summary) throw new Error(result?.error || "La respuesta de auditoría no tiene el formato esperado.");
      setAuditResult(result);
      toast.success(conversationIds.length
        ? "Reintento de conversaciones fallidas finalizado."
        : "Auditoría de atribución finalizada.");
    } catch (e) {
      const message = mensajeError(e);
      setAuditError(message);
      toast.error(message);
    } finally {
      setAuditLoading(false);
    }
  };

  const ejecutarAuditoriaMensajes = async () => {
    const previos = Array.isArray(messageAuditResult?.results) ? messageAuditResult.results : [];
    const erroresPrevios = Array.isArray(messageAuditResult?.errors) ? messageAuditResult.errors : [];
    const idsBase = previos.length
      ? erroresPrevios.map((item) => String(item.conversation_id || "").trim()).filter(Boolean)
      : (auditResult?.results || []).map((item) => String(item.conversation_id || "").trim()).filter(Boolean);
    if (!idsBase.length) {
      toast.error("Primero ejecuta la auditoría de conversaciones.");
      return;
    }
    setMessageAuditLoading(true);
    setMessageAuditError("");
    try {
      const acumulados = previos.filter((item) => !erroresPrevios.some((e) => e.conversation_id === item.conversation_id));
      const fallidos = [];
      for (let i = 0; i < idsBase.length; i += 8) {
        const lote = idsBase.slice(i, i + 8);
        const result = await invoke("inbox.audit_message_attribution", { conversationIds: lote });
        if (!result?.read_only || !result?.summary) throw new Error(result?.error || "Respuesta de diagnóstico inválida.");
        acumulados.push(...(result.results || []));
        fallidos.push(...(result.errors || []));
      }
      const summary = {
        requested: idsBase.length,
        consulted: acumulados.length,
        errors: fallidos.length,
        messages: acumulados.reduce((n, r) => n + (r.message_count || 0), 0),
        inbound: acumulados.reduce((n, r) => n + (r.inbound_count || 0), 0),
        outbound: acumulados.reduce((n, r) => n + (r.outbound_count || 0), 0),
        conversations_with_referral: acumulados.filter((r) => (r.referral_message_count || 0) > 0).length,
        referral_messages: acumulados.reduce((n, r) => n + (r.referral_message_count || 0), 0),
        attachment_only_share: acumulados.reduce((n, r) => n + (r.attachment_only_share_count || 0), 0),
        conversations_with_more_messages: acumulados.filter((r) => r.has_more).length
      };
      setMessageAuditResult({ read_only: true, summary, results: acumulados, errors: fallidos });
      toast.success(fallidos.length ? "Diagnóstico completado con errores pendientes." : "Historial de mensajes revisado.");
    } catch (e) {
      const message = mensajeError(e);
      setMessageAuditError(message);
      toast.error(message);
    } finally {
      setMessageAuditLoading(false);
    }
  };

  const ejecutarSiguientePagina = async () => {
    const pendientes = (messageAuditResult?.results || [])
      .filter((item) => item.has_more && item.next_cursor)
      .map((item) => ({ conversationId: item.conversation_id, cursor: item.next_cursor }));
    if (!pendientes.length) {
      toast.error("No hay páginas adicionales pendientes.");
      return;
    }
    setPageAuditLoading(true);
    setPageAuditError("");
    try {
      const result = await invoke("inbox.audit_message_attribution_next_page", { pages: pendientes });
      if (!result?.read_only || !result?.summary) throw new Error(result?.error || "Respuesta de paginación inválida.");
      setPageAuditResult(result);
      toast.success("Páginas adicionales consultadas.");
    } catch (e) {
      const message = mensajeError(e);
      setPageAuditError(message);
      toast.error(message);
    } finally {
      setPageAuditLoading(false);
    }
  };

  const ejecutarAuditoriaWebhooks = async () => {
    setWebhookAuditLoading(true);
    setWebhookAuditError("");
    try {
      const result = await invoke("inbox.audit_webhooks", {
        accountId: "6afcc752f863b15e49527e3d",
        platform: "whatsapp",
      });
      if (!result?.read_only || !result?.summary) throw new Error(result?.error || "Respuesta de auditoría de webhooks inválida.");
      setWebhookAuditResult(result);
      toast.success("Auditoría de webhooks finalizada.");
    } catch (e) {
      const message = mensajeError(e);
      setWebhookAuditError(message);
      toast.error(message);
    } finally {
      setWebhookAuditLoading(false);
    }
  };

  const panelAuditoriaWebhooks = esAdminMarketing ? (
    <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-amber-950">Auditoría de webhooks · WhatsApp</p>
          <p className="text-xs text-amber-800">Consulta suscripciones y registros de message.sent, message.delivered, message.read y message.failed. Solo lectura.</p>
        </div>
        <Button size="sm" variant="outline" onClick={ejecutarAuditoriaWebhooks} disabled={webhookAuditLoading} className="rounded-lg gap-2 bg-white">
          {webhookAuditLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
          {webhookAuditLoading ? "Revisando webhooks..." : "Auditar webhooks"}
        </Button>
      </div>
      {webhookAuditError && <p className="text-xs text-red-700">{webhookAuditError}</p>}
      {webhookAuditResult?.summary && (
        <div className="rounded-lg bg-white p-3 space-y-2 text-xs text-slate-700">
          <p className="font-semibold">Resultado {webhookAuditResult.platform} · {webhookAuditResult.summary.settings_consulted} webhooks configurados · {webhookAuditResult.summary.active_relevant_webhooks} activos y aplicables</p>
          <p>Suscripciones: enviado {webhookAuditResult.summary.lifecycle_subscriptions?.message_sent ? "Sí" : "No"} · entregado {webhookAuditResult.summary.lifecycle_subscriptions?.message_delivered ? "Sí" : "No"} · leído {webhookAuditResult.summary.lifecycle_subscriptions?.message_read ? "Sí" : "No"} · fallido {webhookAuditResult.summary.lifecycle_subscriptions?.message_failed ? "Sí" : "No"}.</p>
          <p>Logs por evento: {Object.entries(webhookAuditResult.summary.account_platform_logs_by_event || {}).map(([event, count]) => `${event}: ${count}`).join(" · ") || "Sin registros"} · sin asociar/filtrados: {webhookAuditResult.summary.logs_filtered_or_unmatched}.</p>
          {(webhookAuditResult.settings || []).map((item) => <p key={item.webhook_id}>{item.name || item.webhook_id} · {item.is_active ? "Activo" : "Inactivo"} · eventos: {(item.subscribed_events || []).join(", ") || "ninguno"} · cuenta incluida: {item.includes_cekc_account ? "Sí" : item.account_scope_unrestricted ? "Sin restricción explícita" : "No"} · fallos: {item.failure_count} · último evento: {item.last_fired_at || "—"}</p>)}
          {(webhookAuditResult.logs || []).map((item, idx) => <p key={item.event_id || idx} className="border-t border-slate-100 pt-1">Evento {item.event || item.queried_event || "no identificado"} · {item.timestamp || "sin fecha"} · HTTP/estado: {item.status_code || item.status || "sin dato"} · {item.platform || "plataforma no informada"} · webhook: {item.webhook_id || "—"}</p>)}
        </div>
      )}
    </section>
  ) : null;

  const refresh = useCallback(async (initialize = false) => {
    setLoading(true);
    setError("");
    try {
      const result = await invoke(initialize ? "initialize" : "accounts.list");
      setWorkspace(result.workspace || null);
      setAccounts(rows(result.accounts || result.data, "accounts"));
      return true;
    } catch (e) {
      const message = mensajeError(e);
      setError(message);
      if (!initialize && String(message).toLowerCase().includes("no está inicializado")) setWorkspace(null);
      return false;
    } finally {
      setLoading(false);
    }
  }, [invoke]);

  useEffect(() => {
    if (usuarioTenant?.tenant_id && esAdminMarketing) refresh(false);
  }, [usuarioTenant?.tenant_id, esAdminMarketing, refresh]);

  useEffect(() => {
    if (!puedeNotificaciones) return undefined;
    let activo = true;
    const cargar = async () => {
      try {
        const response = await base44.functions.invoke("gestionarSeguimientosComerciales", { action: "notificaciones" });
        const data = response?.data ?? response;
        if (activo) setNotificacionesPendientes(Number(data?.pendientes || 0));
      } catch (e) {
        console.warn("No se pudo actualizar el contador de notificaciones:", e?.message || e);
      }
    };
    cargar();
    const intervalId = window.setInterval(cargar, 60000);
    window.addEventListener("focus", cargar);
    return () => { activo = false; window.clearInterval(intervalId); window.removeEventListener("focus", cargar); };
  }, [puedeNotificaciones]);

  const ejecutarVerificacionJuliana = async () => {
    setJulianaVerifyLoading(true);
    setJulianaVerifyError("");
    setJulianaVerifyResult(null);
    try {
      const result = await invoke("inbox.juliana.searchMessages");
      if (!result || result.read_only !== true || !Array.isArray(result.searches) || typeof result.verified !== "boolean" || result.mutations !== 0) {
        throw new Error(result?.error || "La respuesta no cumple el contrato de búsqueda de mensajes de solo lectura.");
      }
      setJulianaVerifyResult(result);
      toast.success(result.verified ? "Mensajes y conversación coinciden con el objetivo." : "Búsqueda por mensajes finalizada; revisa las coincidencias y validaciones.");
    } catch (e) {
      const message = mensajeError(e);
      setJulianaVerifyError(message);
      toast.error(message);
    } finally {
      setJulianaVerifyLoading(false);
    }
  };

  const ejecutarVerificacionDetalleJuliana = async () => {
    setJulianaDetailLoading(true);
    setJulianaDetailError("");
    setJulianaDetailResult(null);
    try {
      const result = await invoke("inbox.juliana.verifySearchCandidate");
      if (!result || result.read_only !== true || typeof result.verified !== "boolean" || result.mutations !== 0) {
        throw new Error(result?.error || "La respuesta no cumple el contrato de verificación de solo lectura.");
      }
      setJulianaDetailResult(result);
      toast.success(result.verified ? "Detalle e historial remoto verificados." : "Consulta completada; quedan validaciones pendientes.");
    } catch (e) {
      const message = mensajeError(e);
      setJulianaDetailError(message);
      toast.error(message);
    } finally {
      setJulianaDetailLoading(false);
    }
  };

  const ejecutarRecuperacionJuliana = async () => {
    setJulianaRecoveryLoading(true);
    setJulianaRecoveryError("");
    setJulianaRecoveryResult(null);
    try {
      const result = await invoke("inbox.juliana.recover");
      if (!result || typeof result.success !== "boolean" || result.messages_sent !== 0 || !Array.isArray(result.final_events)) {
        throw new Error(result?.error || result?.code || "La respuesta de recuperación no cumple el contrato esperado.");
      }
      setJulianaRecoveryResult(result);
      if (result.success) toast.success("Los dos eventos de Juliana fueron recuperados y procesados.");
      else toast.error("La recuperación terminó parcialmente. Revisa el resultado técnico.");
    } catch (e) {
      const message = mensajeError(e);
      setJulianaRecoveryError(message);
      toast.error(message);
    } finally {
      setJulianaRecoveryLoading(false);
    }
  };

  const ejecutarDiagnosticoFotoContacto = async () => {
    setContactAvatarDiagLoading(true);
    setContactAvatarDiagError("");
    setContactAvatarDiagResult(null);
    try {
      const result = await invoke("inbox.contact_avatar_diag");
      if (!result || result.read_only !== true || result.mutations !== 0) {
        throw new Error(result?.error || result?.code || "La respuesta no cumple el contrato de diagnóstico de solo lectura.");
      }
      setContactAvatarDiagResult(result);
      toast.success("Consulta del contacto en Zernio completada.");
    } catch (e) {
      const message = mensajeError(e);
      setContactAvatarDiagError(message);
      toast.error(message);
    } finally {
      setContactAvatarDiagLoading(false);
    }
  };

  const ejecutarAuditoriaIndice = async () => {
    setIndexAuditLoading(true);
    setIndexAuditError("");
    setIndexAuditResult(null);
    try {
      const result = await invoke("inbox.auditIndex");
      if (!result || result.read_only !== true || result.mutations !== 0) {
        throw new Error(result?.error || result?.code || "La respuesta no cumple el contrato de auditoría de solo lectura.");
      }
      if (!result.remote || !result.local || !result.reconciliation) {
        throw new Error(`Diagnóstico previo a conciliación: ${JSON.stringify(result)}`);
      }
      setIndexAuditResult(result);
      toast.success(result.complete
        ? "Inventario remoto y local consultados; conciliación terminada."
        : "Auditoría ejecutada con pendientes de cobertura o identidad.");
    } catch (e) {
      const message = mensajeError(e);
      setIndexAuditError(message);
      toast.error(message);
    } finally {
      setIndexAuditLoading(false);
    }
  };

  const initialize = async () => {
    const ok = await refresh(true);
    if (ok) toast.success("Perfil de marketing inicializado.");
  };

  const connect = async (platform) => {
    try {
      const redirectUrl = window.location.origin + window.location.pathname + "?cfg_active_tab=integraciones";
      const result = await invoke("connect.url", { platform, redirectUrl });
      if (!result.authUrl) throw new Error("Zernio no devolvió el enlace de autorización.");
      window.location.assign(result.authUrl);
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  if (view === "channels" && !esAdminMarketing) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Solo un administrador puede gestionar los canales sociales conectados.</div>;
  }

  if (view !== "channels" && !puedeBandeja) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
        <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-500" /> Bandeja de mensajes
        </h2>
        <p className="text-sm text-slate-500">
          Tu perfil no tiene el permiso de mensajería. Un administrador puede activarlo en
          Configuración → Permisos con la opción «Acceder a la bandeja de mensajes».
        </p>
      </div>);

  }

  const connectedIds = new Set(accounts.map((a) => a.platform).filter(Boolean));

  return (
    <div className={view === "inbox" ? "h-full min-h-0 overflow-hidden" : "space-y-6"}>
      {view === "channels" && <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Zernio · Plataforma de marketing</h2>
          <p className="text-sm text-slate-500 mt-1">Canales conectados y bandeja compartida de mensajes.</p>
        </div>
        {esAdminMarketing &&
        <Button variant="outline" onClick={() => refresh(false)} disabled={loading} className="rounded-xl gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Actualizar
          </Button>
        }
      </div>}

      {view !== "inbox" && error && esAdminMarketing &&
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      }

      {view !== "inbox" && esAdminMarketing && !workspace &&
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="font-semibold text-slate-800">Inicializar perfil de marketing</h3>
          <p className="text-sm text-slate-500">Se creará un perfil independiente en Zernio para el tenant activo de SmartClinik.</p>
          <Button onClick={initialize} disabled={loading} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Link2 className="w-4 h-4 mr-2" />} Verificar API e inicializar perfil
          </Button>
        </div>
      }

      {view !== "inbox" && esAdminMarketing && workspace &&
      <>
          {view === "channels" && panelAuditoriaWebhooks}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <div className="min-w-0">
              <p className="font-semibold text-emerald-900">Perfil conectado</p>
              <p className="text-xs text-emerald-800">
                {workspace.profile_name || "Perfil Zernio"} · {accounts.length} cuenta(s) vinculada(s)
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-slate-800">Canales sociales</h3>
              <p className="text-sm text-slate-500">Conecta las cuentas que administrará este tenant.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {PLATFORMS.map(({ id, label, icon: Icon }) =>
            <div key={id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-slate-600" />
                    <span className="text-sm font-medium text-slate-700">{label}</span>
                    {connectedIds.has(id) && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => connect(id)} className="rounded-lg">
                    {connectedIds.has(id) ? "Vincular otra" : "Conectar"}
                  </Button>
                </div>
            )}
            </div>
            <p className="text-xs text-slate-400">
              La autorización se realiza en la plataforma correspondiente. Las funciones disponibles dependen de los permisos concedidos por cada red.
            </p>
          </section>
        </>
      }

      {view === "inbox" &&
      <Tabs value={seccionInbox} onValueChange={setSeccionInbox} className={`h-full min-h-0 flex flex-col space-y-0 ${chatMovil ? "pb-0" : "pb-14 lg:pb-0"}`}>
          {view === "inbox" && esAdminMarketing && seccionInbox === "automatizacion" && (
            <details className="order-last shrink-0 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <summary className="cursor-pointer select-none text-sm font-semibold text-amber-950">
                Diagnóstico de atribución · Instagram
                <span className="ml-2 text-xs font-normal text-amber-800">Mostrar / ocultar</span>
              </summary>
              <section className="pt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-amber-800">Consulta de solo lectura sobre conversaciones NO_IDENTIFICADO del tenant activo. No modifica registros ni envía mensajes.</p>
                </div>
                <Button size="sm" onClick={ejecutarAuditoriaAtribucion} disabled={auditLoading} className="rounded-lg gap-2">
                  {auditLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                  {auditLoading ? "Consultando..." : "Ejecutar auditoría"}
                </Button>
              </div>
              {auditError && <p className="text-xs text-red-700">{auditError}</p>}
              {auditResult?.summary && (
                <div className="space-y-2 text-xs text-slate-700">
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                    <div className="rounded-lg bg-white p-2"><b>{auditResult.summary.eligible}</b><p>Elegibles</p></div>
                    <div className="rounded-lg bg-white p-2"><b>{auditResult.summary.consulted}</b><p>Consultadas</p></div>
                    <div className="rounded-lg bg-white p-2"><b>{auditResult.summary.paid_candidates}</b><p>Candidatos Ads</p></div>
                    <div className="rounded-lg bg-white p-2"><b>{auditResult.summary.link_candidates}</b><p>Referencias enlace</p></div>
                    <div className="rounded-lg bg-white p-2"><b>{auditResult.summary.errors}</b><p>Errores</p></div>
                  </div>
                  <p className="font-medium">Sin atribución en detalle: {auditResult.summary.no_attribution_in_detail}</p>
                  <details className="rounded-lg bg-white p-2">
                    <summary className="cursor-pointer font-medium">Ver resultados por conversación ({auditResult.results?.length || 0})</summary>
                    <div className="mt-2 max-h-48 overflow-auto space-y-1 font-mono">
                      {(auditResult.results || []).map((item) => (
                        <p key={item.conversation_id}>{item.conversation_id} · {item.classification} · {item.source || "sin source"}</p>
                      ))}
                      {(auditResult.errors || []).map((item) => (
                        <p key={item.conversation_id} className="text-red-700">{item.conversation_id} · {item.error_code || `HTTP ${item.http_status || "error"}`} · {item.error_message || "Sin detalle"}</p>
                      ))}
                    </div>
                  </details>
                  <p className="text-slate-500">Los candidatos requieren revisión; no son una reclasificación automática.</p>
                </div>
              )}
              <div className="border-t border-amber-200 pt-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-amber-950">Diagnóstico de atribución en mensajes</p>
                    <p className="text-xs text-amber-800">Lee el historial de hasta 100 mensajes por conversación. Inspecciona referral y adjuntos sin mostrar el texto de los mensajes ni modificar datos.</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={ejecutarAuditoriaMensajes} disabled={messageAuditLoading || !auditResult?.results?.length || Boolean(messageAuditResult && !(messageAuditResult.errors || []).length)} className="rounded-lg gap-2">
                    {messageAuditLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                    {messageAuditLoading ? "Revisando mensajes..." : "Revisar historial de mensajes"}
                  </Button>
                </div>
                {messageAuditError && <p className="text-xs text-red-700">{messageAuditError}</p>}
                {messageAuditResult?.summary && (
                  <div className="space-y-2 text-xs text-slate-700">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                      <div className="rounded-lg bg-white p-2"><b>{messageAuditResult.summary.consulted}/{messageAuditResult.summary.requested}</b><p>Conversaciones</p></div>
                      <div className="rounded-lg bg-white p-2"><b>{messageAuditResult.summary.messages}</b><p>Mensajes leídos</p></div>
                      <div className="rounded-lg bg-white p-2"><b>{messageAuditResult.summary.inbound}</b><p>Entrantes</p></div>
                      <div className="rounded-lg bg-white p-2"><b>{messageAuditResult.summary.conversations_with_referral}</b><p>Con referral</p></div>
                      <div className="rounded-lg bg-white p-2"><b>{messageAuditResult.summary.errors}</b><p>Errores</p></div>
                    </div>
                    <p>Mensajes con referral: {messageAuditResult.summary.referral_messages} · Adjuntos tipo publicación sin texto: {messageAuditResult.summary.attachment_only_share} · Conversaciones con más mensajes disponibles: {messageAuditResult.summary.conversations_with_more_messages}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={ejecutarSiguientePagina} disabled={pageAuditLoading || !messageAuditResult.results?.some((item) => item.has_more && item.next_cursor)} className="rounded-lg gap-2">
                        {pageAuditLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        {pageAuditLoading ? "Consultando páginas..." : "Consultar páginas siguientes"}
                      </Button>
                    </div>
                    {pageAuditError && <p className="text-xs text-red-700">{pageAuditError}</p>}
                    {pageAuditResult?.summary && (
                      <div className="rounded-lg bg-white p-2 space-y-1">
                        <p className="font-semibold">Paginación adicional: {pageAuditResult.summary.consulted}/{pageAuditResult.summary.requested} conversaciones · {pageAuditResult.summary.messages} mensajes · {pageAuditResult.summary.referral_messages} mensajes con referral · {pageAuditResult.summary.errors} errores</p>
                        {(pageAuditResult.results || []).map((item) => (
                          <div key={item.conversation_id} className="border-t border-slate-100 pt-1">
                            <p>{item.conversation_id} · {item.message_count} mensajes adicionales · {item.referrals.length} referrals · {item.attachment_samples.length} adjuntos tipo publicación · {item.has_more ? "Tiene más páginas" : "Historial agotado"}</p>
                            {item.referrals.map((ref, idx) => <p key={ref.message_id || idx} className="pl-3 text-emerald-700 break-all">Referral: ad_id {ref.ad_id || "—"} · ref {ref.ref || "—"} · source {ref.source || "—"} · type {ref.type || "—"}</p>)}
                            {item.attachment_samples.map((a, idx) => <p key={a.message_id || idx} className="pl-3 text-amber-700">Adjunto {a.created_at || "sin fecha"} · {a.attachment_types.join(", ")} · metadata: {a.metadata_keys.join(", ") || "ninguna"} · referral: {a.has_referral ? "sí" : "no"}</p>)}
                          </div>
                        ))}
                        {(pageAuditResult.errors || []).map((item) => <p key={item.conversation_id} className="text-red-700">{item.conversation_id} · {item.error_code || item.http_status} · {item.error_message}</p>)}
                      </div>
                    )}
                    {webhookAuditError && <p className="text-xs text-red-700">{webhookAuditError}</p>}
                    {webhookAuditResult?.summary && (
                      <div className="rounded-lg bg-white p-2 space-y-2">
                        <p className="font-semibold">Auditoría {webhookAuditResult.platform}: {webhookAuditResult.summary.settings_consulted} webhooks configurados · {webhookAuditResult.summary.active_relevant_webhooks} activos y aplicables a la cuenta</p>
                        <p>Suscripciones de ciclo de vida: enviado {webhookAuditResult.summary.lifecycle_subscriptions.message_sent ? "Sí" : "No"} · entregado {webhookAuditResult.summary.lifecycle_subscriptions.message_delivered ? "Sí" : "No"} · leído {webhookAuditResult.summary.lifecycle_subscriptions.message_read ? "Sí" : "No"} · fallido {webhookAuditResult.summary.lifecycle_subscriptions.message_failed ? "Sí" : "No"}.</p>
                        <p>Logs por evento: {Object.entries(webhookAuditResult.summary.account_platform_logs_by_event || {}).map(([event, count]) => `${event}: ${count}`).join(" · ") || "Sin registros"} · no asociados/filtrados: {webhookAuditResult.summary.logs_filtered_or_unmatched}. Retención consultada: {webhookAuditResult.retention_days} días.</p>
                        {(webhookAuditResult.settings || []).map((item) => (
                          <p key={item.webhook_id}>{item.name || item.webhook_id} · {item.is_active ? "Activo" : "Inactivo"} · suscripciones: {(item.subscribed_events || []).join(", ") || "ninguna de mensajería"} · cuenta incluida: {item.includes_cekc_account ? "Sí" : item.account_scope_unrestricted ? "Sin restricción explícita" : "No"} · fallos: {item.failure_count} · último evento: {item.last_fired_at || "—"}</p>
                        ))}
                        {(webhookAuditResult.logs || []).map((item, idx) => (
                          <p key={item.event_id || idx} className="border-t border-slate-100 pt-1">Evento {item.event || item.queried_event || "no identificado"} · {item.timestamp || "sin fecha"} · HTTP/estado: {item.status_code || item.status || "sin dato"} · {item.platform || "plataforma no informada"} · webhook: {item.webhook_id || "—"}</p>
                        ))}
                      </div>
                    )}
                    <details className="rounded-lg bg-white p-2">
                      <summary className="cursor-pointer font-medium">Ver hallazgos por conversación ({messageAuditResult.results?.length || 0})</summary>
                      <div className="mt-2 max-h-56 overflow-auto space-y-2 font-mono">
                        {(messageAuditResult.results || []).map((item) => (
                          <div key={item.conversation_id} className="border-b border-slate-100 pb-1">
                            <p>{item.conversation_id} · {item.message_count} mensajes · {item.inbound_count} entrantes · {item.outbound_count} salientes</p>
                            {(item.referrals || []).map((ref, idx) => (
                              <p key={ref.message_id || idx} className="pl-3 text-emerald-700 break-all">
                                {ref.direction} · ad_id: {ref.ad_id || "—"} · ref: {ref.ref || "—"} · source: {ref.source || "—"} · type: {ref.type || "—"} · adjuntos: {(ref.attachment_types || []).join(", ") || "—"}
                              </p>
                            ))}
                            {(item.attachment_samples || []).map((a, idx) => (
                              <p key={a.message_id || idx} className="pl-3 text-amber-700">
                                Adjunto {a.created_at || "sin fecha"} · {(a.attachment_types || []).join(", ")} · metadata: {(a.metadata_keys || []).join(", ") || "ninguna"} · referral: {a.has_referral ? "sí" : "no"}
                              </p>
                            ))}
                            {item.has_more && <p className="pl-3 text-amber-700">Hay más mensajes; cursor disponible para paginación.</p>}
                          </div>
                        ))}
                        {(messageAuditResult.errors || []).map((item) => (
                          <p key={item.conversation_id} className="text-red-700">{item.conversation_id} · {item.error_code || `HTTP ${item.http_status || "error"}`} · {item.error_message || "Sin detalle"}</p>
                        ))}
                      </div>
                    </details>
                  </div>
                )}
              </div>
              </section>
            </details>
          )}
          <div className="hidden shrink-0 lg:block">
            <TabsList className="bg-slate-100 items-left justify-left">
              <TabsTrigger value="bandeja" className="gap-2"><MessageCircle className="w-4 h-4" /> Inbox</TabsTrigger>
              {puedeBandeja && <TabsTrigger value="respuestas" className="gap-2"><MessageSquareText className="w-4 h-4" /> Respuestas rápidas</TabsTrigger>}
              {puedePipeline && <TabsTrigger value="pipeline" className="gap-2"><GitBranch className="w-4 h-4" /> Pipeline</TabsTrigger>}
              {puedeNotificaciones && <TabsTrigger value="notificaciones" className="gap-2"><Bell className="w-4 h-4" /> Notificaciones{notificacionesPendientes > 0 && <span className="ml-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">{notificacionesPendientes > 99 ? "99+" : notificacionesPendientes}</span>}</TabsTrigger>}
              {puedeAnuncios && <TabsTrigger value="anuncios" className="gap-2"><Megaphone className="w-4 h-4" /> Catálogo de anuncios</TabsTrigger>}
              {puedeAutomatizacionIA && <TabsTrigger value="automatizacion" className="gap-2"><Bot className="w-4 h-4" /> Automatización IA</TabsTrigger>}
            </TabsList>
          </div>
          <InboxNavInferior
            value={seccionInbox}
            onChange={setSeccionInbox}
            puedeRespuestasRapidas={puedeBandeja}
            puedePipeline={puedePipeline}
            puedeNotificaciones={puedeNotificaciones}
            notificacionesPendientes={notificacionesPendientes}
            puedeAnuncios={puedeAnuncios}
            puedeAutomatizacionIA={puedeAutomatizacionIA}
            ocultar={chatMovil}
          />
          {seccionInbox === "bandeja" && <ZernioBandeja invoke={invoke} onVistaChatChange={setChatMovil} />}
          {seccionInbox === "respuestas" && puedeBandeja && (
            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 md:p-5">
              <RespuestasRapidasPanel tenantId={tenantId} />
            </div>
          )}
          {seccionInbox === "notificaciones" && puedeNotificaciones && <NotificacionesPanel onOpenConversation={() => setSeccionInbox("bandeja")} />}
          {seccionInbox === "pipeline" && puedePipeline && (
            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 md:p-8">
              <div className="mx-auto flex min-h-[360px] max-w-3xl flex-col items-center justify-center text-center">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                  <GitBranch className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-semibold text-slate-800">Pipeline comercial</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                  Aquí configuraremos y gestionaremos los flujos de venta: etapas, oportunidades, responsables, seguimiento y conversión de leads.
                </p>
                <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-500">
                  Módulo creado · Diseño funcional y arquitectura pendientes de aprobación
                </div>
              </div>
            </div>
          )}
          {seccionInbox === "anuncios" && puedeAnuncios && <CatalogoAnuncios invoke={invoke} />}
          {seccionInbox === "automatizacion" && puedeAutomatizacionIA && (
            <div className="flex min-h-0 max-h-[calc(100dvh-190px)] flex-col gap-4 overflow-y-auto overscroll-contain pr-1 lg:max-h-none lg:flex-1 lg:overflow-y-auto">
              {view === "inbox" && esAdminMarketing && (
        <>
          {panelAuditoriaWebhooks}
          <section className="order-last rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
          <div>
            <p className="text-sm font-semibold text-amber-950">Herramientas de diagnóstico · Zernio</p>
            <p className="text-xs text-amber-800">Acciones administrativas de consulta, verificación y recuperación.</p>
          </div>
          <details className="rounded-lg border border-amber-200 bg-white/80 p-3">
            <summary className="cursor-pointer select-none text-sm font-semibold text-amber-950">
              Mostrar / ocultar herramientas de diagnóstico
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button size="sm" variant="outline" onClick={ejecutarVerificacionJuliana} disabled={julianaVerifyLoading || julianaDetailLoading} className="w-full justify-start bg-white whitespace-normal text-left">
                {julianaVerifyLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mr-2 shrink-0" />}
                Buscar conversación
              </Button>
              <Button size="sm" variant="outline" onClick={ejecutarVerificacionDetalleJuliana} disabled={julianaDetailLoading || julianaVerifyLoading || julianaRecoveryLoading} className="w-full justify-start bg-white whitespace-normal text-left">
                {julianaDetailLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : <ShieldAlert className="w-4 h-4 mr-2 shrink-0" />}
                Verificar detalle e historial
              </Button>
              <Button size="sm" onClick={ejecutarRecuperacionJuliana} disabled={julianaRecoveryLoading || julianaDetailLoading || julianaVerifyLoading || julianaRecoveryResult?.success} className="w-full justify-start bg-teal-700 text-white hover:bg-teal-800 whitespace-normal text-left">
                {julianaRecoveryLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : <RefreshCw className="w-4 h-4 mr-2 shrink-0" />}
                Recuperar dos eventos
              </Button>
              <Button size="sm" variant="outline" onClick={ejecutarDiagnosticoFotoContacto} disabled={contactAvatarDiagLoading} className="w-full justify-start bg-white whitespace-normal text-left">
                {contactAvatarDiagLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : <ShieldAlert className="w-4 h-4 mr-2 shrink-0" />}
                {contactAvatarDiagLoading ? "Consultando contacto..." : "Diagnosticar foto de John D"}
              </Button>
              <Button size="sm" variant="outline" onClick={ejecutarAuditoriaIndice} disabled={indexAuditLoading} className="w-full justify-start bg-white whitespace-normal text-left">
                {indexAuditLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : <ShieldAlert className="w-4 h-4 mr-2 shrink-0" />}
                {indexAuditLoading ? "Conciliando inventarios..." : "Auditar inventario global"}
              </Button>
            </div>
          </details>
          {contactAvatarDiagError && <p className="text-xs text-red-700">{contactAvatarDiagError}</p>}
          {contactAvatarDiagResult && (
            <pre className="max-h-64 overflow-auto rounded-lg bg-white p-2 text-[11px] leading-4 text-slate-700">{JSON.stringify(contactAvatarDiagResult, null, 2)}</pre>
          )}
          {julianaVerifyError && <p className="text-xs text-red-700">{julianaVerifyError}</p>}
          {julianaVerifyResult && (
            <pre className="max-h-56 overflow-auto rounded-lg bg-white p-2 text-[11px] leading-4 text-slate-700">{JSON.stringify(julianaVerifyResult, null, 2)}</pre>
          )}
          {julianaDetailError && <p className="text-xs text-red-700">{julianaDetailError}</p>}
          {julianaDetailResult && (
            <pre className="max-h-56 overflow-auto rounded-lg bg-white p-2 text-[11px] leading-4 text-slate-700">{JSON.stringify(julianaDetailResult, null, 2)}</pre>
          )}
          {julianaRecoveryError && <p className="text-xs text-red-700">{julianaRecoveryError}</p>}
          {julianaRecoveryResult && (
            <pre className="max-h-64 overflow-auto rounded-lg bg-white p-2 text-[11px] leading-4 text-slate-700">{JSON.stringify(julianaRecoveryResult, null, 2)}</pre>
          )}
          <div className="border-t border-amber-200 pt-3 space-y-2">
            <div>
              <p className="text-sm font-semibold text-amber-950">Auditoría global del índice · Zernio ↔ Smart Clinik</p>
              <p className="text-xs text-amber-800">Consulta todas las páginas activas y archivadas y las compara con el índice local por cuenta y canal. Solo lectura; no modifica conversaciones ni cursores.</p>
            </div>
            {indexAuditError && <p className="text-xs text-red-700">{indexAuditError}</p>}
            {indexAuditResult && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-slate-700">
                  <div className="rounded-lg bg-white p-2"><b>{indexAuditResult.remote.returned_total}</b><p>Remotas leídas</p></div>
                  <div className="rounded-lg bg-white p-2"><b>{indexAuditResult.local.returned_total}</b><p>Locales leídas</p></div>
                  <div className="rounded-lg bg-white p-2"><b>{indexAuditResult.reconciliation.matched}</b><p>Coincidencias</p></div>
                  <div className="rounded-lg bg-white p-2"><b>{indexAuditResult.reconciliation.remote_missing_local}</b><p>Remotas sin índice</p></div>
                </div>
                <p className="text-xs text-slate-700">
                  Archivadas: {indexAuditResult.remote.statuses?.find((x) => x.status === "archived")?.conversations_returned ?? "—"} ·
                  Duplicados remotos: {indexAuditResult.remote.duplicates} ·
                  Duplicados locales: {indexAuditResult.local.duplicate_keys} ·
                  Locales ausentes en remoto: {indexAuditResult.reconciliation.local_absent_remote} ·
                  Identidades remotas no conciliables: {indexAuditResult.remote.unmatchable}
                </p>
                <details className="rounded-lg bg-white p-2">
                  <summary className="cursor-pointer text-xs font-medium">Ver informe técnico completo</summary>
                  <pre className="mt-2 max-h-72 overflow-auto text-[10px] leading-4 text-slate-700">{JSON.stringify(indexAuditResult, null, 2)}</pre>
                </details>
              </div>
            )}
          </div>
          </section>
        </>
      )}
              <div className="order-first">
                <AutoRespuestaPanel />
              </div>
            </div>
          )}
        </Tabs>
      }

      {view !== "channels" && view !== "inbox" && <ZernioBandeja invoke={invoke} />}
      {view !== "channels" && puedeAutomatizacionIA && view !== "inbox" && <AutoRespuestaPanel />}
    </div>);

}