import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { MessageCircle, RefreshCw, Link2, Send, CheckCircle2, Loader2, Instagram, Facebook, Youtube, Linkedin, Music2, AlertCircle, Twitter, AtSign, Pin, Store } from "lucide-react";
import ZernioPublicaciones from "@/components/integraciones/zernio/ZernioPublicaciones";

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
  { id: "telegram", label: "Telegram", icon: Send },
];

const rows = (value, key) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.[key])) return value[key];
  if (Array.isArray(value?.data?.[key])) return value.data[key];
  if (Array.isArray(value?.data)) return value.data;
  return [];
};

export default function ZernioMarketing() {
  const { usuarioTenant } = useTenant();
  const [workspace, setWorkspace] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const invoke = useCallback(async (action, extra = {}) => {
    const response = await base44.functions.invoke("zernioMarketing", { action, ...extra });
    return response?.data ?? response;
  }, []);

  const refresh = useCallback(async (initialize = false) => {
    setLoading(true);
    setError("");
    try {
      const result = await invoke(initialize ? "initialize" : "accounts.list");
      setWorkspace(result.workspace || null);
      setAccounts(rows(result.accounts || result.data, "accounts"));
      if (result.conversations) setConversations(rows(result.conversations, "conversations"));
      else {
        const inbox = await invoke("inbox.list");
        setConversations(rows(inbox.data, "conversations"));
      }
      return true;
    } catch (e) {
      const message = e?.response?.data?.error || e?.message || "No fue posible consultar Zernio.";
      setError(message);
      if (!initialize && String(message).toLowerCase().includes("no está inicializado")) {
        setWorkspace(null);
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, [invoke]);

  useEffect(() => {
    if (usuarioTenant?.tenant_id) refresh(false);
  }, [usuarioTenant?.tenant_id, refresh]);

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
      toast.error(e?.response?.data?.error || e?.message || "No se pudo iniciar la conexión.");
    }
  };

  const openConversation = async (conversation) => {
    const id = conversation._id || conversation.id || conversation.conversationId;
    setSelected(conversation);
    setLoadingMessages(true);
    try {
      const result = await invoke("inbox.messages", { conversationId: id });
      setMessages(rows(result.data, "messages"));
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "No se pudieron cargar los mensajes.");
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const send = async () => {
    if (!selected || !draft.trim()) return;
    const id = selected._id || selected.id || selected.conversationId;
    setSending(true);
    try {
      await invoke("inbox.send", { conversationId: id, message: draft.trim() });
      setDraft("");
      await openConversation(selected);
      toast.success("Mensaje enviado.");
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  };

  const connectedIds = new Set(accounts.map((a) => a.platform).filter(Boolean));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Zernio · Plataforma de marketing</h2>
          <p className="text-sm text-slate-500 mt-1">Conexión de canales y bandeja unificada de mensajes.</p>
        </div>
        <Button variant="outline" onClick={() => refresh(false)} disabled={loading} className="rounded-xl gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Actualizar
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {!workspace ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="font-semibold text-slate-800">Inicializar perfil de marketing</h3>
          <p className="text-sm text-slate-500">Se creará un perfil independiente en Zernio para el tenant activo de SmartClinik.</p>
          <Button onClick={initialize} disabled={loading} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Link2 className="w-4 h-4 mr-2" />} Verificar API e inicializar perfil
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <div className="min-w-0">
              <p className="font-semibold text-emerald-900">Perfil conectado</p>
              <p className="text-xs text-emerald-800">{workspace.profile_name || "Perfil Zernio"} · {accounts.length} cuenta(s) vinculada(s)</p>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-slate-800">Canales sociales</h3>
              <p className="text-sm text-slate-500">Conecta las cuentas que administrará este tenant.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {PLATFORMS.map(({ id, label, icon: Icon }) => (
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
              ))}
            </div>
            <p className="text-xs text-slate-400">La autorización se realiza en la plataforma correspondiente. Las funciones disponibles dependen de los permisos concedidos por cada red.</p>
          </section>

          <ZernioPublicaciones invoke={invoke} accounts={accounts} />

          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-800">Bandeja de mensajes</h3>
                <p className="text-sm text-slate-500">Conversaciones de los canales compatibles.</p>
              </div>
              <Button size="sm" variant="outline" onClick={async () => { const r = await invoke("inbox.list"); setConversations(rows(r.data, "conversations")); }} className="rounded-lg">
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Recargar
              </Button>
            </div>
            <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] gap-4 min-h-[300px]">
              <div className="border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {conversations.map((c) => {
                  const id = c._id || c.id || c.conversationId;
                  const name = c.contact?.name || c.participant?.name || c.name || c.username || c.contactName || "Conversación";
                  return (
                    <button key={id} onClick={() => openConversation(c)} className={`w-full text-left p-3 hover:bg-slate-50 ${selected && (selected._id || selected.id || selected.conversationId) === id ? "bg-teal-50" : ""}`}>
                      <p className="text-sm font-medium text-slate-800 truncate">{name}</p>
                      <p className="text-xs text-slate-500 truncate mt-1">{c.lastMessage?.text || c.lastMessage || c.preview || "Abrir conversación"}</p>
                    </button>
                  );
                })}
                {conversations.length === 0 && <p className="p-4 text-sm text-slate-400">Todavía no hay conversaciones disponibles.</p>}
              </div>
              <div className="border border-slate-100 rounded-xl flex flex-col min-h-[300px]">
                {!selected ? (
                  <div className="flex-1 flex items-center justify-center text-sm text-slate-400">Selecciona una conversación.</div>
                ) : (
                  <>
                    <div className="p-3 border-b border-slate-100 font-medium text-sm text-slate-700">{selected.contact?.name || selected.participant?.name || selected.name || "Conversación"}</div>
                    <div className="flex-1 p-3 space-y-2 max-h-[310px] overflow-y-auto">
                      {loadingMessages ? <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto" /> : messages.map((m, i) => (
                        <div key={m._id || m.id || i} className={`max-w-[85%] rounded-xl p-2.5 text-sm ${m.direction === "outbound" || m.isFromMe || m.sender?.isOwner ? "ml-auto bg-teal-50 text-teal-950" : "bg-slate-100 text-slate-800"}`}>
                          {m.text || m.message || m.content || "[Mensaje multimedia]"}
                          <div className="text-[10px] opacity-60 mt-1">{m.createdAt ? new Date(m.createdAt).toLocaleString() : ""}</div>
                        </div>
                      ))}
                      {!loadingMessages && messages.length === 0 && <p className="text-xs text-slate-400 text-center">No hay mensajes para mostrar.</p>}
                    </div>
                    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="p-3 border-t border-slate-100 flex gap-2">
                      <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Escribe una respuesta..." className="rounded-xl" />
                      <Button type="submit" disabled={sending || !draft.trim()} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}