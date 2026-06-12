import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, DollarSign, TrendingDown, User, MapPin } from "lucide-react";
import { useRegional } from "@/lib/RegionalContext";

const CATEGORIAS = ["Equipamiento estético", "Mobiliario", "Tecnología", "Vehículo", "Otro"];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja"];

export default function ActivoTabInfoGeneral({ form, setForm, activo, isNew }) {
  const { config } = useRegional();

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const depreciacionAnual = (() => {
    const valor = Number(form.valor_adquisicion);
    const vida = Number(form.vida_util_años);
    if (!valor || !vida || vida <= 0) return null;
    return valor / vida;
  })();

  const fmt = (n) => n?.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

      {/* Main form - 2/3 */}
      <div className="lg:col-span-2 space-y-6">

        {/* Identificación */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 bg-teal-500 rounded-full inline-block" />
            Identificación del Equipo
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Label className="text-slate-600 text-sm">Nombre del equipo *</Label>
              <Input
                required
                value={form.nombre}
                onChange={f("nombre")}
                className="mt-1.5 rounded-xl h-11 text-base"
                placeholder="Ej: Radiofrecuencia Venus Legacy"
              />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Categoría</Label>
              <Select value={form.categoria} onValueChange={fv("categoria")}>
                <SelectTrigger className="mt-1.5 rounded-xl h-11"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Estado</Label>
              <Select value={form.estado} onValueChange={fv("estado")}>
                <SelectTrigger className="mt-1.5 rounded-xl h-11"><SelectValue /></SelectTrigger>
                <SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Marca</Label>
              <Input value={form.marca} onChange={f("marca")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: Venus Concept" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Modelo</Label>
              <Input value={form.modelo} onChange={f("modelo")} className="mt-1.5 rounded-xl h-11" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Número de serie</Label>
              <Input value={form.serial} onChange={f("serial")} className="mt-1.5 rounded-xl h-11" placeholder="S/N" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Registro INVIMA</Label>
              <Input value={form.invima} onChange={f("invima")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 2024DM-0012345" />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-slate-600 text-sm">Proveedor / Fabricante</Label>
              <Input value={form.proveedor_nombre} onChange={f("proveedor_nombre")} className="mt-1.5 rounded-xl h-11" />
            </div>
          </div>
        </div>

        {/* Ubicación */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 bg-blue-500 rounded-full inline-block" />
            Ubicación y Responsable
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-slate-600 text-sm flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> Ubicación física</Label>
              <Input value={form.ubicacion} onChange={f("ubicacion")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: Cabina 2, Sala Corporal" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Responsable</Label>
              <Input value={form.responsable || ""} onChange={f("responsable")} className="mt-1.5 rounded-xl h-11" placeholder="Nombre del responsable" />
            </div>
          </div>
        </div>

        {/* Financiero */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 bg-amber-500 rounded-full inline-block" />
            Información Financiera
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-slate-600 text-sm flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Fecha de adquisición</Label>
              <Input type="date" value={form.fecha_adquisicion} onChange={f("fecha_adquisicion")} className="mt-1.5 rounded-xl h-11" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5" /> Valor de adquisición ($)</Label>
              <Input type="number" value={form.valor_adquisicion} onChange={f("valor_adquisicion")} className="mt-1.5 rounded-xl h-11" placeholder="0" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Vida útil (años)</Label>
              <Input type="number" value={form.vida_util_años} onChange={f("vida_util_años")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 5" />
            </div>
            <div>
              <Label className="text-slate-600 text-sm">Meses de garantía</Label>
              <Input type="number" value={form.meses_garantia} onChange={f("meses_garantia")} className="mt-1.5 rounded-xl h-11" placeholder="Ej: 12" />
            </div>
          </div>

          {/* Depreciation card */}
          {depreciacionAnual !== null && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl">
                <p className="text-xs text-amber-600 font-medium uppercase tracking-wide flex items-center gap-1.5">
                  <TrendingDown className="w-3.5 h-3.5" /> Depreciación anual
                </p>
                <p className="text-xl font-bold text-amber-700 mt-1">${fmt(depreciacionAnual)}</p>
                <p className="text-xs text-amber-500 mt-0.5">Método línea recta</p>
              </div>
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl">
                <p className="text-xs text-amber-600 font-medium uppercase tracking-wide">Depreciación mensual</p>
                <p className="text-xl font-bold text-amber-700 mt-1">${fmt(depreciacionAnual / 12)}</p>
                <p className="text-xs text-amber-500 mt-0.5">por mes</p>
              </div>
            </div>
          )}
        </div>

        {/* Notas */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 bg-slate-400 rounded-full inline-block" />
            Observaciones
          </h3>
          <Textarea
            value={form.notas || ""}
            onChange={f("notas")}
            className="rounded-xl resize-none"
            rows={4}
            placeholder="Notas adicionales sobre el equipo..."
          />
        </div>
      </div>

      {/* Sidebar - 1/3 */}
      <div className="space-y-4">
        {/* Summary card */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-700">Resumen del Activo</h3>
          <div className="space-y-3">
            {[
              { label: "Estado", value: form.estado, badge: true },
              { label: "Categoría", value: form.categoria || "—" },
              { label: "Ubicación", value: form.ubicacion || "—" },
              { label: "Valor", value: form.valor_adquisicion ? `$${Number(form.valor_adquisicion).toLocaleString("es-CO")}` : "—" },
              {
                label: "Fecha adquisición",
                value: form.fecha_adquisicion
                  ? new Date(form.fecha_adquisicion + "T00:00:00").toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })
                  : "—"
              },
            ].map(({ label, value, badge }) => (
              <div key={label} className="flex items-start justify-between gap-2">
                <span className="text-xs text-slate-500 shrink-0">{label}</span>
                {badge
                  ? <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      value === "Operativo" ? "bg-emerald-100 text-emerald-700" :
                      value === "En mantenimiento" ? "bg-amber-100 text-amber-700" :
                      value === "Fuera de servicio" ? "bg-red-100 text-red-700" :
                      "bg-slate-100 text-slate-500"
                    }`}>{value}</span>
                  : <span className="text-xs font-medium text-slate-700 text-right">{value}</span>
                }
              </div>
            ))}
          </div>
        </div>

        {/* Audit card - only on edit */}
        {!isNew && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">Auditoría</h3>
            {[
              { label: "Creado por", value: activo?.creado_por || "—" },
              { label: "Fecha creación", value: activo?.fecha_creacion || "—" },
              { label: "Modificado por", value: activo?.modificado_por || "—" },
              { label: "Última modificación", value: activo?.fecha_modificacion || "—" },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="text-xs text-slate-400">{label}</p>
                <p className="text-xs font-medium text-slate-700 mt-0.5">{value}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}