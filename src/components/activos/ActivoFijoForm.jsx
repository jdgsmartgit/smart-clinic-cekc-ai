import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { base44 } from "@/api/base44Client";
import { Loader2, Upload, Trash2, FileText, ExternalLink } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = ["Equipamiento estético", "Mobiliario", "Tecnología", "Vehículo", "Otro"];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja"];

const DOCS_CAMPOS = [
  { key: "docs_factura", label: "Factura" },
  { key: "docs_garantia", label: "Garantía" },
  { key: "docs_hoja_vida_biomedico", label: "Hoja de vida equipo biomédico" },
  { key: "docs_certificado_propiedad", label: "Certificado de propiedad" },
  { key: "docs_manual_equipo", label: "Manual de equipo" },
  { key: "docs_certificado_capacitacion", label: "Certificado de capacitación" },
  { key: "docs_hoja_mantenimientos", label: "Hoja de mantenimientos" },
];

export default function ActivoFijoForm({ form, setForm, onSubmit, onCancel, isSaving }) {
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef(null);

  // Calcular depreciación anual (línea recta)
  const depreciacionAnual = (() => {
    const valor = Number(form.valor_adquisicion);
    const vida = Number(form.vida_util_años);
    if (!valor || !vida || vida <= 0) return null;
    return valor / vida;
  })();

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const nuevoArchivo = {
        nombre: file.name,
        url: file_url,
        tipo: file.type,
        fecha_subida: new Date().toISOString().slice(0, 10),
      };
      setForm(p => ({ ...p, archivos_documentos: [...(p.archivos_documentos || []), nuevoArchivo] }));
      toast.success(`Archivo "${file.name}" subido correctamente`);
    } catch (err) {
      toast.error("Error al subir el archivo");
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const eliminarArchivo = (idx) => {
    setForm(p => ({ ...p, archivos_documentos: (p.archivos_documentos || []).filter((_, i) => i !== idx) }));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5 max-h-[80vh] overflow-y-auto pr-1">

      {/* === INFORMACIÓN BÁSICA === */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Información básica</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Nombre *</Label>
            <Input required value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label>Categoría</Label>
            <Select value={form.categoria} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Estado</Label>
            <Select value={form.estado} onValueChange={v => setForm(p => ({ ...p, estado: v }))}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Marca</Label><Input value={form.marca} onChange={e => setForm(p => ({ ...p, marca: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>Modelo</Label><Input value={form.modelo} onChange={e => setForm(p => ({ ...p, modelo: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>Serial</Label><Input value={form.serial} onChange={e => setForm(p => ({ ...p, serial: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>INVIMA</Label><Input value={form.invima} onChange={e => setForm(p => ({ ...p, invima: e.target.value }))} className="mt-1 rounded-xl" placeholder="Registro INVIMA" /></div>
          <div className="col-span-2"><Label>Proveedor</Label><Input value={form.proveedor_nombre} onChange={e => setForm(p => ({ ...p, proveedor_nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Nombre del proveedor" /></div>
          <div className="col-span-2"><Label>Ubicación</Label><Input value={form.ubicacion} onChange={e => setForm(p => ({ ...p, ubicacion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Sala 1" /></div>
        </div>
      </div>

      <Separator />

      {/* === DATOS FINANCIEROS Y TÉCNICOS === */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Datos financieros y técnicos</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Fecha adquisición</Label><Input type="date" value={form.fecha_adquisicion} onChange={e => setForm(p => ({ ...p, fecha_adquisicion: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>Valor adquisición ($)</Label><Input type="number" value={form.valor_adquisicion} onChange={e => setForm(p => ({ ...p, valor_adquisicion: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>Vida útil (años)</Label><Input type="number" value={form.vida_util_años} onChange={e => setForm(p => ({ ...p, vida_util_años: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div><Label>Meses de garantía</Label><Input type="number" value={form.meses_garantia} onChange={e => setForm(p => ({ ...p, meses_garantia: e.target.value }))} className="mt-1 rounded-xl" /></div>
          <div className="col-span-2"><Label>Mantenimientos por año</Label><Input type="number" value={form.frecuencia_mantenimientos} onChange={e => setForm(p => ({ ...p, frecuencia_mantenimientos: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: 2 (semestral), 4 (trimestral)" /></div>
        </div>

        {/* Depreciación calculada */}
        {depreciacionAnual !== null && (
          <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-xs text-amber-600 font-medium uppercase tracking-wide">Depreciación (línea recta)</p>
            <p className="text-lg font-bold text-amber-700 mt-0.5">
              ${depreciacionAnual.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / año
            </p>
            <p className="text-xs text-amber-500">
              ${(depreciacionAnual / 12).toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} / mes
            </p>
          </div>
        )}
      </div>

      <Separator />

      {/* === DOCUMENTOS DE SOPORTE === */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Documentos de soporte</p>
        <div className="grid grid-cols-1 gap-2">
          {DOCS_CAMPOS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
              <Checkbox
                checked={!!form[key]}
                onCheckedChange={v => setForm(p => ({ ...p, [key]: !!v }))}
                className="rounded"
              />
              <span className="text-sm text-slate-700">{label}</span>
            </label>
          ))}
        </div>
      </div>

      <Separator />

      {/* === CARGA DE ARCHIVOS === */}
      <div>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Archivos del equipo</p>

        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-200 rounded-xl p-4 text-center cursor-pointer hover:border-teal-400 hover:bg-teal-50/30 transition-colors"
        >
          {uploadingFile
            ? <div className="flex items-center justify-center gap-2 text-teal-600"><Loader2 className="w-4 h-4 animate-spin" /><span className="text-sm">Subiendo archivo...</span></div>
            : <div className="flex items-center justify-center gap-2 text-slate-400"><Upload className="w-4 h-4" /><span className="text-sm">Haz clic para subir un archivo</span></div>
          }
        </div>
        <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload} />

        {(form.archivos_documentos || []).length > 0 && (
          <div className="mt-3 space-y-2">
            {(form.archivos_documentos || []).map((archivo, idx) => (
              <div key={idx} className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg border border-slate-100">
                <FileText className="w-4 h-4 text-teal-500 shrink-0" />
                <span className="text-sm text-slate-700 flex-1 truncate">{archivo.nombre}</span>
                <span className="text-xs text-slate-400">{archivo.fecha_subida}</span>
                <a href={archivo.url} target="_blank" rel="noopener noreferrer" className="p-1 hover:text-teal-600 text-slate-400">
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button type="button" onClick={() => eliminarArchivo(idx)} className="p-1 hover:text-red-500 text-slate-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl">Cancelar</Button>
        <Button type="submit" disabled={isSaving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
        </Button>
      </div>
    </form>
  );
}