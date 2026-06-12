import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Plus, FileText, Trash2, Upload, ExternalLink, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = ["Factura", "Garantía", "Manual técnico", "Manual usuario", "Registro INVIMA", "Mantenimiento", "Calibración", "Protocolo de limpieza", "Evidencia fotográfica", "Otro"];

const CAT_COLORS = {
  "Factura": "bg-green-100 text-green-700",
  "Garantía": "bg-blue-100 text-blue-700",
  "Registro INVIMA": "bg-purple-100 text-purple-700",
  "Mantenimiento": "bg-yellow-100 text-yellow-700",
  "Calibración": "bg-orange-100 text-orange-700",
};

const emptyForm = { nombre: "", categoria: "Factura", version: "1.0", fecha_vencimiento: "", notas: "", url: "", tipo_archivo: "" };

export default function DocumentosTab({ activo }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileRef = useRef(null);

  const { data: documentos = [], isLoading } = useQuery({
    queryKey: ["documentos_activo", activo.id],
    queryFn: () => base44.entities.DocumentoActivo.filter({ activo_fijo_id: activo.id }, "-created_date"),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.DocumentoActivo.create({ ...data, activo_fijo_id: activo.id, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documentos_activo", activo.id] });
      toast.success("Documento agregado");
      setShowForm(false);
      setForm(emptyForm);
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.DocumentoActivo.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documentos_activo", activo.id] })
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(p => ({ ...p, url: file_url, nombre: p.nombre || file.name, tipo_archivo: file.type, fecha_subida: new Date().toISOString().slice(0, 10) }));
      toast.success("Archivo subido");
    } catch { toast.error("Error al subir"); }
    finally { setUploadingFile(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const isExpiringSoon = (fecha) => {
    if (!fecha) return false;
    const diff = (new Date(fecha) - new Date()) / (1000 * 60 * 60 * 24);
    return diff <= 30 && diff >= 0;
  };
  const isExpired = (fecha) => fecha && new Date(fecha) < new Date();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800">Documentos</h3>
        <Button onClick={() => setShowForm(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5" size="sm">
          <Plus className="w-3.5 h-3.5" /> Agregar
        </Button>
      </div>

      {isLoading
        ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
        : documentos.length === 0
          ? <div className="text-center py-12 text-slate-400"><FileText className="w-10 h-10 mx-auto mb-2 text-slate-200" /><p className="text-sm">Sin documentos cargados</p></div>
          : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {documentos.map((doc) => (
                <div key={doc.id} className={`bg-white border rounded-2xl p-4 shadow-sm flex flex-col gap-2 ${isExpired(doc.fecha_vencimiento) ? "border-red-200 bg-red-50/30" : isExpiringSoon(doc.fecha_vencimiento) ? "border-yellow-200 bg-yellow-50/20" : "border-slate-100"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-teal-500 shrink-0" />
                      <p className="text-sm font-medium text-slate-800 truncate">{doc.nombre}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {doc.url && (
                        <a href={doc.url} target="_blank" rel="noopener noreferrer" className="p-1 text-teal-500 hover:text-teal-700"><ExternalLink className="w-3.5 h-3.5" /></a>
                      )}
                      <button onClick={() => deleteMutation.mutate(doc.id)} className="p-1 text-slate-300 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge className={`text-xs ${CAT_COLORS[doc.categoria] || "bg-slate-100 text-slate-600"}`}>{doc.categoria}</Badge>
                    {doc.version && <Badge className="text-xs bg-slate-100 text-slate-500">v{doc.version}</Badge>}
                  </div>
                  {doc.fecha_vencimiento && (
                    <div className={`flex items-center gap-1 text-xs ${isExpired(doc.fecha_vencimiento) ? "text-red-600 font-medium" : isExpiringSoon(doc.fecha_vencimiento) ? "text-yellow-600" : "text-slate-500"}`}>
                      <AlertCircle className="w-3 h-3" />
                      Vence: {doc.fecha_vencimiento} {isExpired(doc.fecha_vencimiento) ? "(VENCIDO)" : isExpiringSoon(doc.fecha_vencimiento) ? "(próximo)" : ""}
                    </div>
                  )}
                  {doc.notas && <p className="text-xs text-slate-500">{doc.notas}</p>}
                </div>
              ))}
            </div>
          )
      }

      <Dialog open={showForm} onOpenChange={o => { if (!o) { setShowForm(false); setForm(emptyForm); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Agregar Documento</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); createMutation.mutate({ ...form, fecha_subida: new Date().toISOString().slice(0, 10) }); }} className="space-y-4 mt-2">
            <div>
              <Label>Subir Archivo</Label>
              <div onClick={() => fileRef.current?.click()} className={`mt-1 border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${form.url ? "border-teal-400 bg-teal-50/30" : "border-slate-200 hover:border-teal-400 hover:bg-teal-50/20"}`}>
                {uploadingFile ? <div className="flex items-center justify-center gap-2 text-teal-600 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</div>
                  : form.url ? <div className="flex items-center justify-center gap-2 text-teal-600 text-sm"><FileText className="w-4 h-4" /> Archivo cargado ✓</div>
                  : <div className="flex items-center justify-center gap-2 text-slate-400 text-sm"><Upload className="w-4 h-4" /> Haz clic para subir</div>}
              </div>
              <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
            </div>
            <div><Label>Nombre del documento *</Label><Input required value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label>Categoría</Label>
              <Select value={form.categoria} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Versión</Label><Input value={form.version} onChange={e => setForm(p => ({ ...p, version: e.target.value }))} className="mt-1 rounded-xl" placeholder="1.0" /></div>
              <div><Label>Fecha Vencimiento</Label><Input type="date" value={form.fecha_vencimiento} onChange={e => setForm(p => ({ ...p, fecha_vencimiento: e.target.value }))} className="mt-1 rounded-xl" /></div>
            </div>
            <div><Label>Notas</Label><Input value={form.notas} onChange={e => setForm(p => ({ ...p, notas: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm(emptyForm); }} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={createMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}