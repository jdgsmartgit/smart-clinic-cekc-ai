import React, { useState, useEffect, useRef } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import {
  sumarCostoComponentes,
  resumirCostosServicio,
  persistirCostoEstandar,
  sesionProductosId,
} from "@/lib/costeoServicio";
import {
  listarServicios,
  crearServicio,
  actualizarServicio,
  cambiarEstadoServicio,
  archivarServicio,
  restaurarServicio,
  eliminarServicio,
  actualizarCostoManual,
  importarServicios,
} from "@/lib/serviciosApi";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import ImportExportButtons from "../components/ImportExportButtons";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import {
  Plus, ArrowLeft, Trash2, Pencil, Loader2, Save, ChevronDown, ChevronUp, Package, Zap, Search, X, ShoppingBag, ChevronLeft, ChevronRight, GripVertical, SlidersHorizontal, ArrowUpDown, ClipboardCheck, Stethoscope, Flower2, Sparkles, Dumbbell, Droplets, FlaskConical, CalendarCheck, Shapes, Archive, RotateCcw
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { toast } from "sonner";
import EquipoSesionFields from "@/components/services/EquipoSesionFields";
import ReporteMigracionEquipos from "@/components/services/ReporteMigracionEquipos";
import ImportarServiciosDialog from "@/components/services/ImportarServiciosDialog";

const TIPO_COLORS = {
  Corporal: "bg-blue-100 text-blue-700",
  Facial: "bg-pink-100 text-pink-700",
  Medico: "bg-red-100 text-red-700",
  Bienestar: "bg-green-100 text-green-700",
  Sueroterapia: "bg-cyan-100 text-cyan-700",
  Valoracion: "bg-violet-100 text-violet-700",
  Otro: "bg-slate-100 text-slate-700"
};

// Iconografía semántica para categorías de servicio. Las categorías nuevas
// reciben un icono genérico coherente, nunca abreviaturas del nombre.
function FemaleBodyIcon({ className }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><circle cx="12" cy="4.5" r="2.1" /><path d="M9.2 8.1c-1.3.8-2 2.1-2 3.7v2.1l1.7 1.2.7 6.4h5l.7-6.4 1.7-1.2v-2.1c0-1.6-.7-2.9-2-3.7-1.8 1-4 1-5.8 0Z" /><path d="M9.2 8.1c.5 1.2 1.4 1.8 2.8 1.8s2.3-.6 2.8-1.8M9.6 15.1l-2.4 1.8M14.4 15.1l2.4 1.8" /></svg>;
}

function FemaleFaceIcon({ className }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M5.3 10.8a6.7 6.7 0 0 1 13.4 0v3.1a6.7 6.7 0 0 1-13.4 0v-3.1Z" /><path d="M5.4 12.2c-.8-2.7-.1-5.8 2.1-7.5 2.1-1.7 5.5-2.1 8-.7 2.4 1.3 3.5 3.9 3.1 6.8-1.6-.5-2.8-1.5-3.7-2.9-1.9 2.1-5.1 3.2-9.5 3.2Z" /><path d="M9.2 14h.1M14.7 14h.1M10 17.2c1.2.8 2.8.8 4 0" /></svg>;
}

function IVBagIcon({ className }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M9 3h6M12 3v2" /><path d="M8 5h8l1 2v9a5 5 0 0 1-10 0V7l1-2Z" /><path d="M8 11h8M12 16v3M12 19v2" /><path d="M10 14h4" /></svg>;
}

function IconoTipoServicio({ nombre }) {
  const normalized = (nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const className = "w-4 h-4";
  if (/suer|suero|infusion|hidratacion intravenosa/.test(normalized)) return <IVBagIcon className={className} />;
  if (/valoracion|evaluacion|diagnost|consulta|anamnesis/.test(normalized)) return <ClipboardCheck className={className} />;
  if (/facial|rostro|piel|derm/.test(normalized)) return <FemaleFaceIcon className={className} />;
  if (/corporal|cuerpo|reductor|moldeador|anticelulit/.test(normalized)) return <FemaleBodyIcon className={className} />;
  if (/medic|clin|salud|terapia/.test(normalized)) return <Stethoscope className={className} />;
  if (/bienestar|relaj|masaje|spa/.test(normalized)) return <Flower2 className={className} />;
  if (/fitness|muscul|ejercicio|tonific/.test(normalized)) return <Dumbbell className={className} />;
  if (/desintox|detox|drenaje|linfatic/.test(normalized)) return <Droplets className={className} />;
  if (/estetic|belleza|rejuvenec|antiage/.test(normalized)) return <Sparkles className={className} />;
  if (/laboratorio|prueba|examen|analisis/.test(normalized)) return <FlaskConical className={className} />;
  if (/agenda|cita|seguimiento|control/.test(normalized)) return <CalendarCheck className={className} />;
  if (/paquete|kit|producto/.test(normalized)) return <Package className={className} />;
  return <Shapes className={className} />;
}

const fmt = (n) => n !== undefined && n !== null && !isNaN(n)
  ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n)
  : "-";

const FALLBACK_TIPOS = ["Recurso", "Equipo", "Insumo", "Otro"];

// ─── InsumoAutocomplete ────────────────────────────────────────────────────────
function InsumoAutocomplete({ value, onChange, onSelectItem, className = "" }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const ref = useRef(null);
  const listRef = useRef(null);

  const { data: inventario = [] } = useQuery({
    queryKey: ["inventario_insumos"],
    queryFn: () => base44.entities.Inventario.list("nombre")
  });

  const filtered = inventario.filter(i =>
    !value || i.nombre?.toLowerCase().includes(value.toLowerCase())
  );

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Reset active index when filtered list changes
  useEffect(() => { setActiveIndex(-1); }, [value]);

  // Scroll active item into view
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const items = listRef.current.querySelectorAll("button");
      items[activeIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex]);

  const handleKeyDown = (e) => {
    if (!open || filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex(i => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(i => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      onSelectItem(filtered[activeIndex]);
      setOpen(false);
    } else if (e.key === "Tab" && activeIndex >= 0) {
      onSelectItem(filtered[activeIndex]);
      setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <Input
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className={className}
        placeholder="Buscar insumo..."
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div ref={listRef} className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {filtered.map((i, idx) => (
            <button
              key={i.id}
              type="button"
              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${idx === activeIndex ? "bg-teal-100 text-teal-800" : "hover:bg-teal-50 hover:text-teal-700"}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={e => {
                e.preventDefault();
                onSelectItem(i);
                setOpen(false);
              }}
            >
              <span className="font-medium">{i.nombre}</span>
              {i.precio_compra ? <span className="text-slate-400 ml-2">{fmt(i.precio_compra)}</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function useTiposComponente() {
  const { data: categorias = [] } = useQuery({
    queryKey: ["categorias_componente"],
    queryFn: () => base44.entities.CategoriaComponente.list("nombre")
  });
  const activas = categorias.filter(c => c.activo !== false).map(c => c.nombre);
  return activas.length > 0 ? activas : FALLBACK_TIPOS;
}

// ─── ComponenteSesionRow ───────────────────────────────────────────────────────
function ComponenteRow({ comp, onDelete, onSaved, dragHandleProps, dragRef, dragProps, isDragging }) {
  const tiposComponente = useTiposComponente();
  const queryClient = useQueryClient();
  const { config } = useRegional();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    tipo_componente: comp.tipo_componente || "",
    nombre_componente: comp.nombre_componente || "",
    cantidad: comp.cantidad != null ? String(comp.cantidad) : "",
    valor_unitario: comp.valor_unitario != null ? String(comp.valor_unitario) : "",
    tiempo_minutos: comp.tiempo_minutos != null ? String(comp.tiempo_minutos) : "",
    activo_fijo_id: comp.activo_fijo_id || "",
  });

  const updateMutation = useMutation({
    mutationFn: (data) => data.esEquipo
      ? base44.functions.invoke("guardarComponenteEquipo", { componenteId: comp.id, sesionId: comp.sesion_id, activoFijoId: data.activo_fijo_id, cantidad: data.cantidad, tiempoMinutos: data.tiempo_minutos, configuracionRegional: config }).then((response) => response.data.componente)
      : base44.entities.ComponenteSesion.update(comp.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["componentes", comp.sesion_id] });
      queryClient.invalidateQueries({ queryKey: ["componentes_all"] });
      setEditing(false);
      onSaved?.();
      toast.success("Componente actualizado");
    }
  });

  const handleSave = () => {
    const cant = parseFloat(form.cantidad) || 0;
    const val = parseFloat(form.valor_unitario) || 0;
    if ((form.tipo_componente === "Equipo" || (form.tipo_componente === "Recurso" && form.activo_fijo_id)) && (!form.activo_fijo_id || !(Number(form.tiempo_minutos) > 0))) {
      toast.error("Seleccione un activo operativo e ingrese el tiempo de uso");
      return;
    }
    updateMutation.mutate((form.tipo_componente === "Equipo" || (form.tipo_componente === "Recurso" && form.activo_fijo_id)) ? { esEquipo: true, activo_fijo_id: form.activo_fijo_id, cantidad: cant || 1, tiempo_minutos: Number(form.tiempo_minutos) } : {
      tipo_componente: form.tipo_componente, nombre_componente: form.nombre_componente, cantidad: cant, valor_unitario: val, costo_total: cant * val, tiempo_minutos: form.tiempo_minutos ? parseFloat(form.tiempo_minutos) : undefined,
    });
  };

  if (editing) {
    return (
      <tr ref={dragRef} {...dragProps} className="border-b border-teal-100 bg-teal-50/20 text-sm">
        <td className="py-1.5 px-2"></td>
        <td className="py-1.5 px-2">
          <Select value={form.tipo_componente} onValueChange={v => setForm(p => ({ ...p, tipo_componente: v }))}>
            <SelectTrigger className="h-7 text-xs rounded-lg w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{tiposComponente.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </td>
        <td className="py-1.5 px-2">
          {form.tipo_componente === "Equipo" || (form.tipo_componente === "Recurso" && form.activo_fijo_id) ? <EquipoSesionFields form={form} onChange={(updates) => setForm(p => ({ ...p, ...updates }))} /> : form.tipo_componente === "Insumo" ? (
            <InsumoAutocomplete value={form.nombre_componente} onChange={v => setForm(p => ({ ...p, nombre_componente: v }))} onSelectItem={i => setForm(p => ({ ...p, nombre_componente: i.nombre, valor_unitario: i.precio_compra != null ? String(i.precio_compra) : p.valor_unitario }))} className="h-7 text-xs rounded-lg" />
          ) : <Input value={form.nombre_componente} onChange={e => setForm(p => ({ ...p, nombre_componente: e.target.value }))} className="h-7 text-xs rounded-lg" />}
        </td>
        <td className="py-1.5 px-2">
          <Input type="number" step="0.01" value={form.cantidad} onChange={e => setForm(p => ({ ...p, cantidad: e.target.value }))} className="h-7 text-xs rounded-lg text-right w-20" />
        </td>
        <td className="py-1.5 px-2">
          <Input type="number" value={form.valor_unitario} onChange={e => setForm(p => ({ ...p, valor_unitario: e.target.value }))} className="h-7 text-xs rounded-lg text-right w-24" />
        </td>
        <td className="py-1.5 px-2 text-right text-xs font-semibold text-teal-700">
          {fmt((parseFloat(form.cantidad) || 0) * (parseFloat(form.valor_unitario) || 0))}
        </td>
        <td className="py-1.5 px-2">
          <Input type="number" value={form.tiempo_minutos} onChange={e => setForm(p => ({ ...p, tiempo_minutos: e.target.value }))} className="h-7 text-xs rounded-lg text-right w-16" />
        </td>
        <td className="py-1.5 px-2 text-right">
          <div className="flex gap-1 justify-end">
            <Button size="sm" onClick={handleSave} disabled={updateMutation.isPending} className="h-7 px-2 text-xs bg-teal-500 hover:bg-teal-600 text-white rounded-lg">
              {updateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)} className="h-7 px-2 text-xs rounded-lg">✕</Button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr
      ref={dragRef}
      {...dragProps}
      className={`border-b border-slate-50 text-sm group ${isDragging ? "bg-teal-50 shadow-md" : "hover:bg-slate-50"}`}
    >
      <td className="py-2 px-2 w-6">
        <span {...dragHandleProps} className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 flex items-center justify-center">
          <GripVertical className="w-3.5 h-3.5" />
        </span>
      </td>
      <td className="py-2 px-3"><Badge className={`text-xs ${TIPO_COLORS[comp.tipo_componente] || "bg-slate-100 text-slate-700"}`}>{comp.tipo_componente}</Badge></td>
      <td className="py-2 px-3 font-medium text-slate-700">{comp.nombre_componente}</td>
      <td className="py-2 px-3 text-right">{comp.cantidad}</td>
      <td className="py-2 px-3 text-right">{fmt(comp.valor_unitario)}</td>
      <td className="py-2 px-3 text-right font-semibold text-teal-700">{fmt(comp.costo_total)}</td>
      <td className="py-2 px-3 text-right">{comp.tiempo_minutos ? `${comp.tiempo_minutos} min` : "-"}</td>
      <td className="py-2 px-3 text-right">
        <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => setEditing(true)} className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-teal-600">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => onDelete(comp.id)} className="p-1 hover:bg-red-50 rounded text-slate-400 hover:text-red-500">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── SesionCard ───────────────────────────────────────────────────────────────
function SesionCard({ sesion, onDeleteSesion }) {
  const tiposComponente = useTiposComponente();
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const { config } = useRegional();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [expanded, setExpanded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ tipo_componente: "", nombre_componente: "", cantidad: "", valor_unitario: "", tiempo_minutos: "", activo_fijo_id: "" });
  const [orderedIds, setOrderedIds] = useState(null);

  const { data: componentes = [] } = useQuery({
    queryKey: ["componentes", sesion.id],
    queryFn: () => base44.entities.ComponenteSesion.filter({ sesion_id: sesion.id })
  });

  // Ordered list: use local order if set, otherwise original
  const orderedComponentes = orderedIds
    ? [...componentes].sort((a, b) => {
        const ia = orderedIds.indexOf(a.id);
        const ib = orderedIds.indexOf(b.id);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      })
    : componentes;

  const handleDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const items = Array.from(orderedComponentes);
    const [moved] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, moved);
    setOrderedIds(items.map(i => i.id));
  };

  const addMutation = useMutation({
    mutationFn: (data) => data.esEquipo
      ? base44.functions.invoke("guardarComponenteEquipo", { sesionId: sesion.id, activoFijoId: data.activo_fijo_id, cantidad: data.cantidad, tiempoMinutos: data.tiempo_minutos, configuracionRegional: config }).then((response) => response.data.componente)
      : base44.entities.ComponenteSesion.create({ ...data, ...tenantScope }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["componentes", sesion.id] });
      queryClient.invalidateQueries({ queryKey: ["componentes_all"] });
      setShowForm(false);
      setForm({ tipo_componente: "", nombre_componente: "", cantidad: "", valor_unitario: "", tiempo_minutos: "", activo_fijo_id: "" });
      toast.success("Componente agregado");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ComponenteSesion.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["componentes", sesion.id] });
      queryClient.invalidateQueries({ queryKey: ["componentes_all"] });
    }
  });

  const handleAdd = (e) => {
    e.preventDefault();
    const cant = parseFloat(form.cantidad) || 0;
    const val = parseFloat(form.valor_unitario) || 0;
    if (form.tipo_componente === "Equipo") {
      if (!form.activo_fijo_id || !(Number(form.tiempo_minutos) > 0)) { toast.error("Seleccione un activo operativo e ingrese el tiempo de uso"); return; }
      addMutation.mutate({ esEquipo: true, activo_fijo_id: form.activo_fijo_id, cantidad: cant || 1, tiempo_minutos: Number(form.tiempo_minutos) });
      return;
    }
    addMutation.mutate({ sesion_id: sesion.id, tipo_componente: form.tipo_componente, nombre_componente: form.nombre_componente, cantidad: cant, valor_unitario: val, costo_total: cant * val, tiempo_minutos: form.tiempo_minutos ? parseFloat(form.tiempo_minutos) : undefined });
  };

  const totalSesion = sumarCostoComponentes(componentes);

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <div
        className="flex items-center justify-between px-4 py-3 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <span className="w-7 h-7 rounded-full bg-teal-100 text-teal-700 text-sm font-bold flex items-center justify-center">{sesion.numero_sesion}</span>
          <span className="font-medium text-slate-700">{sesion.nombre_sesion || `Sesión ${sesion.numero_sesion}`}</span>
          {sesion.duracion_minutos && <span className="text-xs text-slate-400">{sesion.duracion_minutos} min</span>}
        </div>
        <div className="flex items-center gap-3">
          {totalSesion > 0 && <span className="text-sm font-semibold text-teal-700">{fmt(totalSesion)}</span>}
          <button onClick={(e) => { e.stopPropagation(); onDeleteSesion(sesion.id); }} className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          {orderedComponentes.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500 uppercase">
                    <th className="py-2 px-2 w-6"></th>
                    <th className="text-left py-2 px-3">Tipo</th>
                    <th className="text-left py-2 px-3">Nombre</th>
                    <th className="text-right py-2 px-3">Cantidad</th>
                    <th className="text-right py-2 px-3">Valor unit.</th>
                    <th className="text-right py-2 px-3">Costo total</th>
                    <th className="text-right py-2 px-3">Tiempo</th>
                    <th className="py-2 px-3"></th>
                  </tr>
                </thead>
                <DragDropContext onDragEnd={handleDragEnd}>
                  <Droppable droppableId={`componentes-${sesion.id}`}>
                    {(provided) => (
                      <tbody ref={provided.innerRef} {...provided.droppableProps}>
                        {orderedComponentes.map((c, idx) => (
                          <Draggable key={c.id} draggableId={c.id} index={idx}>
                            {(drag, snapshot) => (
                              <ComponenteRow
                                comp={c}
                                dragHandleProps={drag.dragHandleProps}
                                dragRef={drag.innerRef}
                                dragProps={drag.draggableProps}
                                isDragging={snapshot.isDragging}
                                onDelete={(id) => deleteMutation.mutate(id)}
                                onSaved={() => queryClient.invalidateQueries({ queryKey: ["componentes", sesion.id] })}
                              />
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </tbody>
                    )}
                  </Droppable>
                </DragDropContext>
              </table>
            </div>
          )}

          {showForm ? (
            <form onSubmit={handleAdd} className="bg-slate-50 rounded-xl p-4 space-y-3">
              <p className="text-sm font-medium text-slate-700">Nuevo componente</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs">Tipo</Label>
                  <Select value={form.tipo_componente} onValueChange={v => setForm(p => ({ ...p, tipo_componente: v }))}>
                    <SelectTrigger className="mt-1 h-8 text-sm rounded-lg"><SelectValue placeholder="Tipo" /></SelectTrigger>
                    <SelectContent>
                      {tiposComponente.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="md:col-span-2">
                  {form.tipo_componente === "Equipo" ? <EquipoSesionFields form={form} onChange={(updates) => setForm(p => ({ ...p, ...updates }))} /> : <><Label className="text-xs">Nombre *</Label>{form.tipo_componente === "Insumo" ? <InsumoAutocomplete value={form.nombre_componente} onChange={v => setForm(p => ({ ...p, nombre_componente: v }))} onSelectItem={i => setForm(p => ({ ...p, nombre_componente: i.nombre, valor_unitario: i.precio_compra != null ? String(i.precio_compra) : p.valor_unitario }))} className="mt-1 h-8 text-sm rounded-lg" /> : <Input required value={form.nombre_componente} onChange={e => setForm(p => ({ ...p, nombre_componente: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="Ej: Quemador de grasa" />}</>}
                </div>
                <div>
                  <Label className="text-xs">Cantidad</Label>
                  <Input type="number" step="0.01" value={form.cantidad} onChange={e => setForm(p => ({ ...p, cantidad: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="5" />
                </div>
                <div>
                  <Label className="text-xs">Valor unitario</Label>
                  <Input type="number" value={form.valor_unitario} onChange={e => setForm(p => ({ ...p, valor_unitario: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="2800" />
                </div>
                <div>
                  <Label className="text-xs">Tiempo (min)</Label>
                  <Input type="number" value={form.tiempo_minutos} onChange={e => setForm(p => ({ ...p, tiempo_minutos: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="30" />
                </div>
              </div>
              {form.cantidad && form.valor_unitario && (
                <p className="text-sm text-teal-700 font-semibold">
                  Costo total: {fmt(parseFloat(form.cantidad) * parseFloat(form.valor_unitario))}
                </p>
              )}
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={addMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-lg h-8">
                  {addMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />} Guardar
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowForm(false)} className="rounded-lg h-8">Cancelar</Button>
              </div>
            </form>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setShowForm(true)} className="rounded-lg">
              <Plus className="w-3.5 h-3.5 mr-1" /> Agregar componente
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── ProductosServicio ────────────────────────────────────────────────────────
// Uses a virtual sesion_id = "prod_<servicio_id>" to store products independently
const EMPTY_FORM = { tipo_componente: "Insumo", nombre_componente: "", cantidad: "", valor_unitario: "" };

function ProductosServicio({ servicioId }) {
  const tiposComponente = useTiposComponente();
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  const virtualSesionId = sesionProductosId(servicioId);

  const { data: productos = [] } = useQuery({
    queryKey: ["productos_servicio", servicioId],
    queryFn: () => base44.entities.ComponenteSesion.filter({ sesion_id: virtualSesionId })
  });

  const addMutation = useMutation({
    mutationFn: (data) => base44.entities.ComponenteSesion.create({ ...data, ...tenantScope }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["productos_servicio", servicioId] });
      setShowForm(false);
      setForm(EMPTY_FORM);
      toast.success("Producto agregado");
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ComponenteSesion.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["productos_servicio", servicioId] });
      setEditingId(null);
      toast.success("Producto actualizado");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ComponenteSesion.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["productos_servicio", servicioId] })
  });

  const handleAdd = (e) => {
    e.preventDefault();
    const cant = parseFloat(form.cantidad) || 0;
    const val = parseFloat(form.valor_unitario) || 0;
    addMutation.mutate({
      sesion_id: virtualSesionId,
      tipo_componente: form.tipo_componente,
      nombre_componente: form.nombre_componente,
      cantidad: cant,
      valor_unitario: val,
      costo_total: cant * val,
    });
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setEditForm({ tipo_componente: p.tipo_componente || "Insumo", nombre_componente: p.nombre_componente || "", cantidad: String(p.cantidad ?? ""), valor_unitario: String(p.valor_unitario ?? "") });
  };

  const handleUpdate = (e) => {
    e.preventDefault();
    const cant = parseFloat(editForm.cantidad) || 0;
    const val = parseFloat(editForm.valor_unitario) || 0;
    updateMutation.mutate({ id: editingId, data: { tipo_componente: editForm.tipo_componente, nombre_componente: editForm.nombre_componente, cantidad: cant, valor_unitario: val, costo_total: cant * val } });
  };

  const costoProductos = sumarCostoComponentes(productos);

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-violet-500" />
          <h3 className="text-lg font-semibold text-slate-800">Productos del Servicio</h3>
          {costoProductos > 0 && (
            <span className="ml-2 text-sm font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-lg">{fmt(costoProductos)}</span>
          )}
        </div>
        {!showForm && (
          <Button size="sm" onClick={() => { setShowForm(true); setEditingId(null); }} className="bg-violet-500 hover:bg-violet-600 text-white rounded-xl">
            <Plus className="w-4 h-4 mr-1" /> Agregar Producto
          </Button>
        )}
      </div>

      {productos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs text-slate-500 uppercase">
                <th className="text-left py-2 px-3">Tipo</th>
                <th className="text-left py-2 px-3">Nombre</th>
                <th className="text-right py-2 px-3">Cantidad</th>
                <th className="text-right py-2 px-3">Valor unit.</th>
                <th className="text-right py-2 px-3">Costo total</th>
                <th className="py-2 px-3"></th>
              </tr>
            </thead>
            <tbody>
              {productos.map(p => editingId === p.id ? (
                <tr key={p.id} className="border-b border-violet-100 bg-violet-50">
                  <td className="py-2 px-2">
                    <Select value={editForm.tipo_componente} onValueChange={v => setEditForm(f => ({ ...f, tipo_componente: v }))}>
                      <SelectTrigger className="h-7 text-xs rounded-lg w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>{tiposComponente.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="py-2 px-2">
                    {editForm.tipo_componente === "Insumo" ? (
                      <InsumoAutocomplete
                        value={editForm.nombre_componente}
                        onChange={v => setEditForm(f => ({ ...f, nombre_componente: v }))}
                        onSelectItem={i => setEditForm(f => ({ ...f, nombre_componente: i.nombre, valor_unitario: i.precio_compra != null ? String(i.precio_compra) : f.valor_unitario }))}
                        className="h-7 text-xs rounded-lg"
                      />
                    ) : (
                      <Input value={editForm.nombre_componente} onChange={e => setEditForm(f => ({ ...f, nombre_componente: e.target.value }))} className="h-7 text-xs rounded-lg" />
                    )}
                  </td>
                  <td className="py-2 px-2">
                    <Input type="number" step="0.01" value={editForm.cantidad} onChange={e => setEditForm(f => ({ ...f, cantidad: e.target.value }))} className="h-7 text-xs rounded-lg text-right w-20 ml-auto" />
                  </td>
                  <td className="py-2 px-2">
                    <Input type="number" value={editForm.valor_unitario} onChange={e => setEditForm(f => ({ ...f, valor_unitario: e.target.value }))} className="h-7 text-xs rounded-lg text-right w-24 ml-auto" />
                  </td>
                  <td className="py-2 px-3 text-right text-xs font-semibold text-violet-700">
                    {editForm.cantidad && editForm.valor_unitario ? fmt(parseFloat(editForm.cantidad) * parseFloat(editForm.valor_unitario)) : "-"}
                  </td>
                  <td className="py-2 px-2 text-right">
                    <div className="flex gap-1 justify-end">
                      <button onClick={handleUpdate} disabled={updateMutation.isPending} className="p-1 hover:bg-violet-100 rounded text-violet-500">
                        {updateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => setEditingId(null)} className="p-1 hover:bg-slate-100 rounded text-slate-400">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50 group">
                  <td className="py-2 px-3"><Badge className={`text-xs ${TIPO_COLORS[p.tipo_componente] || "bg-slate-100 text-slate-700"}`}>{p.tipo_componente}</Badge></td>
                  <td className="py-2 px-3 font-medium text-slate-700">{p.nombre_componente}</td>
                  <td className="py-2 px-3 text-right">{p.cantidad}</td>
                  <td className="py-2 px-3 text-right">{fmt(p.valor_unitario)}</td>
                  <td className="py-2 px-3 text-right font-semibold text-violet-700">{fmt(p.costo_total)}</td>
                  <td className="py-2 px-3 text-right">
                    <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => startEdit(p)} className="p-1 hover:bg-violet-50 rounded text-slate-300 hover:text-violet-600">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteMutation.mutate(p.id)} className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm ? (
        <form onSubmit={handleAdd} className="bg-violet-50 border border-violet-100 rounded-xl p-4 space-y-3">
          <p className="text-sm font-medium text-violet-700">Nuevo producto</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={form.tipo_componente} onValueChange={v => setForm(p => ({ ...p, tipo_componente: v }))}>
                <SelectTrigger className="mt-1 h-8 text-sm rounded-lg"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {tiposComponente.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label className="text-xs">Nombre *</Label>
              {form.tipo_componente === "Insumo" ? (
                <InsumoAutocomplete
                  value={form.nombre_componente}
                  onChange={v => setForm(p => ({ ...p, nombre_componente: v }))}
                  onSelectItem={i => setForm(p => ({ ...p, nombre_componente: i.nombre, valor_unitario: i.precio_compra != null ? String(i.precio_compra) : p.valor_unitario }))}
                  className="mt-1 h-8 text-sm rounded-lg"
                />
              ) : (
                <Input required value={form.nombre_componente} onChange={e => setForm(p => ({ ...p, nombre_componente: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="Nombre del producto" />
              )}
            </div>
            <div>
              <Label className="text-xs">Cantidad</Label>
              <Input type="number" step="0.01" value={form.cantidad} onChange={e => setForm(p => ({ ...p, cantidad: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="1" />
            </div>
            <div>
              <Label className="text-xs">Valor unitario</Label>
              <Input type="number" value={form.valor_unitario} onChange={e => setForm(p => ({ ...p, valor_unitario: e.target.value }))} className="mt-1 h-8 text-sm rounded-lg" placeholder="0" />
            </div>
          </div>
          {form.cantidad && form.valor_unitario && (
            <p className="text-sm text-violet-700 font-semibold">
              Costo total: {fmt(parseFloat(form.cantidad) * parseFloat(form.valor_unitario))}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={addMutation.isPending} className="bg-violet-500 hover:bg-violet-600 text-white rounded-lg h-8">
              {addMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />} Guardar
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowForm(false)} className="rounded-lg h-8">Cancelar</Button>
          </div>
        </form>
      ) : productos.length === 0 && (
        <div className="text-center py-6 text-slate-400 text-sm">
          <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-200" />
          No hay productos registrados para este servicio
        </div>
      )}
    </div>
  );
}

// ─── ServiceDetail ────────────────────────────────────────────────────────────
function ServiceDetail({ servicio, onBack, puedeEditarCostos = false }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const { config } = useRegional();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const { data: tiposServicioDetalle = [] } = useQuery({
    queryKey: ["tipos_servicio", tenant?.id, empresa?.id],
    enabled: !!tenant?.id,
    queryFn: () => base44.entities.TipoServicio.filter({
      tenant_id: tenant.id,
      ...(empresa?.id ? { empresa_id: empresa.id } : {})
    }, "orden")
  });
  const tipoServicioLabel = tiposServicioDetalle.find(t => t.codigo === servicio.tipo_servicio)?.nombre || servicio.tipo_servicio || "Sin clasificar";
  const persistidoRef = useRef(null);
  const [showSesionForm, setShowSesionForm] = useState(false);
  const [sesionForm, setSesionForm] = useState({ numero_sesion: "", nombre_sesion: "", duracion_minutos: "" });
  const [costoManual, setCostoManual] = useState(servicio.total_costo_servicio_m ?? "");

  const { data: sesiones = [], isSuccess: sesionesListas } = useQuery({
    queryKey: ["sesiones", servicio.id],
    queryFn: () => base44.entities.SesionServicio.filter({ servicio_id: servicio.id })
  });

  // Load all componentes to calculate total
  const { data: allComponentes = [], isFetched: componentesListos } = useQuery({
    queryKey: ["componentes_all", servicio.id],
    queryFn: async () => {
      if (!sesiones.length) return [];
      const results = await Promise.all(sesiones.map(s => base44.entities.ComponenteSesion.filter({ sesion_id: s.id })));
      return results.flat();
    },
    enabled: sesiones.length > 0
  });

  const { data: productosServicio = [], isSuccess: productosListos } = useQuery({
    queryKey: ["productos_servicio", servicio.id],
    queryFn: () => base44.entities.ComponenteSesion.filter({ sesion_id: sesionProductosId(servicio.id) })
  });

  // Resultado del cálculo existente (sesiones + productos), reutilizado tal cual
  const { costoSesiones, costoProductos, costoTotal, totalesPorCategoria } = resumirCostosServicio({
    componentes: allComponentes,
    productos: productosServicio,
  });

  // Orden personalizable de tarjetas de categoría
  const categoriaKeys = Object.keys(totalesPorCategoria).filter(k => totalesPorCategoria[k] > 0);
  const defaultOrder = ["__sesiones__", ...categoriaKeys, ...(costoProductos > 0 ? ["__productos__"] : [])];
  const [cardOrder, setCardOrder] = useState(null);

  // Recalculate when categories change
  const effectiveOrder = (() => {
    if (!cardOrder) return defaultOrder;
    // Add any new keys not yet in the saved order, remove keys that no longer exist
    const valid = cardOrder.filter(k => defaultOrder.includes(k));
    const missing = defaultOrder.filter(k => !valid.includes(k));
    return [...valid, ...missing];
  })();

  const moveCard = (idx, dir) => {
    const order = [...effectiveOrder];
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    setCardOrder(order);
  };

  const addSesionMutation = useMutation({
    mutationFn: (data) => base44.entities.SesionServicio.create({ ...data, ...tenantScope }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sesiones", servicio.id] });
      queryClient.invalidateQueries({ queryKey: ["sesiones_servicios_filtros"] });
      setShowSesionForm(false);
      setSesionForm({ numero_sesion: "", nombre_sesion: "", duracion_minutos: "" });
      toast.success("Sesión creada");
    }
  });

  const deleteSesionMutation = useMutation({
    mutationFn: (id) => base44.entities.SesionServicio.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sesiones", servicio.id] });
      queryClient.invalidateQueries({ queryKey: ["sesiones_servicios_filtros"] });
    }
  });

  const actualizarCostoManualMutation = useMutation({
    mutationFn: () => actualizarCostoManual(servicio.id, costoManual === "" ? null : Number(costoManual)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
      toast.success("Costo manual actualizado");
    }
  });

  const handleAddSesion = (e) => {
    e.preventDefault();
    addSesionMutation.mutate({
      servicio_id: servicio.id,
      numero_sesion: parseInt(sesionForm.numero_sesion),
      nombre_sesion: sesionForm.nombre_sesion,
      duracion_minutos: sesionForm.duracion_minutos ? parseInt(sesionForm.duracion_minutos) : undefined
    });
  };

  // Persistencia del costeo estándar: se ejecuta cuando el resultado del cálculo
  // existente ya está disponible (al abrir el servicio y tras cada cambio de
  // sesiones, componentes o productos). Idempotente: solo escribe si cambió.
  useEffect(() => {
    if (!sesionesListas || !productosListos) return;
    if (sesiones.length > 0 && !componentesListos) return;
    const firma = String(costoTotal);
    if (persistidoRef.current === firma) return;
    persistidoRef.current = firma;
    persistirCostoEstandar({
      servicio,
      costoTotal,
      autor: usuarioTenant?.nombre || usuarioTenant?.email,
      cfg: config,
    }).then((cambio) => {
      if (cambio) queryClient.invalidateQueries({ queryKey: ["servicios"] });
    });
  }, [sesionesListas, productosListos, componentesListos, sesiones.length, costoTotal, servicio.id]);

  const sorted = [...sesiones].sort((a, b) => a.numero_sesion - b.numero_sesion);

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-slate-800">{servicio.nombre}</h2>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <Badge className={`text-xs ${TIPO_COLORS[servicio.tipo_servicio] || "bg-slate-100 text-slate-700"}`}>{tipoServicioLabel}</Badge>
            {servicio.precio && <span className="text-sm text-slate-600">{fmt(servicio.precio)}</span>}
            {servicio.precio && costoTotal > 0 && (() => {
              const margen = ((servicio.precio - costoTotal) / servicio.precio) * 100;
              const color = margen >= 40 ? "text-green-600 bg-green-50" : margen >= 20 ? "text-amber-600 bg-amber-50" : "text-red-600 bg-red-50";
              return (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${color}`}>
                  {margen >= 0 ? "+" : ""}{margen.toFixed(1)}% margen
                </span>
              );
            })()}
            {servicio.numero_sesiones && <span className="text-sm text-slate-500">{servicio.numero_sesiones} sesiones</span>}
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
            <div className="rounded-xl border border-teal-100 bg-teal-50 px-3 py-2">
              <p className="text-xs font-medium text-teal-700">Costo Calculado</p>
              <p className="text-lg font-semibold text-teal-900">{fmt(costoTotal)}</p>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50 px-3 py-2">
              <Label className="text-xs font-medium text-violet-700">Costo Manual</Label>
              {puedeEditarCostos ? (
                <div className="mt-1 flex gap-2">
                  <Input type="number" min="0" step="0.01" value={costoManual} onChange={e => setCostoManual(e.target.value)} className="h-8 bg-white" placeholder="Sin configurar" />
                  <Button type="button" size="sm" onClick={() => actualizarCostoManualMutation.mutate()} disabled={actualizarCostoManualMutation.isPending} className="h-8 bg-violet-500 hover:bg-violet-600 text-white">
                    {actualizarCostoManualMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Actualizar"}
                  </Button>
                </div>
              ) : (
                <p className="mt-1 text-sm font-semibold text-violet-900">{servicio.total_costo_servicio_m != null ? fmt(servicio.total_costo_servicio_m) : "Sin configurar"}</p>
              )}
            </div>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Volver al servicio" title="Volver al servicio" className="rounded-xl shrink-0 -mt-1">
          <ArrowLeft className="w-5 h-5" />
        </Button>
      </div>

      {costoTotal > 0 && (() => {
        const PIE_COLORS = ["#14b8a6","#8b5cf6","#f59e0b","#3b82f6","#ef4444","#10b981","#f97316","#6366f1"];
        const pieData = Object.entries(totalesPorCategoria)
          .filter(([, v]) => v > 0)
          .map(([name, value]) => ({ name, value }));
        if (costoProductos > 0) pieData.push({ name: "Productos", value: costoProductos });

        return (
        <div className="bg-gradient-to-r from-teal-50 to-teal-100 border border-teal-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-teal-700 font-semibold">Costo total del servicio</span>
            <span className="text-2xl font-bold text-teal-800">{fmt(costoTotal)}</span>
          </div>

          {pieData.length > 1 && (
            <div className="flex flex-col sm:flex-row items-center gap-4 bg-white/60 rounded-xl p-4">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fmt(v)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-1.5 flex-1">
                {pieData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between text-xs gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                      <span className="text-slate-700 font-medium">{d.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">{fmt(d.value)}</span>
                      <span className="text-slate-400">{((d.value / costoTotal) * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-teal-200/60 pt-3 flex flex-wrap gap-2">
            {effectiveOrder.map((key, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === effectiveOrder.length - 1;
              const controls = (
                <div className="flex gap-0.5 ml-auto">
                  <button disabled={isFirst} onClick={() => moveCard(idx, -1)} className="p-0.5 rounded hover:bg-black/10 disabled:opacity-20 disabled:cursor-not-allowed">
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button disabled={isLast} onClick={() => moveCard(idx, 1)} className="p-0.5 rounded hover:bg-black/10 disabled:opacity-20 disabled:cursor-not-allowed">
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              );
              if (key === "__sesiones__" && costoSesiones > 0) return (
                <div key="__sesiones__" className="bg-white/60 rounded-xl px-3 py-2 flex flex-col min-w-[130px]">
                  <div className="flex items-center gap-1 text-teal-500">{controls}</div>
                  <span className="text-xs text-teal-500 font-medium uppercase tracking-wide">Sesiones (total)</span>
                  <span className="text-sm font-bold text-teal-800">{fmt(costoSesiones)}</span>
                </div>
              );
              if (key === "__productos__" && costoProductos > 0) return (
                <div key="__productos__" className="bg-violet-50 border border-violet-100 rounded-xl px-3 py-2 flex flex-col min-w-[130px]">
                  <div className="flex items-center gap-1 text-violet-400">{controls}</div>
                  <span className="text-xs text-violet-500 font-medium uppercase tracking-wide">Productos</span>
                  <span className="text-sm font-bold text-violet-800">{fmt(costoProductos)}</span>
                </div>
              );
              const val = totalesPorCategoria[key];
              if (!val) return null;
              return (
                <div key={key} className="bg-white/60 rounded-xl px-3 py-2 flex flex-col min-w-[130px]">
                  <div className="flex items-center gap-1 text-teal-500">{controls}</div>
                  <span className="text-xs text-teal-500 font-medium uppercase tracking-wide">{key}</span>
                  <span className="text-sm font-bold text-teal-800">{fmt(val)}</span>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-800">Configuración de Sesiones</h3>
          <div className="flex items-center gap-2"><ReporteMigracionEquipos /><Button size="sm" onClick={() => setShowSesionForm(true)} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"><Plus className="w-4 h-4 mr-1" /> Nueva Sesión</Button></div>
        </div>

        {showSesionForm && (
          <form onSubmit={handleAddSesion} className="bg-slate-50 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs">N° Sesión *</Label>
                <Input required type="number" value={sesionForm.numero_sesion} onChange={e => setSesionForm(p => ({ ...p, numero_sesion: e.target.value }))} className="mt-1 h-9 rounded-lg" placeholder="1" />
              </div>
              <div>
                <Label className="text-xs">Nombre</Label>
                <Input value={sesionForm.nombre_sesion} onChange={e => setSesionForm(p => ({ ...p, nombre_sesion: e.target.value }))} className="mt-1 h-9 rounded-lg" placeholder="Ej: Sesión inicial" />
              </div>
              <div>
                <Label className="text-xs">Duración (min)</Label>
                <Input type="number" value={sesionForm.duracion_minutos} onChange={e => setSesionForm(p => ({ ...p, duracion_minutos: e.target.value }))} className="mt-1 h-9 rounded-lg" placeholder="60" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={addSesionMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-lg">
                {addSesionMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />} Guardar
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowSesionForm(false)} className="rounded-lg">Cancelar</Button>
            </div>
          </form>
        )}

        {sorted.length === 0 ? (
          <div className="text-center py-10 text-slate-400">No hay sesiones configuradas</div>
        ) : (
          <div className="space-y-3">
            {sorted.map(s => (
              <SesionCard key={s.id} sesion={s} onDeleteSesion={(id) => deleteSesionMutation.mutate(id)} />
            ))}
          </div>
        )}
      </div>

      <ProductosServicio servicioId={servicio.id} />
    </motion.div>
  );
}

// ─── Services (main page) ─────────────────────────────────────────────────────
export default function Services() {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede, usuarioTenant, isSuperAdmin } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || null;
  const empresaId = empresa?.id || usuarioTenant?.empresa_id || null;
  const tenantScope = { tenant_id: tenantId, empresa_id: empresaId, sede_id: sede?.id || usuarioTenant?.sede_id || null };
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "", tipo_servicio: "", precio: "", tipo_precio: "POR_DEFINIR", duracion_minutos: "", numero_sesiones: "", sesiones_regalo: "", total_costo_servicio_m: "", is_invasive: false, estado_comercial: "ACTIVO", disponible_online: false });
  const [search, setSearch] = useState("");
  const [filterTipo, setFilterTipo] = useState("Todos");
  const [filterInvasivo, setFilterInvasivo] = useState("Todos");
  const [filterEstado, setFilterEstado] = useState("Todos");
  const [filterTipoPrecio, setFilterTipoPrecio] = useState("Todos");
  const [filterSesiones, setFilterSesiones] = useState("Todos");
  const [sortServicios, setSortServicios] = useState("nombre_asc");
  const [showFilters, setShowFilters] = useState(false);
  const [vistaServicios, setVistaServicios] = useState("activos");
  const [importPreview, setImportPreview] = useState(null);
  const [importando, setImportando] = useState(false);

  const { data: serviciosResponse, isLoading, isError: serviciosError, error: serviciosErrorDetail, refetch: refetchServicios } = useQuery({
    queryKey: ["servicios", tenantId], enabled: !!tenantId,
    queryFn: () => listarServicios({ tenant_id: tenantId })
  });
  const servicios = serviciosResponse?.servicios || [];
  const permisosServicios = new Set(serviciosResponse?.permisos || []);
  const tienePermisoServicio = (permiso) => isSuperAdmin || permisosServicios.has(permiso);
  const puedeCrearServicio = tienePermisoServicio("servicios:crear");
  const puedeEditarServicio = tienePermisoServicio("servicios:editar");
  const puedeEditarPrecio = tienePermisoServicio("servicios:precios:crear") || tienePermisoServicio("servicios:precios:editar");
  const puedeEditarCostos = tienePermisoServicio("servicios:costos:crear") || tienePermisoServicio("servicios:costos:editar");
  const puedeEditarCantidades = tienePermisoServicio("servicios:cantidades:crear") || tienePermisoServicio("servicios:cantidades:editar");
  const { data: sesionesServicio = [] } = useQuery({
    queryKey: ["sesiones_servicios_filtros", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.SesionServicio.filter({ tenant_id: tenantId }, "servicio_id", 10000),
  });
  const serviciosConSesionesConfiguradas = new Set(sesionesServicio.map(s => s.servicio_id));

  const { data: configServiciosRows = [] } = useQuery({
    queryKey: ["configuracion_servicios", tenantId], enabled: !!tenantId,
    queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1)
  });
  const configServicios = configServiciosRows[0] || { mostrar_invasivos: false };
  const puedeVerInvasivos = isSuperAdmin || ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"].includes(usuarioTenant?.rol);

  const { data: tiposServicio = [], isError: tiposServicioError, error: tiposServicioErrorDetail, refetch: refetchTiposServicio } = useQuery({
    queryKey: ["tipos_servicio", tenantId, empresaId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.TipoServicio.filter({
      tenant_id: tenantId,
      ...(empresaId ? { empresa_id: empresaId } : {})
    }, "orden")
  });
  const tiposServicioActivos = tiposServicio.filter(t => t.activo !== false || t.codigo === form.tipo_servicio);
  const nombreTipoServicio = (codigo) => tiposServicio.find(t => t.codigo === codigo)?.nombre || codigo || "Sin clasificar";

  const saveMutation = useMutation({
    mutationFn: (data) => editingId
      ? actualizarServicio(editingId, data).then(r => r.servicio)
      : crearServicio(data, { sede_id: tenantScope.sede_id }).then(r => r.servicio),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
      setShowForm(false);
      setEditingId(null);
      resetForm();
      toast.success(editingId ? "Servicio actualizado" : "Servicio creado");
      if (!editingId) setSelected(saved);
    }
  });

  const cambiarEstadoMutation = useMutation({
    mutationFn: ({ id, estado_comercial }) => cambiarEstadoServicio(id, estado_comercial).then(r => r.servicio),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
      setSelected(current => current?.id === updated?.id ? { ...current, ...updated } : current);
      toast.success(`Estado comercial actualizado: ${updated?.estado_comercial || "ACTIVO"}`);
    },
    onError: () => toast.error("No fue posible cambiar el estado del servicio")
  });

  const archivarMutation = useMutation({
    mutationFn: (id) => archivarServicio(id).then(r => r.servicio),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["servicios"] }); toast.success("Servicio archivado"); },
    onError: () => toast.error("No fue posible archivar el servicio")
  });

  const restaurarMutation = useMutation({
    mutationFn: (id) => restaurarServicio(id).then(r => r.servicio),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["servicios"] }); toast.success("Servicio restaurado"); },
    onError: () => toast.error("No fue posible restaurar el servicio")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => eliminarServicio(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["servicios"] }); toast.success("Servicio eliminado permanentemente"); },
    onError: () => toast.error("No fue posible eliminar el servicio")
  });

  const resetForm = () => setForm({ nombre: "", descripcion: "", tipo_servicio: "", precio: "", tipo_precio: "POR_DEFINIR", duracion_minutos: "", numero_sesiones: "", sesiones_regalo: "", total_costo_servicio_m: "", is_invasive: false, estado_comercial: "ACTIVO", disponible_online: false });

  const openEdit = (s) => {
    setEditingId(s.id);
    setForm({ nombre: s.nombre || "", descripcion: s.descripcion || "", tipo_servicio: s.tipo_servicio || "", precio: s.precio ?? "", tipo_precio: s.tipo_precio || "POR_DEFINIR", duracion_minutos: s.duracion_minutos || "", numero_sesiones: s.numero_sesiones || "", sesiones_regalo: s.sesiones_regalo ?? "", total_costo_servicio_m: s.total_costo_servicio_m ?? "", is_invasive: s.is_invasive || false, estado_comercial: s.estado_comercial || "ACTIVO", disponible_online: s.disponible_online === true });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!["FIJO", "GRATUITO", "POR_DEFINIR"].includes(form.tipo_precio)) { toast.error("Seleccione un tipo de precio válido."); return; }
    if (form.tipo_precio === "FIJO" && !(Number(form.precio) > 0)) { toast.error("Un precio fijo debe ser mayor que cero."); return; }
    if (form.tipo_precio === "GRATUITO" && Number(form.precio || 0) !== 0) { toast.error("Un servicio gratuito debe tener precio cero."); return; }
    saveMutation.mutate({
      nombre: form.nombre,
      descripcion: form.descripcion,
      tipo_servicio: form.tipo_servicio,
      ...(puedeEditarPrecio ? { precio: form.tipo_precio === "GRATUITO" ? 0 : (form.precio === "" ? undefined : parseFloat(form.precio)), tipo_precio: form.tipo_precio } : {}),
      ...(puedeEditarCantidades ? { duracion_minutos: form.duracion_minutos ? parseInt(form.duracion_minutos) : undefined, numero_sesiones: form.numero_sesiones ? parseInt(form.numero_sesiones) : undefined, sesiones_regalo: form.sesiones_regalo === "" ? 0 : parseInt(form.sesiones_regalo) } : {}),
      ...(puedeEditarCostos ? { total_costo_servicio_m: form.total_costo_servicio_m === "" ? null : parseFloat(form.total_costo_servicio_m) } : {}),
      is_invasive: form.is_invasive || false,
      estado_comercial: form.estado_comercial || "ACTIVO",
      disponible_online: form.disponible_online === true
    });
  };

  const confirmarImportacion = async () => {
    if (!importPreview || importPreview.invalidos > 0) return;
    setImportando(true);
    try {
      const resultado = await importarServicios(importPreview.filas, false, { sede_id: tenantScope.sede_id });
      toast.success(`${resultado.creados} servicios importados`);
      setImportPreview(null);
      queryClient.invalidateQueries({ queryKey: ["servicios"] });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setImportando(false);
    }
  };

  const serviciosVista = servicios.filter(s => vistaServicios === "archivados" ? s.archivado === true : s.archivado !== true);
  const serviciosFiltrados = serviciosVista.filter(s => {
    const matchSearch = !search || s.nombre?.toLowerCase().includes(search.toLowerCase()) || s.descripcion?.toLowerCase().includes(search.toLowerCase());
    const matchTipo = filterTipo === "Todos" || s.tipo_servicio === filterTipo;
    const matchInvasivo = filterInvasivo === "Todos" || (filterInvasivo === "Sí" ? s.is_invasive : !s.is_invasive);
    const estado = s.estado_comercial || "";
    const matchEstado = filterEstado === "Todos" || estado === filterEstado;
    const tipoPrecio = s.tipo_precio || "POR_DEFINIR";
    const matchTipoPrecio = filterTipoPrecio === "Todos" || tipoPrecio === filterTipoPrecio;
    const tieneSesionesConfiguradas = serviciosConSesionesConfiguradas.has(s.id);
    const matchSesiones = filterSesiones === "Todos" || (filterSesiones === "SI" ? tieneSesionesConfiguradas : !tieneSesionesConfiguradas);
    const visiblePorPolitica = puedeVerInvasivos || configServicios.mostrar_invasivos === true || s.is_invasive !== true;
    return matchSearch && matchTipo && matchInvasivo && matchEstado && matchTipoPrecio && matchSesiones && visiblePorPolitica;
  }).sort((a, b) => {
    const nombreA = String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" });
    const precioA = Number(a.precio ?? 0);
    const precioB = Number(b.precio ?? 0);
    const sesionesA = Number(a.numero_sesiones ?? 0);
    const sesionesB = Number(b.numero_sesiones ?? 0);
    const fechaA = new Date(a.fecha_modificacion || a.updated_date || a.created_date || 0).getTime() || 0;
    const fechaB = new Date(b.fecha_modificacion || b.updated_date || b.created_date || 0).getTime() || 0;
    switch (sortServicios) {
      case "nombre_desc": return -nombreA;
      case "precio_asc": return precioA - precioB || nombreA;
      case "precio_desc": return precioB - precioA || nombreA;
      case "sesiones_asc": return sesionesA - sesionesB || nombreA;
      case "sesiones_desc": return sesionesB - sesionesA || nombreA;
      case "actualizado_desc": return fechaB - fechaA;
      case "actualizado_asc": return fechaA - fechaB;
      default: return nombreA;
    }
  });

  if (selected) return (
    <div className="p-6 lg:p-8 max-w-5xl mx-auto">
      <ServiceDetail servicio={selected} onBack={() => setSelected(null)} puedeEditarCostos={puedeEditarCostos} />
    </div>
  );

  return (
    <div className="p-6 max-lg:p-3 lg:p-8 max-w-5xl mx-auto space-y-6 max-lg:space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
          <Button type="button" size="sm" variant={vistaServicios === "activos" ? "default" : "ghost"} onClick={() => { setVistaServicios("activos"); setSelected(null); }} className="rounded-lg">Servicios</Button>
          <Button type="button" size="sm" variant={vistaServicios === "archivados" ? "default" : "ghost"} onClick={() => { setVistaServicios("archivados"); setSelected(null); }} className="rounded-lg gap-2"><Archive className="w-4 h-4" />Archivados ({servicios.filter(s => s.archivado === true).length})</Button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar servicios..." className="pl-9 rounded-xl min-w-0" />
          {search && <button onClick={() => setSearch("")} aria-label="Limpiar búsqueda" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X className="w-3.5 h-3.5" /></button>}
        </div>
        <Button type="button" variant="outline" size="icon" onClick={() => setShowFilters(true)} aria-label="Filtros y herramientas" title="Filtros y herramientas" className={`h-9 w-9 shrink-0 rounded-xl ${(filterEstado !== "Todos" || filterTipo !== "Todos" || filterInvasivo !== "Todos" || filterTipoPrecio !== "Todos" || filterSesiones !== "Todos") ? "border-teal-500 bg-teal-50 text-teal-700" : ""}`}>
          <SlidersHorizontal className="w-4 h-4" />
        </Button>
        <Select value={sortServicios} onValueChange={setSortServicios}>
          <SelectTrigger className="h-9 w-9 lg:w-[170px] shrink-0 rounded-xl text-xs [&>svg]:shrink-0" aria-label="Ordenar servicios" title="Ordenar servicios">
            <ArrowUpDown className="h-4 w-4 shrink-0 lg:hidden" aria-hidden="true" />
            <span className="hidden lg:inline-flex"><SelectValue placeholder="Ordenar por" /></span>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="nombre_asc">Nombre A–Z</SelectItem>
            <SelectItem value="nombre_desc">Nombre Z–A</SelectItem>
            <SelectItem value="precio_asc">Precio: menor a mayor</SelectItem>
            <SelectItem value="precio_desc">Precio: mayor a menor</SelectItem>
            <SelectItem value="sesiones_asc">Sesiones: menor a mayor</SelectItem>
            <SelectItem value="sesiones_desc">Sesiones: mayor a menor</SelectItem>
            <SelectItem value="actualizado_desc">Última actualización</SelectItem>
            <SelectItem value="actualizado_asc">Más antiguos</SelectItem>
          </SelectContent>
        </Select>
        {vistaServicios === "activos" && puedeCrearServicio && <Button onClick={() => { resetForm(); setEditingId(null); setShowForm(true); }} aria-label="Nuevo servicio" title="Nuevo servicio" className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl h-9 w-9 p-0 lg:w-auto lg:px-4">
          <Plus className="w-4 h-4 lg:mr-2" />
          <span className="hidden lg:inline">Nuevo Servicio</span>
        </Button>}
      </div>

      <Dialog open={showForm && (editingId ? puedeEditarServicio : puedeCrearServicio)} onOpenChange={(o) => { if (!o) { setShowForm(false); setEditingId(null); resetForm(); } else if (editingId ? puedeEditarServicio : puedeCrearServicio) setShowForm(true); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-2xl h-[90dvh] max-h-[90dvh] flex flex-col overflow-hidden p-0 gap-0">
          <DialogHeader className="shrink-0 sticky top-0 z-20 bg-white border-b border-slate-100 px-6 py-4">
            <DialogTitle className="text-lg font-bold truncate">{editingId ? (form.nombre || "Editar Servicio") : "Nuevo Servicio"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            <div>
              <Label>Nombre *</Label>
              <Input required value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Reducción de medidas" />
            </div>
            <div>
              <Label>Descripción</Label>
              <Textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" rows={3} placeholder="Descripción del servicio..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Tipo de servicio *</Label>
                {tiposServicioError && <div className="mt-1 mb-2 text-xs text-red-600">No se pudo cargar el catálogo: {tiposServicioErrorDetail?.message || "Error de lectura"}. <button type="button" className="underline" onClick={() => refetchTiposServicio()}>Reintentar</button></div>}
                <Select value={form.tipo_servicio} onValueChange={v => setForm(p => ({ ...p, tipo_servicio: v }))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>
                    {tiposServicioActivos.map(t => <SelectItem key={t.codigo} value={t.codigo}>{t.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {puedeEditarPrecio && <div>
                <Label>Tipo de precio *</Label>
                <Select value={form.tipo_precio} onValueChange={v => setForm(p => ({ ...p, tipo_precio: v, precio: v === "GRATUITO" ? "0" : p.precio }))}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FIJO">Precio fijo</SelectItem>
                    <SelectItem value="GRATUITO">Gratuito</SelectItem>
                    <SelectItem value="POR_DEFINIR">Por definir</SelectItem>
                  </SelectContent>
                </Select>
              </div>}
              {puedeEditarPrecio && <div>
                <Label>Precio (COP)</Label>
                <Input type="number" min="0" disabled={form.tipo_precio === "GRATUITO" || form.tipo_precio === "POR_DEFINIR"} value={form.precio} onChange={e => setForm(p => ({ ...p, precio: e.target.value }))} className="mt-1 rounded-xl" placeholder="0" />
              </div>}
              {puedeEditarCantidades && <div>
                <Label>Duración (min)</Label>
                <Input type="number" value={form.duracion_minutos} onChange={e => setForm(p => ({ ...p, duracion_minutos: e.target.value }))} className="mt-1 rounded-xl" placeholder="60" />
              </div>}
              {puedeEditarCantidades && <div>
                <Label>N° de sesiones</Label>
                <Input type="number" value={form.numero_sesiones} onChange={e => setForm(p => ({ ...p, numero_sesiones: e.target.value }))} className="mt-1 rounded-xl" placeholder="1" />
              </div>}
              {puedeEditarCantidades && <div>
                <Label>Sesiones regalo</Label>
                <Input type="number" min="0" value={form.sesiones_regalo} onChange={e => setForm(p => ({ ...p, sesiones_regalo: e.target.value }))} className="mt-1 rounded-xl" placeholder="0" />
              </div>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-teal-100 bg-teal-50 p-3">
                <Label className="text-teal-800">Costo Calculado</Label>
                <p className="mt-1 text-lg font-semibold text-teal-900">{fmt(editingId ? servicios.find(s => s.id === editingId)?.total_costo_servicio : null)}</p>
              </div>
              {puedeEditarCostos && <div>
                <Label>Costo Manual</Label>
                <Input type="number" min="0" step="0.01" value={form.total_costo_servicio_m} onChange={e => setForm(p => ({ ...p, total_costo_servicio_m: e.target.value }))} className="mt-1 rounded-xl" placeholder="Sin configurar" />
              </div>}
            </div>
            <div className="flex items-center justify-between p-3 bg-orange-50 border border-orange-200 rounded-xl">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-orange-500" />
                <Label className="cursor-pointer text-orange-800 font-medium">Invasivo</Label>
                <span className="text-xs text-orange-600">El servicio implica procedimientos invasivos</span>
              </div>
              <Switch checked={!!form.is_invasive} onCheckedChange={v => setForm(p => ({ ...p, is_invasive: v }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Estado comercial *</Label>
                <Select value={form.estado_comercial || "ACTIVO"} onValueChange={v => setForm(p => ({ ...p, estado_comercial: v }))}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Seleccionar estado" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVO">Activo</SelectItem>
                    <SelectItem value="INACTIVO">Inactivo</SelectItem>
                    <SelectItem value="DESCONTINUADO">Descontinuado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3"><div className="pr-3"><Label>Disponible online</Label><p className="text-xs text-slate-500">Preparación para futura integración Wix.</p></div><Switch checked={form.disponible_online === true} onCheckedChange={v => setForm(p => ({ ...p, disponible_online: v }))} /></div>
            </div>
            </div>
            <div className="shrink-0 sticky bottom-0 z-20 border-t border-slate-200 bg-white px-6 py-4 shadow-[0_-8px_20px_rgba(15,23,42,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {editingId && puedeEditarCantidades ? <Button type="button" variant="outline" onClick={() => { const current = servicios.find(s => s.id === editingId); if (current) { setSelected(current); setShowForm(false); setEditingId(null); resetForm(); } }} className="rounded-xl"><SlidersHorizontal className="w-4 h-4 mr-2" />Configuración sesiones</Button> : <span />}
                <div className="ml-auto flex gap-3">
                  <Button type="button" variant="outline" onClick={() => { setShowForm(false); setEditingId(null); resetForm(); }} className="rounded-xl">Cancelar</Button>
                  <Button type="submit" disabled={saveMutation.isPending || !(editingId ? puedeEditarServicio : puedeCrearServicio)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    {editingId ? "Actualizar" : "Crear Servicio"}
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {tiposServicioError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">No se pudo cargar el catálogo de tipos de servicio: {tiposServicioErrorDetail?.message || "Error de lectura"}. <button className="underline font-medium" onClick={() => refetchTiposServicio()}>Reintentar</button></div>}
      {serviciosError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">No se pudo cargar el catálogo de servicios: {serviciosErrorDetail?.message || "Acceso denegado o error de lectura"}. <button className="underline font-medium" onClick={() => refetchServicios()}>Reintentar</button></div>}
      <Dialog open={showFilters} onOpenChange={setShowFilters}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Filtros y herramientas</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-xs text-slate-600">{serviciosFiltrados.length} de {serviciosVista.length} servicios</span>
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => {
                setSearch("");
                setFilterEstado("Todos");
                setFilterTipo("Todos");
                setFilterInvasivo("Todos");
                setFilterTipoPrecio("Todos");
                setFilterSesiones("Todos");
                setSortServicios("nombre_asc");
              }}>Restablecer</Button>
            </div>
            <div className="space-y-2">
              <Label>Activo comercialmente</Label>
              <Select value={filterEstado} onValueChange={setFilterEstado}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos los estados</SelectItem>
                  <SelectItem value="ACTIVO">Sí</SelectItem>
                  <SelectItem value="INACTIVO">No</SelectItem>
                  <SelectItem value="DESCONTINUADO">Descontinuado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo o categoría de servicios</Label>
              <Select value={filterTipo} onValueChange={setFilterTipo}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Todos los tipos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos los tipos</SelectItem>
                  {tiposServicioActivos.map(t => <SelectItem key={t.codigo} value={t.codigo}>{t.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de precio</Label>
              <Select value={filterTipoPrecio} onValueChange={setFilterTipoPrecio}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Todos los tipos de precio" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos los tipos</SelectItem>
                  <SelectItem value="FIJO">Precio fijo</SelectItem>
                  <SelectItem value="GRATUITO">Gratuito</SelectItem>
                  <SelectItem value="POR_DEFINIR">Por definir</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Sesiones configuradas</Label>
              <Select value={filterSesiones} onValueChange={setFilterSesiones}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todas</SelectItem>
                  <SelectItem value="SI">Configuradas</SelectItem>
                  <SelectItem value="NO">Sin configurar</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Invasivos</Label>
              <Select value={filterInvasivo} onValueChange={setFilterInvasivo}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos</SelectItem>
                  <SelectItem value="Sí">Invasivos</SelectItem>
                  <SelectItem value="No">No invasivos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="border-t border-slate-200 pt-4">
              <Label className="mb-3 block">Importar y exportar</Label>
              <ImportExportButtons
                entityName="servicios"
                columns={[
                  { key: "nombre", label: "Nombre" },
                  { key: "tipo_servicio", label: "Tipo" },
                  ...(puedeEditarPrecio ? [{ key: "precio", label: "Precio" }] : []),
                  { key: "duracion_minutos", label: "Duración (min)" },
                  { key: "numero_sesiones", label: "N° Sesiones" },
                  { key: "descripcion", label: "Descripción" },
                ]}
                data={servicios}
                importToast={false}
                onImport={async (rows) => {
                  const resultado = await importarServicios(rows, true, { sede_id: tenantScope.sede_id });
                  setImportPreview({ ...resultado, filas: rows });
                }}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ImportarServiciosDialog
        preview={importPreview}
        importando={importando}
        onCancel={() => setImportPreview(null)}
        onConfirm={confirmarImportacion}
      />

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>
      ) : serviciosVista.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <Package className="w-14 h-14 mx-auto mb-3 text-slate-200" />
          <p className="font-medium">{vistaServicios === "archivados" ? "No hay servicios archivados" : "No hay servicios registrados"}</p>
          <p className="text-sm mt-1">{vistaServicios === "archivados" ? "Los servicios que archives aparecerán aquí." : "Crea el primer servicio con el botón de arriba"}</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {serviciosFiltrados.length === 0 && (
            <div className="text-center py-10 text-slate-400">
              <Search className="w-8 h-8 mx-auto mb-2 text-slate-200" />
              <p className="text-sm">No se encontraron servicios con los filtros aplicados</p>
            </div>
          )}
          {serviciosFiltrados.length > 0 && (
          <div className="w-full max-lg:overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500 uppercase">
                <th className="text-left py-3 px-4">Nombre</th>
                <th className="text-left py-3 px-4">Tipo</th>
                <th className="text-center py-3 px-4" title="Invasivo">INV</th>
                <th className="text-center py-3 px-4">Estado comercial</th>
                <th className="text-right py-3 px-4">Precio</th>
                <th className="text-right py-3 px-4">Sesiones</th>
                <th className="py-3 px-4"></th>
              </tr>
            </thead>
            <tbody>
              {serviciosFiltrados.map(s => (
                <tr key={s.id} className={`border-b border-slate-50 hover:bg-slate-50 ${puedeEditarServicio ? "cursor-pointer" : ""}`} onClick={() => { if (puedeEditarServicio) openEdit(s); }}>
                  <td className="py-3 px-4 font-medium text-slate-800">{s.nombre}</td>
                  <td className="py-3 px-4"><span className={`inline-flex items-center justify-center rounded-full p-2 ${TIPO_COLORS[nombreTipoServicio(s.tipo_servicio)] || "bg-slate-100 text-slate-700"}`} title={nombreTipoServicio(s.tipo_servicio)} aria-label={nombreTipoServicio(s.tipo_servicio)}><IconoTipoServicio nombre={nombreTipoServicio(s.tipo_servicio)} /></span></td>
                  <td className="py-3 px-4 text-center">{s.is_invasive ? <Zap className="w-4 h-4 text-orange-500 mx-auto" /> : <span className="text-slate-300 text-xs">—</span>}</td>
                  <td className="py-3 px-4 text-center" onClick={e => e.stopPropagation()}>
                    <Select value={s.estado_comercial || "ACTIVO"} disabled={!puedeEditarServicio} onValueChange={estado_comercial => cambiarEstadoMutation.mutate({ id: s.id, estado_comercial })}>
                      <SelectTrigger className="h-8 w-40 mx-auto text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVO">Activo</SelectItem>
                        <SelectItem value="INACTIVO">Inactivo</SelectItem>
                        <SelectItem value="DESCONTINUADO">Descontinuado</SelectItem>
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-700">{s.tipo_servicio_especial === "COMODIN_AGENDA" ? "Variable en POS" : s.tipo_precio === "GRATUITO" ? "Gratis" : !s.tipo_precio || s.tipo_precio === "POR_DEFINIR" ? "Por definir" : s.precio != null ? fmt(s.precio) : "-"}</td>
                  <td className="py-3 px-4 text-right text-slate-600">{s.numero_sesiones || "-"}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex gap-1 justify-end">
                      {vistaServicios === "activos" && puedeEditarCantidades && <button type="button" title="Configurar sesiones" aria-label={`Configurar sesiones de ${s.nombre}`} onClick={(e) => { e.stopPropagation(); setSelected(s); }} className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-700"><SlidersHorizontal className="w-4 h-4" /></button>}
                      {puedeEditarServicio && vistaServicios === "activos" ? (
                        <button title="Archivar servicio" aria-label={`Archivar ${s.nombre}`} onClick={(e) => { e.stopPropagation(); if (confirm(`¿Archivar el servicio “${s.nombre}”? Dejará de estar disponible para agenda, cotizaciones y ventas.`)) archivarMutation.mutate(s.id); }} className="p-1.5 hover:bg-amber-50 rounded-lg text-slate-400 hover:text-amber-600"><Archive className="w-4 h-4" /></button>
                      ) : (puedeEditarServicio && (
                        <>
                          <button title="Restaurar servicio" aria-label={`Restaurar ${s.nombre}`} onClick={(e) => { e.stopPropagation(); restaurarMutation.mutate(s.id); }} className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><RotateCcw className="w-4 h-4" /></button>
                          <button title="Eliminar permanentemente" aria-label={`Eliminar permanentemente ${s.nombre}`} onClick={(e) => { e.stopPropagation(); if (confirm(`¿Eliminar permanentemente “${s.nombre}”? Esta acción no se puede deshacer.`)) deleteMutation.mutate(s.id); }} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                        </>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          )}
        </div>
      )}
    </div>
  );
}