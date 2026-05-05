import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, Loader2, PackageCheck, Info, Search, X } from "lucide-react";
import { formatBogota } from "../../../utils/timezone";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

// ─── Fila de insumo cargado ───────────────────────────────────────────────────
function InsumoRow({ insumo, onDelete, deleting }) {
  return (
    <div className="flex items-center justify-between px-3 py-2 border-b border-slate-50 text-sm hover:bg-slate-50 group">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-slate-800 truncate">{insumo.producto_nombre}</span>
          {insumo.codigo && <span className="text-xs text-slate-400">{insumo.codigo}</span>}
          <Badge className={insumo.origen === "Automatico" ? "bg-teal-100 text-teal-700 text-xs" : "bg-violet-100 text-violet-700 text-xs"}>
            {insumo.origen === "Automatico" ? "⚙️ Auto" : "✍️ Manual"}
          </Badge>
        </div>
        <div className="text-xs text-slate-400 mt-0.5">
          {insumo.cantidad} {insumo.unidad || "ud"} · Costo unit: {fmt(insumo.costo_unitario)} · Total: {fmt(insumo.costo_total)}
        </div>
      </div>
      <button
        onClick={() => onDelete(insumo.id)}
        disabled={deleting}
        className="ml-3 p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
      >
        {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

// ─── Formulario para agregar insumo manual ────────────────────────────────────
function AgregarInsumoForm({ onAdd, isPending }) {
  const [search, setSearch] = useState("");
  const [showDrop, setShowDrop] = useState(false);
  const [selected, setSelected] = useState(null);
  const [cantidad, setCantidad] = useState("1");

  const { data: inventario = [] } = useQuery({
    queryKey: ["inventario_insumos"],
    queryFn: () => base44.entities.Inventario.list("nombre")
  });

  const filtrados = useMemo(() => {
    if (!search.trim()) return inventario.slice(0, 20);
    const s = search.toLowerCase();
    return inventario.filter(i =>
      i.nombre.toLowerCase().includes(s) || (i.codigo || "").toLowerCase().includes(s)
    ).slice(0, 20);
  }, [inventario, search]);

  const handleSelect = (item) => {
    setSelected(item);
    setSearch(item.nombre);
    setShowDrop(false);
  };

  const handleAdd = () => {
    if (!selected) { toast.error("Selecciona un insumo"); return; }
    const cant = parseFloat(cantidad);
    if (!cant || cant <= 0) { toast.error("Ingresa una cantidad válida"); return; }
    if (cant > (selected.stock_actual || 0)) {
      toast.error(`Stock insuficiente. Disponible: ${selected.stock_actual || 0} ${selected.unidad || "ud"}`);
      return;
    }
    onAdd({
      inventario_id: selected.id,
      producto_nombre: selected.nombre,
      codigo: selected.codigo || "",
      cantidad: cant,
      unidad: selected.unidad || "",
      costo_unitario: selected.precio_compra || 0,
      costo_total: cant * (selected.precio_compra || 0),
      stock_al_consumo: selected.stock_actual || 0,
      origen: "Manual"
    });
    setSelected(null);
    setSearch("");
    setCantidad("1");
  };

  return (
    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
      <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Agregar insumo</p>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
        <Input
          value={search}
          onChange={e => { setSearch(e.target.value); setShowDrop(true); setSelected(null); }}
          onFocus={() => setShowDrop(true)}
          placeholder="Buscar producto..."
          className="pl-8 h-8 text-sm rounded-lg"
        />
        {search && (
          <button onClick={() => { setSearch(""); setSelected(null); setShowDrop(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {showDrop && filtrados.length > 0 && !selected && (
          <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto">
            {filtrados.map(item => (
              <button
                key={item.id}
                type="button"
                onMouseDown={() => handleSelect(item)}
                className="w-full flex items-center justify-between px-3 py-2 hover:bg-teal-50 text-left"
              >
                <div>
                  <p className="text-sm font-medium text-slate-700">{item.nombre}</p>
                  <p className="text-xs text-slate-400">{item.codigo || ""} · Stock: {item.stock_actual || 0} {item.unidad || "ud"}</p>
                </div>
                <span className="text-xs text-teal-600 font-medium ml-2">{fmt(item.precio_compra)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Input
            type="number"
            value={cantidad}
            onChange={e => setCantidad(e.target.value)}
            min="0.01"
            step="0.01"
            placeholder="Cantidad"
            className="h-8 text-sm rounded-lg"
          />
        </div>
        {selected && (
          <span className="text-xs text-slate-500 whitespace-nowrap">
            Stock: {selected.stock_actual || 0} {selected.unidad || "ud"}
          </span>
        )}
        <Button
          type="button"
          onClick={handleAdd}
          disabled={isPending || !selected}
          size="sm"
          className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg h-8 px-3 gap-1"
        >
          {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Agregar
        </Button>
      </div>
    </div>
  );
}

// ─── Dialog principal ─────────────────────────────────────────────────────────
export default function InsumoConsumoDialog({ open, onClose, session, treatment, patient, profesionalName }) {
  const queryClient = useQueryClient();

  // Insumos ya registrados para esta sesión
  const { data: insumos = [], isLoading } = useQuery({
    queryKey: ["insumos_sesion", session?.id],
    queryFn: () => base44.entities.InsumoConsumo.filter({ session_evolution_id: session.id }),
    enabled: !!session?.id
  });

  // Componentes tipo "Insumo" configurados para el servicio (via SesionServicio)
  // Buscaremos por nombre del tratamiento → servicio → sesiones configuradas
  const { data: todasSesionesServicio = [] } = useQuery({
    queryKey: ["sesiones_servicio_para_tratamiento", treatment?.treatment_name],
    queryFn: async () => {
      const servicios = await base44.entities.Servicio.filter({ nombre: treatment.treatment_name });
      if (!servicios.length) return [];
      const sesiones = await base44.entities.SesionServicio.filter({ servicio_id: servicios[0].id });
      return sesiones;
    },
    enabled: !!treatment?.treatment_name
  });

  const { data: componentesAutoAll = [] } = useQuery({
    queryKey: ["componentes_auto", todasSesionesServicio.map(s => s.id).join(",")],
    queryFn: async () => {
      if (!todasSesionesServicio.length) return [];
      const all = await base44.entities.ComponenteSesion.list();
      const sesionIds = new Set(todasSesionesServicio.map(s => s.id));
      return all.filter(c => sesionIds.has(c.sesion_id) && c.tipo_componente === "Insumo");
    },
    enabled: todasSesionesServicio.length > 0
  });

  // Componentes de la sesión con número coincidente al session.session_number
  const componentesAutoSesion = useMemo(() => {
    if (!session?.session_number || !todasSesionesServicio.length) return [];
    const sesionConf = todasSesionesServicio.find(s => s.numero_sesion === session.session_number);
    if (!sesionConf) return componentesAutoAll; // si no hay sesión específica, usa todos
    return componentesAutoAll.filter(c => c.sesion_id === sesionConf.id);
  }, [componentesAutoAll, todasSesionesServicio, session]);

  const hayComponentesAuto = componentesAutoSesion.length > 0;

  // Carga automática de insumos desde componentes
  const cargaAutoMutation = useMutation({
    mutationFn: async () => {
      // Obtener inventario para buscar por nombre
      const inventarioAll = await base44.entities.Inventario.list();
      const hoy = formatBogota(new Date(), "yyyy-MM-dd");
      const creados = [];
      for (const comp of componentesAutoSesion) {
        const inv = inventarioAll.find(i => i.nombre.toLowerCase() === comp.nombre_componente.toLowerCase());
        if (!inv) continue;
        const cant = comp.cantidad || 1;
        await base44.entities.InsumoConsumo.create({
          inventario_id: inv.id,
          producto_nombre: inv.nombre,
          codigo: inv.codigo || "",
          cantidad: cant,
          unidad: inv.unidad || "",
          costo_unitario: inv.precio_compra || 0,
          costo_total: cant * (inv.precio_compra || 0),
          stock_al_consumo: inv.stock_actual || 0,
          paciente_id: patient.id,
          paciente_nombre: `${patient.first_name} ${patient.last_name}`,
          treatment_plan_id: treatment.id,
          treatment_nombre: treatment.treatment_name,
          session_evolution_id: session.id,
          sesion_numero: session.session_number,
          colaborador_nombre: profesionalName || "",
          origen: "Automatico",
          fecha: hoy
        });
        // Actualizar inventario
        await base44.entities.Inventario.update(inv.id, {
          stock_actual: Math.max(0, (inv.stock_actual || 0) - cant)
        });
        creados.push(inv.nombre);
      }
      return creados;
    },
    onSuccess: (creados) => {
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario_insumos"] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success(`${creados.length} insumo(s) cargados automáticamente`);
    },
    onError: (e) => toast.error("Error al cargar insumos: " + e.message)
  });

  // Agregar insumo manual
  const addMutation = useMutation({
    mutationFn: async (data) => {
      const hoy = formatBogota(new Date(), "yyyy-MM-dd");
      await base44.entities.InsumoConsumo.create({
        ...data,
        paciente_id: patient.id,
        paciente_nombre: `${patient.first_name} ${patient.last_name}`,
        treatment_plan_id: treatment.id,
        treatment_nombre: treatment.treatment_name,
        session_evolution_id: session.id,
        sesion_numero: session.session_number,
        colaborador_nombre: profesionalName || "",
        fecha: hoy
      });
      // Descontar del inventario
      const inv = await base44.entities.Inventario.filter({ id: data.inventario_id });
      if (inv.length) {
        await base44.entities.Inventario.update(data.inventario_id, {
          stock_actual: Math.max(0, (inv[0].stock_actual || 0) - data.cantidad)
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario_insumos"] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success("Insumo agregado y stock actualizado");
    },
    onError: (e) => toast.error("Error: " + e.message)
  });

  // Eliminar insumo (y devolver stock)
  const [deletingId, setDeletingId] = useState(null);
  const deleteMutation = useMutation({
    mutationFn: async (insumo) => {
      await base44.entities.InsumoConsumo.delete(insumo.id);
      // Devolver stock
      const inv = await base44.entities.Inventario.filter({ id: insumo.inventario_id });
      if (inv.length) {
        await base44.entities.Inventario.update(insumo.inventario_id, {
          stock_actual: (inv[0].stock_actual || 0) + insumo.cantidad
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["insumos_sesion", session?.id] });
      queryClient.invalidateQueries({ queryKey: ["inventario_insumos"] });
      queryClient.invalidateQueries({ queryKey: ["inventario"] });
      toast.success("Insumo eliminado y stock restaurado");
      setDeletingId(null);
    },
    onError: (e) => toast.error("Error: " + e.message)
  });

  const totalCosto = insumos.reduce((s, i) => s + (i.costo_total || 0), 0);
  const yaCargoAuto = insumos.some(i => i.origen === "Automatico");

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-teal-700">
            <PackageCheck className="w-5 h-5" />
            Insumos — Sesión #{session?.session_number}
          </DialogTitle>
          <p className="text-xs text-slate-500 mt-0.5">{treatment?.treatment_name} · {patient?.first_name} {patient?.last_name}</p>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Carga automática */}
          {hayComponentesAuto && !yaCargoAuto && (
            <div className="flex items-start gap-3 p-3 bg-teal-50 border border-teal-200 rounded-xl">
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-teal-800">Insumos configurados disponibles</p>
                <p className="text-xs text-teal-600 mt-0.5">
                  {componentesAutoSesion.length} insumo(s) desde la configuración de sesiones: {componentesAutoSesion.map(c => c.nombre_componente).join(", ")}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => cargaAutoMutation.mutate()}
                disabled={cargaAutoMutation.isPending}
                className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg shrink-0"
              >
                {cargaAutoMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "⚡ Cargar"}
              </Button>
            </div>
          )}

          {hayComponentesAuto && yaCargoAuto && (
            <div className="flex items-center gap-2 p-2.5 bg-green-50 border border-green-200 rounded-xl text-xs text-green-700">
              <PackageCheck className="w-4 h-4" />
              Insumos automáticos ya cargados. Puedes agregar más manualmente.
            </div>
          )}

          {!hayComponentesAuto && (
            <div className="flex items-center gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
              <Info className="w-4 h-4" />
              No hay insumos configurados en las sesiones del servicio. Agrega los insumos manualmente.
            </div>
          )}

          {/* Lista de insumos registrados */}
          {isLoading ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> Cargando...
            </div>
          ) : insumos.length > 0 ? (
            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Insumos registrados ({insumos.length})
              </div>
              {insumos.map(ins => (
                <InsumoRow
                  key={ins.id}
                  insumo={ins}
                  onDelete={(id) => {
                    setDeletingId(id);
                    deleteMutation.mutate(ins);
                  }}
                  deleting={deletingId === ins.id && deleteMutation.isPending}
                />
              ))}
              <div className="flex justify-between items-center px-3 py-2 bg-slate-50 border-t border-slate-100">
                <span className="text-xs text-slate-500 font-medium">Costo total insumos</span>
                <span className="text-sm font-bold text-teal-700">{fmt(totalCosto)}</span>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 text-slate-400">
              <PackageCheck className="w-10 h-10 mx-auto mb-2 text-slate-200" />
              <p className="text-sm">No hay insumos registrados en esta sesión</p>
            </div>
          )}

          {/* Formulario agregar manual */}
          <AgregarInsumoForm onAdd={(data) => addMutation.mutate(data)} isPending={addMutation.isPending} />
        </div>
      </DialogContent>
    </Dialog>
  );
}