import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Bot, Check, Copy, Loader2, ShieldAlert } from "lucide-react";

export default function PruebaAutoRespuesta({ invoke, configPrueba }) {
  const [mensaje, setMensaje] = useState("Hola, ¿cuánto cuesta una limpieza facial y qué horarios tienen?");
  const [conversationId, setConversationId] = useState("");
  const [metaAdId, setMetaAdId] = useState("");
  const [canal, setCanal] = useState("instagram");
  const [instante, setInstante] = useState("");
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState(false);

  const textoRespuesta = resultado?.resultado?.respuesta || "";

  const copiar = async () => {
    if (!textoRespuesta) return;
    try {
      await navigator.clipboard.writeText(textoRespuesta);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setError("No fue posible copiar la respuesta.");
    }
  };

  const probar = async () => {
    setCopiado(false);
    const texto = mensaje.trim();
    if (!texto) return;
    setCargando(true);
    setError("");
    setResultado(null);
    try {
      setResultado(await invoke("probar", {
        mensaje: texto,
        canal,
        ...(configPrueba?.proveedor_ia ? { proveedor_ia: configPrueba.proveedor_ia } : {}),
        ...(configPrueba?.modelo ? { modelo: configPrueba.modelo } : {}),
        ...(conversationId.trim() ? { conversationId: conversationId.trim() } : {}),
        ...(metaAdId.trim() ? { metaAdId: metaAdId.trim() } : {}),
        ...(instante ? { instante_simulado: new Date(instante).toISOString() } : {}),
      }));
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "No fue posible generar la prueba.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <Bot className="w-4 h-4 text-teal-600" />
        <p className="text-sm font-medium text-slate-700">Probar la automatización</p>
      </div>
      <p className="text-[11px] text-slate-500">
        Simula un mensaje entrante. La prueba no envía nada a la conversación real.
      </p>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600">ID de conversación del Inbox (opcional)</label>
        <input
          value={conversationId}
          onChange={(e) => setConversationId(e.target.value)}
          placeholder="Pega el ID de la conversación real de Zernio"
          className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
        />
        <p className="text-[10px] text-slate-500">
          Si lo proporcionas, la prueba recupera la atribución y asociación comercial guardadas en Smart Clinik para esa conversación.
        </p>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600">ID del anuncio Meta (opcional)</label>
        <input
          value={metaAdId}
          onChange={(e) => setMetaAdId(e.target.value)}
          placeholder="Ej. 120253417044910019"
          className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
        />
        <p className="text-[10px] text-slate-500">
          Permite probar directamente el servicio asociado al anuncio, sin depender de un ID de conversación.
        </p>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600">Simular fecha y hora (opcional)</label>
        <input
          type="datetime-local"
          value={instante}
          onChange={(e) => setInstante(e.target.value)}
          className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
        />
        <p className="text-[10px] text-slate-500">
          Solo para pruebas de administradores: verifica el precio antes, durante o después de una promoción. Los envíos reales siempre usan la hora del servidor.
        </p>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600">Canal que se desea simular</label>
        <Select value={canal} onValueChange={setCanal}>
          <SelectTrigger className="rounded-xl bg-white">
            <SelectValue placeholder="Selecciona un canal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="instagram">Instagram</SelectItem>
            <SelectItem value="facebook">Facebook</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Textarea
        rows={2}
        value={mensaje}
        onChange={(e) => setMensaje(e.target.value)}
        className="rounded-xl resize-none bg-white text-sm"
      />
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" onClick={probar} disabled={cargando || !mensaje.trim()} className="rounded-lg gap-2">
          {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Generar respuesta
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={copiar}
          disabled={!textoRespuesta}
          className="rounded-lg gap-2 bg-white"
        >
          {copiado ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {resultado && (
        <div className="space-y-2 rounded-lg bg-white border border-slate-200 p-3">
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
              Regla: {resultado.regla?.nombre || "ninguna"}
            </span>
            {resultado.proveedor_ia && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">
                IA: {resultado.proveedor_ia} · {resultado.modelo_ia}
              </span>
            )}
            {resultado.escalado && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                <ShieldAlert className="w-3 h-3" /> Se deriva al equipo
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 ${
                resultado.resultado?.responder ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              {resultado.resultado?.responder ? "Respondería" : "No respondería"}
            </span>
          </div>
          <p className="text-sm text-slate-800 whitespace-pre-wrap">
            {resultado.resultado?.respuesta || "Sin respuesta automática para este mensaje."}
          </p>
          {resultado.servicio_anuncio_prioritario && (
            <p className="text-[11px] text-teal-700">
              Servicio priorizado por anuncio: {resultado.servicio_anuncio_prioritario.nombre}
            </p>
          )}
          {resultado.meta_ad_id && (
            <p className="text-[10px] text-slate-500">Anuncio Meta probado: {resultado.meta_ad_id}</p>
          )}
          {resultado.resultado?.motivo && (
            <p className="text-[11px] text-slate-500">Motivo: {resultado.resultado.motivo}</p>
          )}
          {resultado.notion && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2 space-y-1">
              <p className="text-[11px] font-medium text-slate-700">Trazabilidad de Notion</p>
              <p className="text-[11px] text-slate-600">
                {resultado.notion.fuentes_leidas || 0} fuentes generales leídas de {resultado.notion.fuentes_configuradas || 0} configuradas
                {resultado.notion.truncado ? " · contexto general truncado" : ""}
              </p>
              <p className="text-[11px] text-slate-600">
                Ficha del Maestro: {resultado.notion.ficha_servicio?.estado || "SIN_DIAGNÓSTICO"}
                {resultado.notion.ficha_servicio?.nombre ? ` · ${resultado.notion.ficha_servicio.nombre}` : ""}
                {resultado.notion.ficha_servicio?.caracteres ? ` · ${resultado.notion.ficha_servicio.caracteres} caracteres` : ""}
              </p>
              {resultado.notion.ficha_servicio?.servicio_id && (
                <p className="text-[10px] text-slate-500">ID Smart Clinik: {resultado.notion.ficha_servicio.servicio_id}</p>
              )}
              {resultado.notion.ficha_servicio?.notion_page_id && (
                <p className="text-[10px] text-slate-500">Página Notion: {resultado.notion.ficha_servicio.notion_page_id}</p>
              )}
              {resultado.notion.ficha_servicio?.motivo && (
                <p className="text-[10px] text-amber-700">{resultado.notion.ficha_servicio.motivo}</p>
              )}
              {(resultado.notion.errores || []).map((error, index) => (
                <p key={index} className="text-[10px] text-amber-700">{error}</p>
              ))}
            </div>
          )}
          {resultado.catalogo && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2 space-y-1">
              <p className="text-[11px] font-medium text-slate-700">Diagnóstico del catálogo Smart Clinik</p>
              <p className="text-[11px] text-slate-600">
                {resultado.catalogo.servicios_incluidos
                  ? `${resultado.catalogo.servicios_recuperados} servicios recuperados · ${resultado.catalogo.servicios_con_precio} con precio registrado`
                  : "La inclusión del catálogo está desactivada en la configuración."}
              </p>
              {resultado.catalogo.promociones_motor && (
                <p className="text-[11px] text-slate-600">
                  Motor de promociones: {resultado.catalogo.promociones_motor.error
                    ? `no disponible (${resultado.catalogo.promociones_motor.error}); se comunica solo el valor normal`
                    : `${resultado.catalogo.promociones_motor.con_promocion_vigente} servicio(s) con promoción vigente`}
                  {resultado.instante_simulado ? ` · instante simulado ${resultado.instante_simulado}` : ""}
                </p>
              )}
              {resultado.catalogo.consulta_servicios_error && (
                <p className="text-[11px] text-red-600">Error al consultar servicios: {resultado.catalogo.consulta_servicios_error}</p>
              )}
              {resultado.catalogo.consulta_empresa_error && (
                <p className="text-[11px] text-red-600">Error al consultar empresa: {resultado.catalogo.consulta_empresa_error}</p>
              )}
              <p className="text-[10px] text-slate-500">
                Consulta delimitada por tenant, empresa y sede.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}