import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Plus, AlertTriangle, Paperclip, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";

const TIPOS = ["Falla técnica", "Daño eléctrico", "Mal uso", "Garantía", "Cambio de pieza", "Bioseguridad"];
const ESTADOS_R = ["Abierto", "En proceso", "Resuelto", "Cerrado"];
const ESTADO_COLORS = {
  "Abierto": "bg-red-100 text-red-700",
  "En proceso": "bg-yellow-100 text-yellow-700",
  "Resuelto": "bg-green-100 text-green-700",
  "Cerrado": "bg-slate-100 text-slate-500",
};
const TIPO_COLORS = {
  "Falla técnica": "bg-orange-100 text-orange-700",
  "Daño eléctrico": "bg-red-100 text-red-700",
  "Mal uso": "bg-yellow-100 text-yellow-700",
  "Garantía": "bg-blue-100 text-blue-700",
  "Cambio de pieza": "bg-purple-100 text-purple-700",
  "Bioseguridad": "bg-teal-100 text-teal-700",
};

const emptyForm = { fecha: "", tipo: "Falla técnica", descripcion: "", impacto_operacion: "", accion_tomada: "", responsable: "", estado_resolucion: "Abierto", evidencia: [] };

export default function IncidentesTab({ activo }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileRef = useRef(null);

  const { data: incidentes = [], isLoading } = useQuery({
    queryKey: ["incidentes", activo.id],
    queryFn: () => base44.entities.IncidenteActivo.filter({ activo_fijo_id: activo.id }, "-fecha"),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.IncidenteActivo.create({ ...data, activo_fijo_id: activo.id, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incidentes", activo.id] });
      toast.success("Incidente registrado");
      setShowForm(false);
      setForm(emptyForm);
    },
    onError: () => toast.error("Error al registrar")
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.IncidenteActivo.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["incidentes", activo.id] })
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.IncidenteActivo.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["incidentes", activo.id] })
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
          <h3 className="text-base font-semibold text-slate-800">Incidentes y Novedades</h3>
          {incidentes.filter(i => i.estado_resolucion === "Abierto").length > 0 && (
            <p className="text-xs text-red-500 mt-0.5 font-medium">{incidentes.filter(i => i.estado_resolucion === "Abierto").length} incidente(s) abierto(s)</p>
          )}
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-red-500 hover:bg-red-600 text-white rounded-xl gap-1.5" size="sm">
          <Plus className="w-3.5 h-3.5" /> Registrar
        </Button>
      </div>

      {isLoading
        ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-teal-500" /></div>
        : incidentes.length === 0
          ? <div className="text-center py-12 text-slate-400"><AlertTriangle className="w-10 h-10 mx-auto mb-2 text-slate-200" /><p className="text-sm">Sin incidentes registrados</p></div>
          : (
            <div className="space-y-3">
              {incidentes.map((inc) => (
                <div key={inc.id} className={`bg-white border rounded-2xl p-4 shadow-sm ${inc.estado_resolucion === "Abierto" ? "border-red-200" : "border-slate-100"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-700">{inc.fecha}</span>
                      <Badge className={`text-xs ${TIPO_COLORS[inc.tipo] || ""}`}>{inc.tipo}</Badge>
                      <Badge className={`text-xs ${ESTADO_COLORS[inc.estado_resolucion] || ""}`}>{inc.estado_resolucion}</Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      {inc.estado_resolucion === "Abierto" && (
                        <button onClick={() => updateMutation.mutate({ id: inc.id, data: { estado_resolucion: "Resuelto" } })} className="text-xs bg-green-50 text-green-600 border border-green-200 rounded-lg px-2 py-1 hover:bg-green-100">
                          Resolver
                        </button>
                      )}
                      <button onClick={() => deleteMutation.mutate(inc.id)} className="text-slate-300 hover:text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  {inc.descripcion && <p className="text-xs text-slate-600 mt-2">{inc.descripcion}</p>}
                  {inc.impacto_operacion && <p className="text-xs text-slate-500 mt-1">Impacto: <span className="font-medium">{inc.impacto_operacion}</span></p>}
                  {inc.accion_tomada && <p className="text-xs text-slate-500 mt-0.5">Acción: <span className="font-medium">{inc.accion_tomada}</span></p>}
                  {inc.responsable && <p className="text-xs text-slate-500 mt-0.5">Responsable: <span className="font-medium">{inc.responsable}</span></p>}
                  {(inc.evidencia || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {inc.evidencia.map((ev, i) => (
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
          <DialogHeader><DialogTitle>Registrar Incidente</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); createMutation.mutate(form); }} className="space-y-4 mt-2 max-h-[75vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Fecha *</Label><Input required type="date" value={form.fecha} onChange={e => setForm(p => ({ ...p, fecha: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Tipo *</Label>
                <Select value={form.tipo} onValueChange={v => setForm(p => ({ ...p, tipo: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="col-span-2"><Label>Descripción</Label>
                <textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} rows={3} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
              </div>
              <div className="col-span-2"><Label>Impacto en Operación</Label><Input value={form.impacto_operacion} onChange={e => setForm(p => ({ ...p, impacto_operacion: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div className="col-span-2"><Label>Acción Tomada</Label><Input value={form.accion_tomada} onChange={e => setForm(p => ({ ...p, accion_tomada: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Responsable</Label><Input value={form.responsable} onChange={e => setForm(p => ({ ...p, responsable: e.target.value }))} className="mt-1 rounded-xl" /></div>
              <div><Label>Estado</Label>
                <Select value={form.estado_resolucion} onValueChange={v => setForm(p => ({ ...p, estado_resolucion: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{ESTADOS_R.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
              </div>
            </div>
            <div>
              <Label>Evidencia</Label>
              <div onClick={() => fileRef.current?.click()} className="mt-1 border-2 border-dashed border-slate-200 rounded-xl p-3 text-center cursor-pointer hover:border-red-300 hover:bg-red-50/20 transition-colors">
                {uploadingFile ? <div className="flex items-center justify-center gap-2 text-red-500 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</div>
                  : <div className="flex items-center justify-center gap-2 text-slate-400 text-sm"><Upload className="w-4 h-4" /> Adjuntar evidencia</div>}
              </div>
              <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); setForm(emptyForm); }} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={createMutation.isPending} className="bg-red-500 hover:bg-red-600 text-white rounded-xl">
                {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Registrar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}