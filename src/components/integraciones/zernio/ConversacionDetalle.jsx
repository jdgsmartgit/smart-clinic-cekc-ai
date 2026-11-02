import { useState } from "react";
import { useRegional } from "@/lib/RegionalContext";
import { formatearHora } from "@/utils/fechaRegional";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Clock, ExternalLink, Loader2, Megaphone, Paperclip, Send, UserRound } from "lucide-react";
import { canalInfo, inicialDe } from "./canales";

const selectClass =
  "text-xs rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-100";

function Burbuja({ mensaje, config }) {
  return (
    <div className={`flex ${mensaje.propio ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm space-y-1 ${
          mensaje.propio ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-800"
        }`}
      >
        {mensaje.texto && <p className="whitespace-pre-wrap break-words">{mensaje.texto}</p>}
        {!mensaje.texto && mensaje.adjuntos.length === 0 && (
          <p className="italic opacity-70">Mensaje sin texto</p>
        )}
        {mensaje.adjuntos.map((adjunto, indice) => (
          <a
            key={`${mensaje.id}-${indice}`}
            href={adjunto.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-xs underline underline-offset-2 opacity-90"
          >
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

export default function ConversacionDetalle({
  conversacion,
  equipo = [],
  mensajes = [],
  cargandoMensajes,
  enviando,
  onEnviar,
  onSeguimiento,
}) {
  const { config } = useRegional();
  const [texto, setTexto] = useState("");
  const { nombre: canal, Icon } = canalInfo(conversacion.canal);
  const resuelta = conversacion.estado_seguimiento === "Resuelta";

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    const ok = await onEnviar(limpio);
    if (ok) setTexto("");
  };

  return (
    <div className="flex flex-col min-h-[420px] h-full">
      <div className="p-3 border-b border-slate-100 space-y-2">
        <div className="flex items-center gap-2.5">
          {conversacion.contacto_avatar ? (
            <img
              src={conversacion.contacto_avatar}
              alt={conversacion.contacto_nombre}
              className="w-9 h-9 rounded-full object-cover border border-slate-100"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-xs font-semibold text-slate-700">
              {inicialDe(conversacion.contacto_nombre)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-800 truncate">{conversacion.contacto_nombre}</p>
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <Icon className="w-3 h-3" /> {canal}
              {conversacion.cuenta_nombre ? ` · ${conversacion.cuenta_nombre}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
            <button
              onClick={() => onSeguimiento({ estado: "Pendiente" })}
              disabled={!resuelta}
              className={`text-xs px-2.5 py-1.5 inline-flex items-center gap-1 ${
                resuelta ? "bg-white text-slate-500" : "bg-amber-50 text-amber-700"
              }`}
            >
              <Clock className="w-3 h-3" /> Pendiente
            </button>
            <button
              onClick={() => onSeguimiento({ estado: "Resuelta" })}
              disabled={resuelta}
              className={`text-xs px-2.5 py-1.5 inline-flex items-center gap-1 border-l border-slate-200 ${
                resuelta ? "bg-emerald-50 text-emerald-700" : "bg-white text-slate-500"
              }`}
            >
              <CheckCircle2 className="w-3 h-3" /> Resuelta
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <UserRound className="w-3.5 h-3.5" />
            <select
              value={conversacion.asignado_user_id || ""}
              onChange={(e) => onSeguimiento({ asignadoUserId: e.target.value })}
              className={selectClass}
            >
              <option value="">Sin asignar</option>
              {equipo.map((miembro) => (
                <option key={miembro.user_id} value={miembro.user_id}>{miembro.nombre}</option>
              ))}
            </select>
          </label>
        </div>
        {conversacion.atribucion_meta && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
              <Megaphone className="w-3.5 h-3.5" />
              Anuncio de Meta detectado
            </div>
            <p className="text-sm font-medium text-slate-800 break-words">
              {conversacion.atribucion_meta.meta_ad_title || "Anuncio sin nombre"}
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
              {conversacion.atribucion_meta.meta_ad_source && <span>Origen: {conversacion.atribucion_meta.meta_ad_source}</span>}
              {conversacion.atribucion_meta.meta_ad_type && <span>Tipo: {conversacion.atribucion_meta.meta_ad_type}</span>}
              {conversacion.atribucion_meta.meta_ad_id && <span className="break-all">ID: {conversacion.atribucion_meta.meta_ad_id}</span>}
            </div>
            {conversacion.atribucion_meta.meta_ad_video_url && (
              <a
                href={conversacion.atribucion_meta.meta_ad_video_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900"
              >
                Ver contenido del anuncio <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-[360px] bg-slate-50/40">
        {cargandoMensajes && (
          <div className="flex justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
          </div>
        )}
        {!cargandoMensajes && mensajes.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-6">No hay mensajes en esta conversación.</p>
        )}
        {!cargandoMensajes && mensajes.map((mensaje) => (
          <Burbuja key={mensaje.id} mensaje={mensaje} config={config} />
        ))}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); enviar(); }}
        className="p-3 border-t border-slate-100 flex items-end gap-2"
      >
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribe una respuesta..."
          rows={2}
          className="rounded-xl resize-none bg-white"
        />
        <Button
          type="submit"
          disabled={enviando || !texto.trim()}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white"
        >
          {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </form>
    </div>
  );
}