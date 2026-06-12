import { useState, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { base44 } from "@/api/base44Client";
import { Loader2, Upload, FileText, ExternalLink, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";

export default function ActivoTabTecnica({ form, setForm }) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));

  const uploadFile = async (file) => {
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const entry = { nombre: file.name, url: file_url, tipo: file.type, fecha_subida: new Date().toISOString().slice(0, 10) };
      setForm(p => ({ ...p, archivos_tecnicos: [...(p.archivos_tecnicos || []), entry] }));
      toast.success(`"${file.name}" subido`);
    } catch {
      toast.error("Error al subir el archivo");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  };

  const removeFile = (idx) => setForm(p => ({ ...p, archivos_tecnicos: (p.archivos_tecnicos || []).filter((_, i) => i !== idx) }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* Especificaciones eléctricas */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
          <span className="w-1.5 h-4 bg-yellow-400 rounded-full inline-block" />
          <Zap className="w-4 h-4 text-yellow-500" /> Especificaciones Eléctricas
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-slate-600 text-sm">Voltaje (V)</Label>
            <Input value={form.voltaje || ""} onChange={f("voltaje")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 110/220" />
          </div>
          <div>
            <Label className="text-slate-600 text-sm">Potencia (W)</Label>
            <Input value={form.potencia || ""} onChange={f("potencia")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 800" />
          </div>
          <div>
            <Label className="text-slate-600 text-sm">Frecuencia (Hz)</Label>
            <Input value={form.frecuencia_electrica || ""} onChange={f("frecuencia_electrica")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 60" />
          </div>
          <div>
            <Label className="text-slate-600 text-sm">Consumo eléctrico</Label>
            <Input value={form.consumo_electrico || ""} onChange={f("consumo_electrico")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 1.2 kWh" />
          </div>
        </div>
      </div>

      {/* Clasificación sanitaria */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
          <span className="w-1.5 h-4 bg-teal-500 rounded-full inline-block" />
          Clasificación Sanitaria
        </h3>
        <div>
          <Label className="text-slate-600 text-sm">Clasificación INVIMA</Label>
          <Input value={form.clasificacion_sanitaria || ""} onChange={f("clasificacion_sanitaria")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: Clase IIb" />
        </div>
        <div>
          <Label className="text-slate-600 text-sm">Registro INVIMA</Label>
          <Input value={form.invima || ""} onChange={f("invima")} className="mt-1.5 rounded-xl h-11" placeholder="Número de registro" />
        </div>
      </div>

      {/* Contraindicaciones */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 bg-red-400 rounded-full inline-block" />
          Contraindicaciones
        </h3>
        <Textarea
          value={form.contraindicaciones || ""}
          onChange={f("contraindicaciones")}
          className="rounded-xl resize-none"
          rows={5}
          placeholder="Lista de contraindicaciones del equipo..."
        />
      </div>

      {/* Recomendaciones */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 bg-blue-400 rounded-full inline-block" />
          Recomendaciones del Fabricante
        </h3>
        <Textarea
          value={form.recomendaciones_fabricante || ""}
          onChange={f("recomendaciones_fabricante")}
          className="rounded-xl resize-none"
          rows={5}
          placeholder="Recomendaciones de uso y cuidado..."
        />
      </div>

      {/* Archivos técnicos */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 bg-slate-400 rounded-full inline-block" />
          Documentación Técnica
        </h3>

        <div
          onClick={() => !uploading && fileRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
            dragOver ? "border-teal-400 bg-teal-50" : "border-slate-200 hover:border-teal-300 hover:bg-slate-50"
          }`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-2 text-teal-600">
              <Loader2 className="w-8 h-8 animate-spin" />
              <span className="text-sm">Subiendo archivo...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Upload className="w-8 h-8" />
              <p className="text-sm font-medium text-slate-600">Arrastra o haz clic para subir</p>
              <p className="text-xs">Manual técnico, ficha técnica, registro INVIMA, etc.</p>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); }} />

        {(form.archivos_tecnicos || []).length > 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(form.archivos_tecnicos || []).map((arch, idx) => (
              <div key={idx} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <FileText className="w-5 h-5 text-teal-500 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{arch.nombre}</p>
                  <p className="text-xs text-slate-400">{arch.fecha_subida}</p>
                </div>
                <a href={arch.url} target="_blank" rel="noopener noreferrer" className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600 transition-colors">
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button type="button" onClick={() => removeFile(idx)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}