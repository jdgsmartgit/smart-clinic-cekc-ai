import { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { FileText, Loader2, Paperclip, Plus, Send, Smile, Sparkles, X, PackagePlus, Search } from "lucide-react";

const EMOJIS = [
  "😀", "😊", "🙂", "😉", "😍", "🤩", "😎", "🤗", "😅", "😂",
  "🙏", "👍", "👏", "💪", "✨", "🔥", "💚", "💙", "💜", "🌸",
  "🌿", "🎉", "⭐", "❤️", "😢", "😮", "🤔", "👌", "🫶", "📅",
  "✅", "☀️"
];

const chip =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";

export default function CompositorMensaje({ canal, enviando, onEnviar, respuestasRapidas = [], servicios = [], productosCatalogo = [], ofertaHorariosTrigger = null, leadCaptureTrigger = null, whatsappFlowTrigger = null }) {
  const [texto, setTexto] = useState("");
  const [composerMultilinea, setComposerMultilinea] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [mostrarRespuestas, setMostrarRespuestas] = useState(false);
  const [mostrarEmojis, setMostrarEmojis] = useState(false);
  const [mostrarCatalogo, setMostrarCatalogo] = useState(false);
  const [tipoCatalogo, setTipoCatalogo] = useState("servicios");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionCatalogo, setSeleccionCatalogo] = useState([]);
  const inputArchivoRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const alturaMaxima = 220;
    const altura = Math.min(textarea.scrollHeight, alturaMaxima);
    textarea.style.height = `${altura}px`;
    textarea.style.overflowY = textarea.scrollHeight > alturaMaxima ? "auto" : "hidden";
    setComposerMultilinea(textarea.scrollHeight > 58);
  }, [texto]);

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
      setMostrarCatalogo(false);
      setSeleccionCatalogo([]);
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

  const serviciosComerciales = servicios.filter((item) => item.estado_comercial === "ACTIVO" && item.archivado !== true);
  const catalogoVisible = (tipoCatalogo === "servicios" ? serviciosComerciales : productosCatalogo).filter((item) =>
    [item.nombre, item.codigo, item.descripcion, item.categoria].join(" ").toLowerCase().includes(busqueda.toLowerCase())
  );
  const claveCatalogo = (tipo, item) => `${tipo}:${item.id}`;
  const alternarSeleccion = (tipo, item) => {
    const key = claveCatalogo(tipo, item);
    setSeleccionCatalogo((prev) => prev.some((entry) => entry.key === key)
      ? prev.filter((entry) => entry.key !== key)
      : [...prev, { key, tipo, item }]);
  };
  const insertarCatalogo = () => {
    if (!seleccionCatalogo.length) return;
    const moneda = (valor) => Number.isFinite(Number(valor))
      ? `$${Number(valor).toLocaleString("es-CO", { maximumFractionDigits: 0 })} COP`
      : "Precio por confirmar";
    const bloques = seleccionCatalogo.map(({ tipo, item }) => {
      if (tipo === "servicio") {
        const lineas = [`✨ *${item.nombre}*`, item.descripcion?.trim(), item.tipo_precio === "GRATUITO" ? "Precio: Gratis" : item.tipo_precio === "POR_DEFINIR" ? "Precio: Por confirmar" : `Valor: ${moneda(item.precio)}`];
        if (item.numero_sesiones) lineas.push(`Sesiones: ${item.numero_sesiones}${item.sesiones_regalo ? ` + ${item.sesiones_regalo} de regalo` : ""}`);
        if (item.duracion_minutos) lineas.push(`Duración: ${item.duracion_minutos} minutos`);
        return lineas.filter(Boolean).join("\n");
      }
      const disponibilidad = Number(item.stock_actual || 0) > 0 ? "Disponible" : "Agotado temporalmente";
      return [`🛍️ *${item.nombre}*`, item.descripcion?.trim(), item.codigo ? `Referencia: ${item.codigo}` : "", `Valor: ${moneda(item.precio_venta)}`, `Disponibilidad: ${disponibilidad}`].filter(Boolean).join("\n");
    });
    setTexto((prev) => [prev.trim(), bloques.join("\n\n")].filter(Boolean).join("\n\n"));
    setMostrarCatalogo(false);
    setMostrarEmojis(false);
    setBusqueda("");
    setSeleccionCatalogo([]);
  };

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

        {mostrarCatalogo && (
          <div className="absolute bottom-full left-0 right-0 z-40 mb-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-3">
              <div><p className="text-sm font-semibold text-slate-800">Catálogo CEKC</p><p className="text-[11px] text-slate-500">Selecciona productos o servicios para insertar en el mensaje</p></div>
              <button type="button" onClick={() => setMostrarCatalogo(false)} aria-label="Cerrar catálogo" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2 border-b border-slate-100 p-2">
              <button type="button" onClick={() => { setTipoCatalogo("servicios"); setBusqueda(""); }} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tipoCatalogo === "servicios" ? "bg-emerald-50 text-emerald-700" : "text-slate-500 hover:bg-slate-50"}`}>Servicios ({serviciosComerciales.length})</button>
              <button type="button" onClick={() => { setTipoCatalogo("productos"); setBusqueda(""); }} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tipoCatalogo === "productos" ? "bg-emerald-50 text-emerald-700" : "text-slate-500 hover:bg-slate-50"}`}>Productos ({productosCatalogo.length})</button>
              <div className="relative ml-auto min-w-0 flex-1 max-w-xs"><Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en catálogo..." className="w-full rounded-lg border border-slate-200 py-1.5 pl-7 pr-2 text-xs outline-none focus:ring-2 focus:ring-emerald-100" /></div>
            </div>
            <div className="max-h-52 overflow-y-auto p-2">
              {catalogoVisible.map((item) => {
                const tipo = tipoCatalogo === "servicios" ? "servicio" : "producto";
                const seleccionado = seleccionCatalogo.some((entry) => entry.key === claveCatalogo(tipo, item));
                const agotado = tipo === "producto" && Number(item.stock_actual || 0) <= 0;
                const precio = tipo === "servicio" ? item.tipo_precio === "GRATUITO" ? "Gratis" : item.tipo_precio === "POR_DEFINIR" ? "Por confirmar" : item.precio : item.precio_venta;
                return <button key={item.id} type="button" disabled={agotado} onClick={() => alternarSeleccion(tipo, item)} className={`mb-1 flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors ${seleccionado ? "border-emerald-300 bg-emerald-50" : "border-transparent hover:bg-slate-50"} ${agotado ? "cursor-not-allowed opacity-50" : ""}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">{tipo === "servicio" ? <Sparkles className="h-4 w-4" /> : <PackagePlus className="h-4 w-4" />}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{item.nombre}</span><span className="block truncate text-[10px] text-slate-500">{item.descripcion || item.categoria || (agotado ? "Agotado" : "")}</span></span>
                  <span className="shrink-0 text-right text-[11px] font-medium text-slate-700">{typeof precio === "number" ? `$${precio.toLocaleString("es-CO")}` : precio}{agotado ? <span className="block text-[10px] text-rose-600">Sin existencias</span> : null}</span>
                  <span className={`h-4 w-4 shrink-0 rounded border ${seleccionado ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300"}`}>{seleccionado ? "✓" : ""}</span>
                </button>;
              })}
              {!catalogoVisible.length && <p className="py-6 text-center text-xs text-slate-400">No hay elementos disponibles para esta búsqueda.</p>}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 p-2"><span className="text-[11px] text-slate-500">{seleccionCatalogo.length} elemento(s) seleccionado(s)</span><button type="button" onClick={insertarCatalogo} disabled={!seleccionCatalogo.length} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400">Insertar en mensaje</button></div>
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

        <div className={`rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_4px_16px_rgba(15,23,42,0.07)] transition-[border-radius] duration-150 ease-out ${composerMultilinea ? "sm:rounded-[28px]" : "sm:rounded-full"}`}>
          <input
            ref={inputArchivoRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf,.pdf"
            className="hidden"
            onChange={(event) => seleccionarArchivo(event.target.files?.[0])}
          />

          <div className="flex flex-wrap items-center gap-1.5 pb-2">
            {ofertaHorariosTrigger}
            {leadCaptureTrigger}
            {whatsappFlowTrigger}
            <button
              type="button"
              onClick={() => inputArchivoRef.current?.click()}
              disabled={enviando || !puedeAdjuntar}
              title={puedeAdjuntar ? "Adjuntar imagen JPG/PNG o PDF" : "Solo WhatsApp admite adjuntos"}
              aria-label="Adjuntar archivo"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40">
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => { setMostrarCatalogo((v) => !v); setMostrarRespuestas(false); setMostrarEmojis(false); setBusqueda(""); }}
              disabled={enviando || (!serviciosComerciales.length && !productosCatalogo.length)}
              title="Adjuntar productos o servicios del catálogo CEKC"
              aria-label="Adjuntar productos o servicios del catálogo"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40">
              <PackagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => { setMostrarRespuestas((v) => !v); setMostrarEmojis(false); setMostrarCatalogo(false); }}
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

          <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/40 px-2">
            <Textarea
              ref={textareaRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe un mensaje..."
              rows={1}
              className="min-h-[42px] max-h-[220px] w-full min-w-0 resize-none overflow-y-hidden rounded-none border-0 bg-transparent px-1 py-2.5 text-sm leading-5 shadow-none transition-[height] duration-150 ease-out focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>
        </div>
      </div>
    </form>
  );
}