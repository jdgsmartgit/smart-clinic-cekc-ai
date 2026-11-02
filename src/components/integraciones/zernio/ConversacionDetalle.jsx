import { useEffect, useState } from "react";
import { useRegional } from "@/lib/RegionalContext";
import { formatearHora } from "@/utils/fechaRegional";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Clock, ExternalLink, History, Loader2, Megaphone, Paperclip, Send, UserRound, ChevronLeft, ChevronRight, Phone, Mail } from "lucide-react";
import { canalInfo, inicialDe } from "./canales";

const selectClass =
  "text-xs rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

const campoClass =
  "w-full h-9 rounded-lg border border-sage-300 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-sage-200 disabled:bg-sage-50 disabled:text-slate-400";

function Burbuja({ mensaje, config }) {
  const adjuntos = mensaje.adjuntos || [];
  return (
    <div className={`flex ${mensaje.propio ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm space-y-1 ${
        mensaje.propio ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-800"
      }`}>
        {mensaje.texto && <p className="whitespace-pre-wrap break-words">{mensaje.texto}</p>}
        {!mensaje.texto && adjuntos.length === 0 && <p className="italic opacity-70">Mensaje sin texto</p>}
        {adjuntos.map((adjunto, indice) => (
          <a key={`${mensaje.id}-${indice}`} href={adjunto.url} target="_blank" rel="noreferrer"
            className="flex items-center gap-1 text-xs underline underline-offset-2 opacity-90">
            <Paperclip className="w-3 h-3" /> Adjunto
          </a>
        ))}
        <p className={`text-[10px] ${mensaje.propio ? "text-white/70" : "text-slate-400"}`}>
          {formatearHora(mensaje.fecha, config)}
        </p>
      </div>
    </div>
  );
}

function DatoContacto({ icon: Icon, label, value }) {
  if (!value) return null;
  return <div className="flex items-start gap-2.5 min-w-0">
    <Icon className="w-4 h-4 mt-1 shrink-0 text-slate-800" />
    <div className="min-w-0">
      <p className="text-xs text-sage-600">{label}</p>
      <p className="text-sm font-semibold text-slate-900 break-all leading-snug">{value}</p>
    </div>
  </div>;
}

export default function ConversacionDetalle({
  conversacion, equipo = [], mensajes = [], cargandoMensajes, enviando, onEnviar, onSeguimiento,
  servicios = [], onInteresChange, onOrigenChange, onHistorialInteres,
}) {
  const { config } = useRegional();
  const [texto, setTexto] = useState("");
  const [panelAbierto, setPanelAbierto] = useState(true);
  const [tipoOrigen, setTipoOrigen] = useState(conversacion.origen_lead_tipo || (conversacion.atribucion_meta ? "PAGADO" : "NO_IDENTIFICADO"));
  const [subtipoOrigen, setSubtipoOrigen] = useState(conversacion.origen_lead_subtipo || (conversacion.atribucion_meta ? "ANUNCIO" : "NO_IDENTIFICADO"));
  const [notasOrigen, setNotasOrigen] = useState(conversacion.origen_lead_notas || "");
  const [guardandoOrigen, setGuardandoOrigen] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [historialInteres, setHistorialInteres] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const { nombre: canal, Icon } = canalInfo(conversacion.canal);

  useEffect(() => {
    setTipoOrigen(conversacion.origen_lead_tipo || (conversacion.atribucion_meta ? "PAGADO" : "NO_IDENTIFICADO"));
    setSubtipoOrigen(conversacion.origen_lead_subtipo || (conversacion.atribucion_meta ? "ANUNCIO" : "NO_IDENTIFICADO"));
    setNotasOrigen(conversacion.origen_lead_notas || "");
  }, [conversacion.id, conversacion.origen_lead_tipo, conversacion.origen_lead_subtipo, conversacion.origen_lead_notas]);

  const resuelta = conversacion.estado_seguimiento === "Resuelta";
  const atribucion = conversacion.atribucion_meta || {};
  const tieneAtribucionMeta = Boolean(conversacion.meta_ad_id || atribucion.meta_ad_id);
  const nombre = conversacion.contacto_nombre || conversacion.nombre || conversacion.contact?.name || "Contacto sin nombre";
  const telefono = conversacion.contacto_telefono || conversacion.contacto_phone || conversacion.telefono || conversacion.phone || conversacion.contact?.phone || conversacion.contact?.phone_number;
  const correo = conversacion.contacto_email || conversacion.email || conversacion.contact?.email;

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    const ok = await onEnviar(limpio);
    if (ok) setTexto("");
  };

  const alternarHistorial = async () => {
    if (historialAbierto) { setHistorialAbierto(false); return; }
    setCargandoHistorial(true);
    try {
      const rows = await onHistorialInteres?.();
      setHistorialInteres(rows || []);
      setHistorialAbierto(true);
    } catch { setHistorialInteres([]); }
    finally { setCargandoHistorial(false); }
  };

  const guardarOrigen = async () => {
    if (!onOrigenChange || guardandoOrigen) return;
    setGuardandoOrigen(true);
    try { await onOrigenChange({ tipo: tipoOrigen, subtipo: subtipoOrigen, notas: notasOrigen }); }
    finally { setGuardandoOrigen(false); }
  };

  return (
    <div className="flex flex-col min-h-[520px] h-full">
      <div className={`flex-1 min-h-0 grid ${panelAbierto ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px]" : "grid-cols-1"}`}>
        <div className="flex flex-col min-h-[420px] min-w-0">
          <div className="relative p-3 border-b border-slate-100 shrink-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {conversacion.contacto_avatar ? <img src={conversacion.contacto_avatar} alt={nombre} className="w-9 h-9 rounded-full object-cover border border-slate-100 shrink-0" /> :
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">{inicialDe(nombre)}</div>}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">{nombre}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1"><Icon className="w-3 h-3" /> {canal}{conversacion.cuenta_nombre ? ` · ${conversacion.cuenta_nombre}` : ""}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
                  <button onClick={() => onSeguimiento({ estado: "Pendiente" })} disabled={!resuelta}
                    className={`text-xs px-2.5 py-1.5 inline-flex items-center gap-1 ${resuelta ? "bg-white text-slate-500" : "bg-amber-50 text-amber-700"}`}>
                    <Clock className="w-3 h-3" /> Pendiente
                  </button>
                  <button onClick={() => onSeguimiento({ estado: "Resuelta" })} disabled={resuelta}
                    className={`text-xs px-2.5 py-1.5 inline-flex items-center gap-1 border-l border-slate-200 ${resuelta ? "bg-emerald-50 text-emerald-700" : "bg-white text-slate-500"}`}>
                    <CheckCircle2 className="w-3 h-3" /> Resuelta
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <UserRound className="w-3.5 h-3.5" />
                  <select value={conversacion.asignado_user_id || ""} onChange={(e) => onSeguimiento({ asignadoUserId: e.target.value })} className={selectClass}>
                    <option value="">Sin asignar</option>
                    {equipo.map(miembro => <option key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setPanelAbierto(v => !v)}
                  aria-label={panelAbierto ? "Ocultar datos" : "Ver datos"}
                  title={panelAbierto ? "Ocultar datos" : "Ver datos"}
                  className="inline-flex items-center justify-center p-1 text-slate-400 hover:text-slate-700 transition-colors shrink-0"
                >
                  {panelAbierto ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>
          <div className="flex-1 p-3 space-y-3 overflow-y-auto min-h-[300px] max-h-[calc(100vh-390px)] bg-slate-50/40">
            {cargandoMensajes && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
            {!cargandoMensajes && mensajes.length === 0 && <p className="text-xs text-slate-400 text-center py-6">No hay mensajes en esta conversación.</p>}
            {!cargandoMensajes && mensajes.map(mensaje => <Burbuja key={mensaje.id} mensaje={mensaje} config={config} />)}
          </div>
          <form onSubmit={e => { e.preventDefault(); enviar(); }} className="p-3 border-t border-slate-100 flex items-end gap-2 shrink-0 bg-white">
            <Textarea value={texto} onChange={e => setTexto(e.target.value)} placeholder="Escribe una respuesta..." rows={2} className="rounded-xl resize-none bg-white" />
            <Button type="submit" disabled={enviando || !texto.trim()} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
              {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </form>
        </div>

        {panelAbierto && <aside className="border-t lg:border-t-0 lg:border-l border-sage-200 bg-sage-50 p-4 space-y-6 overflow-y-auto max-h-[460px] lg:max-h-[calc(100vh-300px)]">
          <section className="relative rounded-2xl border border-sage-300 bg-white px-4 pb-4 pt-5 space-y-3">
            <span className="absolute -top-2.5 left-3 bg-sage-50 px-2 text-sm font-semibold text-sage-600">Datos del contacto</span>
            <p className="text-base font-bold text-slate-900 break-words leading-snug">{nombre}</p>
            <div className="space-y-3">
              <DatoContacto icon={Phone} label="Celular" value={telefono} />
              <DatoContacto icon={Mail} label="Correo" value={correo} />
            </div>
            {!telefono && !correo && <p className="text-xs text-slate-400">No hay más datos de contacto disponibles en esta conversación.</p>}
          </section>

          {conversacion.atribucion_meta && <section className="relative rounded-2xl border border-sage-300 bg-white px-4 pb-4 pt-5 space-y-2">
            <span className="absolute -top-2.5 left-3 inline-flex items-center gap-1.5 bg-sage-50 px-2 text-sm font-semibold text-sage-600">
              <Megaphone className="w-3.5 h-3.5" /> Anuncio de Meta
            </span>
            <p className="text-base font-bold text-slate-900 break-words leading-snug">{atribucion.meta_ad_title || "Anuncio sin nombre"}</p>
            <div className="space-y-1.5 text-xs text-slate-600">
              {atribucion.meta_ad_source && <p><span className="text-sage-600">Origen:</span> {atribucion.meta_ad_source}</p>}
              {atribucion.meta_ad_type && <p><span className="text-sage-600">Tipo:</span> {atribucion.meta_ad_type}</p>}
              {atribucion.meta_ad_id && <p className="break-all"><span className="text-sage-600">ID:</span> {atribucion.meta_ad_id}</p>}
            </div>
            {atribucion.meta_ad_video_url && <a href={atribucion.meta_ad_video_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-sage-700 hover:text-sage-900">Ver contenido del anuncio <ExternalLink className="w-3 h-3" /></a>}
          </section>}

          <section className="relative rounded-2xl border border-sage-300 bg-white px-4 pb-4 pt-5 space-y-3">
            <span className="absolute -top-2.5 left-3 bg-sage-50 px-2 text-sm font-semibold text-sage-600">Origen del lead</span>
            {conversacion.origen_lead_confirmado && <span className="absolute -top-2.5 right-3 bg-sage-50 px-2 text-xs text-sage-600">Clasificado</span>}
            <div className="grid grid-cols-1 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-sage-600">Origen</span>
                <select value={tipoOrigen} onChange={e => setTipoOrigen(e.target.value)} disabled={tieneAtribucionMeta} className={campoClass}>
                  <option value="PAGADO">Publicidad paga</option><option value="ORGANICO">Orgánico</option><option value="REFERIDO">Referido</option><option value="DIRECTO">Directo</option><option value="OTRO">Otro</option><option value="NO_IDENTIFICADO">No identificado</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-sage-600">Contenido / subtipo</span>
                <select value={subtipoOrigen} onChange={e => setSubtipoOrigen(e.target.value)} disabled={tieneAtribucionMeta} className={campoClass}>
                  <option value="ANUNCIO">Anuncio</option><option value="HISTORIA">Historia</option><option value="PUBLICACION">Publicación</option><option value="PERFIL">Perfil</option><option value="MENSAJE_DIRECTO">Mensaje directo</option><option value="WHATSAPP">WhatsApp</option><option value="LLAMADA">Llamada</option><option value="REFERIDO">Referido</option><option value="VISITA">Visita</option><option value="OTRO">Otro</option><option value="NO_IDENTIFICADO">No identificado</option>
                </select>
              </label>
            </div>
            {!tieneAtribucionMeta ? <>
              <input value={notasOrigen} onChange={e => setNotasOrigen(e.target.value)} placeholder="Detalle opcional del origen..." className={campoClass} />
              <div className="flex justify-end"><Button size="sm" variant="outline" onClick={guardarOrigen} disabled={guardandoOrigen} className="rounded-lg border-sage-300 text-sage-700 hover:bg-sage-50">{guardandoOrigen ? "Guardando..." : "Guardar origen"}</Button></div>
            </> : <p className="text-xs text-slate-500">Origen publicitario confirmado por Zernio. Se conserva como dato original.</p>}
          </section>

          <section className="relative rounded-2xl border border-sage-300 bg-white px-4 pb-4 pt-5 space-y-3">
            <span className="absolute -top-2.5 left-3 bg-sage-50 px-2 text-sm font-semibold text-sage-600">Interés comercial</span>
            {conversacion.servicio_interes_inicial_nombre && <p className="text-xs text-slate-500">Interés inicial: {conversacion.servicio_interes_inicial_nombre}</p>}
            <select value={conversacion.servicio_interes_actual_id || ""} onChange={e => onInteresChange?.(e.target.value)} className={campoClass}>
              <option value="">Sin servicio de interés asignado</option>
              {servicios.map(servicio => <option key={servicio.id} value={servicio.id}>{servicio.nombre}</option>)}
            </select>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500">El interés no modifica el anuncio ni el origen original.</p>
              <Button type="button" size="sm" variant="ghost" onClick={alternarHistorial} disabled={cargandoHistorial} className="h-7 px-2 text-xs gap-1 text-sage-700 hover:bg-sage-50">
                <History className="w-3 h-3" /> {cargandoHistorial ? "Cargando" : historialAbierto ? "Ocultar" : "Historial"}
              </Button>
            </div>
            {historialAbierto && <div className="border-t border-sage-200 pt-3 space-y-2">
              {historialInteres.length === 0 && <p className="text-xs text-slate-400">Sin cambios de interés registrados.</p>}
              {historialInteres.map(item => <div key={item.id} className="text-xs text-slate-600">
                <p><span className="font-semibold text-slate-800">{item.servicio_anterior_nombre || "Sin interés"}</span> → <span className="font-semibold text-slate-800">{item.servicio_nuevo_nombre || "Sin interés"}</span></p>
                <p className="text-slate-400">{item.fecha_cambio} · {item.cambiado_por || "Usuario"}</p>
              </div>)}
            </div>}
          </section>
        </aside>}
      </div>
    </div>
  );
}