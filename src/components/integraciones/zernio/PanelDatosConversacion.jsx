import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PhotoLightbox from "@/components/ui/PhotoLightbox";
import { ExternalLink, FileText, History, Mail, Megaphone, Phone, Sparkles, Target, UserRound } from "lucide-react";
import SeccionColapsable from "./SeccionColapsable";
import SelectorBuscable from "./SelectorBuscable";
import { canalInfo, inicialDe } from "@/components/integraciones/zernio/canales.jsx";
import NotasEtiquetas from "./NotasEtiquetas";
import SeguimientosComerciales from "./SeguimientosComerciales";
import { acumularDatosLead } from "../../../../base44/shared/agenteConversacion.ts";

const campoClass =
  "w-full h-9 rounded-lg border border-sage-300 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-sage-200 disabled:bg-sage-50 disabled:text-slate-400";

function DatoFila({ icon: Icon, label, value, href }) {
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sage-500" />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
        {href ? (
          <a href={href} className="text-[13px] font-medium text-slate-800 break-all hover:text-sage-700">{value}</a>
        ) : (
          <p className="text-[13px] font-medium text-slate-800 break-all">{value}</p>
        )}
      </div>
    </div>
  );
}

export default function PanelDatosConversacion({ conversacion, mensajes = [], equipo = [], servicios = [], onInteresChange, onOrigenChange, onHistorialInteres, onAgregarNota, onEliminarNota, onAgregarEtiqueta, onQuitarEtiqueta, onSeguimientosCountChange }) {
  const [tipoOrigen, setTipoOrigen] = useState(conversacion.origen_lead_tipo || (conversacion.atribucion_meta ? "PAGADO" : "NO_IDENTIFICADO"));
  const [subtipoOrigen, setSubtipoOrigen] = useState(conversacion.origen_lead_subtipo || (conversacion.atribucion_meta ? "ANUNCIO" : "NO_IDENTIFICADO"));
  const [notasOrigen, setNotasOrigen] = useState(conversacion.origen_lead_notas || "");
  const [guardandoOrigen, setGuardandoOrigen] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [historialInteres, setHistorialInteres] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  const patientId = conversacion.patient_id || conversacion.paciente_id || conversacion.patient?.id || "";
  const { data: pacienteVinculado } = useQuery({
    queryKey: ["crm-conversation-patient", conversacion.tenant_id, patientId],
    queryFn: () => base44.entities.Patient.get(patientId),
    enabled: Boolean(patientId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: patientId ? 10000 : false,
  });
  // La ficha del paciente es la fuente de verdad cuando existe un vínculo.
  // Evita conservar un estado antiguo copiado en el registro de la conversación.
  const estadoCliente = patientId
    ? (pacienteVinculado?.estado_relacion || "Sin clasificar")
    : (conversacion.estado_relacion || "Sin ficha vinculada");
  const estadoClienteClass = estadoCliente === "PACIENTE"
    ? "bg-teal-100 text-teal-800"
    : estadoCliente === "LEAD"
      ? "bg-blue-100 text-blue-800"
      : "bg-slate-100 text-slate-600";
  const { nombre: canal, Icon: IconoCanal } = canalInfo(conversacion.canal);
  const atribucion = conversacion.atribucion_meta || {};
  const tieneAtribucionMeta = Boolean(conversacion.meta_ad_id || atribucion.meta_ad_id);
  const nombre = conversacion.contacto_nombre || conversacion.nombre || conversacion.contact?.name || "Contacto sin nombre";
  // Zernio tiene prioridad; Patient completa únicamente los datos ausentes.
  // No se reemplazan datos del proveedor con valores de la ficha clínica.
  const telefonoZernio = conversacion.contacto_telefono || conversacion.contacto_phone || conversacion.telefono || conversacion.phone || conversacion.contact?.phone || conversacion.contact?.phone_number;
  const correoZernio = conversacion.contacto_email || conversacion.email || conversacion.contact?.email;
  const datosDesdeMensajes = acumularDatosLead(mensajes, mensajes.length || 10);
  const telefono = telefonoZernio || conversacion.lead_phone || datosDesdeMensajes.phone || pacienteVinculado?.phone || pacienteVinculado?.whatsapp || "";
  const correo = correoZernio || conversacion.lead_email || datosDesdeMensajes.email || pacienteVinculado?.email || "";
  const tipoIdentificacion = conversacion.lead_document_type || datosDesdeMensajes.document_type || pacienteVinculado?.document_type || "";
  const numeroIdentificacion = conversacion.lead_document_number || datosDesdeMensajes.document_number || pacienteVinculado?.document_number || "";
  const identificacion = [tipoIdentificacion, numeroIdentificacion].filter(Boolean).join(" ");

  useEffect(() => {
    setTipoOrigen(conversacion.origen_lead_tipo || (conversacion.atribucion_meta ? "PAGADO" : "NO_IDENTIFICADO"));
    setSubtipoOrigen(conversacion.origen_lead_subtipo || (conversacion.atribucion_meta ? "ANUNCIO" : "NO_IDENTIFICADO"));
    setNotasOrigen(conversacion.origen_lead_notas || "");
  }, [conversacion.id, conversacion.origen_lead_tipo, conversacion.origen_lead_subtipo, conversacion.origen_lead_notas]);

  const alternarHistorial = async () => {
    if (historialAbierto) { setHistorialAbierto(false); return; }
    setCargandoHistorial(true);
    try {
      const rows = await onHistorialInteres?.();
      setHistorialInteres(rows || []);
      setHistorialAbierto(true);
    } catch { setHistorialInteres([]); } finally { setCargandoHistorial(false); }
  };

  const guardarOrigen = async () => {
    if (!onOrigenChange || guardandoOrigen) return;
    setGuardandoOrigen(true);
    try { await onOrigenChange({ tipo: tipoOrigen, subtipo: subtipoOrigen, notas: notasOrigen }); } finally { setGuardandoOrigen(false); }
  };

  return (
    <>
      <SeccionColapsable sectionId="crm-section-contacto" icon={UserRound} titulo="Datos del contacto">
        <div className="flex items-center gap-2.5 min-w-0">
          {conversacion.contacto_avatar ?
            <PhotoLightbox src={conversacion.contacto_avatar} alt={nombre} className="w-10 h-10 border border-sage-200" imageClassName="w-full h-full rounded-full object-cover" /> :
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">{inicialDe(nombre)}</div>}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-slate-800 leading-snug truncate">{nombre}</p>
            <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1 truncate">
              <IconoCanal className="w-3 h-3 shrink-0" /> {canal}
            </p>
            <span
              title={estadoCliente === "PACIENTE" ? "Paciente: realizó una compra efectiva de un servicio o tratamiento." : estadoCliente === "LEAD" ? "Lead: contacto registrado que aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Estado comercial sin clasificar. Se actualizará cuando se determine su relación comercial."}
              aria-label={`Estado comercial: ${estadoCliente}. ${estadoCliente === "PACIENTE" ? "Realizó una compra efectiva de un servicio o tratamiento." : estadoCliente === "LEAD" ? "Aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Sin clasificación comercial."}`}
              className={`mt-1 inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-semibold cursor-help ${estadoClienteClass}`}
            >
              {estadoCliente}
            </span>
          </div>
        </div>
        <div className="space-y-2.5">
          <DatoFila icon={Phone} label="Celular" value={telefono || "No disponible"} href={telefono ? `tel:${telefono}` : null} />
          <DatoFila icon={Mail} label="Correo" value={correo || "No disponible"} href={correo ? `mailto:${correo}` : null} />
          <DatoFila icon={FileText} label="Identificación" value={identificacion || "No disponible"} />
        </div>
        {(conversacion.lead_phone || conversacion.lead_email || conversacion.lead_document_number || Object.values(datosDesdeMensajes).some(Boolean) || (patientId && pacienteVinculado)) && <p className="text-[10px] text-slate-400">Datos complementados desde Zernio, mensajes de la conversación y/o la ficha de Smart Clinik.</p>}
      </SeccionColapsable>

      {conversacion.atribucion_meta &&
        <SeccionColapsable icon={Megaphone} titulo="Anuncio de Meta">
          <p className="text-[13px] font-semibold text-slate-800 leading-snug break-words">{atribucion.meta_ad_title || "Anuncio sin nombre"}</p>
          <div className="space-y-1.5">
            {atribucion.meta_ad_source && <DatoFila icon={Target} label="Origen" value={atribucion.meta_ad_source} />}
            {atribucion.meta_ad_type && <DatoFila icon={Target} label="Tipo" value={atribucion.meta_ad_type} />}
            {atribucion.meta_ad_id && <DatoFila icon={Target} label="ID" value={atribucion.meta_ad_id} />}
          </div>
          {atribucion.meta_ad_video_url &&
            <a href={atribucion.meta_ad_video_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-sage-700 hover:text-sage-900">
              Ver contenido del anuncio <ExternalLink className="w-3 h-3" />
            </a>}
        </SeccionColapsable>}

      <SeccionColapsable
        sectionId="crm-section-origen"
        icon={Target}
        titulo="Origen del lead"
        badge={conversacion.origen_lead_confirmado ?
          <span className="text-[10px] font-medium text-sage-700 bg-sage-100 px-1.5 py-0.5 rounded-full">Clasificado</span> : null}
      >
        <label className="block space-y-1">
          <span className="text-[10px] uppercase tracking-wide text-slate-400">Origen</span>
          <select value={tipoOrigen} onChange={(e) => setTipoOrigen(e.target.value)} disabled={tieneAtribucionMeta} className={campoClass}>
            <option value="PAGADO">Publicidad paga</option><option value="ORGANICO">Orgánico</option><option value="REFERIDO">Referido</option><option value="DIRECTO">Directo</option><option value="OTRO">Otro</option><option value="NO_IDENTIFICADO">No identificado</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[10px] uppercase tracking-wide text-slate-400">Contenido / subtipo</span>
          <select value={subtipoOrigen} onChange={(e) => setSubtipoOrigen(e.target.value)} disabled={tieneAtribucionMeta} className={campoClass}>
            <option value="ANUNCIO">Anuncio</option><option value="HISTORIA">Historia</option><option value="PUBLICACION">Publicación</option><option value="PERFIL">Perfil</option><option value="MENSAJE_DIRECTO">Mensaje directo</option><option value="WHATSAPP">WhatsApp</option><option value="LLAMADA">Llamada</option><option value="REFERIDO">Referido</option><option value="VISITA">Visita</option><option value="OTRO">Otro</option><option value="NO_IDENTIFICADO">No identificado</option>
          </select>
        </label>
        {!tieneAtribucionMeta ? <>
          <input value={notasOrigen} onChange={(e) => setNotasOrigen(e.target.value)} placeholder="Detalle opcional del origen..." className={campoClass} />
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={guardarOrigen} disabled={guardandoOrigen} className="rounded-lg border-sage-300 text-sage-700 hover:bg-sage-50">
              {guardandoOrigen ? "Guardando..." : "Guardar origen"}
            </Button>
          </div>
        </> : <p className="text-xs text-slate-500">Origen publicitario confirmado por Zernio.</p>}
      </SeccionColapsable>

      <SeccionColapsable sectionId="crm-section-interes" icon={Sparkles} titulo="Interés comercial">
        {conversacion.servicio_interes_inicial_nombre &&
          <p className="text-[11px] text-slate-500">Interés inicial: {conversacion.servicio_interes_inicial_nombre}</p>}
        <SelectorBuscable
          value={conversacion.servicio_interes_actual_id || ""}
          onChange={(id) => onInteresChange?.(id)}
          options={servicios.map((servicio) => ({ value: servicio.id, label: servicio.nombre }))}
          placeholder="Digita para buscar un servicio..."
          vacioLabel="Sin servicio de interés asignado"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400 leading-snug">No modifica el anuncio ni el origen original.</p>
          <Button type="button" size="sm" variant="ghost" onClick={alternarHistorial} disabled={cargandoHistorial} className="h-7 px-2 text-xs gap-1 text-sage-700 hover:bg-sage-50 shrink-0">
            <History className="w-3 h-3" /> {cargandoHistorial ? "Cargando" : historialAbierto ? "Ocultar" : "Historial"}
          </Button>
        </div>
        {historialAbierto && <div className="border-t border-sage-100 pt-3 space-y-2">
          {historialInteres.length === 0 && <p className="text-xs text-slate-400">Sin cambios de interés registrados.</p>}
          {historialInteres.map((item) => <div key={item.id} className="text-xs text-slate-600">
            <p><span className="font-semibold text-slate-800">{item.servicio_anterior_nombre || "Sin interés"}</span> → <span className="font-semibold text-slate-800">{item.servicio_nuevo_nombre || "Sin interés"}</span></p>
            <p className="text-slate-400">{item.fecha_cambio} · {item.cambiado_por || "Usuario"}</p>
          </div>)}
        </div>}
      </SeccionColapsable>

      <SeguimientosComerciales conversation={conversacion} equipo={equipo} onCountChange={onSeguimientosCountChange} />

      <NotasEtiquetas
        sectionIdNotas="crm-section-notas"
        sectionIdEtiquetas="crm-section-etiquetas"
        notas={conversacion.notas_internas || []}
        etiquetas={conversacion.etiquetas || []}
        onAgregarNota={onAgregarNota}
        onEliminarNota={onEliminarNota}
        onAgregarEtiqueta={onAgregarEtiqueta}
        onQuitarEtiqueta={onQuitarEtiqueta}
      />
    </>
  );
}