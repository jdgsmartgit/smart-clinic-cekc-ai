import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { formatearFechaHora } from "@/utils/fechaRegional";
import BandejaFiltros from "./BandejaFiltros";
import ConversacionItem from "./ConversacionItem";
import ConversacionDetalle from "./ConversacionDetalle";
import AlertasIntegridadPaciente from "./AlertasIntegridadPaciente";

const FILTROS_INICIALES = { canal: "Todos", estado: "Todas", responsable: "Todos", lectura: "Todos", ordenFecha: "Recientes", esperaMinutos: 0 };

const mensajeError = (error) =>
  error?.response?.data?.error || error?.message || "No fue posible completar la operación.";

const normalizarTexto = (valor) =>
  String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const ETIQUETA_INDICE = {
  COMPLETO: "Índice completo",
  PARCIAL: "Índice parcial",
  DESACTUALIZADO: "Índice desactualizado",
};

export default function ZernioBandeja({ invoke, onVistaChatChange }) {
  const { config } = useRegional();
  const { tenant, empresa, sede } = useTenant();
  const [conversaciones, setConversaciones] = useState([]);
  const [equipo, setEquipo] = useState([]);
  const [canales, setCanales] = useState([]);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [busqueda, setBusqueda] = useState("");
  const [indice, setIndice] = useState(null);
  const [hayMas, setHayMas] = useState(false);
  const [cursor, setCursor] = useState("");
  const [cargando, setCargando] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [progresoSync, setProgresoSync] = useState("");
  const syncEnCursoRef = useRef(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState("");
  const [seleccionada, setSeleccionada] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [revisionEnvio, setRevisionEnvio] = useState(0);
  const conversacionMensajesRef = useRef("");
  const solicitudMensajesRef = useRef(0);
  const [hayMasMensajes, setHayMasMensajes] = useState(false);
  const [cursorMensajes, setCursorMensajes] = useState("");
  const [cargandoMensajes, setCargandoMensajes] = useState(false);
  const [errorMensajes, setErrorMensajes] = useState("");
  const [cargandoMasMensajes, setCargandoMasMensajes] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [servicios, setServicios] = useState([]);
  const [productosCatalogo, setProductosCatalogo] = useState([]);
  const [respuestasRapidas, setRespuestasRapidas] = useState([]);
  const [vistaChat, setVistaChat] = useState(false);
  const envioEnCursoRef = useRef(false);
  const claveEnvioPendiente = useRef({ conversationId: "", message: "", key: "" });
  const seleccionadaRef = useRef(null);
  const cargarRef = useRef(null);
  const cargarMensajesRef = useRef(null);
  const deepLinkHandledRef = useRef("");

  const terminoBusqueda = normalizarTexto(busqueda);
  const buscando = terminoBusqueda.length >= 2;
  const sugerenciasBusqueda = [...new Set(conversaciones.flatMap((conversacion) =>
    [conversacion.contacto_nombre, conversacion.lead_nombre, conversacion.nombre_lead].filter(Boolean)
  ))].sort((a, b) => a.localeCompare(b, "es"));

  const cargar = useCallback(async ({ append = false, cursorActual = "" } = {}) => {
    append ? setCargandoMas(true) : setCargando(true);
    setError("");
    const filtrosServidor = {
      canal: filtros.canal === "Todos" ? "" : filtros.canal,
      estado: filtros.estado,
      responsable: filtros.responsable === "Todos" ? "" : filtros.responsable,
      lectura: filtros.lectura,
      ordenFecha: filtros.ordenFecha,
      esperaMinutos: Number(filtros.esperaMinutos || 0),
      cursor: append ? cursorActual : "",
    };
    try {
      // Con término de búsqueda se consulta el índice global paginado del tenant;
      // sin término se pagina la bandeja del perfil. Nunca se filtra solo en memoria.
      const result = terminoBusqueda.length >= 2
        ? await invoke("inbox.buscar", { ...filtrosServidor, q: busqueda.trim() })
        : await invoke("inbox.list", filtrosServidor);
      setServicios(result.servicios || []);
      const nuevas = result.conversations || [];
      setConversaciones((prev) =>
        append ? [...prev, ...nuevas.filter((n) => !prev.some((p) => p.id === n.id))] : nuevas
      );
      setEquipo(result.equipo || []);
      if (result.canales?.length) setCanales(result.canales);
      setIndice(result.indice || null);
      setHayMas(Boolean(result.has_more));
      setCursor(result.next_cursor || "");
      setSeleccionada((previa) => {
        if (!previa) return previa;
        const actualizada = nuevas.find((c) => c.id === previa.id);
        if (!actualizada) return previa;
        const mismasPropiedades = Object.keys(actualizada).length === Object.keys(previa).length &&
          Object.keys(actualizada).every((key) => Object.is(actualizada[key], previa[key]));
        return mismasPropiedades ? previa : actualizada;
      });
    } catch (e) {
      setError(mensajeError(e));
      if (!append) setConversaciones([]);
    } finally {
      setCargando(false);
      setCargandoMas(false);
    }
  }, [invoke, filtros, busqueda, terminoBusqueda]);

  useEffect(() => {
    const espera = terminoBusqueda.length >= 2 ? 400 : 0;
    const timer = setTimeout(() => cargar(), espera);
    return () => clearTimeout(timer);
  }, [cargar]);

  // Completa el recorrido del índice mediante lotes secuenciales y reanudables.
  const refrescar = async () => {
    if (syncEnCursoRef.current) return;
    syncEnCursoRef.current = true;
    setSincronizando(true);
    setProgresoSync("Iniciando sincronización del índice…");
    let paginasTotales = 0;
    let procesadasTotales = 0;
    let creadasTotales = 0;
    let actualizadasTotales = 0;
    let erroresTotales = 0;
    let resultadoFinal = null;
    let cursorAnterior = null;
    let completado = false;
    const MAX_LOTES_POR_EJECUCION = 5;
    try {
      for (let lote = 1; lote <= MAX_LOTES_POR_EJECUCION; lote++) {
        const resultado = await invoke("inbox.sincronizar", { paginas: 5 });
        resultadoFinal = resultado;
        paginasTotales += Number(resultado?.paginas || 0);
        procesadasTotales += Number(resultado?.procesadas || 0);
        creadasTotales += Number(resultado?.creadas || 0);
        actualizadasTotales += Number(resultado?.actualizadas || 0);
        erroresTotales += Number(resultado?.errores || 0);
        setIndice(resultado?.indice || null);
        setProgresoSync(
          `Lote ${lote}/${MAX_LOTES_POR_EJECUCION} · ${paginasTotales} páginas · ${procesadasTotales} conversaciones procesadas`
        );

        if (erroresTotales > 0) break;
        if (!resultado?.has_more) {
          completado = resultado?.completo === true;
          break;
        }

        const cursorSiguiente = String(resultado?.next_cursor || "");
        if (!cursorSiguiente || cursorSiguiente === cursorAnterior) {
          erroresTotales++;
          break;
        }
        cursorAnterior = cursorSiguiente;
      }

      if (completado && erroresTotales === 0) {
        toast.success(
          `Índice completo: ${paginasTotales} páginas, ${creadasTotales} nuevas y ${actualizadasTotales} actualizadas.`
        );
        setProgresoSync("Recorrido completo y sin errores.");
      } else if (erroresTotales > 0) {
        toast.error("La sincronización se detuvo por un error. El cursor pendiente se conserva para reanudar.");
        setProgresoSync("Sincronización parcial · error detectado; cursor conservado.");
      } else if (resultadoFinal?.has_more) {
        toast.warning("Se alcanzó el límite seguro de lotes de esta ejecución. Puedes continuar con Actualizar.");
        setProgresoSync(
          `Recorrido parcial · ${paginasTotales} páginas procesadas · quedan páginas pendientes.`
        );
      } else {
        toast.warning("El índice no pudo certificarse como completo. Revisa el estado antes de continuar.");
        setProgresoSync("Sincronización parcial · requiere revisión.");
      }
    } catch (e) {
      toast.error(mensajeError(e));
      setProgresoSync("Error de sincronización · vuelve a intentar para reanudar desde el cursor seguro.");
    } finally {
      syncEnCursoRef.current = false;
      setSincronizando(false);
    }
    await cargar();
  };

  const cargarMensajes = async (conversacion, { append = false, cursorActual = "", silent = false } = {}) => {
    if (!append && conversacionMensajesRef.current !== conversacion.id) {
      // Invalida cualquier respuesta tardía de la conversación anterior.
      solicitudMensajesRef.current += 1;
      conversacionMensajesRef.current = conversacion.id;
      setMensajes([]);
      setHayMasMensajes(false);
      setCursorMensajes("");
    }
    const solicitudId = ++solicitudMensajesRef.current;
    if (!silent) {
      append ? setCargandoMasMensajes(true) : setCargandoMensajes(true);
      setErrorMensajes("");
    }
    try {
      const result = await invoke("inbox.messages", {
        conversationId: conversacion.id,
        cursor: append ? cursorActual : "",
      });
      // Zernio entrega la página más reciente primero (desc); la UI mantiene orden cronológico.
      if (
        solicitudId !== solicitudMensajesRef.current ||
        conversacionMensajesRef.current !== conversacion.id
      ) return;
      const nuevos = [...(result.messages || [])].reverse();
      console.debug("[CRM Inbox Realtime] Resultado inbox.messages", {
        conversationId: conversacion.id,
        requestId: solicitudId,
        append,
        receivedCount: nuevos.length,
        firstMessageId: nuevos[0]?.id || "",
        lastMessageId: nuevos[nuevos.length - 1]?.id || "",
        hasMore: Boolean(result.has_more),
        staleResponse: false,
      });
      setMensajes((prev) =>
        append
          ? [...nuevos.filter((n) => !prev.some((p) => p.id === n.id)), ...prev]
          : nuevos
      );
      setHayMasMensajes(Boolean(result.has_more));
      setCursorMensajes(result.next_cursor || "");
    } catch (e) {
      if (solicitudId !== solicitudMensajesRef.current) return;
      const detalle = mensajeError(e);
      console.error("[CRM Inbox Realtime] Falló inbox.messages", {
        conversationId: conversacion.id,
        requestId: solicitudId,
        error: detalle,
      });
      if (!silent) {
        setErrorMensajes(detalle);
        toast.error(detalle);
      }
    } finally {
      if (solicitudId === solicitudMensajesRef.current && !silent) {
        setCargandoMensajes(false);
        setCargandoMasMensajes(false);
      }
    }
  };

  // Mantiene referencias actuales sin recrear la suscripción por cambios de render.
  seleccionadaRef.current = seleccionada;
  cargarRef.current = cargar;
  cargarMensajesRef.current = cargarMensajes;

  // Suscripción realtime: las señales solo contienen IDs y metadatos técnicos.
  // RLS limita la lectura al tenant y empresa de los claims protegidos del usuario.
  useEffect(() => {
    if (!tenant?.id || !empresa?.id) return undefined;

    let activo = true;
    const reconciliar = () => {
      if (document.visibilityState !== "visible") return;
      // Al recuperar el foco solo se sincroniza la lista; no se reemplazan
      // los mensajes ni se altera la posición de lectura del chat abierto.
      void cargarRef.current?.();
    };

    console.debug("[CRM Inbox Realtime] Suscripción iniciada", {
      tenantId: tenant.id,
      empresaId: empresa.id,
    });

    const unsubscribe = base44.entities.ZernioInboxSignal.subscribe((event) => {
      if (!activo) return;
      console.debug("[CRM Inbox Realtime] Evento bruto recibido", {
        type: event?.type || "",
        id: event?.id || "",
        hasData: Boolean(event?.data),
        tenantId: event?.data?.tenant_id || "",
        empresaId: event?.data?.empresa_id || "",
        tipoEvento: event?.data?.tipo_evento || "",
        conversationRecordId: event?.data?.conversation_record_id || "",
        conversacionActiva: seleccionadaRef.current?.id || "",
      });
      // Base44 puede notificar creación o actualización de la señal.
      // El estado comercial de la señal (PENDING/PROCESSED) no condiciona
      // la reconciliación visual: la señal ya se emite después de aplicar el lifecycle.
      if (!["create", "update"].includes(String(event?.type || ""))) return;

      const signal = event?.data || {};
      const signalTenantId = String(signal.tenant_id || "");
      const signalEmpresaId = String(signal.empresa_id || "");
      // inbox.list expone seleccionada.id como conversacion_id de Zernio,
      // mientras conversation_record_id es el ID del registro local Base44.
      // La señal incluye ambos; la comparación del hilo debe usar el ID de Zernio.
      const signalConversationId = String(signal.conversacion_id || "");
      const signalConversationRecordId = String(signal.conversation_record_id || "");

      if (signalTenantId !== String(tenant.id) || signalEmpresaId !== String(empresa.id)) {
        console.debug("[CRM Inbox Realtime] Señal descartada por scope", {
          eventId: event?.id || "",
          tenantMatch: signalTenantId === String(tenant.id),
          empresaMatch: signalEmpresaId === String(empresa.id),
        });
        return;
      }

      console.debug("[CRM Inbox Realtime] Señal recibida", {
        eventId: event?.id || "",
        tipoEvento: signal.tipo_evento || "",
        conversationId: signalConversationId,
        conversationRecordId: signalConversationRecordId,
        conversacionActiva: seleccionadaRef.current?.id || "",
      });

      const esActualizacionDelHilo = [
        "MENSAJE_RECIBIDO",
        "ESTADO_MENSAJE_ACTUALIZADO",
      ].includes(String(signal.tipo_evento || ""));
      const conversacionActiva = seleccionadaRef.current;
      const perteneceAlHiloActivo =
        conversacionActiva?.id &&
        signalConversationId === String(conversacionActiva.id);

      if (esActualizacionDelHilo && perteneceAlHiloActivo) {
        // Mensajes entrantes y cambios de lifecycle deben reconciliar el hilo abierto.
        // No se reemplaza la conversación, no se toca el composer y el componente
        // conserva la posición de lectura; si estaba al final, el chat acompaña el mensaje.
        console.debug("[CRM Inbox Realtime] Reconciliando mensajes de la conversación activa", {
          eventType: event.type,
          eventId: event.id || "",
          signalType: signal.tipo_evento,
          conversationId: signalConversationId,
          conversationRecordId: signalConversationRecordId,
          selectedConversationId: conversacionActiva.id,
          visibilityState: document.visibilityState,
        });
        void cargarMensajesRef.current?.(conversacionActiva);
      } else if (signal.tipo_evento !== "ESTADO_MENSAJE_ACTUALIZADO") {
        // Las conversaciones no abiertas actualizan únicamente el índice/lista.
        void cargarRef.current?.();
      }
    });

    // No se ejecuta polling periódico: la bandeja se actualiza por señales Realtime,
    // al recuperar el foco o mediante la acción manual Actualizar.

    window.addEventListener("focus", reconciliar);
    document.addEventListener("visibilitychange", reconciliar);

    return () => {
      activo = false;
      window.removeEventListener("focus", reconciliar);
      document.removeEventListener("visibilitychange", reconciliar);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [tenant?.id, empresa?.id]);

  // Reconciliación incremental de respaldo: consulta solo el hilo activo y no
  // activa loaders ni reemplaza el panel. Realtime sigue siendo el canal primario.
  useEffect(() => {
    if (!seleccionada?.id) return undefined;
    const conversationId = seleccionada.id;
    const intervalId = window.setInterval(() => {
      const activa = seleccionadaRef.current;
      if (
        document.visibilityState === "visible" &&
        activa?.id === conversationId
      ) {
        void cargarMensajesRef.current?.(activa, { silent: true });
      }
    }, 6000);
    return () => window.clearInterval(intervalId);
  }, [seleccionada?.id]);

  useEffect(() => {
    let activo = true;
    if (!tenant?.id || !empresa?.id || !sede?.id) { setProductosCatalogo([]); return undefined; }
    base44.entities.Inventario.filter({ tenant_id: tenant.id, empresa_id: empresa.id, sede_id: sede.id, venta_publica: true }, "nombre", 500)
      .then((items) => { if (activo) setProductosCatalogo((items || []).filter((item) => item.venta_publica === true)); })
      .catch((error) => { if (activo) { setProductosCatalogo([]); console.warn("No se pudo cargar el catálogo comercial de inventario:", mensajeError(error)); } });
    return () => { activo = false; };
  }, [tenant?.id, empresa?.id, sede?.id]);

  useEffect(() => {
    let activo = true;
    if (!tenant?.id) { setRespuestasRapidas([]); return undefined; }
    base44.functions.invoke("gestionarRespuestasRapidasInbox", { action: "listar", tenantId: tenant.id })
      .then((response) => { if (activo) setRespuestasRapidas((response?.data ?? response)?.respuestas || []); })
      .catch((error) => { console.warn("No se pudieron cargar respuestas rápidas:", mensajeError(error)); });
    return () => { activo = false; };
  }, [tenant?.id, empresa?.id, sede?.id]);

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

  const enviar = async (contenido) => {
    if (!seleccionada || envioEnCursoRef.current) return false;
    const texto = typeof contenido === "string" ? contenido : String(contenido?.texto || "");
    const archivo = typeof contenido === "object" ? contenido?.archivo || null : null;
    if (!texto.trim() && !archivo) return false;
    envioEnCursoRef.current = true;
    setEnviando(true);
    try {
      const firma = texto.trim() + "|" + (archivo ? archivo.name + ":" + archivo.size + ":" + archivo.lastModified : "");
      let pendiente = claveEnvioPendiente.current;
      if (pendiente.conversationId !== seleccionada.id || pendiente.message !== firma || !pendiente.key) {
        const randomId = window.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
        pendiente = { conversationId: seleccionada.id, message: firma, key: "human-" + randomId, attachmentUrl: "" };
        claveEnvioPendiente.current = pendiente;
      }
      let attachmentUrl = pendiente.attachmentUrl || "";
      let attachmentType = "";
      if (archivo) {
        if (!attachmentUrl) {
          const uploaded = await base44.integrations.Core.UploadPrivateFile({ file: archivo });
          const fileUri = String(uploaded?.file_uri || "");
          if (!fileUri) throw new Error("Base44 no devolvió la referencia privada del archivo.");
          const signed = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: 3600 });
          attachmentUrl = String(signed?.signed_url || "");
          if (!attachmentUrl) throw new Error("No fue posible generar el enlace temporal del archivo.");
          pendiente.attachmentUrl = attachmentUrl;
        }
        attachmentType = archivo.type.startsWith("image/") ? "image" : "file";
      }
      await invoke("inbox.send", {
        conversationId: seleccionada.id,
        message: texto,
        ...(archivo ? { attachmentUrl, attachmentType, attachmentName: archivo.name, sizeBytes: archivo.size } : {}),
        idempotencyKey: pendiente.key,
      });
      claveEnvioPendiente.current = { conversationId: "", message: "", key: "", attachmentUrl: "" };
      await cargarMensajes(seleccionada);
      setRevisionEnvio((revision) => revision + 1);
      toast.success(archivo ? "Adjunto enviado." : "Mensaje enviado.");
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    } finally {
      envioEnCursoRef.current = false;
      setEnviando(false);
    }
  };

  const actualizarInteres = async (servicioId) => {
    if (!seleccionada) return;
    try {
      const result = await invoke("lead.interes.update", {
        conversationId: seleccionada.id,
        servicioId,
      });
      const seguimiento = result.seguimiento || {};
      const fusion = (conversacion) => ({
        ...conversacion,
        servicio_interes_actual_id: seguimiento.servicio_interes_actual_id || "",
        servicio_interes_actual_nombre: seguimiento.servicio_interes_actual_nombre || "",
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      toast.success("Interés comercial actualizado. El origen publicitario se conserva.");
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    }
  };

  const cargarHistorialInteres = async () => {
    if (!seleccionada) return [];
    const result = await invoke("lead.interes.history", { conversationId: seleccionada.id });
    return result.historial || [];
  };

  const actualizarNotasEtiquetas = async (action, payload = {}) => {
    if (!seleccionada) return false;
    try {
      const result = await invoke(action, { conversationId: seleccionada.id, ...payload });
      const seguimiento = result.seguimiento || {};
      const fusion = (conversacion) => ({
        ...conversacion,
        notas_internas: seguimiento.notas_internas ?? conversacion.notas_internas ?? [],
        etiquetas: seguimiento.etiquetas ?? conversacion.etiquetas ?? [],
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      if (result.duplicate) toast.info("La etiqueta ya está asignada.");
      else toast.success(action.startsWith("inbox.notes") ? "Nota interna actualizada." : "Etiquetas actualizadas.");
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    }
  };

  const agregarNota = (texto) => actualizarNotasEtiquetas("inbox.notes.add", { texto });
  const eliminarNota = (noteId) => actualizarNotasEtiquetas("inbox.notes.delete", { noteId });
  const agregarEtiqueta = (etiqueta) => actualizarNotasEtiquetas("inbox.tags.add", { etiqueta });
  const quitarEtiqueta = (etiqueta) => actualizarNotasEtiquetas("inbox.tags.remove", { etiqueta });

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
        origen_lead_notas: seguimiento.origen_lead_notas,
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
        asignado_nombre: seguimiento.asignado_nombre ?? conversacion.asignado_nombre,
      });
      setConversaciones((prev) => prev.map((c) => c.id === seleccionada.id ? fusion(c) : c));
      setSeleccionada((previa) => previa ? fusion(previa) : previa);
      toast.success("Seguimiento actualizado.");
    } catch (e) {
      toast.error(mensajeError(e));
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const conversationId = String(params.get("conversationId") || "").trim();
    if (!conversationId || deepLinkHandledRef.current === conversationId) return undefined;
    deepLinkHandledRef.current = conversationId;
    let activo = true;
    invoke("inbox.get", { conversationId })
      .then((result) => {
        if (!activo || !result?.conversation) return;
        const conversacion = result.conversation;
        setSeleccionada(conversacion);
        setVistaChat(true);
        onVistaChatChange?.(true);
        setConversaciones((prev) => prev.some((item) => item.id === conversacion.id)
          ? prev.map((item) => item.id === conversacion.id ? { ...item, ...conversacion } : item)
          : [conversacion, ...prev]);
        void cargarMensajes(conversacion);
      })
      .catch((error) => {
        if (activo) toast.error(mensajeError(error));
      });
    return () => { activo = false; };
  }, [invoke, onVistaChatChange]);

  const estadoIndice = indice?.estado ? ETIQUETA_INDICE[indice.estado] || "" : ""
  const detalleIndice = indice?.ultima_sincronizacion
    ? `última sincronización ${formatearFechaHora(indice.ultima_sincronizacion, config)}`
    : "sin sincronizar";

  return (
    <section className="crm-inbox-container min-h-[580px] lg:h-[calc(100vh-10rem)] flex flex-col bg-white p-0 space-y-0 border-0 rounded-none overflow-hidden lg:p-3 lg:space-y-3 lg:border lg:rounded-2xl lg:border-slate-200">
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
          onRefrescar={refrescar}
          loading={cargando || sincronizando}
        />
        {(estadoIndice || buscando) &&
          <p className="mt-1.5 px-1 text-[11px] text-slate-400">
            {buscando ? "Resultados del índice del tenant · " : ""}
            {estadoIndice}{estadoIndice ? ` · ${detalleIndice}` : ""}
            {indice?.pendiente ? " · quedan páginas por sincronizar" : ""}
            {progresoSync ? ` · ${progresoSync}` : ""}
          </p>
        }
      </div>

      <AlertasIntegridadPaciente />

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
              <p className="p-4 text-sm text-slate-400">
                {buscando
                  ? "Sin coincidencias en el índice del tenant. Sincroniza para actualizarlo."
                  : "No hay conversaciones con estos filtros."}
              </p>
            }
            {conversaciones.map((conversacion) =>
              <ConversacionItem
                key={conversacion.id}
                conversacion={conversacion}
                activa={seleccionada?.id === conversacion.id}
                onSeleccionar={abrir}
              />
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
              key={seleccionada.id}
              conversacion={seleccionada}
              tenantId={tenant?.id || ""}
              empresaId={empresa?.id || ""}
              sedeId={sede?.id || ""}
              equipo={equipo}
              mensajes={mensajes}
              cargandoMensajes={cargandoMensajes}
              errorMensajes={errorMensajes}
              enviando={enviando}
              onEnviar={enviar}
              onSeguimiento={actualizarSeguimiento}
              servicios={servicios}
              onInteresChange={actualizarInteres}
              onOrigenChange={actualizarOrigen}
              onHistorialInteres={cargarHistorialInteres}
              onAgregarNota={agregarNota}
              onEliminarNota={eliminarNota}
              onAgregarEtiqueta={agregarEtiqueta}
              onQuitarEtiqueta={quitarEtiqueta}
              hayMasMensajes={hayMasMensajes}
              cargandoMasMensajes={cargandoMasMensajes}
              onCargarMasMensajes={() => cargarMensajes(seleccionada, { append: true, cursorActual: cursorMensajes })}
              respuestasRapidas={respuestasRapidas.filter((item) => item.activo !== false && (!(item.canales_aplicables || []).length || item.canales_aplicables.includes(String(seleccionada.canal || "").toLowerCase())))}
              productosCatalogo={productosCatalogo}
              revisionEnvio={revisionEnvio}
              onVolver={volverALaLista} /> :
            <div className="h-full min-h-[320px] flex items-center justify-center text-sm text-slate-400 px-6 text-center">
              Selecciona una conversación para leerla y responder.
            </div>
          }
        </div>
      </div>
    </section>
  );
}