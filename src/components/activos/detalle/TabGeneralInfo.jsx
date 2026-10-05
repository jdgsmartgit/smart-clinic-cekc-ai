import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Camera, TrendingDown, Calendar, User, MapPin } from "lucide-react";
import { toast } from "sonner";

const CATEGORIAS = [
  "Equipamiento estético", "Equipamiento médico", "Mobiliario", "Tecnología",
  "Infraestructura", "Vehículo", "Otro"
];
const TIPOS_EQUIPO = [
  "Radiofrecuencia", "Ultrasonido", "Láser", "Depilación IPL", "Criolipolisis",
  "Presoterapia", "Electrostimulación", "Masaje mecánico", "LED/Fototerapia",
  "Cavitación", "Camilla", "Otro"
];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja"];

const STATE_COLORS = {
  "Operativo": "bg-emerald-100 text-emerald-700",
  "En mantenimiento": "bg-amber-100 text-amber-700",
  "Fuera de servicio": "bg-red-100 text-red-700",
  "Dado de baja": "bg-slate-100 text-slate-500"
};

const TONOS = {
  slate: { box: "bg-slate-50 border-slate-100", label: "text-slate-500", value: "text-slate-700" },
  amber: { box: "bg-amber-50 border-amber-100", label: "text-amber-500", value: "text-amber-700" },
  teal: { box: "bg-teal-50 border-teal-100", label: "text-teal-600", value: "text-teal-800" },
};

export default function TabGeneralInfo({ form, onChange, activo, mode }) {
  const { config } = useRegional();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoRef = useRef(null);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onChange({ foto_url: file_url });
      toast.success("Foto subida correctamente");
    } catch {
      toast.error("Error al subir la foto");
    } finally {
      setUploadingPhoto(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  };

  // Depreciación
  const depAnual = (() => {
    const v = Number(form.valor_adquisicion);
    const u = Number(form.vida_util_años);
    if (!v || !u || u <= 0) return null;
    return v / u;
  })();

  // Valor en libros actual (dato calculado, no editable; no es el valor residual económico del TCO)
  const valorEnLibros = (() => {
    if (!depAnual || !form.fecha_adquisicion) return null;
    const inicio = new Date(form.fecha_adquisicion);
    const hoy = new Date();
    const añosTranscurridos = (hoy - inicio) / (1000 * 60 * 60 * 24 * 365.25);
    const enLibros = Number(form.valor_adquisicion) - depAnual * añosTranscurridos;
    return Math.max(0, enLibros);
  })();

  // Mantenimiento histórico acumulado (misma consulta del cálculo del costo por minuto)
  const { data: mantenimientoAcumulado = 0 } = useQuery({
    queryKey: ["mantenimiento_acumulado_activo", activo?.id],
    queryFn: async () => {
      const res = await base44.entities.MantenimientoActivo.aggregate({
        query: { activo_id: activo.id, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id, costo: { $exists: true } },
        sum: ["costo"],
      });
      return res?.rows?.[0]?.sum_costo ?? 0;
    },
    enabled: !!activo?.id,
  });

  const fmt = (n) => n?.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

      {/* ─── COLUMNA PRINCIPAL (2/3) ─── */}
      <div className="lg:col-span-2 space-y-6">

        {/* === Card: Identificación === */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-5 bg-teal-500 rounded-full" />
            <h3 className="font-semibold text-slate-700 text-sm">Identificación del equipo</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Foto */}
            <div className="sm:col-span-2 flex items-center gap-4">
              <div className="relative w-20 h-20 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden cursor-pointer group"
                onClick={() => photoRef.current?.click()}>
                {uploadingPhoto
                  ? <Loader2 className="w-6 h-6 animate-spin text-teal-400" />
                  : form.foto_url
                    ? <img src={form.foto_url} alt="" className="w-full h-full object-cover" />
                    : <Camera className="w-6 h-6 text-slate-300 group-hover:text-teal-400 transition-colors" />
                }
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-2xl" />
              </div>
              <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              <div>
                <p className="text-sm font-medium text-slate-700">Foto del equipo</p>
                <p className="text-xs text-slate-400 mt-0.5">Click para subir. JPG, PNG recomendado.</p>
              </div>
            </div>

            <div className="sm:col-span-2">
              <Label className="text-xs font-medium text-slate-600">Nombre del equipo *</Label>
              <Input
                value={form.nombre}
                onChange={e => onChange({ nombre: e.target.value })}
                className="mt-1.5 rounded-xl h-10"
                placeholder="Ej: Radiofrecuencia Venus Legacy"
              />
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Categoría *</Label>
              <Select value={form.categoria} onValueChange={v => onChange({ categoria: v })}>
                <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Tipo de equipo</Label>
              <Select value={form.tipo_equipo} onValueChange={v => onChange({ tipo_equipo: v })}>
                <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{TIPOS_EQUIPO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Estado</Label>
              <Select value={form.estado} onValueChange={v => onChange({ estado: v })}>
                <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-600">Código interno</Label>
              <Input
                value={form.codigo_interno}
                onChange={e => onChange({ codigo_interno: e.target.value })}
                className="mt-1.5 rounded-xl h-10 font-mono text-sm"
                placeholder="Se genera automáticamente"
              />
            </div>
          </div>
        </div>

        {/* === Card: Fabricante / Proveedor === */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-5 bg-cyan-500 rounded-full" />
            <h3 className="font-semibold text-slate-700 text-sm">Fabricante y proveedor</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><Label className="text-xs font-medium text-slate-600">Marca</Label>
              <Input value={form.marca} onChange={e => onChange({ marca: e.target.value })} className="mt-1.5 rounded-xl h-10" /></div>
            <div><Label className="text-xs font-medium text-slate-600">Modelo</Label>
              <Input value={form.modelo} onChange={e => onChange({ modelo: e.target.value })} className="mt-1.5 rounded-xl h-10" /></div>
            <div><Label className="text-xs font-medium text-slate-600">Fabricante</Label>
              <Input value={form.fabricante} onChange={e => onChange({ fabricante: e.target.value })} className="mt-1.5 rounded-xl h-10" /></div>
            <div><Label className="text-xs font-medium text-slate-600">Serial / N° serie</Label>
              <Input value={form.serial} onChange={e => onChange({ serial: e.target.value })} className="mt-1.5 rounded-xl h-10 font-mono" /></div>
            <div className="sm:col-span-2">
              <Label className="text-xs font-medium text-slate-600">Proveedor</Label>
              <Input value={form.proveedor_nombre} onChange={e => onChange({ proveedor_nombre: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="Nombre del proveedor" /></div>
          </div>
        </div>

        {/* === Card: Ubicación === */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-5 bg-violet-400 rounded-full" />
            <h3 className="font-semibold text-slate-700 text-sm">Ubicación y responsable</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><Label className="text-xs font-medium text-slate-600">Ubicación / Cabina</Label>
              <div className="relative mt-1.5">
                <MapPin className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input value={form.ubicacion} onChange={e => onChange({ ubicacion: e.target.value })} className="rounded-xl h-10 pl-8" placeholder="Ej: Sala 3, Cabina 2" />
              </div>
            </div>
            <div><Label className="text-xs font-medium text-slate-600">Responsable</Label>
              <div className="relative mt-1.5">
                <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input value={form.responsable_nombre} onChange={e => onChange({ responsable_nombre: e.target.value })} className="rounded-xl h-10 pl-8" placeholder="Nombre del responsable" />
              </div>
            </div>
          </div>
        </div>

        {/* === Card: Datos financieros === */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1 h-5 bg-amber-400 rounded-full" />
            <h3 className="font-semibold text-slate-700 text-sm">Datos financieros</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-medium text-slate-600">Fecha de adquisición</Label>
              <Input type="date" value={form.fecha_adquisicion} onChange={e => onChange({ fecha_adquisicion: e.target.value })} className="mt-1.5 rounded-xl h-10" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Valor de adquisición ($)</Label>
              <Input type="number" value={form.valor_adquisicion} onChange={e => onChange({ valor_adquisicion: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="0" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Vida útil (años)</Label>
              <Input type="number" value={form.vida_util_años} onChange={e => onChange({ vida_util_años: e.target.value })} className="mt-1.5 rounded-xl h-10" />
            </div>
            <div>
              <Label className="text-xs font-medium text-slate-600">Meses de garantía</Label>
              <Input type="number" value={form.meses_garantia} onChange={e => onChange({ meses_garantia: e.target.value })} className="mt-1.5 rounded-xl h-10" />
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-5 space-y-4">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Costos adicionales</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[['costo_instalacion','Costo de instalación'],['costo_adecuacion','Costo de adecuación'],['otros_costos_iniciales','Otros costos iniciales'],['otros_costos_propiedad','Otros costos de propiedad']].map(([campo, etiqueta]) => <div key={campo}><Label className="text-xs font-medium text-slate-600">{etiqueta} ($)</Label><Input type="number" min="0" value={form[campo]} onChange={e => onChange({ [campo]: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="0" /></div>)}
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2">Parámetros operativos</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[['dias_operativos_mes','Días operativos / mes'],['horas_disponibles_dia','Horas disponibles / día'],['factor_utilizacion','Factor de utilización (%)']].map(([campo, etiqueta]) => <div key={campo}><Label className="text-xs font-medium text-slate-600">{etiqueta}</Label><Input type="number" min="0" max={campo === 'factor_utilizacion' ? '100' : undefined} value={form[campo]} onChange={e => onChange({ [campo]: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="Requerido" /></div>)}
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Cálculos</p>
            {activo?.tco !== null && activo?.tco !== undefined ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: "Mantenimiento acumulado", value: `$${fmt(mantenimientoAcumulado)}`, tono: "slate" },
                  { label: "TCO", value: `$${fmt(activo.tco)}`, tono: "slate" },
                  depAnual !== null && { label: "Depreciación anual", value: `$${fmt(depAnual)}`, tono: "amber" },
                  depAnual !== null && { label: "Depreciación mensual", value: `$${fmt(depAnual / 12)}`, tono: "amber" },
                  valorEnLibros !== null && { label: "Valor en libros actual", value: `$${fmt(valorEnLibros)}`, tono: "teal" },
                  { label: "Minutos productivos", value: fmt(activo.minutos_productivos_vida_util), tono: "slate" },
                  { label: "Costo por minuto", value: `$${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(activo.costo_minuto)}`, tono: "teal" },
                ].filter(Boolean).map((c) => (
                  <div key={c.label} className={`border rounded-xl p-3 text-center ${TONOS[c.tono].box}`}>
                    <p className={`text-xs font-medium uppercase tracking-wide mb-1 ${TONOS[c.tono].label}`}>{c.label}</p>
                    <p className={`text-lg font-bold ${TONOS[c.tono].value}`}>{c.value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl p-3">Complete los costos adicionales y los parámetros operativos para calcular el TCO y el costo por minuto.</p>
            )}
          </div>
        </div>

        {/* === Card: Notas === */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-5 bg-slate-300 rounded-full" />
            <h3 className="font-semibold text-slate-700 text-sm">Notas adicionales</h3>
          </div>
          <Textarea
            value={form.notas}
            onChange={e => onChange({ notas: e.target.value })}
            className="rounded-xl resize-none"
            rows={3}
            placeholder="Observaciones generales del equipo..."
          />
        </div>
      </div>

      {/* ─── SIDEBAR (1/3) ─── */}
      <div className="space-y-4">
        {/* Estado actual */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Estado actual</p>
          <Badge className={`text-sm px-3 py-1.5 rounded-xl ${STATE_COLORS[form.estado] || "bg-slate-100 text-slate-500"}`}>
            {form.estado || "Sin definir"}
          </Badge>
        </div>

        {/* Auditoría */}
        {activo && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Auditoría</p>
            {[
              { label: "Creado por", value: activo.creado_por },
              { label: "Fecha creación", value: activo.fecha_creacion },
              { label: "Modificado por", value: activo.modificado_por },
              { label: "Última modificación", value: activo.fecha_modificacion },
            ].map(r => r.value && (
              <div key={r.label}>
                <p className="text-xs text-slate-400">{r.label}</p>
                <p className="text-sm text-slate-700 font-medium">{r.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Mantenimiento resumen */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-3">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Mantenimiento</p>
          <div>
            <Label className="text-xs font-medium text-slate-600">Mant. por año</Label>
            <Input
              type="number"
              value={form.frecuencia_mantenimientos}
              onChange={e => onChange({ frecuencia_mantenimientos: e.target.value })}
              className="mt-1 rounded-xl h-9 text-sm"
              placeholder="Ej: 2"
            />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Último mantenimiento</Label>
            <Input type="date" value={form.ultimo_mantenimiento} onChange={e => onChange({ ultimo_mantenimiento: e.target.value })} className="mt-1 rounded-xl h-9 text-sm" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Próximo mantenimiento</Label>
            <Input type="date" value={form.proximo_mantenimiento} onChange={e => onChange({ proximo_mantenimiento: e.target.value })} className="mt-1 rounded-xl h-9 text-sm" />
          </div>
        </div>

        {/* Tip */}
        {mode === "create" && (
          <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4">
            <p className="text-xs text-teal-600 font-medium mb-1">💡 Tip</p>
            <p className="text-xs text-teal-500 leading-relaxed">
              Guarda primero la información general. Luego podrás registrar mantenimientos, documentos e incidentes en las demás pestañas.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}