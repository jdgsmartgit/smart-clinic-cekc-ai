import { useLayoutEffect, useRef, useState } from "react";
import { useRegional } from "@/lib/RegionalContext";
import { formatearHora } from "@/utils/fechaRegional";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, CheckCircle2, Check, CheckCheck, AlertCircle, Clock, Loader2, Paperclip, Send, ChevronLeft, ChevronRight, FileText, X, MessageSquareText } from "lucide-react";
import { canalInfo, inicialDe } from "@/components/integraciones/zernio/canales.jsx";
import PanelDatosConversacion from "./PanelDatosConversacion";
import AdjuntoMensaje from "./AdjuntoMensaje";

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
  servicios = [], onInteresChange, onOrigenChange, onHistorialInteres, onVolver,
  hayMasMensajes = false, cargandoMasMensajes = false, onCargarMasMensajes, respuestasRapidas = []
}) {
  const { config } = useRegional();
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [mostrarRespuestasRapidas, setMostrarRespuestasRapidas] = useState(false);
  const [busquedaRespuesta, setBusquedaRespuesta] = useState("");
  const inputArchivoRef = useRef(null);
  const listaMensajesRef = useRef(null);
  const preservarScrollRef = useRef(false);
  const alturaScrollAnteriorRef = useRef(0);
  const idsMensajesPreviosRef = useRef([]);
  const seguirAlFinalRef = useRef(true);
  const [panelAbierto, setPanelAbierto] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1024);

  useLayoutEffect(() => {
    const contenedor = listaMensajesRef.current;
    if (!contenedor) return;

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
  }, [mensajes]);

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

  const seleccionarArchivo = (file) => {
    if (!file) return;
    const esImagen = ["image/jpeg", "image/png"].includes(file.type);
    const esPdf = file.type === "application/pdf" && file.name.toLowerCase().endsWith(".pdf");
    if (!esImagen && !esPdf) {
      window.alert("En esta primera versión puedes adjuntar imágenes JPG/PNG o documentos PDF.");
      return;
    }
    const limite = esImagen ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
    if (file.size > limite) {
      window.alert(esImagen ? "La imagen supera el límite de 5 MB." : "El PDF supera el límite de 100 MB.");
      return;
    }
    setArchivo(file);
  };

  const enviar = async () => {
    const limpio = texto.trim();
    if ((!limpio && !archivo) || enviando) return;
    const ok = await onEnviar({ texto: limpio, archivo });
    if (ok) {
      setTexto("");
      setArchivo(null);
      if (inputArchivoRef.current) inputArchivoRef.current.value = "";
    }
  };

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
      <div className={`crm-conversation-grid flex-1 min-h-0 grid grid-cols-1 ${panelAbierto ? "crm-contact-open lg:grid-cols-[minmax(0,1fr)_300px]" : "lg:grid-cols-[minmax(0,1fr)_72px]"}`}>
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
                {conversacion.contacto_avatar ? <img src={conversacion.contacto_avatar} alt={nombre} className="w-9 h-9 rounded-full object-cover border border-slate-100 shrink-0" /> :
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
            {cargandoMensajes && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
            {!cargandoMensajes && errorMensajes && <p role="alert" className="text-xs text-rose-600 text-center py-6">{errorMensajes}</p>}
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
            {!cargandoMensajes && mensajes.map((mensaje) => <Burbuja key={mensaje.id} mensaje={mensaje} config={config} burbujaEnviado={burbujaEnviado} />)}
          </div>
          <form onSubmit={(e) => {e.preventDefault();enviar();}} className="p-3 border-t border-slate-100 flex flex-col gap-2 shrink-0 bg-white">
            {archivo && (
              <div className="flex items-center gap-2 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs text-slate-700">
                <FileText className="w-4 h-4 shrink-0 text-teal-700" />
                <span className="min-w-0 flex-1 truncate">{archivo.name}</span>
                <span className="text-slate-400 shrink-0">{(archivo.size / (1024 * 1024)).toFixed(2)} MB</span>
                <button type="button" onClick={() => { setArchivo(null); if (inputArchivoRef.current) inputArchivoRef.current.value = ""; }} disabled={enviando} aria-label="Quitar adjunto" className="rounded p-1 text-slate-500 hover:bg-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={inputArchivoRef}
                type="file"
                accept="image/jpeg,image/png,application/pdf,.pdf"
                className="hidden"
                onChange={(event) => seleccionarArchivo(event.target.files?.[0])}
              />
              <Button type="button" variant="outline" onClick={() => inputArchivoRef.current?.click()} disabled={enviando || conversacion.canal !== "whatsapp"} title="Adjuntar imagen JPG/PNG o PDF" aria-label="Adjuntar archivo" className="rounded-xl shrink-0">
                <Paperclip className="w-4 h-4" />
              </Button>
              <div className="relative min-w-0 flex-1">
                <div className="mb-1 flex justify-end">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setMostrarRespuestasRapidas((v) => !v)} disabled={!respuestasRapidas.length || enviando} className="h-7 gap-1 px-2 text-xs text-teal-700" title="Insertar respuesta rápida">
                    <MessageSquareText className="h-4 w-4" /> Respuestas rápidas
                  </Button>
                </div>
                {mostrarRespuestasRapidas && <div className="absolute bottom-full left-0 z-30 mb-2 max-h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b p-2"><input value={busquedaRespuesta} onChange={(e) => setBusquedaRespuesta(e.target.value)} placeholder="Buscar respuesta..." className="w-full rounded-md border px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-teal-100" autoFocus /></div>
                  <div className="max-h-56 overflow-y-auto p-1">
                    {respuestasRapidas.filter((item) => [item.nombre, item.categoria, item.texto].join(" ").toLowerCase().includes(busquedaRespuesta.toLowerCase())).map((item) => <button key={item.id} type="button" onClick={() => { setTexto((prev) => prev.trim() ? prev + "\\n" + item.texto : item.texto); setMostrarRespuestasRapidas(false); setBusquedaRespuesta(""); }} className="block w-full rounded-lg p-2 text-left hover:bg-teal-50"><span className="block text-xs font-semibold text-slate-800">{item.nombre}</span><span className="mt-0.5 block line-clamp-2 text-[11px] text-slate-500">{item.texto}</span></button>)}
                    {!respuestasRapidas.some((item) => [item.nombre, item.categoria, item.texto].join(" ").toLowerCase().includes(busquedaRespuesta.toLowerCase())) && <p className="p-3 text-center text-xs text-slate-400">Sin coincidencias.</p>}
                  </div>
                </div>}
                <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe una respuesta..." rows={2} className="rounded-xl resize-none bg-white" />
              </div>
              <Button type="submit" disabled={enviando || (!texto.trim() && !archivo)} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">
                {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </form>
        </div>

        {panelAbierto ?
        <div className="relative border-t lg:border-t-0 lg:border-l border-sage-200 bg-sage-50">
            <aside className="p-3 space-y-2.5 overflow-y-auto max-h-[660px] lg:max-h-none lg:absolute lg:inset-0 pb-36">
              <PanelDatosConversacion
              conversacion={conversacion}
              servicios={servicios}
              onInteresChange={onInteresChange}
              onOrigenChange={onOrigenChange}
              onHistorialInteres={onHistorialInteres} />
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

        <aside className="relative hidden lg:flex flex-col items-center gap-3 border-l border-sage-200 bg-sage-50/70 py-4">
            <button
            type="button"
            onClick={() => setPanelAbierto(true)}
            title="Ver datos del contacto"
            aria-label="Ver datos del contacto"
            className="relative shrink-0 rounded-full transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300">
            
              {conversacion.contacto_avatar ?
            <img src={conversacion.contacto_avatar} alt={nombre} className="w-10 h-10 rounded-full object-cover border border-sage-200" /> :
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">{inicialDe(nombre)}</div>}
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-sage-200 flex items-center justify-center">
                <Icon className="w-2.5 h-2.5 text-sage-600" />
              </span>
            </button>
            <button
            type="button"
            onClick={() => setPanelAbierto(true)}
            aria-label="Expandir datos del contacto"
            title="Expandir datos"
            className="group absolute left-0 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center w-6 h-10 rounded-full border border-sage-200 bg-white text-sage-600 shadow-sm hover:bg-sage-100 hover:text-sage-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sage-300">
            
              <ChevronLeft className="w-4 h-4" />
              <span role="tooltip" className="pointer-events-none absolute right-full top-1/2 z-50 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Datos del contacto</span>
            </button>
          </aside>
        }
      </div>
    </div>);

}