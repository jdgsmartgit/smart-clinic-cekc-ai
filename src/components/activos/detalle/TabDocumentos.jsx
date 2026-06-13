import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Plus, FileText, Image, Trash2, ExternalLink, Upload, Loader2, FolderOpen, Calendar } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = [
  "Factura", "Garantía", "Manual técnico", "Manual usuario",
  "Registro INVIMA", "Certificado calibración", "Protocolo",
  "Mantenimiento", "Fotografía", "Otro"
];

const CAT_COLORS = {
  "Factura": "bg-emerald-100 text-emerald-700",
  "Garantía": "bg-blue-100 text-blue-700",
  "Manual técnico": "bg-purple-100 text-purple-700",
  "Registro INVIMA": "bg-teal-100 text-teal-700",
  "Fotografía": "bg-pink-100 text-pink-700",
  "Protocolo": "bg-orange-100 text-orange-700",
};

const emptyForm = { nombre: "", categoria: "Otro", fecha_documento: "", fecha_vencimiento: "", version: "1.0", notas: "", link_externo: "" };

export default function TabDocumentos({ activoId, activoNombre }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const { config } = useRegional();
  const [showDrawer, setShowDrawer] = useState(false);
  const [dForm, setDForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [fileData, setFileData] = useState(null);
  const [filterCat, setFilterCat] = useState("Todos");
  const fileRef = useRef(null);

  const { data: documentos = [], isLoading } = useQuery({
    queryKey: ["documentos_activo", activoId],
    queryFn: () => base44.entities.DocumentoActivo.filter({ activo_id: activoId }),
    enabled: !!activoId,
  });

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFileData({ url: file_url, nombre_archivo: file.name, tipo_mime: file.type, tamano_kb: Math.round(file.size / 1024) });
      if (!dForm.nombre) setDForm(p => ({ ...p, nombre: file.name.replace(/\.[^/.]+$/, "") }));
      toast.success("Archivo cargado");
    } catch {
      toast.error("Error al subir archivo");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const user = await base44.auth.me();
      const now = new Date().toLocaleString("es-CO", { timeZone: config.zona_horaria || "America/Bogota" }).slice(0, 16);
      // Si no hay archivo subido pero hay link externo, usar el link como url
      const docFile = fileData || (data.link_externo ? { url: data.link_externo, nombre_archivo: data.link_externo, tipo_mime: "text/url" } : null);
      return base44.entities.DocumentoActivo.create({
        ...data, ...docFile, ...scopeData(),
        activo_id: activoId, activo_nombre: activoNombre,
        creado_por: user?.full_name || user?.email, fecha_creacion: now,
        modificado_por: user?.full_name || user?.email, fecha_modificacion: now,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documentos_activo", activoId] });
      setShowDrawer(false); setDForm(emptyForm); setFileData(null);
      toast.success("Documento guardado");
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.DocumentoActivo.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documentos_activo", activoId] })
  });

  const allCats = ["Todos", ...CATEGORIAS];
  const filtered = filterCat === "Todos" ? documentos : documentos.filter(d => d.categoria === filterCat);

  const isImage = (mime) => mime?.startsWith("image/");

  if (!activoId) return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
      <FolderOpen className="w-10 h-10 text-slate-200 mx-auto mb-3" />
      <p className="text-slate-400 text-sm">Guarda el activo primero.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-700">Repositorio documental</h3>
          <p className="text-xs text-slate-400 mt-0.5">{documentos.length} documentos</p>
        </div>
        <Button onClick={() => { setDForm(emptyForm); setFileData(null); setShowDrawer(true); }}
          size="sm" className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Agregar
        </Button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {allCats.map(cat => (
          <button key={cat} onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${filterCat === cat ? "bg-teal-500 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-teal-300"}`}>
            {cat}
            {cat !== "Todos" && documentos.filter(d => d.categoria === cat).length > 0 && (
              <span className="ml-1.5 opacity-70">{documentos.filter(d => d.categoria === cat).length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Grid */}
      {isLoading
        ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-teal-400" /></div>
        : filtered.length === 0
          ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-14 text-center">
              <FolderOpen className="w-10 h-10 text-slate-200 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No hay documentos en esta categoría</p>
            </div>
          )
          : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map(doc => (
                <div key={doc.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow group">
                  {/* Preview */}
                  <div className="h-36 bg-slate-50 flex items-center justify-center border-b border-slate-100 relative">
                    {isImage(doc.tipo_mime)
                      ? <img src={doc.url} alt={doc.nombre} className="w-full h-full object-cover" />
                      : <FileText className="w-10 h-10 text-slate-200" />
                    }
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a href={doc.url} target="_blank" rel="noopener noreferrer"
                        className="w-7 h-7 bg-white rounded-lg shadow flex items-center justify-center text-slate-500 hover:text-teal-600">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button onClick={() => deleteMutation.mutate(doc.id)}
                        className="w-7 h-7 bg-white rounded-lg shadow flex items-center justify-center text-slate-400 hover:text-red-500">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-medium text-slate-700 truncate">{doc.nombre}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <Badge className={`text-xs ${CAT_COLORS[doc.categoria] || "bg-slate-100 text-slate-500"}`}>{doc.categoria}</Badge>
                      {doc.fecha_documento && (
                        <span className="text-xs text-slate-400 flex items-center gap-0.5"><Calendar className="w-3 h-3" />{doc.fecha_documento}</span>
                      )}
                    </div>
                    {doc.fecha_vencimiento && (
                      <p className="text-xs text-amber-500 mt-1">Vence: {doc.fecha_vencimiento}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
      }

      {/* Drawer */}
      <Sheet open={showDrawer} onOpenChange={setShowDrawer}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Agregar documento</SheetTitle></SheetHeader>
          <div className="mt-6 space-y-4">
            {/* Drop zone */}
            <div
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${fileData ? "border-teal-300 bg-teal-50" : "border-slate-200 hover:border-teal-300 hover:bg-teal-50/30"}`}
            >
              {uploading
                ? <div className="flex flex-col items-center gap-2 text-teal-500"><Loader2 className="w-6 h-6 animate-spin" /><span className="text-sm">Subiendo...</span></div>
                : fileData
                  ? <div className="flex flex-col items-center gap-1"><FileText className="w-8 h-8 text-teal-500" /><p className="text-sm font-medium text-teal-700">{fileData.nombre_archivo}</p><p className="text-xs text-teal-400">{fileData.tamano_kb} KB</p></div>
                  : <div className="flex flex-col items-center gap-2 text-slate-400"><Upload className="w-7 h-7" /><p className="text-sm">Haz clic para seleccionar archivo</p></div>
              }
            </div>
            <input ref={fileRef} type="file" className="hidden" onChange={handleFileSelect} />

            {/* Separator */}
            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-slate-200" />
              <span className="text-xs text-slate-400 font-medium">O ingresa un link</span>
              <div className="flex-1 border-t border-slate-200" />
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Link / URL del documento</Label>
              <Input
                value={dForm.link_externo}
                onChange={e => setDForm(p => ({ ...p, link_externo: e.target.value }))}
                placeholder="https://drive.google.com/..."
                className="mt-1.5 rounded-xl h-10"
              />
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Nombre del documento *</Label>
              <Input value={dForm.nombre} onChange={e => setDForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Categoría</Label>
              <Select value={dForm.categoria} onValueChange={v => setDForm(p => ({ ...p, categoria: v }))}>
                <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha documento</Label>
                <Input type="date" value={dForm.fecha_documento} onChange={e => setDForm(p => ({ ...p, fecha_documento: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-600">Fecha vencimiento</Label>
                <Input type="date" value={dForm.fecha_vencimiento} onChange={e => setDForm(p => ({ ...p, fecha_vencimiento: e.target.value }))} className="mt-1.5 rounded-xl h-10" />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowDrawer(false)} className="flex-1 rounded-xl">Cancelar</Button>
              <Button onClick={() => saveMutation.mutate(dForm)} disabled={saveMutation.isPending || !dForm.nombre || (!fileData && !dForm.link_externo)} className="flex-1 bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}