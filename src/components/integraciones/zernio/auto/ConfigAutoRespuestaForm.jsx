import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";

const VACIA = {
  activa: false,
  proveedor_ia: "OPENAI",
  modelo: "gpt-4o-mini",
  tono: "Cercano",
  longitud_maxima: 600,
  instrucciones: "",
  palabras_escalamiento: [],
  usar_notion: false,
  notion_fuentes: [],
  incluir_servicios: true,
};

export default function ConfigAutoRespuestaForm({ config, estado, guardando, onGuardar, onVerificar }) {
  const [form, setForm] = useState(VACIA);
  const [claves, setClaves] = useState("");
  const [fuentes, setFuentes] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [verificacion, setVerificacion] = useState(null);

  useEffect(() => {
    setForm({ ...VACIA, ...(config || {}) });
    setClaves((config?.palabras_escalamiento || []).join(", "));
    setFuentes((config?.notion_fuentes || []).join("\n"));
  }, [config]);

  const set = (campo, valor) => setForm((prev) => ({ ...prev, [campo]: valor }));

  const guardar = () =>
    onGuardar({
      ...form,
      palabras_escalamiento: claves.split(",").map((item) => item.trim()).filter(Boolean),
      notion_fuentes: fuentes.split("\n").map((item) => item.trim()).filter(Boolean),
    });

  const verificar = async () => {
    const lista = fuentes.split("\n").map((item) => item.trim()).filter(Boolean);
    if (!lista.length) return;
    setVerificando(true);
    try {
      setVerificacion(await onVerificar(lista));
    } finally {
      setVerificando(false);
    }
  };

  const modelos = estado?.modelos?.length ? estado.modelos : [form.modelo || "gpt-4o-mini"];
  const tonos = estado?.tonos?.length ? estado.tonos : [form.tono || "Cercano"];

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-slate-600">Proveedor de IA para pruebas y ejecución</Label>
        <Select value={form.proveedor_ia || "OPENAI"} onValueChange={(valor) => set("proveedor_ia", valor)}>
          <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="OPENAI" disabled={!estado?.ia_configurada}>OpenAI {!estado?.ia_configurada ? "(clave no configurada)" : ""}</SelectItem>
            <SelectItem value="OPENROUTER" disabled={!estado?.ia_openrouter_configurada}>OpenRouter {!estado?.ia_openrouter_configurada ? "(clave no configurada)" : ""}</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-[11px] text-slate-500">El mismo proveedor seleccionado se utilizará en las pruebas manuales y en el workflow. OpenRouter/free puede cambiar de modelo y disponibilidad; mantén la automatización apagada hasta validar estabilidad.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-slate-600">Modelo de ChatGPT</Label>
          <Select value={form.modelo} onValueChange={(valor) => set("modelo", valor)}>
            <SelectTrigger className="rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modelos.map((modelo) => (
                <SelectItem key={modelo} value={modelo}>{modelo}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-slate-600">Tono</Label>
          <Select value={form.tono} onValueChange={(valor) => set("tono", valor)}>
            <SelectTrigger className="rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tonos.map((tono) => (
                <SelectItem key={tono} value={tono}>{tono}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-slate-600">Longitud máxima (caracteres)</Label>
          <Input
            type="number"
            min={120}
            max={1200}
            value={form.longitud_maxima}
            onChange={(e) => set("longitud_maxima", Number(e.target.value))}
            className="rounded-xl"
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
          <div>
            <p className="text-xs font-medium text-slate-700">Incluir servicios y tarifas</p>
            <p className="text-[11px] text-slate-500">Usa el catálogo de la clínica como contexto.</p>
          </div>
          <Switch
            checked={form.incluir_servicios !== false}
            onCheckedChange={(valor) => set("incluir_servicios", valor)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-slate-600">Indicaciones permanentes</Label>
        <Textarea
          rows={3}
          value={form.instrucciones || ""}
          onChange={(e) => set("instrucciones", e.target.value)}
          placeholder="Horarios de atención, políticas de reserva, promociones vigentes, etc."
          className="rounded-xl resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-slate-600">Derivar al equipo cuando aparezca</Label>
        <Input
          value={claves}
          onChange={(e) => setClaves(e.target.value)}
          placeholder="queja, habla con alguien, urgencia, abogado"
          className="rounded-xl"
        />
        <p className="text-[11px] text-slate-500">Separa los temas con comas. Estos mensajes nunca se responden de forma automática.</p>
      </div>

      <div className="rounded-xl border border-slate-200 p-3 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-700">Base de conocimiento en Notion</p>
            <p className="text-[11px] text-slate-500">
              {estado?.notion_conectado ? "Notion conectado." : "Notion sin conectar: las respuestas usarán solo los datos de la clínica."}
            </p>
          </div>
          <Switch checked={form.usar_notion === true} onCheckedChange={(valor) => set("usar_notion", valor)} />
        </div>

        {form.usar_notion && (
          <>
            <Textarea
              rows={6}
              value={fuentes}
              onChange={(e) => setFuentes(e.target.value)}
              placeholder={"Hasta 8 enlaces, uno por línea\nhttps://www.notion.so/clinica/preguntas-frecuentes-..."}
              className="rounded-xl resize-none text-xs"
            />
            <p className="text-[11px] text-slate-500">Se procesan hasta 8 fuentes. El sistema pagina bloques y limita el contexto total para mantener controlado el tamaño enviado a ChatGPT.</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={verificar} disabled={verificando} className="rounded-lg gap-2">
                {verificando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Verificar lecturas
              </Button>
              {verificacion?.resultados?.length > 0 && (
                <div className="w-full space-y-2 pt-2">
                  {verificacion.resultados.map((item) => (
                    <div key={item.fuente} className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {item.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <p className="text-xs font-medium text-slate-800 truncate">{item.titulo || item.fuente}</p>
                        <span className={`ml-auto text-[10px] rounded-full px-2 py-0.5 ${item.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{item.ok ? "Leída" : "Revisar"}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-500">
                        <span>{item.tipo || "Fuente"}</span>
                        <span>{Number(item.caracteres || 0).toLocaleString("es-CO")} caracteres</span>
                        {item.registros != null && <span>{item.registros} registros</span>}
                        {item.data_sources != null && <span>{item.data_sources} data sources</span>}
                        {item.propiedades != null && <span>{item.propiedades} propiedades</span>}
                        {item.truncado && <span className="text-amber-700">Lectura truncada por límite</span>}
                      </div>
                      {item.detalle && <p className={`text-[11px] ${item.ok ? "text-slate-600" : "text-amber-700"}`}>{item.detalle}</p>}
                    </div>
                  ))}
                </div>
              )}
              {verificacion && verificacion.conectado === false && (
                <p className="w-full text-xs text-amber-700">{verificacion.error}</p>
              )}
            </div>
          </>
        )}
      </div>

      <Button onClick={guardar} disabled={guardando} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
        {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar configuración
      </Button>
    </div>
  );
}