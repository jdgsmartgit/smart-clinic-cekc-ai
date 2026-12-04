import { FileText, Image as ImageIcon, ExternalLink } from "lucide-react";

function formatoTamano(bytes) {
  const size = Number(bytes) || 0;
  if (!size) return "";
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export default function AdjuntoMensaje({ adjunto, enviado }) {
  const esImagen = String(adjunto?.tipo || "").toLowerCase() === "image" ||
    String(adjunto?.mimeType || "").toLowerCase().startsWith("image/");
  const nombre = String(adjunto?.nombre || (esImagen ? "Imagen adjunta" : "Documento adjunto"));
  const url = String(adjunto?.url || "");
  const Icono = esImagen ? ImageIcon : FileText;
  const contenido = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${esImagen ? "bg-sky-100 text-sky-700" : "bg-rose-100 text-rose-700"}`}>
        <Icono className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold">{nombre}</span>
        <span className={`block text-[10px] ${enviado ? "text-white/70" : "text-slate-500"}`}>
          {esImagen ? "Imagen" : "Documento PDF"}{formatoTamano(adjunto?.size) ? ` · ${formatoTamano(adjunto.size)}` : ""}
        </span>
      </span>
      {url && <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />}
    </>
  );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" aria-label={`Abrir ${nombre}`}
      className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 no-underline transition-colors ${enviado ? "border-white/20 bg-black/10 hover:bg-black/15" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
      {contenido}
    </a>
  ) : (
    <div className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 ${enviado ? "border-white/20 bg-black/10" : "border-slate-200 bg-white"}`}>
      {contenido}
    </div>
  );
}
