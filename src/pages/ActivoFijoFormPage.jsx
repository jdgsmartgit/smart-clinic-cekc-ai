import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ChevronLeft, Loader2, Save } from "lucide-react";

const CATEGORIAS = ["Equipo facial", "Equipo corporal", "Equipo multifuncional", "Bienestar", "Diagnóstico", "Mobiliario clínico", "Esterilización", "Administrativo", "Tecnología"];
const ESTADOS = ["Operativo", "En mantenimiento", "Fuera de servicio", "Dado de baja", "Pendiente instalación"];
const TIPOS_EQUIPO = ["Radiofrecuencia", "Cavitación", "Ultrasonido", "Vacumterapia", "Electroporación", "Electroestimulación", "LED", "Alta frecuencia", "Crioterapia", "Presoterapia", "Bioimpedancia", "Vapor ozono", "Manual", "Otro"];

const empty = {
  nombre: "", codigo_interno: "", categoria: "", tipo_equipo: "", marca: "", modelo: "",
  serial: "", invima: "", proveedor_nombre: "", responsable: "",
  fecha_adquisicion: "", valor_adquisicion: "", vida_util_años: "",
  meses_garantia: "", estado: "Operativo", ubicacion: "", notas: "",
};

export default function ActivoFijoFormPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("editId");
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const [form, setForm] = useState(empty);

  // Cargar activo si es edición
  const { isLoading: loadingActivo } = useQuery({
    queryKey: ["activo", editId],
    queryFn: () => base44.entities.ActivoFijo.get(editId),
    enabled: !!editId,
    onSuccess: (a) => {
      setForm({
        nombre: a.nombre || "", codigo_interno: a.codigo_interno || "",
        categoria: a.categoria || "", tipo_equipo: a.tipo_equipo || "",
        marca: a.marca || "", modelo: a.modelo || "", serial: a.serial || "",
        invima: a.invima || "", proveedor_nombre: a.proveedor_nombre || "",
        responsable: a.responsable || "",
        fecha_adquisicion: a.fecha_adquisicion || "", valor_adquisicion: a.valor_adquisicion || "",
        vida_util_años: a.vida_util_años || "", meses_garantia: a.meses_garantia || "",
        estado: a.estado || "Operativo", ubicacion: a.ubicacion || "", notas: a.notas || "",
      });
    }
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId
      ? base44.entities.ActivoFijo.update(editId, d)
      : base44.entities.ActivoFijo.create({
          ...d,
          tenant_id: tenant?.id || null,
          empresa_id: empresa?.id || null,
          sede_id: sede?.id || null,
        }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["activos"] });
      toast.success(editId ? "Activo actualizado" : "Activo creado correctamente");
      if (editId) {
        navigate(`/ActivoHojaVida?id=${editId}`);
      } else {
        navigate(`/ActivoHojaVida?id=${result.id}`);
      }
    }
  });

  const f = (key) => ({
    value: form[key] || "",
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  const depreciacionAnual = (() => {
    const valor = Number(form.valor_adquisicion);
    const vida = Number(form.vida_util_años);
    if (!valor || !vida || vida <= 0) return null;
    return valor / vida;
  })();

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate({
      ...form,
      valor_adquisicion: Number(form.valor_adquisicion) || undefined,
      vida_util_años: Number(form.vida_util_años) || undefined,
      meses_garantia: Number(form.meses_garantia) || undefined,
    });
  };

  if (editId && loadingActivo) {
    return <div className="flex items-center justify-center min-h-screen"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-teal-50/20">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-slate-100 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/ActivosFijos")} className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-800 transition-colors">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-800">{editId ? "Editar Activo Fijo" : "Nuevo Activo Fijo"}</h1>
            <p className="text-xs text-slate-500">{editId ? "Modifica los datos del equipo" : "Registra un nuevo equipo en el sistema"}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/ActivosFijos")} className="rounded-xl">
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saveMutation.isPending}
            className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"
          >
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {editId ? "Guardar cambios" : "Crear activo"}
          </Button>
        </div>
      </div>

      {/* Content */}
      <form onSubmit={handleSubmit} className="max-w-4xl mx-auto p-6 space-y-8">

        {/* Información Básica */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <p className="text-xs font-semibold text-teal-600 uppercase tracking-wider mb-5">Información básica</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <Label>Nombre del equipo *</Label>
              <Input required {...f("nombre")} className="mt-1 rounded-xl" placeholder="Ej: Radiofrecuencia Indiba" />
            </div>
            <div>
              <Label>Código interno</Label>
              <Input {...f("codigo_interno")} className="mt-1 rounded-xl" placeholder="Ej: AF-001" />
            </div>
            <div>
              <Label>Estado</Label>
              <Select value={form.estado || "Operativo"} onValueChange={v => setForm(p => ({ ...p, estado: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{ESTADOS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Categoría</Label>
              <Select value={form.categoria || ""} onValueChange={v => setForm(p => ({ ...p, categoria: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{CATEGORIAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tipo de equipo</Label>
              <Select value={form.tipo_equipo || ""} onValueChange={v => setForm(p => ({ ...p, tipo_equipo: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>{TIPOS_EQUIPO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Marca</Label><Input {...f("marca")} className="mt-1 rounded-xl" /></div>
            <div><Label>Modelo</Label><Input {...f("modelo")} className="mt-1 rounded-xl" /></div>
            <div><Label>Serial / Número de serie</Label><Input {...f("serial")} className="mt-1 rounded-xl" /></div>
            <div><Label>Registro INVIMA</Label><Input {...f("invima")} className="mt-1 rounded-xl" /></div>
            <div><Label>Proveedor</Label><Input {...f("proveedor_nombre")} className="mt-1 rounded-xl" placeholder="Nombre del proveedor" /></div>
            <div><Label>Responsable</Label><Input {...f("responsable")} className="mt-1 rounded-xl" placeholder="Persona a cargo" /></div>
            <div className="md:col-span-2">
              <Label>Ubicación</Label>
              <Input {...f("ubicacion")} className="mt-1 rounded-xl" placeholder="Ej: Sala 1, Cabina 3, Bodega" />
            </div>
          </div>
        </div>

        {/* Datos Financieros */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <p className="text-xs font-semibold text-teal-600 uppercase tracking-wider mb-5">Datos financieros</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><Label>Fecha de adquisición</Label><Input type="date" {...f("fecha_adquisicion")} className="mt-1 rounded-xl" /></div>
            <div><Label>Valor de adquisición ($)</Label><Input type="number" {...f("valor_adquisicion")} className="mt-1 rounded-xl" placeholder="0" /></div>
            <div><Label>Vida útil (años)</Label><Input type="number" {...f("vida_util_años")} className="mt-1 rounded-xl" placeholder="0" /></div>
            <div><Label>Garantía (meses)</Label><Input type="number" {...f("meses_garantia")} className="mt-1 rounded-xl" placeholder="0" /></div>
          </div>
          {depreciacionAnual !== null && (
            <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-600 font-medium">Depreciación estimada (línea recta)</p>
                <p className="text-xl font-bold text-amber-700">${depreciacionAnual.toLocaleString("es-CO", { maximumFractionDigits: 0 })} / año</p>
              </div>
              <p className="text-sm text-amber-500 font-medium">${(depreciacionAnual / 12).toLocaleString("es-CO", { maximumFractionDigits: 0 })} / mes</p>
            </div>
          )}
        </div>

        {/* Notas */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <p className="text-xs font-semibold text-teal-600 uppercase tracking-wider mb-5">Notas adicionales</p>
          <textarea
            value={form.notas || ""}
            onChange={e => setForm(p => ({ ...p, notas: e.target.value }))}
            rows={4}
            placeholder="Observaciones generales del equipo..."
            className="w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
          />
        </div>

        {/* Footer botones */}
        <div className="flex justify-end gap-3 pb-8">
          <Button type="button" variant="outline" onClick={() => navigate("/ActivosFijos")} className="rounded-xl px-6">
            Cancelar
          </Button>
          <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl px-8 gap-2">
            {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {editId ? "Guardar cambios" : "Crear activo"}
          </Button>
        </div>
      </form>
    </div>
  );
}