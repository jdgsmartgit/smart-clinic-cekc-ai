import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquareText, Plus, Tag, Trash2, X } from "lucide-react";

export default function NotasEtiquetas({ notas = [], etiquetas = [], onAgregarNota, onEliminarNota, onAgregarEtiqueta, onQuitarEtiqueta }) {
  const [texto, setTexto] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [guardandoNota, setGuardandoNota] = useState(false);
  const [guardandoEtiqueta, setGuardandoEtiqueta] = useState(false);

  const agregarNota = async () => {
    if (!texto.trim() || guardandoNota) return;
    setGuardandoNota(true);
    try { const ok = await onAgregarNota?.(texto.trim()); if (ok) setTexto(""); }
    finally { setGuardandoNota(false); }
  };

  const agregarEtiqueta = async () => {
    if (!etiqueta.trim() || guardandoEtiqueta) return;
    setGuardandoEtiqueta(true);
    try { const ok = await onAgregarEtiqueta?.(etiqueta.trim()); if (ok) setEtiqueta(""); }
    finally { setGuardandoEtiqueta(false); }
  };

  return (
    <>
      <section className="rounded-xl border border-sage-200 bg-white p-3 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <MessageSquareText className="h-3.5 w-3.5 text-sage-600" /> Notas internas
          <span className="ml-auto text-[10px] font-normal text-slate-400">{notas.length}</span>
        </div>
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={3000} placeholder="Escribe una nota privada para el equipo..." className="min-h-[72px] resize-y text-xs" />
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={agregarNota} disabled={!texto.trim() || guardandoNota} className="h-7 rounded-lg bg-sage-700 text-white hover:bg-sage-800">
            <Plus className="mr-1 h-3 w-3" /> {guardandoNota ? "Guardando..." : "Añadir nota"}
          </Button>
        </div>
        {notas.length > 0 && <div className="space-y-2 border-t border-slate-100 pt-2">
          {[...notas].slice().reverse().map((nota) => <article key={nota.id} className="rounded-lg bg-sage-50 p-2 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 whitespace-pre-wrap break-words text-xs text-slate-700">{nota.texto}</p>
              <button type="button" title="Eliminar nota" aria-label="Eliminar nota" onClick={() => onEliminarNota?.(nota.id)} className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3 w-3" /></button>
            </div>
            <p className="text-[10px] text-slate-400">{nota.autor_nombre || "Usuario"} · {nota.creado_en ? new Date(nota.creado_en).toLocaleString("es-CO") : ""}</p>
          </article>)}
        </div>}
        <p className="text-[10px] text-slate-400">Solo visible para el equipo CEKC. Nunca se envía al contacto.</p>
      </section>

      <section className="rounded-xl border border-sage-200 bg-white p-3 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Tag className="h-3.5 w-3.5 text-sage-600" /> Etiquetas
          <span className="ml-auto text-[10px] font-normal text-slate-400">{etiquetas.length}/12</span>
        </div>
        <div className="flex gap-1.5">
          <Input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarEtiqueta(); } }} maxLength={32} placeholder="Nueva etiqueta..." className="h-8 min-w-0 text-xs" />
          <Button type="button" size="icon" onClick={agregarEtiqueta} disabled={!etiqueta.trim() || guardandoEtiqueta || etiquetas.length >= 12} aria-label="Añadir etiqueta" className="h-8 w-8 shrink-0 bg-sage-700 text-white hover:bg-sage-800"><Plus className="h-4 w-4" /></Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {etiquetas.map((item) => <span key={item} className="inline-flex items-center gap-1 rounded-full border border-sage-200 bg-sage-50 px-2 py-1 text-[11px] text-sage-800">
            {item}
            <button type="button" onClick={() => onQuitarEtiqueta?.(item)} title={`Quitar etiqueta ${item}`} aria-label={`Quitar etiqueta ${item}`} className="text-sage-500 hover:text-rose-600"><X className="h-3 w-3" /></button>
          </span>)}
          {etiquetas.length === 0 && <p className="text-[11px] text-slate-400">Aún no hay etiquetas asignadas.</p>}
        </div>
      </section>
    </>
  );
}
