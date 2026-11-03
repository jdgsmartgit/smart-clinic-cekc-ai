import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2 } from "lucide-react";
import BandejaFiltros from "./BandejaFiltros";
import ConversacionItem from "./ConversacionItem";
import ConversacionDetalle from "./ConversacionDetalle";

const FILTROS_INICIALES = { canal: "Todos", estado: "Todas", responsable: "Todos", lectura: "Todos", ordenFecha: "Recientes" };

const mensajeError = (error) =>
error?.response?.data?.error || error?.message || "No fue posible completar la operación.";

const normalizarTexto = (valor) =>
String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const estadoLectura = (conversacion) => {
  const conteoDisponible = conversacion.unread_count ?? conversacion.unreadCount ?? conversacion.unread_messages_count;
  const noLeidos = conteoDisponible == null ? null : Number(conteoDisponible);
  if (noLeidos > 0 || conversacion.unread === true || conversacion.has_unread === true || conversacion.hasUnread === true || conversacion.is_read === false || conversacion.isRead === false) return "NoLeidos";
  if (conversacion.is_read === true || conversacion.isRead === true || conversacion.read === true || noLeidos !== null && noLeidos === 0 || conversacion.unread === false) return "Leidos";
  return "Desconocido";
};

const camposBusqueda = (conversacion) => [
conversacion.contacto_nombre,
conversacion.nombre,
conversacion.lead_nombre,
conversacion.nombre_lead,
conversacion.contacto_telefono,
conversacion.contacto_phone,
conversacion.telefono,
conversacion.phone,
conversacion.phone_number,
conversacion.contacto_email,
conversacion.email,
conversacion.lead_email,
conversacion.lead_telefono,
conversacion.lead_id,
conversacion.ultimo_mensaje];


export default function ZernioBandeja({ invoke, onVistaChatChange }) {
  const [conversaciones, setConversaciones] = useState([]);
  const [equipo, setEquipo] = useState([]);
  const [canales, setCanales] = useState([]);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [busqueda, setBusqueda] = useState("");
  const [hayMas, setHayMas] = useState(false);
  const [cursor, setCursor] = useState("");
  const [cargando, setCargando] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState("");
  const [seleccionada, setSeleccionada] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [cargandoMensajes, setCargandoMensajes] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [servicios, setServicios] = useState([]);
  const [vistaChat, setVistaChat] = useState(false);

  const terminoBusqueda = normalizarTexto(busqueda);
  const conversacionesVisibles = conversaciones.
  filter((conversacion) => !terminoBusqueda ||
  camposBusqueda(conversacion).some((valor) => normalizarTexto(valor).includes(terminoBusqueda))).
  filter((conversacion) => filtros.lectura === "Todos" ||
  estadoLectura(conversacion) === filtros.lectura).
  sort((a, b) => {
    const fechaA = new Date(a.ultima_actividad || a.last_message_at || a.updated_at || 0).getTime() || 0;
    const fechaB = new Date(b.ultima_actividad || b.last_message_at || b.updated_at || 0).getTime() || 0;
    return filtros.ordenFecha === "Antiguos" ? fechaA - fechaB : fechaB - fechaA;
  });
  const sugerenciasBusqueda = [...new Set(conversaciones.flatMap((conversacion) =>
  [conversacion.contacto_nombre, conversacion.lead_nombre, conversacion.nombre_lead].filter(Boolean)
  ))].sort((a, b) => a.localeCompare(b, "es"));

  const cargar = useCallback(async ({ append = false, cursorActual = "" } = {}) => {
    append ? setCargandoMas(true) : setCargando(true);
    setError("");
    try {
      const result = await invoke("inbox.list", {
        canal: filtros.canal === "Todos" ? "" : filtros.canal,
        estado: filtros.estado,
        responsable: filtros.responsable === "Todos" ? "" : filtros.responsable,
        cursor: append ? cursorActual : ""
      });
      setServicios(result.servicios || []);
      const nuevas = result.conversations || [];
      setConversaciones((prev) =>
      append ? [...prev, ...nuevas.filter((n) => !prev.some((p) => p.id === n.id))] : nuevas
      );
      setEquipo(result.equipo || []);
      setCanales(result.canales || []);
      setHayMas(Boolean(result.has_more));
      setCursor(result.next_cursor || "");
      setSeleccionada((previa) => previa ? nuevas.find((c) => c.id === previa.id) || previa : previa);
    } catch (e) {
      setError(mensajeError(e));
      if (!append) setConversaciones([]);
    } finally {
      setCargando(false);
      setCargandoMas(false);
    }
  }, [invoke, filtros]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cargarMensajes = async (conversacion) => {
    setMensajes([]);
    setCargandoMensajes(true);
    try {
      const result = await invoke("inbox.messages", { conversationId: conversacion.id });
      setMensajes(result.messages || []);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setCargandoMensajes(false);
    }
  };

  const abrir = (conversacion) => {
    setSeleccionada(conversacion);
    setVistaChat(true);
    onVistaChatChange?.(true);
    cargarMensajes(conversacion);
  };

  const volverALaLista = () => {
    setVistaChat(false);
    onVistaChatChange?.(false);
  };

  const enviar = async (texto) => {
    if (!seleccionada) return false;
    setEnviando(true);
    try {
      await invoke("inbox.send", { conversationId: seleccionada.id, message: texto });
      await cargarMensajes(seleccionada);
      toast.success("Mensaje enviado.");
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    } finally {
      setEnviando(false);
    }
  };

  const actualizarInteres = async (servicioId) => {
    if (!seleccionada) return;
    try {
      const result = await invoke("lead.interes.update", {
        conversationId: seleccionada.id,
        servicioId
      });
      const seguimiento = result.seguimiento || {};
      const fusion = (conversacion) => ({
        ...conversacion,
        servicio_interes_actual_id: seguimiento.servicio_interes_actual_id || "",
        servicio_interes_actual_nombre: seguimiento.servicio_interes_actual_nombre || ""
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      toast.success("Interés comercial actualizado. El origen publicitario se conserva.");
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  const cargarHistorialInteres = async () => {
    if (!seleccionada) return [];
    const result = await invoke("lead.interes.history", { conversationId: seleccionada.id });
    return result.historial || [];
  };

  const actualizarOrigen = async (cambios) => {
    if (!seleccionada) return;
    try {
      const result = await invoke("lead.origen.update", { conversationId: seleccionada.id, ...cambios });
      const seguimiento = result.seguimiento || {};
      const fusion = (conversacion) => ({
        ...conversacion,
        origen_lead_tipo: seguimiento.origen_lead_tipo,
        origen_lead_subtipo: seguimiento.origen_lead_subtipo,
        origen_lead_confirmado: seguimiento.origen_lead_confirmado,
        origen_lead_notas: seguimiento.origen_lead_notas
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      toast.success("Origen del lead actualizado.");
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  const actualizarSeguimiento = async (cambios) => {
    if (!seleccionada) return;
    try {
      const result = await invoke("inbox.seguimiento", { conversationId: seleccionada.id, ...cambios });
      const seguimiento = result.seguimiento || {};
      const fusion = (conversacion) => ({
        ...conversacion,
        estado_seguimiento: seguimiento.estado_seguimiento ?? conversacion.estado_seguimiento,
        asignado_user_id: seguimiento.asignado_user_id ?? conversacion.asignado_user_id,
        asignado_nombre: seguimiento.asignado_nombre ?? conversacion.asignado_nombre
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      toast.success("Seguimiento actualizado.");
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  return (
    <section className="crm-inbox-container flex-1 min-h-0 flex flex-col bg-white p-0 space-y-0 border-0 rounded-none overflow-hidden lg:p-3 lg:space-y-3 lg:border lg:rounded-2xl lg:border-slate-200">
      <style>{`
        .crm-inbox-container { container-type: inline-size; }
        @container (max-width: 1200px) {
          .crm-inbox-columns { grid-template-columns: minmax(0, 280px) minmax(0, 1fr); }
        }
        @container (max-width: 980px) {
          .crm-inbox-columns { grid-template-columns: minmax(0, 250px) minmax(0, 1fr); }
        }
        @media (max-width: 1023px) {
          .crm-inbox-columns { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
      <div className={vistaChat ? "hidden lg:block" : "px-3 py-2.5 border-b border-slate-100 lg:p-0 lg:border-0"}>
        <BandejaFiltros
          filtros={filtros}
          onChange={setFiltros}
          canales={canales}
          equipo={equipo}
          busqueda={busqueda}
          onBusquedaChange={setBusqueda}
          sugerencias={sugerenciasBusqueda}
          onRefrescar={() => cargar()}
          loading={cargando} />
      </div>
      

      {error &&
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      }

      <div className="crm-inbox-columns flex-1 min-h-0 grid lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-3">
        <div className={`${vistaChat ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-0 rounded-none overflow-hidden lg:border lg:border-slate-100 lg:rounded-xl`}>
          <div className="flex-1 min-h-0 divide-y divide-slate-100 overflow-y-auto">
            {cargando && conversaciones.length === 0 &&
            <div className="flex justify-center py-10">
                <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
              </div>
            }
            {!cargando && conversaciones.length === 0 && !error &&
            <p className="p-4 text-sm text-slate-400">No hay conversaciones con estos filtros.</p>
            }
            {!cargando && conversaciones.length > 0 && conversacionesVisibles.length === 0 &&
            <p className="p-4 text-sm text-slate-400">No se encontraron contactos o leads que coincidan con la búsqueda.</p>
            }
            {conversacionesVisibles.map((conversacion) =>
            <ConversacionItem
              key={conversacion.id}
              conversacion={conversacion}
              activa={seleccionada?.id === conversacion.id}
              onSeleccionar={abrir} />

            )}
          </div>
          {hayMas &&
          <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/60 text-center">
              <button
              onClick={() => cargar({ append: true, cursorActual: cursor })}
              disabled={cargandoMas || !cursor}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 disabled:text-slate-400 inline-flex items-center gap-1">
              
                {cargandoMas && <Loader2 className="w-3 h-3 animate-spin" />} Cargar más conversaciones
              </button>
            </div>
          }
        </div>

        <div className={`${vistaChat ? "flex" : "hidden"} lg:block min-h-0 flex-col border-0 rounded-none overflow-hidden lg:border lg:border-slate-100 lg:rounded-xl`}>
          {seleccionada ?
          <ConversacionDetalle
            conversacion={seleccionada}
            equipo={equipo}
            mensajes={mensajes}
            cargandoMensajes={cargandoMensajes}
            enviando={enviando}
            onEnviar={enviar}
            onSeguimiento={actualizarSeguimiento}
            servicios={servicios}
            onInteresChange={actualizarInteres}
            onOrigenChange={actualizarOrigen}
            onHistorialInteres={cargarHistorialInteres}
            onVolver={volverALaLista} /> :


          <div className="h-full min-h-[320px] flex items-center justify-center text-sm text-slate-400 px-6 text-center">
              Selecciona una conversación para leerla y responder.
            </div>
          }
        </div>
      </div>
    </section>);

}