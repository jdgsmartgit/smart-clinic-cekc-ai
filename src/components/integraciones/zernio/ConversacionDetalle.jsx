import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRegional } from "@/lib/RegionalContext";
import { formatearHora } from "@/utils/fechaRegional";
import { ArrowLeft, CheckCircle2, Check, CheckCheck, AlertCircle, Clock, Loader2, ChevronLeft, ChevronRight, UserRound, Target, Sparkles, CalendarClock, MessageSquareText, Tag } from "lucide-react";
import { canalInfo, inicialDe } from "@/components/integraciones/zernio/canales.jsx";
import PanelDatosConversacion from "./PanelDatosConversacion";
import PhotoLightbox from "@/components/ui/PhotoLightbox";
import AdjuntoMensaje from "./AdjuntoMensaje";
import CompositorMensaje from "./CompositorMensaje";
import OfertaHorariosDialog from "./OfertaHorariosDialog";
import SolicitarDatosLead from "./SolicitarDatosLead";
import CrearWhatsAppFlowDraft from "./CrearWhatsAppFlowDraft";

const selectClass =
"text-xs rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

function Burbuja({ mensaje, config, burbujaEnviado = "bg-teal-600 text-white" }) {
  const adjuntos = mensaje.adjuntos || [];
  return (
    <div className={`flex ${mensaje.propio ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm space-y-1 ${
      mensaje.propio ? burbujaEnviado : "bg-slate-100 text-slate-800"}`
      }>
        {mensaje.texto && <p className="whitespace-pre-wrap break-words">{mensaje.texto}</p>}
        {!mensaje.texto && adjuntos.length === 0 && <p className="italic opacity-70">Mensaje sin texto</p>}
        {adjuntos.map((adjunto, indice) => (
          <AdjuntoMensaje key={`${mensaje.id}-${indice}`} adjunto={adjunto} enviado={mensaje.propio} />
        ))}
        <div className={`flex items-center justify-end gap-1 text-[10px] ${mensaje.propio ? "text-white/70" : "text-slate-400"}`}>
          <span>{formatearHora(mensaje.fecha, config)}</span>
          {mensaje.propio && mensaje.estado_envio === "PENDING" && (
            <Clock className="w-3 h-3" aria-label="Mensaje pendiente" title="Pendiente de confirmación" />
          )}
          {mensaje.propio && mensaje.estado_envio === "SENT" && (
            <Check className="w-3 h-3" aria-label="Mensaje enviado" title="Enviado" />
          )}
          {mensaje.propio && mensaje.estado_envio === "DELIVERED" && (
            <CheckCheck className="w-3.5 h-3.5" aria-label="Mensaje entregado" title="Entregado" />
          )}
          {mensaje.propio && mensaje.estado_envio === "READ" && (
            <CheckCheck className="w-3.5 h-3.5 text-sky-300" aria-label="Mensaje leído" title="Leído" />
          )}
          {mensaje.propio && ["FAILED", "UNKNOWN"].includes(mensaje.estado_envio) && (
            <AlertCircle className="w-3 h-3 text-rose-300" aria-label="Error de envío" title={mensaje.error_envio || "Error de envío"} />
          )}
        </div>
      </div>
    </div>);

}

export default function ConversacionDetalle({
  conversacion, equipo = [], mensajes = [], cargandoMensajes, errorMensajes = "", enviando, onEnviar, onSeguimiento,
  servicios = [], onInteresChange, onOrigenChange, onHistorialInteres, onAgregarNota, onEliminarNota, onAgregarEtiqueta, onQuitarEtiqueta, onVolver,
  hayMasMensajes = false, cargandoMasMensajes = false, onCargarMasMensajes, respuestasRapidas = [], productosCatalogo = [], revisionEnvio = 0, tenantId = "", empresaId = "", sedeId = ""
}) {
  const { config } = useRegional();
  const listaMensajesRef = useRef(null);
  const preservarScrollRef = useRef(false);
  const alturaScrollAnteriorRef = useRef(0);
  const idsMensajesPreviosRef = useRef([]);
  const seguirAlFinalRef = useRef(true);
  const revisionEnvioRef = useRef(revisionEnvio);
  const [panelAbierto, setPanelAbierto] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1024);
  const [cantidadSeguimientos, setCantidadSeguimientos] = useState(0);
  const [seccionPendiente, setSeccionPendiente] = useState("");
  const actualizarCantidadSeguimientos = useCallback((cantidad) => setCantidadSeguimientos(cantidad), []);
  const seccionesPanel = [
    { id: "contacto", titulo: "Datos del contacto", Icono: UserRound, cantidad: [conversacion.contacto_nombre || conversacion.nombre || conversacion.contact?.name, conversacion.contacto_telefono || conversacion.contacto_phone || conversacion.telefono || conversacion.phone || conversacion.contact?.phone || conversacion.contact?.phone_number, conversacion.contacto_email || conversacion.email || conversacion.contact?.email].filter(Boolean).length },
    { id: "origen", titulo: "Origen del lead", Icono: Target, cantidad: (conversacion.origen_lead_confirmado || (conversacion.origen_lead_tipo && conversacion.origen_lead_tipo !== "NO_IDENTIFICADO") || conversacion.atribucion_meta) ? 1 : 0 },
    { id: "interes", titulo: "Interés comercial", Icono: Sparkles, cantidad: (conversacion.servicio_interes_actual_id || conversacion.servicio_interes_inicial_nombre) ? 1 : 0 },
    { id: "seguimiento", titulo: "Seguimiento", Icono: CalendarClock, cantidad: cantidadSeguimientos },
    { id: "notas", titulo: "Notas internas", Icono: MessageSquareText, cantidad: (conversacion.notas_internas || []).length },
    { id: "etiquetas", titulo: "Etiquetas", Icono: Tag, cantidad: (conversacion.etiquetas || []).length }
  ];

  useEffect(() => {
    if (!panelAbierto || !seccionPendiente) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(`crm-section-${seccionPendiente}`);
      section?.querySelector('button[aria-expanded="false"]')?.click();
      section?.scrollIntoView({ behavior: "smooth", block: "start" });
      setSeccionPendiente("");
    });
    return () => cancelAnimationFrame(frame);
  }, [panelAbierto, seccionPendiente]);

  const abrirSeccion = (id) => {
    setSeccionPendiente(id);
    setPanelAbierto(true);
  };

  useLayoutEffect(() => {
    const contenedor = listaMensajesRef.current;
    if (!contenedor) return;

    if (revisionEnvioRef.current !== revisionEnvio) {
      revisionEnvioRef.current = revisionEnvio;
      contenedor.scrollTop = contenedor.scrollHeight;
      seguirAlFinalRef.current = true;
      idsMensajesPreviosRef.current = mensajes.map((mensaje) => mensaje.id);
      preservarScrollRef.current = false;
      return;
    }

    if (preservarScrollRef.current) {
      contenedor.scrollTop += contenedor.scrollHeight - alturaScrollAnteriorRef.current;
      preservarScrollRef.current = false;
      idsMensajesPreviosRef.current = mensajes.map((mensaje) => mensaje.id);
      return;
    }

    const idsActuales = mensajes.map((mensaje) => mensaje.id);
    const soloCambioMetadatos =
      idsMensajesPreviosRef.current.length === idsActuales.length &&
      idsActuales.every((id, index) => id === idsMensajesPreviosRef.current[index]);
    idsMensajesPreviosRef.current = idsActuales;

    // Actualizar checks/estados no debe desplazar el chat. Los mensajes nuevos
    // solo llevan al final si el usuario ya estaba leyendo cerca del final.
    if (soloCambioMetadatos) return;
    if (seguirAlFinalRef.current) {
      contenedor.scrollTop = contenedor.scrollHeight;
    }
  }, [mensajes, revisionEnvio]);

  const cargarMensajesAnteriores = () => {
    const contenedor = listaMensajesRef.current;
    if (contenedor) {
      alturaScrollAnteriorRef.current = contenedor.scrollHeight;
      preservarScrollRef.current = true;
    }
    onCargarMasMensajes?.();
  };
  const { nombre: canal, Icon, burbuja: burbujaEnviado } = canalInfo(conversacion.canal);

  const resuelta = conversacion.estado_seguimiento === "Resuelta";
  const nombre = conversacion.contacto_nombre || conversacion.nombre || conversacion.contact?.name || "Contacto sin nombre";

  return (
    <div className="crm-conversation-container flex flex-col min-h-0 h-full">
      <style>{`
        .crm-conversation-container { container-type: inline-size; }
        @container (max-width: 900px) {
          .crm-conversation-grid.crm-contact-open { grid-template-columns: minmax(0, 1fr) 260px; }
        }
        @container (max-width: 760px) {
          .crm-conversation-grid.crm-contact-open { grid-template-columns: minmax(0, 1fr) 230px; }
        }
      `}</style>
      <div className={`crm-conversation-grid flex-1 min-h-0 grid ${panelAbierto ? "grid-cols-1 crm-contact-open lg:grid-cols-[minmax(0,1fr)_300px]" : "grid-cols-[minmax(0,1fr)_56px] lg:grid-cols-[minmax(0,1fr)_72px]"}`}>
        <div className="flex flex-col min-h-0 min-w-0 lg:min-h-[420px]">
          <div className="relative p-2.5 sm:p-3 border-b border-slate-100 shrink-0 bg-white">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
              <button
                type="button"
                onClick={onVolver}
                aria-label="Volver a la lista de contactos"
                className="lg:hidden -ml-1 inline-flex items-center justify-center w-9 h-9 rounded-full text-slate-600 hover:bg-slate-100 active:bg-slate-200 transition-colors shrink-0">
                
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                {conversacion.contacto_avatar ? <PhotoLightbox src={conversacion.contacto_avatar} alt={nombre} className="w-9 h-9 border border-slate-100" imageClassName="w-full h-full rounded-full object-cover" /> :
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">{inicialDe(nombre)}</div>}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">{nombre}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1"><Icon className="w-3 h-3" /> {canal}{conversacion.cuenta_nombre ? ` · ${conversacion.cuenta_nombre}` : ""}</p>
                </div>
              </div>
              <div className="flex w-full items-center gap-2 overflow-x-auto pb-0.5 lg:w-auto lg:flex-wrap lg:overflow-visible lg:pb-0">
                <div className="inline-flex shrink-0 rounded-lg border border-slate-200 overflow-visible">
                  <button
                    type="button"
                    onClick={() => onSeguimiento({ estado: "Pendiente" })}
                    disabled={!resuelta}
                    aria-label="Marcar como pendiente"
                    className={`group relative text-xs p-2 inline-flex items-center justify-center rounded-l-lg transition-colors disabled:cursor-default ${resuelta ? "bg-white text-slate-500 hover:bg-amber-50 hover:text-amber-700" : "bg-amber-50 text-amber-700"}`}>
                    
                    <Clock className="w-4 h-4" />
                    <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Pendiente</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSeguimiento({ estado: "Resuelta" })}
                    disabled={resuelta}
                    aria-label="Marcar como resuelta"
                    className={`group relative text-xs p-2 inline-flex items-center justify-center rounded-r-lg border-l border-slate-200 transition-colors disabled:cursor-default ${resuelta ? "bg-emerald-50 text-emerald-700" : "bg-white text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"}`}>
                    
                    <CheckCircle2 className="w-4 h-4" />
                    <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Resuelta</span>
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  
                  <select value={conversacion.asignado_user_id || ""} onChange={(e) => onSeguimiento({ asignadoUserId: e.target.value })} className={selectClass}>
                    <option value="">Sin asignar</option>
                    {equipo.map((miembro) => <option key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</option>)}
                  </select>
                </label>
                <label className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400" title="Las etapas del embudo se configurarán próximamente">
                  
                  <select disabled aria-label="Etapa del embudo" className={`${selectClass} cursor-not-allowed bg-slate-50 text-slate-400`}>
                    <option value="">Etapa del embudo</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setPanelAbierto((v) => !v)}
                  aria-label={panelAbierto ? "Ocultar datos" : "Ver datos"}
                  title={panelAbierto ? "Ocultar datos" : "Ver datos"}
                  className="lg:hidden inline-flex items-center justify-center p-1 text-slate-400 hover:text-slate-700 transition-colors shrink-0">
                  {panelAbierto ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>
          <div
            ref={listaMensajesRef}
            onScroll={(event) => {
              const elemento = event.currentTarget;
              const distanciaAlFinal = elemento.scrollHeight - elemento.scrollTop - elemento.clientHeight;
              seguirAlFinalRef.current = distanciaAlFinal <= 120;
            }}
            className="flex-1 min-h-0 p-3 space-y-3 overflow-y-auto bg-slate-50/40">
            {cargandoMensajes && mensajes.length === 0 && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
            {cargandoMensajes && mensajes.length > 0 && <div className="sticky top-0 z-10 flex justify-center pointer-events-none"><span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[10px] text-slate-500 shadow-sm"><Loader2 className="h-3 w-3 animate-spin" /> Actualizando mensajes</span></div>}
            {errorMensajes && <p role="alert" className="text-xs text-rose-600 text-center py-2">{errorMensajes}</p>}
            {!cargandoMensajes && !errorMensajes && mensajes.length === 0 && <p className="text-xs text-slate-400 text-center py-6">No hay mensajes en esta conversación.</p>}
            {hayMasMensajes &&
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={cargarMensajesAnteriores}
                  disabled={cargandoMasMensajes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:text-slate-400">
                  {cargandoMasMensajes && <Loader2 className="w-3 h-3 animate-spin" />} Cargar mensajes anteriores
                </button>
              </div>
            }
            {mensajes.map((mensaje) => <Burbuja key={mensaje.id} mensaje={mensaje} config={config} burbujaEnviado={burbujaEnviado} />)}
          </div>
          <CompositorMensaje
            canal={conversacion.canal}
            enviando={enviando}
            onEnviar={onEnviar}
            respuestasRapidas={respuestasRapidas}
            servicios={servicios}
            productosCatalogo={productosCatalogo}
            tenantId={tenantId}
            empresaId={empresaId}
            sedeId={sedeId}
            ofertaHorariosTrigger={<OfertaHorariosDialog conversacion={conversacion} tenantId={tenantId} servicios={servicios} onInteresChange={onInteresChange} />}
            leadCaptureTrigger={<SolicitarDatosLead conversacion={conversacion} tenantId={tenantId} onEnviar={onEnviar} />}
            whatsappFlowTrigger={<CrearWhatsAppFlowDraft conversacion={conversacion} tenantId={tenantId} />} />
        </div>

        {panelAbierto ?
        <div className="relative flex min-h-0 min-w-0 flex-col border-t lg:border-t-0 lg:border-l border-sage-200 bg-sage-50">
            <div className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-sage-200 bg-sage-50/95 px-3 py-2 backdrop-blur lg:hidden">
              <span className="text-xs font-semibold text-slate-600">Datos del contacto</span>
              <button type="button" onClick={() => setPanelAbierto(false)} aria-label="Ocultar panel de datos del contacto" title="Ocultar panel" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-sage-200 bg-white text-sage-700 shadow-sm hover:bg-sage-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-400">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <aside className="min-h-0 min-w-0 flex-1 p-3 space-y-2.5 overflow-y-auto max-h-[660px] lg:max-h-none lg:absolute lg:inset-0 pb-36">
              <PanelDatosConversacion
              conversacion={conversacion}
              mensajes={mensajes}
              equipo={equipo}
              servicios={servicios}
              onInteresChange={onInteresChange}
              onOrigenChange={onOrigenChange}
              onHistorialInteres={onHistorialInteres}
              onAgregarNota={onAgregarNota}
              onEliminarNota={onEliminarNota}
              onAgregarEtiqueta={onAgregarEtiqueta}
              onQuitarEtiqueta={onQuitarEtiqueta}
              onSeguimientosCountChange={actualizarCantidadSeguimientos} />
            </aside>
            <button
            type="button"
            onClick={() => setPanelAbierto(false)}
            aria-label="Colapsar datos del contacto"
            title="Colapsar datos"
            className="hidden lg:flex absolute left-0 top-6 z-20 -translate-x-1/2 items-center justify-center w-6 h-10 rounded-full border border-sage-200 bg-white text-sage-600 shadow-sm hover:bg-sage-100 hover:text-sage-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300">
            
              <ChevronRight className="w-4 h-4" />
            </button>
          </div> :

        <aside className="relative flex min-w-0 flex-col items-center gap-3 border-l border-sage-200 bg-sage-50/70 py-3 lg:py-4">
            <button
            type="button"
            onClick={() => abrirSeccion("contacto")}
            title="Datos del contacto"
            aria-label="Datos del contacto"
            className="relative hidden lg:block shrink-0 rounded-full transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300">
            
              {conversacion.contacto_avatar ?
            <img src={conversacion.contacto_avatar} alt={nombre} className="w-10 h-10 rounded-full object-cover border border-sage-200" /> :
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">{inicialDe(nombre)}</div>}
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-sage-200 flex items-center justify-center">
                <Icon className="w-2.5 h-2.5 text-sage-600" />
              </span>
            </button>
            <div className="flex w-full flex-col items-center gap-2">
              {seccionesPanel.map(({ id, titulo, Icono, cantidad }) => (
                <button key={id} type="button" onClick={() => abrirSeccion(id)} aria-label={`Abrir ${titulo}${cantidad ? `, ${cantidad} registros` : ""}`} title={`${titulo}${cantidad ? ` · ${cantidad}` : ""}`} className="group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-sage-600 transition-colors hover:border-sage-200 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300">
                  <Icono className="h-5 w-5" />
                  {cantidad > 0 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-sage-50 bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">{cantidad > 99 ? "99+" : cantidad}</span>}
                </button>
              ))}
            </div>
            <button
            type="button"
            onClick={() => setPanelAbierto(true)}
            aria-label="Expandir datos del contacto"
            title="Expandir datos"
            className="group absolute left-0 top-1/2 z-20 hidden -translate-x-1/2 -translate-y-1/2 items-center justify-center w-6 h-10 rounded-full border border-sage-200 bg-white text-sage-600 shadow-sm hover:bg-sage-100 hover:text-sage-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300 lg:flex">
            
              <ChevronLeft className="w-4 h-4" />
              <span role="tooltip" className="pointer-events-none absolute right-full top-1/2 z-50 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Datos del contacto</span>
            </button>
          </aside>
        }
      </div>
    </div>);

}