import { useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { FileText, Loader2, Paperclip, Plus, Send, Smile, Sparkles, X } from "lucide-react";

const EMOJIS = [
  "😀", "😊", "🙂", "😉", "😍", "🤩", "😎", "🤗", "😅", "😂",
  "🙏", "👍", "👏", "💪", "✨", "🔥", "💚", "💙", "💜", "🌸",
  "🌿", "🎉", "⭐", "❤️", "😢", "😮", "🤔", "👌", "🫶", "📅",
  "✅", "☀️"
];

const chip =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";

export default function CompositorMensaje({ canal, enviando, onEnviar, respuestasRapidas = [] }) {
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [mostrarRespuestas, setMostrarRespuestas] = useState(false);
  const [mostrarEmojis, setMostrarEmojis] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const inputArchivoRef = useRef(null);

  const puedeAdjuntar = canal === "whatsapp";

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

  const limpiarArchivo = () => {
    setArchivo(null);
    if (inputArchivoRef.current) inputArchivoRef.current.value = "";
  };

  const enviar = async () => {
    const limpio = texto.trim();
    if ((!limpio && !archivo) || enviando) return;
    const ok = await onEnviar({ texto: limpio, archivo });
    if (ok) {
      setTexto("");
      limpiarArchivo();
      setMostrarEmojis(false);
      setMostrarRespuestas(false);
      setBusqueda("");
    }
  };

  const insertarRespuesta = (item) => {
    setTexto((prev) => (prev.trim() ? prev + "\n" + item.texto : item.texto));
    setMostrarRespuestas(false);
    setBusqueda("");
  };

  const visibles = respuestasRapidas.filter((item) =>
    [item.nombre, item.categoria, item.texto].join(" ").toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); enviar(); }}
      className="px-2.5 py-2.5 sm:px-3 border-t border-slate-100 shrink-0 bg-white">
      {archivo && (
        <div className="mb-2 flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50/70 px-3 py-1.5 text-xs text-slate-700">
          <FileText className="w-4 h-4 shrink-0 text-emerald-700" />
          <span className="min-w-0 flex-1 truncate">{archivo.name}</span>
          <span className="text-slate-400 shrink-0">{(archivo.size / (1024 * 1024)).toFixed(2)} MB</span>
          <button type="button" onClick={limpiarArchivo} disabled={enviando} aria-label="Quitar adjunto" className="rounded-full p-1 text-slate-500 hover:bg-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="relative">
        {mostrarRespuestas && (
          <div className="absolute bottom-full left-0 right-0 z-30 mb-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-100 p-2">
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar respuesta..."
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-emerald-100"
                autoFocus
              />
              <button type="button" onClick={() => setMostrarRespuestas(false)} aria-label="Cerrar respuestas rápidas" className="shrink-0 rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              {visibles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => insertarRespuesta(item)}
                  className="block w-full rounded-lg p-2 text-left hover:bg-emerald-50">
                  <span className="block text-xs font-semibold text-slate-800">{item.nombre}</span>
                  <span className="mt-0.5 block line-clamp-2 text-[11px] text-slate-500">{item.texto}</span>
                </button>
              ))}
              {!visibles.length && <p className="p-3 text-center text-xs text-slate-400">Sin coincidencias.</p>}
            </div>
          </div>
        )}

        {mostrarEmojis && (
          <div className="absolute bottom-full right-0 z-30 mb-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
            <div className="grid grid-cols-8 gap-0.5">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => { setTexto((prev) => prev + emoji); setMostrarEmojis(false); }}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-base hover:bg-slate-100">
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-1.5 shadow-[0_4px_16px_rgba(15,23,42,0.07)]">
          <input
            ref={inputArchivoRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf,.pdf"
            className="hidden"
            onChange={(event) => seleccionarArchivo(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => inputArchivoRef.current?.click()}
            disabled={enviando || !puedeAdjuntar}
            title={puedeAdjuntar ? "Adjuntar imagen JPG/PNG o PDF" : "Solo WhatsApp admite adjuntos"}
            aria-label="Adjuntar archivo"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40">
            <Plus className="h-5 w-5" />
          </button>

          <span className="h-6 w-px shrink-0 bg-slate-200" />

          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Escribe un mensaje..."
            rows={1}
            className="min-h-[38px] max-h-28 min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-2 py-2 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />

          <span className="h-6 w-px shrink-0 bg-slate-200" />

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => { setMostrarRespuestas((v) => !v); setMostrarEmojis(false); }}
              disabled={!respuestasRapidas.length || enviando}
              title="Insertar respuesta rápida"
              aria-label="Insertar respuesta rápida"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40">
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => inputArchivoRef.current?.click()}
              disabled={enviando || !puedeAdjuntar}
              title="Adjuntar archivo"
              aria-label="Adjuntar archivo"
              className={`${chip} hidden sm:inline-flex`}>
              <Paperclip className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => { setMostrarEmojis((v) => !v); setMostrarRespuestas(false); }}
              title="Emojis"
              aria-label="Insertar emoji"
              className={chip}>
              <Smile className="h-4 w-4" />
            </button>
            <button
              type="submit"
              disabled={enviando || (!texto.trim() && !archivo)}
              title="Enviar"
              aria-label="Enviar mensaje"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400">
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}