import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Plus, Droplets, Paperclip, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";

const DESINFECTANTES = ["Alcohol 70%", "Hipoclorito", "Amonio cuaternario", "Glutaraldehído", "Benzaldina", "Jabón enzimático", "Otro"];
const METODOS = ["Limpieza en seco", "Limpieza húmeda", "Desinfección de alto nivel", "Desinfección de nivel intermedio", "Esterilización"];

const emptyForm = { fecha: "", realizado_por: "", producto_usado: "", metodo_limpieza: "", observaciones: "", evidencia: [] };

export default function LimpiezaTab({ activo }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileRef = useRef(null);

  const { data: bitacora = [], isLoading } = useQuery({
    queryKey: ["limpieza", activo.id],
    queryFn: () => base44.entities.BitacoraLimpieza.filter({ activo_fijo_id: activo.id }, "-fecha"),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.BitacoraLimpieza.create({ ...data, activo_fijo_id: activo.id, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["limpieza", activo.id] });
      toast.success("Limpieza registrada");
      setShowForm(false);
      setForm(emptyForm);
    },
    onError: () => toast.error("Error al registrar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.BitacoraLimpieza.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["limpieza", activo.id] })
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(p => ({ ...p, evidencia: [...(p.evidencia || []), { nombre: file.name, url: file_url, tipo: file.type, fecha_subida: new Date().toISOString().slice(0, 10) }] }));
      toast.success("Archivo subido");
    } catch { toast.error("Error al subir"); }
    finally { setUploadingFile(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-800">Limpieza y Desinfección</h3>
          <p className="text-xs text-slate-500 mt-0.5">Bitácora de bioseguridad — Auditoría SDS</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5" size="sm">
          <Plus className="w-3.5 h-3.5" /> Registrar
        </Button>
      </div>

      {/* Configuración del activo */}
      {(activo.protocolo_limpieza || activo.desinfectante || activo.frecuencia_limpieza) && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-teal-700 uppercase mb-2">Configuración del Protocolo</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
            {activo.protocolo_limpieza && <div><span className="text-teal-500">Protocolo:</span> <span className="font-medium">{activo.protocolo_limpieza}</span></div>}
            {activo.desinfectante && <div><span className="text-teal-500">Desinfectante:</span> <span className="font-medium">{activo.desinfectante}</span></div>}
            {activo.frecuencia_limpieza && <div><span className="text-teal-500">Frecuencia:</span> <span className="font-medium">{activo.frecuencia_limpieza}</span></div>}
            {activo.ultima_limpieza && <div><span className="text-teal-500">Última limpieza:</span> <span className="font-medium">{activo.ultima_limpieza}</span></div>}
          </div>
        </div>
      )}

      {isLoading
        ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
        : bitacora.length === 0
          ? <div className="text-center py-12 text-slate-400"><Droplets className="w-10 h-10 mx-auto mb-2 text-slate-200" /><p className="text-sm">Sin registros de limpieza</p></div>
          : (
            <div className="space-y-3">
              {bitacora.map((m) => (
                <div key={m.id} className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Droplets className="w-4 h-4 text-teal-500" />
                      <div>
                        <p className="text-sm font-medium text-slate-700">{m.fecha}</p>
                        <p className="text-xs text-slate-500">{m.realizado_por}</p>
                      </div>
                    </div>
                    <button onClick={() => deleteMutation.mutate(m.id)} className="text-slate-300 hover:text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-500">
                    {m.producto_usado && <span>Producto: <span className="font-medium text-slate-700">{m.producto_usado}</span></span>}
                    {m.metodo_limpieza && <span>Método: <span className="font-medium text-slate-700">{m.metodo_limpieza}</span></span>}
                  </div>
                  {m.observaciones && <p className="text-xs text-slate-500 mt-1.5">{m.observaciones}</p>}
                  {(m.evidencia || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {m.evidencia.map((ev, i) => (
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
          <DialogHeader><DialogTitle>Registrar Limpieza</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); createMutation.mutate(form); }} className="space-y-4 mt-2 max-h-[75vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Realizado por</Label><Input value={form.realizado_por} onChange={e => setForm(p => ({ ...p, realizado_por: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Producto usado</Label>
                <Select value={form.producto_usado} onValueChange={v => setForm(p => ({ ...p, producto_usado: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent>{DESINFECTANTES.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select>
              </div>
              <div><Label>Método</Label>
                <Select value={form.metodo_limpieza} onValueChange={v => setForm(p => ({ ...p, metodo_limpieza: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger><SelectContent>{METODOS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="col-span-2"><Label>Observaciones</Label>
                <textarea value={form.observaciones} onChange={e => setForm(p => ({ ...p, observaciones: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
              </div>
            </div>
            <div>
              <Label>Evidencia</Label>
              <div onClick={() => fileRef.current?.click()} className="mt-1 border-2 border-dashed border-slate-200 rounded-xl p-3 text-center cursor-pointer hover:border-teal-400 hover:bg-teal-50/20 transition-colors">
                {uploadingFile ? <div className="flex items-center justify-center gap-2 text-teal-600 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</div>
                  : <div className="flex items-center justify-center gap-2 text-slate-400 text-sm"><Upload className="w-4 h-4" /> Adjuntar archivo</div>}
              </div>
              <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
              {(form.evidencia || []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {form.evidencia.map((ev, i) => (
                    <div key={i} className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-50 border rounded-lg text-xs">
                      <Paperclip className="w-3 h-3 text-teal-500" />{ev.nombre}
                      <button type="button" onClick={() => setForm(p => ({ ...p, evidencia: p.evidencia.filter((_, j) => j !== i) }))} className="text-slate-400 hover:text-red-500"><X className="w-3 h-3" /></button>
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