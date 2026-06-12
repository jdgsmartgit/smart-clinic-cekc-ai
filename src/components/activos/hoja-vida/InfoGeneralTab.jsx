import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Pencil, Save, X } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = ["Equipo facial", "Equipo corporal", "Equipo multifuncional", "Bienestar", "Diagnóstico", "Mobiliario clínico", "Esterilización", "Administrativo", "Tecnología"];
const TIPOS_EQUIPO = ["Radiofrecuencia", "Cavitación", "Ultrasonido", "Vacumterapia", "Electroporación", "Electroestimulación", "LED", "Alta frecuencia", "Crioterapia", "Presoterapia", "Bioimpedancia", "Vapor ozono", "Manual", "Otro"];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja", "Pendiente instalación"];

export default function InfoGeneralTab({ activo }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ ...activo });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.ActivoFijo.update(activo.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activo", activo.id] });
      queryClient.invalidateQueries({ queryKey: ["activos"] });
      toast.success("Información actualizada");
      setEditing(false);
    },
    onError: () => toast.error("Error al actualizar")
  });

  const f = (key) => ({
    value: form[key] || "",
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800">Información General</h3>
        {!editing
          ? <Button variant="outline" size="sm" onClick={() => { setForm({ ...activo }); setEditing(true); }} className="rounded-xl gap-1.5">
              <Pencil className="w-3.5 h-3.5" /> Editar
            </Button>
          : <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(false)} className="rounded-xl"><X className="w-3.5 h-3.5" /></Button>
              <Button size="sm" onClick={() => updateMutation.mutate(form)} disabled={updateMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5">
                {updateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar
              </Button>
            </div>
        }
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Nombre" editing={editing}>
          {editing ? <Input {...f("nombre")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-800 font-medium">{activo.nombre}</p>}
        </Field>
        <Field label="Código Interno" editing={editing}>
          {editing ? <Input {...f("codigo_interno")} className="mt-1 rounded-xl" placeholder="AF-001" /> : <p className="mt-1 text-sm text-slate-700">{activo.codigo_interno || "—"}</p>}
        </Field>
        <Field label="Categoría" editing={editing}>
          {editing
            ? <Select value={form.categoria} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
            : <p className="mt-1 text-sm text-slate-700">{activo.categoria || "—"}</p>}
        </Field>
        <Field label="Tipo de Equipo" editing={editing}>
          {editing
            ? <Select value={form.tipo_equipo} onValueChange={v => setForm(p => ({ ...p, tipo_equipo: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_EQUIPO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
            : <p className="mt-1 text-sm text-slate-700">{activo.tipo_equipo || "—"}</p>}
        </Field>
        <Field label="Marca" editing={editing}>
          {editing ? <Input {...f("marca")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.marca || "—"}</p>}
        </Field>
        <Field label="Modelo" editing={editing}>
          {editing ? <Input {...f("modelo")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.modelo || "—"}</p>}
        </Field>
        <Field label="Serial" editing={editing}>
          {editing ? <Input {...f("serial")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.serial || "—"}</p>}
        </Field>
        <Field label="Fabricante" editing={editing}>
          {editing ? <Input {...f("fabricante")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.fabricante || "—"}</p>}
        </Field>
        <Field label="País de Fabricación" editing={editing}>
          {editing ? <Input {...f("pais_fabricacion")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.pais_fabricacion || "—"}</p>}
        </Field>
        <Field label="Estado" editing={editing}>
          {editing
            ? <Select value={form.estado} onValueChange={v => setForm(p => ({ ...p, estado: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
            : <p className="mt-1 text-sm text-slate-700">{activo.estado || "—"}</p>}
        </Field>
        <Field label="Ubicación" editing={editing}>
          {editing ? <Input {...f("ubicacion")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.ubicacion || "—"}</p>}
        </Field>
        <Field label="Responsable" editing={editing}>
          {editing ? <Input {...f("responsable")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.responsable || "—"}</p>}
        </Field>
        <Field label="Fecha de Adquisición" editing={editing}>
          {editing ? <Input type="date" {...f("fecha_adquisicion")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.fecha_adquisicion || "—"}</p>}
        </Field>
        <Field label="Valor Adquisición" editing={editing}>
          {editing ? <Input type="number" {...f("valor_adquisicion")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.valor_adquisicion ? `$${Number(activo.valor_adquisicion).toLocaleString("es-CO")}` : "—"}</p>}
        </Field>
        <Field label="Vida Útil (años)" editing={editing}>
          {editing ? <Input type="number" {...f("vida_util_años")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.vida_util_años || "—"}</p>}
        </Field>
        <Field label="Meses de Garantía" editing={editing}>
          {editing ? <Input type="number" {...f("meses_garantia")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.meses_garantia ? `${activo.meses_garantia} meses` : "—"}</p>}
        </Field>
        <Field label="Proveedor" editing={editing}>
          {editing ? <Input {...f("proveedor_nombre")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.proveedor_nombre || "—"}</p>}
        </Field>
        <Field label="Notas" editing={editing} fullWidth>
          {editing ? <Input {...f("notas")} className="mt-1 rounded-xl" /> : <p className="mt-1 text-sm text-slate-700">{activo.notas || "—"}</p>}
        </Field>
      </div>

      {/* Depreciación */}
      {activo.valor_adquisicion && activo.vida_util_años && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-2">Depreciación Línea Recta</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-amber-500">Anual</p>
              <p className="text-lg font-bold text-amber-700">${(Number(activo.valor_adquisicion) / Number(activo.vida_util_años)).toLocaleString("es-CO", { maximumFractionDigits: 0 })}</p>
            </div>
            <div>
              <p className="text-xs text-amber-500">Mensual</p>
              <p className="text-lg font-bold text-amber-700">${(Number(activo.valor_adquisicion) / Number(activo.vida_util_años) / 12).toLocaleString("es-CO", { maximumFractionDigits: 0 })}</p>
            </div>
          </div>
        </div>
      )}

      {/* Auditoría */}
      <div className="border-t pt-4">
        <p className="text-xs font-semibold text-slate-400 uppercase mb-3">Auditoría</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Creado por", value: activo.creado_por },
            { label: "Fecha creación", value: activo.fecha_creacion },
            { label: "Modificado por", value: activo.modificado_por },
            { label: "Última modificación", value: activo.fecha_modificacion },
          ].map(({ label, value }) => (
            <div key={label}>
              <p className="text-xs text-slate-400">{label}</p>
              <p className="text-xs font-medium text-slate-700 mt-0.5">{value || "—"}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children, editing, fullWidth }) {
  return (
    <div className={fullWidth ? "md:col-span-2" : ""}>
      <Label className="text-xs text-slate-500">{label}</Label>
      {children}
    </div>
  );
}