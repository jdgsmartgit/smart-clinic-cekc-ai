import { useState } from "react";
import { Cpu, Plus, Pencil, Trash2, Search, Loader2, FileText, Eye } from "lucide-react";
import ImportExportButtons from "../components/ImportExportButtons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import ActivoFijoForm from "@/components/activos/ActivoFijoForm";

const STATE_COLORS = {
  "Operativo": "bg-green-100 text-green-700",
  "En mantenimiento": "bg-yellow-100 text-yellow-700",
  "Fuera de servicio": "bg-red-100 text-red-700",
  "Dado de baja": "bg-slate-100 text-slate-500",
  "Pendiente instalación": "bg-blue-100 text-blue-700",
};

const empty = {
  nombre: "", codigo_interno: "", categoria: "", tipo_equipo: "", marca: "", modelo: "",
  serial: "", invima: "", proveedor_nombre: "", responsable: "",
  fecha_adquisicion: "", valor_adquisicion: "", vida_util_años: "",
  meses_garantia: "", estado: "Operativo", ubicacion: "", notas: "",
  docs_factura: false, docs_garantia: false, docs_hoja_vida_biomedico: false,
  docs_certificado_propiedad: false, docs_manual_equipo: false,
  docs_certificado_capacitacion: false, docs_hoja_mantenimientos: false,
  archivos_documentos: []
};

export default function ActivosFijos() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: activos = [], isLoading } = useQuery({
    queryKey: ["activos"],
    queryFn: () => base44.entities.ActivoFijo.list("-created_date")
  });

  const saveMutation = useMutation({
    mutationFn: (d) => editId
      ? base44.entities.ActivoFijo.update(editId, d)
      : base44.entities.ActivoFijo.create(d),
    onSuccess: (creado) => {
      queryClient.invalidateQueries({ queryKey: ["activos"] });
      setShowForm(false); setEditId(null); setForm(empty);
      toast.success("Guardado correctamente");
      // Si es nuevo activo, navegar a la hoja de vida
      if (!editId && creado?.id) {
        navigate(`/ActivoHojaVida?id=${creado.id}`);
      }
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ActivoFijo.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["activos"] }); toast.success("Eliminado"); }
  });

  const filtered = activos.filter(a =>
    a.nombre?.toLowerCase().includes(search.toLowerCase()) ||
    a.categoria?.toLowerCase().includes(search.toLowerCase()) ||
    a.marca?.toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (a) => {
    setEditId(a.id);
    setForm({
      nombre: a.nombre || "", codigo_interno: a.codigo_interno || "",
      categoria: a.categoria || "", tipo_equipo: a.tipo_equipo || "",
      marca: a.marca || "", modelo: a.modelo || "", serial: a.serial || "",
      invima: a.invima || "", proveedor_nombre: a.proveedor_nombre || "",
      responsable: a.responsable || "",
      fecha_adquisicion: a.fecha_adquisicion || "", valor_adquisicion: a.valor_adquisicion || "",
      vida_util_años: a.vida_util_años || "", meses_garantia: a.meses_garantia || "",
      estado: a.estado || "Operativo", ubicacion: a.ubicacion || "", notas: a.notas || "",
      docs_factura: !!a.docs_factura, docs_garantia: !!a.docs_garantia,
      docs_hoja_vida_biomedico: !!a.docs_hoja_vida_biomedico,
      docs_certificado_propiedad: !!a.docs_certificado_propiedad,
      docs_manual_equipo: !!a.docs_manual_equipo,
      docs_certificado_capacitacion: !!a.docs_certificado_capacitacion,
      docs_hoja_mantenimientos: !!a.docs_hoja_mantenimientos,
      archivos_documentos: a.archivos_documentos || []
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate({
      ...form,
      valor_adquisicion: Number(form.valor_adquisicion) || undefined,
      vida_util_años: Number(form.vida_util_años) || undefined,
      meses_garantia: Number(form.meses_garantia) || undefined,
      frecuencia_mantenimientos: Number(form.frecuencia_mantenimientos) || undefined,
    });
  };

  const valorTotal = activos.reduce((s, a) => s + (Number(a.valor_adquisicion) || 0), 0);

  // Contar documentos verificados de un activo
  const contarDocs = (a) => {
    const keys = ["docs_factura","docs_garantia","docs_hoja_vida_biomedico","docs_certificado_propiedad","docs_manual_equipo","docs_certificado_capacitacion","docs_hoja_mantenimientos"];
    return keys.filter(k => !!a[k]).length;
  };

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Activos Fijos</h1>
          <p className="text-slate-500 text-sm mt-1">Equipos e inventario de activos</p>
        </div>
        <div className="flex items-center gap-2">
          <ImportExportButtons
            entityName="activos_fijos"
            columns={[
              { key: "nombre", label: "Nombre" }, { key: "categoria", label: "Categoría" },
              { key: "marca", label: "Marca" }, { key: "modelo", label: "Modelo" },
              { key: "serial", label: "Serial" }, { key: "invima", label: "INVIMA" },
              { key: "proveedor_nombre", label: "Proveedor" },
              { key: "fecha_adquisicion", label: "Fecha Adquisición" },
              { key: "valor_adquisicion", label: "Valor Adquisición" },
              { key: "vida_util_años", label: "Vida Útil (años)" },
              { key: "meses_garantia", label: "Meses Garantía" },
              { key: "frecuencia_mantenimientos", label: "Mant./año" },
              { key: "estado", label: "Estado" }, { key: "ubicacion", label: "Ubicación" },
            ]}
            data={activos}
            onImport={async (rows) => {
              for (const row of rows) {
                if (row.nombre) await base44.entities.ActivoFijo.create({ ...row, valor_adquisicion: row.valor_adquisicion ? Number(row.valor_adquisicion) : undefined });
              }
              queryClient.invalidateQueries({ queryKey: ["activos"] });
            }}
          />
          <Button
            onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }}
            className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"
          >
            <Plus className="w-4 h-4 mr-2" /> Agregar Activo
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Total equipos", value: activos.length, color: "text-slate-800" },
          { label: "Operativos", value: activos.filter(a => a.estado === "Operativo").length, color: "text-green-600" },
          { label: "En mantenimiento", value: activos.filter(a => a.estado === "En mantenimiento").length, color: "text-yellow-600" },
          { label: "Fuera de servicio", value: activos.filter(a => a.estado === "Fuera de servicio").length, color: "text-red-600" },
          { label: "Valor total", value: `$${(valorTotal / 1000000).toFixed(1)}M`, color: "text-slate-800" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar activo..." className="pl-9 rounded-xl" />
          </div>
        </div>

        {isLoading
          ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
          : filtered.length === 0
            ? <div className="text-center py-16 text-slate-400"><Cpu className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay activos registrados</p></div>
            : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                      <th className="text-left py-3 px-4">Activo</th>
                      <th className="text-left py-3 px-4">Categoría</th>
                      <th className="text-left py-3 px-4">Estado</th>
                      <th className="text-right py-3 px-4">Valor</th>
                      <th className="text-left py-3 px-4">INVIMA</th>
                      <th className="text-center py-3 px-4">Docs</th>
                      <th className="text-center py-3 px-4">Archivos</th>
                      <th className="py-3 px-4"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(a => (
                      <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{a.nombre}</p>
                          <p className="text-xs text-slate-400">{[a.marca, a.modelo].filter(Boolean).join(" · ")}</p>
                          {a.proveedor_nombre && <p className="text-xs text-slate-400">{a.proveedor_nombre}</p>}
                        </td>
                        <td className="py-3 px-4"><Badge className="text-xs bg-slate-100 text-slate-600">{a.categoria}</Badge></td>
                        <td className="py-3 px-4"><Badge className={`text-xs ${STATE_COLORS[a.estado] || ""}`}>{a.estado}</Badge></td>
                        <td className="py-3 px-4 text-right text-slate-700">
                          {a.valor_adquisicion ? `$${Number(a.valor_adquisicion).toLocaleString("es-CO")}` : "-"}
                        </td>
                        <td className="py-3 px-4 text-slate-600 text-xs">{a.invima || "-"}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${contarDocs(a) === 7 ? "bg-green-100 text-green-700" : contarDocs(a) > 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"}`}>
                            {contarDocs(a)}/7
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {(a.archivos_documentos || []).length > 0
                            ? <span className="inline-flex items-center gap-1 text-xs text-teal-600"><FileText className="w-3.5 h-3.5" />{a.archivos_documentos.length}</span>
                            : <span className="text-xs text-slate-300">—</span>
                          }
                        </td>
                        <td className="py-3 px-4 text-right">
                         <div className="flex gap-1 justify-end">
                           <button onClick={() => navigate(`/ActivoHojaVida?id=${a.id}`)} title="Ver Hoja de Vida" className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600"><Eye className="w-4 h-4" /></button>
                           <button onClick={() => openEdit(a)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"><Pencil className="w-4 h-4" /></button>
                           <button onClick={() => deleteMutation.mutate(a.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                         </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>

      {/* Dialog */}
      <Dialog open={showForm} onOpenChange={o => { if (!o) { setShowForm(false); setEditId(null); setForm(empty); } else setShowForm(true); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editId ? "Editar Activo Fijo" : "Nuevo Activo Fijo"}</DialogTitle>
          </DialogHeader>
          <ActivoFijoForm
            form={form}
            setForm={setForm}
            onSubmit={handleSubmit}
            onCancel={() => { setShowForm(false); setEditId(null); setForm(empty); }}
            isSaving={saveMutation.isPending}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}