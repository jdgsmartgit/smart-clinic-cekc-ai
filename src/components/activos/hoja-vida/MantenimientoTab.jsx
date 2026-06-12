import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Plus, Wrench, Paperclip, ExternalLink, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

const TIPOS = ["Preventivo", "Correctivo", "Calibración", "Limpieza técnica", "Verificación"];
const RESULTADOS = ["Operativo", "Operativo con observaciones", "Suspendido", "Requiere reparación"];
const RESULTADO_COLORS = {
  "Operativo": "bg-green-100 text-green-700",
  "Operativo con observaciones": "bg-yellow-100 text-yellow-700",
  "Suspendido": "bg-red-100 text-red-700",
  "Requiere reparación": "bg-orange-100 text-orange-700",
};
const TIPO_COLORS = {
  "Preventivo": "bg-blue-100 text-blue-700",
  "Correctivo": "bg-red-100 text-red-700",
  "Calibración": "bg-purple-100 text-purple-700",
  "Limpieza técnica": "bg-teal-100 text-teal-700",
  "Verificación": "bg-slate-100 text-slate-700",
};

const emptyForm = { fecha: "", tipo: "Preventivo", motivo: "", descripcion: "", tecnico: "", proveedor: "", costo: "", resultado: "Operativo", proximo_mantenimiento: "", evidencias: [] };

export default function MantenimientoTab({ activo }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileRef = useRef(null);

  const { data: bitacora = [], isLoading } = useQuery({
    queryKey: ["mantenimiento", activo.id],
    queryFn: () => base44.entities.BitacoraMantenimiento.filter({ activo_fijo_id: activo.id }, "-fecha"),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.BitacoraMantenimiento.create({ ...data, activo_fijo_id: activo.id, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mantenimiento", activo.id] });
      toast.success("Mantenimiento registrado");
      setShowForm(false);
      setForm(emptyForm);
    },
    onError: () => toast.error("Error al registrar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.BitacoraMantenimiento.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mantenimiento", activo.id] })
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(p => ({ ...p, evidencias: [...(p.evidencias || []), { nombre: file.name, url: file_url, tipo: file.type, fecha_subida: new Date().toISOString().slice(0, 10) }] }));
      toast.success("Archivo subido");
    } catch { toast.error("Error al subir"); }
    finally { setUploadingFile(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-800">Mantenimiento</h3>
          {activo.proximo_mantenimiento && (
            <p className="text-xs text-slate-500 mt-0.5">Próximo: <span className="font-medium text-teal-600">{activo.proximo_mantenimiento}</span></p>
          )}
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5" size="sm">
          <Plus className="w-3.5 h-3.5" /> Registrar
        </Button>
      </div>

      {isLoading
        ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
        : bitacora.length === 0
          ? <div className="text-center py-12 text-slate-400"><Wrench className="w-10 h-10 mx-auto mb-2 text-slate-200" /><p className="text-sm">Sin registros de mantenimiento</p></div>
          : (
            <div className="space-y-3">
              {bitacora.map((m) => (
                <div key={m.id} className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-700">{m.fecha}</span>
                      <Badge className={`text-xs ${TIPO_COLORS[m.tipo] || "bg-slate-100 text-slate-600"}`}>{m.tipo}</Badge>
                      {m.resultado && <Badge className={`text-xs ${RESULTADO_COLORS[m.resultado] || ""}`}>{m.resultado}</Badge>}
                    </div>
                    <button onClick={() => deleteMutation.mutate(m.id)} className="text-slate-300 hover:text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                  {m.motivo && <p className="text-xs font-medium text-slate-600 mt-2">{m.motivo}</p>}
                  {m.descripcion && <p className="text-xs text-slate-500 mt-1">{m.descripcion}</p>}
                  <div className="flex flex-wrap gap-3 mt-3 text-xs text-slate-500">
                    {m.tecnico && <span>Técnico: <span className="font-medium text-slate-700">{m.tecnico}</span></span>}
                    {m.proveedor && <span>Proveedor: <span className="font-medium text-slate-700">{m.proveedor}</span></span>}
                    {m.costo > 0 && <span>Costo: <span className="font-medium text-slate-700">${Number(m.costo).toLocaleString("es-CO")}</span></span>}
                    {m.proximo_mantenimiento && <span>Próximo: <span className="font-medium text-teal-600">{m.proximo_mantenimiento}</span></span>}
                  </div>
                  {(m.evidencias || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {m.evidencias.map((ev, i) => (
                        <a key={i} href={ev.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-teal-600 hover:bg-teal-50">
                          <Paperclip className="w-3 h-3" />{ev.nombre}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
      }

      <Dialog open={showForm} onOpenChange={o => { if (!o) { setShowForm(false); setForm(emptyForm); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Registrar Mantenimiento</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); createMutation.mutate({ ...form, costo: Number(form.costo) || 0 }); }} className="space-y-4 mt-2 max-h-[75vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Tipo *</Label>
                <Select value={form.tipo} onValueChange={v => setForm(p => ({ ...p, tipo: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="col-span-2"><Label>Motivo</Label><Input value={form.motivo} onChange={e => setForm(p => ({ ...p, motivo: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div className="col-span-2"><Label>Descripción</Label>
                <textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} rows={3} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
              </div>
              <div><Label>Técnico</Label><Input value={form.tecnico} onChange={e => setForm(p => ({ ...p, tecnico: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Proveedor</Label><Input value={form.proveedor} onChange={e => setForm(p => ({ ...p, proveedor: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Costo ($)</Label><Input type="number" value={form.costo} onChange={e => setForm(p => ({ ...p, costo: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Resultado</Label>
                <Select value={form.resultado} onValueChange={v => setForm(p => ({ ...p, resultado: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{RESULTADOS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="col-span-2"><Label>Próximo Mantenimiento</Label><Input type="date" value={form.proximo_mantenimiento} onChange={e => setForm(p => ({ ...p, proximo_mantenimiento: e.target.value }))} className="mt-1 rounded-xl" /></div>
            </div>
            {/* Evidencias */}
            <div>
              <Label>Evidencias</Label>
              <div onClick={() => fileRef.current?.click()} className="mt-1 border-2 border-dashed border-slate-200 rounded-xl p-3 text-center cursor-pointer hover:border-teal-400 hover:bg-teal-50/20 transition-colors">
                {uploadingFile ? <div className="flex items-center justify-center gap-2 text-teal-600 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</div>
                  : <div className="flex items-center justify-center gap-2 text-slate-400 text-sm"><Upload className="w-4 h-4" /> Adjuntar archivo</div>}
              </div>
              <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
              {(form.evidencias || []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {form.evidencias.map((ev, i) => (
                    <div key={i} className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                      <Paperclip className="w-3 h-3 text-teal-500" />{ev.nombre}
                      <button type="button" onClick={() => setForm(p => ({ ...p, evidencias: p.evidencias.filter((_, j) => j !== i) }))} className="text-slate-400 hover:text-red-500"><X className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm(emptyForm); }} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={createMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Registrar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function X({ className }) {
  return <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>;
}