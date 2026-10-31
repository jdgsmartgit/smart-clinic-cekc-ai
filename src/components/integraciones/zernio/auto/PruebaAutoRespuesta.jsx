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
import { Bot, Loader2, ShieldAlert } from "lucide-react";

export default function PruebaAutoRespuesta({ invoke }) {
  const [mensaje, setMensaje] = useState("Hola, ¿cuánto cuesta una limpieza facial y qué horarios tienen?");
  const [canal, setCanal] = useState("instagram");
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");

  const probar = async () => {
    const texto = mensaje.trim();
    if (!texto) return;
    setCargando(true);
    setError("");
    setResultado(null);
    try {
      setResultado(await invoke("probar", { mensaje: texto, canal }));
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
      <Button size="sm" onClick={probar} disabled={cargando || !mensaje.trim()} className="rounded-lg gap-2">
        {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Generar respuesta
      </Button>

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
          {resultado.resultado?.motivo && (
            <p className="text-[11px] text-slate-500">Motivo: {resultado.resultado.motivo}</p>
          )}
        </div>
      )}
    </div>
  );
}