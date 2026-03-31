import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Loader2, Save, ArrowLeft, Layers, DollarSign, Clock, Hash, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import SesionesSection from "../components/services/SesionesSection";

const TIPO_COLORS = {
  Corporal: "bg-blue-100 text-blue-700",
  Facial: "bg-rose-100 text-rose-700",
  Medico: "bg-purple-100 text-purple-700",
  Bienestar: "bg-green-100 text-green-700",
  Otro: "bg-slate-100 text-slate-700"
};

const EMPTY_FORM = { nombre: "", descripcion: "", tipo_servicio: "", precio: "", duracion_minutos: "", numero_sesiones: "" };

export default function Services() {
  const queryClient = useQueryClient();
  const [view, setView] = useState("list"); // "list" | "form" | "detail"
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteId, setDeleteId] = useState(null);

  const { data: servicios = [], isLoading } = useQuery({
    queryKey: ["servicios"],
    queryFn: () => base44.entities.Servicio.list("-created_date")
  });

  const { data: allSesiones = [] } = useQuery({
    queryKey: ["all_sesiones"],
    queryFn: () => base44.entities.SesionServicio.list(),
    enabled: view === "detail"
  });

  const { data: allComponentes = [] } = useQuery({
    queryKey: ["componentes"],
    queryFn: () => base44.entities.ComponenteSesion.list(),
    enabled: view === "detail"
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Servicio.create(data),
    onSuccess: (newServicio) => {
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
      toast.success("Servicio creado");
      setSelected(newServicio);
      setView("detail");
    },
    onError: () => toast.error("Error al guardar servicio")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Servicio.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
      toast.success("Servicio eliminado");
      setDeleteId(null);
    },
    onError: () => toast.error("Error al eliminar")
  });

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.nombre || !form.tipo_servicio) { toast.error("Nombre y tipo son obligatorios"); return; }
    createMutation.mutate({
      ...form,
      precio: form.precio ? parseFloat(form.precio) : undefined,
      duracion_minutos: form.duracion_minutos ? parseInt(form.duracion_minutos) : undefined,
      numero_sesiones: form.numero_sesiones ? parseInt(form.numero_sesiones) : undefined
    });
  };

  const getCostoTotal = (servicioId) => {
    const sIds = allSesiones.filter(s => s.servicio_id === servicioId).map(s => s.id);
    return allComponentes
      .filter(c => sIds.includes(c.sesion_id))
      .reduce((sum, c) => sum + (c.cantidad ?? 0) * (c.valor_unitario ?? 0), 0);
  };

  const fmt = (n) => n != null ? new Intl.NumberFormat("es-CO").format(n) : "-";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/20 p-4 md:p-6 lg:p-8">
      <AnimatePresence mode="wait">
        {/* LIST VIEW */}
        {view === "list" && (
          <motion.div key="list" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                  <Layers className="w-6 h-6 text-teal-600" /> Servicios
                </h1>
                <p className="text-sm text-slate-500 mt-1">Gestiona los servicios y sus sesiones</p>
              </div>
              <Button onClick={() => { setForm(EMPTY_FORM); setView("form"); }} className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" /> Nuevo Servicio
              </Button>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>
            ) : servicios.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-16 text-center">
                <Layers className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-400">No hay servicios registrados</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="text-left py-3 px-5 text-sm font-semibold text-slate-600">Nombre</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-slate-600">Tipo</th>
                      <th className="text-right py-3 px-4 text-sm font-semibold text-slate-600">Precio</th>
                      <th className="text-right py-3 px-4 text-sm font-semibold text-slate-600 hidden md:table-cell">Sesiones</th>
                      <th className="py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {servicios.map((s) => (
                      <tr key={s.id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => { setSelected(s); setView("detail"); }}>
                        <td className="py-3.5 px-5">
                          <p className="font-medium text-slate-800">{s.nombre}</p>
                          {s.descripcion && <p className="text-xs text-slate-400 truncate max-w-xs">{s.descripcion}</p>}
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge className={TIPO_COLORS[s.tipo_servicio] || "bg-slate-100 text-slate-700"}>{s.tipo_servicio}</Badge>
                        </td>
                        <td className="text-right py-3.5 px-4 font-semibold text-slate-800">{s.precio ? `$${fmt(s.precio)}` : "-"}</td>
                        <td className="text-right py-3.5 px-4 text-slate-600 hidden md:table-cell">{s.numero_sesiones ?? "-"}</td>
                        <td className="py-3.5 px-4 text-right">
                          <button onClick={(e) => { e.stopPropagation(); setDeleteId(s.id); }} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Delete confirm */}
            {deleteId && (
              <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
                  <h3 className="font-semibold text-slate-800 mb-2">¿Eliminar servicio?</h3>
                  <p className="text-sm text-slate-500 mb-4">Esta acción no se puede deshacer.</p>
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" onClick={() => setDeleteId(null)} className="rounded-xl">Cancelar</Button>
                    <Button onClick={() => deleteMutation.mutate(deleteId)} disabled={deleteMutation.isPending} className="bg-red-500 hover:bg-red-600 text-white rounded-xl">
                      {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null} Eliminar
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* FORM VIEW */}
        {view === "form" && (
          <motion.div key="form" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <button onClick={() => setView("list")} className="flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-6 text-sm font-medium transition-colors">
              <ArrowLeft className="w-4 h-4" /> Volver a servicios
            </button>
            <div className="max-w-2xl">
              <h2 className="text-xl font-bold text-slate-800 mb-6">Nuevo Servicio</h2>
              <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
                <div>
                  <Label>Nombre *</Label>
                  <Input value={form.nombre} onChange={(e) => setForm(p => ({ ...p, nombre: e.target.value }))} placeholder="Ej: Tratamiento reductivo" className="mt-1 rounded-xl" />
                </div>
                <div>
                  <Label>Descripción</Label>
                  <Textarea value={form.descripcion} onChange={(e) => setForm(p => ({ ...p, descripcion: e.target.value }))} placeholder="Describe el servicio..." className="mt-1 rounded-xl" rows={3} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Tipo de servicio *</Label>
                    <Select value={form.tipo_servicio} onValueChange={(v) => setForm(p => ({ ...p, tipo_servicio: v }))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>
                        {["Corporal","Facial","Medico","Bienestar","Otro"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Precio</Label>
                    <Input type="number" value={form.precio} onChange={(e) => setForm(p => ({ ...p, precio: e.target.value }))} placeholder="0" className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Duración total (min)</Label>
                    <Input type="number" value={form.duracion_minutos} onChange={(e) => setForm(p => ({ ...p, duracion_minutos: e.target.value }))} placeholder="60" className="mt-1 rounded-xl" />
                  </div>
                  <div>
                    <Label>Número de sesiones</Label>
                    <Input type="number" value={form.numero_sesiones} onChange={(e) => setForm(p => ({ ...p, numero_sesiones: e.target.value }))} placeholder="1" className="mt-1 rounded-xl" />
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => setView("list")} className="rounded-xl">Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending} className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                    {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Guardar y configurar sesiones
                  </Button>
                </div>
              </form>
            </div>
          </motion.div>
        )}

        {/* DETAIL VIEW */}
        {view === "detail" && selected && (
          <motion.div key="detail" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <button onClick={() => setView("list")} className="flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-6 text-sm font-medium transition-colors">
              <ArrowLeft className="w-4 h-4" /> Volver a servicios
            </button>

            {/* Header */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mb-6">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h2 className="text-xl font-bold text-slate-800">{selected.nombre}</h2>
                    <Badge className={TIPO_COLORS[selected.tipo_servicio] || "bg-slate-100 text-slate-700"}>{selected.tipo_servicio}</Badge>
                  </div>
                  {selected.descripcion && <p className="text-slate-500 text-sm">{selected.descripcion}</p>}
                </div>
                <div className="flex items-center gap-6 text-right">
                  {selected.precio && (
                    <div>
                      <div className="flex items-center gap-1 text-xs text-slate-400 justify-end"><DollarSign className="w-3 h-3" />Precio</div>
                      <p className="font-bold text-slate-800">${fmt(selected.precio)}</p>
                    </div>
                  )}
                  {selected.duracion_minutos && (
                    <div>
                      <div className="flex items-center gap-1 text-xs text-slate-400 justify-end"><Clock className="w-3 h-3" />Duración</div>
                      <p className="font-bold text-slate-800">{selected.duracion_minutos} min</p>
                    </div>
                  )}
                  {selected.numero_sesiones && (
                    <div>
                      <div className="flex items-center gap-1 text-xs text-slate-400 justify-end"><Hash className="w-3 h-3" />Sesiones</div>
                      <p className="font-bold text-slate-800">{selected.numero_sesiones}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Costo total calculado */}
              {view === "detail" && (
                <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
                  <div className="bg-teal-50 rounded-xl px-4 py-2 text-right">
                    <p className="text-xs text-teal-600 font-medium">Costo total del servicio</p>
                    <p className="text-xl font-bold text-teal-700">${fmt(getCostoTotal(selected.id))}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <SesionesSection servicioId={selected.id} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}