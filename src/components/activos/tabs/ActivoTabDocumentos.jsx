import { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2, Upload, FileText, ExternalLink, Trash2,
  Receipt, ShieldCheck, BookOpen, Wrench, Camera, FlaskConical
} from "lucide-react";
import { toast } from "sonner";

const DOCS_CAMPOS = [
  { key: "docs_factura", label: "Factura de compra", icon: Receipt, color: "text-blue-500" },
  { key: "docs_garantia", label: "Certificado de garantía", icon: ShieldCheck, color: "text-emerald-500" },
  { key: "docs_hoja_vida_biomedico", label: "Hoja de vida biomédico", icon: FileText, color: "text-teal-500" },
  { key: "docs_certificado_propiedad", label: "Certificado de propiedad", icon: ShieldCheck, color: "text-purple-500" },
  { key: "docs_manual_equipo", label: "Manual del equipo", icon: BookOpen, color: "text-amber-500" },
  { key: "docs_certificado_capacitacion", label: "Certificado de capacitación", icon: FlaskConical, color: "text-cyan-500" },
  { key: "docs_hoja_mantenimientos", label: "Hoja de mantenimientos", icon: Wrench, color: "text-orange-500" },
];

export default function ActivoTabDocumentos({ form, setForm }) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const docsCount = DOCS_CAMPOS.filter(d => !!form[d.key]).length;

  const uploadFile = async (file) => {
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const entry = { nombre: file.name, url: file_url, tipo: file.type, fecha_subida: new Date().toISOString().slice(0, 10) };
      setForm(p => ({ ...p, archivos_documentos: [...(p.archivos_documentos || []), entry] }));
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

  const removeFile = (idx) => setForm(p => ({
    ...p, archivos_documentos: (p.archivos_documentos || []).filter((_, i) => i !== idx)
  }));

  return (
    <div className="space-y-6">

      {/* Checklist */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-4 bg-teal-500 rounded-full inline-block" />
            Checklist de Documentación
          </h3>
          <Badge className={`text-xs ${docsCount === 7 ? "bg-emerald-100 text-emerald-700" : docsCount > 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
            {docsCount}/7 documentos
          </Badge>
        </div>

        {/* Progress bar */}
        <div className="mb-5">
          <div className="flex justify-between text-xs text-slate-400 mb-1">
            <span>Progreso de documentación</span>
            <span>{Math.round((docsCount / 7) * 100)}%</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${docsCount === 7 ? "bg-emerald-500" : "bg-teal-500"}`}
              style={{ width: `${(docsCount / 7) * 100}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DOCS_CAMPOS.map(({ key, label, icon: Icon, color }) => (
            <label
              key={key}
              className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                form[key] ? "bg-teal-50/50 border-teal-200" : "bg-white border-slate-100 hover:bg-slate-50"
              }`}
            >
              <Checkbox
                checked={!!form[key]}
                onCheckedChange={v => setForm(p => ({ ...p, [key]: !!v }))}
                className="rounded"
              />
              <Icon className={`w-4 h-4 shrink-0 ${color}`} />
              <span className="text-sm text-slate-700">{label}</span>
              {form[key] && <span className="ml-auto text-emerald-500 text-xs font-medium">✓</span>}
            </label>
          ))}
        </div>
      </div>

      {/* Archivos subidos */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <span className="w-1.5 h-4 bg-blue-500 rounded-full inline-block" />
            Archivos Adjuntos
          </h3>
          <Badge className="bg-slate-100 text-slate-600 text-xs">
            {(form.archivos_documentos || []).length} archivos
          </Badge>
        </div>

        {/* Drop zone */}
        <div
          onClick={() => !uploading && fileRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all mb-4 ${
            dragOver ? "border-teal-400 bg-teal-50" : "border-slate-200 hover:border-teal-300 hover:bg-slate-50"
          }`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-2 text-teal-600">
              <Loader2 className="w-8 h-8 animate-spin" />
              <span className="text-sm">Subiendo...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Upload className="w-8 h-8" />
              <p className="text-sm font-medium text-slate-600">Arrastra o haz clic para subir</p>
              <p className="text-xs">Facturas, manuales, certificados, fotografías...</p>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f); }} />

        {(form.archivos_documentos || []).length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(form.archivos_documentos || []).map((arch, idx) => (
              <div key={idx} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-teal-100 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-teal-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{arch.nombre}</p>
                  <p className="text-xs text-slate-400">{arch.fecha_subida}</p>
                </div>
                <a href={arch.url} target="_blank" rel="noopener noreferrer"
                  className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600 transition-colors"
                  onClick={e => e.stopPropagation()}>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button type="button" onClick={() => removeFile(idx)}
                  className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors">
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