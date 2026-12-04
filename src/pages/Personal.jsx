import { useState, useRef } from "react";
import { Users, Plus, Pencil, Trash2, Search, Loader2, Phone, Mail, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import DisponibilidadSemanal from "@/components/personal/DisponibilidadSemanal";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { toast } from "sonner";

const ROLES = ["Esteticista","Médico","Recepcionista","Administrador","Aux. enfermería","Otro"];
const ESTADOS = ["Activo","Inactivo","Vacaciones"];
const STATE_COLORS = { "Activo": "bg-green-100 text-green-700", "Inactivo": "bg-slate-100 text-slate-500", "Vacaciones": "bg-blue-100 text-blue-700" };

const DIAS_SEMANA = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const horarioVacio = () => Object.fromEntries(DIAS_SEMANA.map(dia => [dia, { activo: false, apertura: "09:00", cierre: "18:00" }]));

const empty = {
  horario_semanal: horarioVacio(), pausas_agenda: [],
  nombre: "", apellido: "", rol: "", telefono: "", email: "", documento: "", user_id: "",
  fecha_ingreso: "", estado: "Activo", especialidad: "", horario: "",
  tipo_colaborador_id: "", tipo_colaborador_nombre: "",
  cargo_id: "", cargo_nombre: "",
  sede_id: "", sede_nombre: "",
  jefe_inmediato_id: "", jefe_inmediato_nombre: "",
  tipo_contrato: "", fecha_inicio_contrato: "", fecha_fin_contrato: "",
  salario_base: "", forma_pago: "", frecuencia_pago: "",
  maneja_comision: false, porcentaje_comision_base: "", meta_ventas_mensual: "", bono_fijo: "",
  cuenta_bancaria: "", banco: "", tipo_cuenta: "",
  foto_url: "", firma_digital_url: "", observaciones: ""
};

const fmt = (n) => n != null && n !== "" ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(Number(n)) : "—";

export default function Personal() {
  const queryClient = useQueryClient();
  const { filtroSede, scopeData, tenant } = useTenant();
  const tenantId = tenant?.id;
  const filtro = filtroSede();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(empty);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [uploadingFirma, setUploadingFirma] = useState(false);
  const fotoRef = useRef(null);
  const firmaRef = useRef(null);

  const { data: personal = [], isLoading } = useQuery({ queryKey: ["personal", filtro], queryFn: () => Object.keys(filtro).length ? base44.entities.Empleado.filter(filtro, "-created_date") : base44.entities.Empleado.list("-created_date") });
  const { data: tiposColaborador = [] } = useQuery({ queryKey: ["tipos_colaborador"], queryFn: () => base44.entities.TipoColaborador.list("nombre") });
  const { data: cargos = [] } = useQuery({ queryKey: ["cargos"], queryFn: () => base44.entities.Cargo.list("nombre") });
  const { data: sedes = [] } = useQuery({ queryKey: ["sedes"], queryFn: () => base44.entities.Sede.list("nombre") });
  const { data: tiposContrato = [] } = useQuery({ queryKey: ["tipos_contrato"], queryFn: () => base44.entities.TipoContrato.list("nombre") });
  const { data: tiposPago = [] } = useQuery({ queryKey: ["tipos_pago", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.TipoPago.filter({ tenant_id: tenantId }, "nombre") });
  const { data: frecuenciasPago = [] } = useQuery({ queryKey: ["frecuencias_pago", tenantId], enabled: !!tenantId, queryFn: () => base44.entities.FrecuenciaPago.filter({ tenant_id: tenantId }, "nombre") });
  const { data: miembrosVinculables = [] } = useQuery({ queryKey: ["seguimientos_equipo", tenantId], enabled: !!tenantId, queryFn: async () => { const r = await base44.functions.invoke("gestionarSeguimientosComerciales", { action: "equipo.list" }); return (r?.data ?? r)?.miembros || []; } });

  const saveMutation = useMutation({
    mutationFn: (d) => editId ? base44.entities.Empleado.update(editId, d) : base44.entities.Empleado.create(d),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["personal"] }); setShowForm(false); setEditId(null); setForm(empty); toast.success("Guardado"); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Empleado.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["personal"] }); toast.success("Eliminado"); }
  });

  const filtered = personal.filter(p =>
    `${p.nombre} ${p.apellido}`.toLowerCase().includes(search.toLowerCase()) ||
    p.rol?.toLowerCase().includes(search.toLowerCase()) ||
    p.cargo_nombre?.toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (e) => {
    setEditId(e.id);
    setForm({
      nombre: e.nombre||"", apellido: e.apellido||"", rol: e.rol||"",
      telefono: e.telefono||"", email: e.email||"", documento: e.documento||"", user_id: e.user_id||"",
      fecha_ingreso: e.fecha_ingreso||"", estado: e.estado||"Activo",
      especialidad: e.especialidad||"", horario: e.horario||"",
      horario_semanal: e.horario_semanal || horarioVacio(), pausas_agenda: e.pausas_agenda || [],
      tipo_colaborador_id: e.tipo_colaborador_id||"", tipo_colaborador_nombre: e.tipo_colaborador_nombre||"",
      cargo_id: e.cargo_id||"", cargo_nombre: e.cargo_nombre||"",
      sede_id: e.sede_id||"", sede_nombre: e.sede_nombre||"",
      jefe_inmediato_id: e.jefe_inmediato_id||"", jefe_inmediato_nombre: e.jefe_inmediato_nombre||"",
      tipo_contrato: e.tipo_contrato||"", fecha_inicio_contrato: e.fecha_inicio_contrato||"", fecha_fin_contrato: e.fecha_fin_contrato||"",
      salario_base: e.salario_base ?? "", forma_pago: e.forma_pago||"", frecuencia_pago: e.frecuencia_pago||"",
      maneja_comision: e.maneja_comision||false, porcentaje_comision_base: e.porcentaje_comision_base ?? "",
      meta_ventas_mensual: e.meta_ventas_mensual ?? "", bono_fijo: e.bono_fijo ?? "",
      cuenta_bancaria: e.cuenta_bancaria||"", banco: e.banco||"", tipo_cuenta: e.tipo_cuenta||"",
      foto_url: e.foto_url||"", firma_digital_url: e.firma_digital_url||"", observaciones: e.observaciones||""
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const numFields = ["salario_base", "porcentaje_comision_base", "meta_ventas_mensual", "bono_fijo"];
    const data = { ...form, horario_semanal: form.horario_semanal || horarioVacio(), pausas_agenda: form.pausas_agenda || [], ...(!editId ? scopeData() : {}) };
    numFields.forEach(f => { data[f] = data[f] !== "" ? Number(data[f]) : undefined; });
    saveMutation.mutate(data);
  };

  const uploadFoto = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setUploadingFoto(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setForm(p => ({ ...p, foto_url: file_url }));
    setUploadingFoto(false);
    e.target.value = "";
  };

  const uploadFirma = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setUploadingFirma(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    setForm(p => ({ ...p, firma_digital_url: file_url }));
    setUploadingFirma(false);
    e.target.value = "";
  };

  const setTipoColaborador = (id) => {
    const t = tiposColaborador.find(x => x.id === id);
    setForm(p => ({ ...p, tipo_colaborador_id: id, tipo_colaborador_nombre: t?.nombre || "" }));
  };
  const setCargo = (id) => {
    const c = cargos.find(x => x.id === id);
    setForm(p => ({ ...p, cargo_id: id, cargo_nombre: c?.nombre || "" }));
  };
  const setSede = (id) => {
    const s = sedes.find(x => x.id === id);
    setForm(p => ({ ...p, sede_id: id, sede_nombre: s?.nombre || "" }));
  };
  const setJefe = (id) => {
    const j = personal.find(x => x.id === id);
    setForm(p => ({ ...p, jefe_inmediato_id: id, jefe_inmediato_nombre: j ? `${j.nombre} ${j.apellido}` : "" }));
  };

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-800">Personal</h1><p className="text-slate-500 text-sm mt-1">Gestión del equipo de trabajo</p></div>
        <Button onClick={() => { setEditId(null); setForm(empty); setShowForm(true); }} className="bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl"><Plus className="w-4 h-4 mr-2" /> Agregar</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total", value: personal.length },
          { label: "Activos", value: personal.filter(p=>p.estado==="Activo").length },
          { label: "Roles", value: [...new Set(personal.map(p=>p.rol))].filter(Boolean).length },
          { label: "En vacaciones", value: personal.filter(p=>p.estado==="Vacaciones").length },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
            <p className="text-2xl font-bold text-slate-800">{s.value}</p>
            <p className="text-sm text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar empleado..." className="pl-9 rounded-xl" /></div>
        </div>
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-teal-500" /></div>
        : filtered.length === 0 ? <div className="text-center py-16 text-slate-400"><Users className="w-12 h-12 mx-auto mb-3 text-slate-200" /><p>No hay personal registrado</p></div>
        : (
          <div className="divide-y divide-slate-50">
            {filtered.map(emp => (
              <div key={emp.id} className="flex items-center justify-between p-4 hover:bg-slate-50">
                <div className="flex items-center gap-4">
                  <Avatar className="h-11 w-11">
                    {emp.foto_url ? <AvatarImage src={emp.foto_url} /> : null}
                    <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-semibold">{(emp.nombre?.[0]||"")}{(emp.apellido?.[0]||"")}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium text-slate-800">{emp.nombre} {emp.apellido}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {emp.rol && <Badge className="text-xs bg-slate-100 text-slate-600">{emp.rol}</Badge>}
                      {emp.cargo_nombre && <Badge className="text-xs bg-teal-50 text-teal-700">{emp.cargo_nombre}</Badge>}
                      {emp.sede_nombre && <span className="text-xs text-slate-400">{emp.sede_nombre}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="hidden md:flex flex-col items-end gap-1">
                    {emp.telefono && <span className="text-xs text-slate-500 flex items-center gap-1"><Phone className="w-3 h-3" />{emp.telefono}</span>}
                    {emp.email && <span className="text-xs text-slate-500 flex items-center gap-1"><Mail className="w-3 h-3" />{emp.email}</span>}
                    {emp.salario_base ? <span className="text-xs text-slate-400">{fmt(emp.salario_base)}</span> : null}
                  </div>
                  <Badge className={`text-xs ${STATE_COLORS[emp.estado]||""}`}>{emp.estado}</Badge>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(emp)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => deleteMutation.mutate(emp.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showForm} onOpenChange={o => { if(!o){ setShowForm(false); setEditId(null); setForm(empty); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? "Editar Empleado" : "Nuevo Empleado"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="mt-2">
            <Tabs defaultValue="general">
              <TabsList className="w-full mb-4 grid grid-cols-5">
                <TabsTrigger value="general">General</TabsTrigger>
                <TabsTrigger value="horarios">Horarios</TabsTrigger>
                <TabsTrigger value="contrato">Contrato</TabsTrigger>
                <TabsTrigger value="comisiones">Comisiones</TabsTrigger>
                <TabsTrigger value="bancario">Bancario</TabsTrigger>
              </TabsList>

              <TabsContent value="general" className="space-y-3">
                <div className="flex items-center gap-4 mb-2">
                  <Avatar className="h-16 w-16">
                    {form.foto_url ? <AvatarImage src={form.foto_url} /> : null}
                    <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-semibold text-lg">{(form.nombre?.[0]||"")}{(form.apellido?.[0]||"")}</AvatarFallback>
                  </Avatar>
                  <div>
                    <input ref={fotoRef} type="file" accept="image/*" className="hidden" onChange={uploadFoto} />
                    <Button type="button" variant="outline" size="sm" onClick={() => fotoRef.current?.click()} className="rounded-xl gap-2">
                      {uploadingFoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />} Foto
                    </Button>
                    {form.foto_url && <button type="button" onClick={() => setForm(p=>({...p, foto_url:""}))} className="ml-2 text-xs text-red-400 hover:text-red-600">Quitar</button>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label className="text-xs">Nombre *</Label><Input required value={form.nombre} onChange={e => setForm(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Apellido *</Label><Input required value={form.apellido} onChange={e => setForm(p=>({...p, apellido: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Documento</Label><Input value={form.documento} onChange={e => setForm(p=>({...p, documento: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Fecha ingreso</Label><Input type="date" value={form.fecha_ingreso} onChange={e => setForm(p=>({...p, fecha_ingreso: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Teléfono</Label><Input value={form.telefono} onChange={e => setForm(p=>({...p, telefono: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Email</Label><Input type="email" value={form.email} onChange={e => setForm(p=>({...p, email: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div className="col-span-2"><Label className="text-xs">Usuario de plataforma vinculado</Label>
                    <Select value={form.user_id || "sin_vinculo"} onValueChange={v => setForm(p=>({...p,user_id:v==="sin_vinculo"?"":v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Sin vincular" /></SelectTrigger>
                      <SelectContent><SelectItem value="sin_vinculo">Sin vincular</SelectItem>{miembrosVinculables.map(m=><SelectItem key={m.user_id} value={m.user_id}>{m.nombre}{m.email?` · ${m.email}`:""}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="mt-1 text-[11px] text-slate-400">Vincula al colaborador con su usuario activo del mismo ámbito para asignar seguimientos y alertas internas.</p>
                  </div>
                  <div><Label className="text-xs">Rol</Label>
                    <Select value={form.rol} onValueChange={v => setForm(p=>({...p, rol: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{ROLES.map(r=><SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Estado</Label>
                    <Select value={form.estado} onValueChange={v => setForm(p=>({...p, estado: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                      <SelectContent>{ESTADOS.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Tipo Colaborador</Label>
                    <Select value={form.tipo_colaborador_id} onValueChange={setTipoColaborador}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{tiposColaborador.map(t=><SelectItem key={t.id} value={t.id}>{t.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Cargo</Label>
                    <Select value={form.cargo_id} onValueChange={setCargo}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{cargos.map(c=><SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Sede</Label>
                    <Select value={form.sede_id} onValueChange={setSede}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{sedes.map(s=><SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Jefe Inmediato</Label>
                    <Select value={form.jefe_inmediato_id} onValueChange={setJefe}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{personal.filter(p=>p.id !== editId).map(p=><SelectItem key={p.id} value={p.id}>{p.nombre} {p.apellido}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2"><Label className="text-xs">Especialidad</Label><Input value={form.especialidad} onChange={e => setForm(p=>({...p, especialidad: e.target.value}))} className="mt-1 rounded-xl" placeholder="Ej: Mesoterapia, Ultrasonido..." /></div>
                  <div className="col-span-2"><Label className="text-xs">Horario de referencia (texto)</Label><Input value={form.horario} onChange={e => setForm(p=>({...p, horario: e.target.value}))} className="mt-1 rounded-xl" placeholder="Referencia general del horario" /></div>
                  <div className="col-span-2"><Label className="text-xs">Observaciones</Label><textarea value={form.observaciones} onChange={e => setForm(p=>({...p, observaciones: e.target.value}))} rows={3} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-ring" placeholder="Notas adicionales..." /></div>
                  <div className="col-span-2">
                    <Label className="text-xs">Firma Digital</Label>
                    <div className="mt-1 flex items-center gap-3">
                      {form.firma_digital_url && <img src={form.firma_digital_url} alt="firma" className="h-10 border rounded-lg object-contain bg-white" />}
                      <input ref={firmaRef} type="file" accept="image/*" className="hidden" onChange={uploadFirma} />
                      <Button type="button" variant="outline" size="sm" onClick={() => firmaRef.current?.click()} className="rounded-xl gap-2">
                        {uploadingFirma ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />} Subir firma
                      </Button>
                      {form.firma_digital_url && <button type="button" onClick={() => setForm(p=>({...p, firma_digital_url:""}))} className="text-xs text-red-400 hover:text-red-600">Quitar</button>}
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="horarios" className="space-y-3">
                <DisponibilidadSemanal horario={form.horario_semanal || horarioVacio()} pausas={form.pausas_agenda || []} onHorarioChange={horario_semanal => setForm(p => ({ ...p, horario_semanal }))} onPausasChange={pausas_agenda => setForm(p => ({ ...p, pausas_agenda }))} />
              </TabsContent>

              <TabsContent value="contrato" className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2"><Label className="text-xs">Tipo de Contrato</Label>
                    <Select value={form.tipo_contrato} onValueChange={v => setForm(p=>({...p, tipo_contrato: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{tiposContrato.map(t=><SelectItem key={t.id} value={t.nombre}>{t.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Fecha inicio contrato</Label><Input type="date" value={form.fecha_inicio_contrato} onChange={e => setForm(p=>({...p, fecha_inicio_contrato: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div><Label className="text-xs">Fecha fin contrato</Label><Input type="date" value={form.fecha_fin_contrato} onChange={e => setForm(p=>({...p, fecha_fin_contrato: e.target.value}))} className="mt-1 rounded-xl" /></div>
                  <div className="col-span-2"><Label className="text-xs">Salario Base</Label><Input type="number" min="0" value={form.salario_base} onChange={e => setForm(p=>({...p, salario_base: e.target.value}))} className="mt-1 rounded-xl" placeholder="0" /></div>
                  <div><Label className="text-xs">Forma de Pago</Label>
                    <Select value={form.forma_pago} onValueChange={v => setForm(p=>({...p, forma_pago: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{tiposPago.map(t=><SelectItem key={t.id} value={t.nombre}>{t.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Frecuencia de Pago</Label>
                    <Select value={form.frecuencia_pago} onValueChange={v => setForm(p=>({...p, frecuencia_pago: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{frecuenciasPago.map(f=><SelectItem key={f.id} value={f.nombre}>{f.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="comisiones" className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                  <Switch id="maneja_comision" checked={form.maneja_comision} onCheckedChange={v => setForm(p=>({...p, maneja_comision: v}))} />
                  <Label htmlFor="maneja_comision" className="cursor-pointer">Maneja comisión</Label>
                </div>
                {form.maneja_comision && (
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label className="text-xs">% Comisión Base</Label><Input type="number" min="0" max="100" step="0.1" value={form.porcentaje_comision_base} onChange={e => setForm(p=>({...p, porcentaje_comision_base: e.target.value}))} className="mt-1 rounded-xl" placeholder="0.0" /></div>
                    <div><Label className="text-xs">Meta Ventas Mensual</Label><Input type="number" min="0" value={form.meta_ventas_mensual} onChange={e => setForm(p=>({...p, meta_ventas_mensual: e.target.value}))} className="mt-1 rounded-xl" placeholder="0" /></div>
                    <div><Label className="text-xs">Bono Fijo</Label><Input type="number" min="0" value={form.bono_fijo} onChange={e => setForm(p=>({...p, bono_fijo: e.target.value}))} className="mt-1 rounded-xl" placeholder="0" /></div>
                  </div>
                )}
                {!form.maneja_comision && <p className="text-sm text-slate-400 text-center py-6">Activa la opción para configurar comisiones.</p>}
              </TabsContent>

              <TabsContent value="bancario" className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2"><Label className="text-xs">Banco</Label><Input value={form.banco} onChange={e => setForm(p=>({...p, banco: e.target.value}))} className="mt-1 rounded-xl" placeholder="Nombre del banco" /></div>
                  <div><Label className="text-xs">Tipo de Cuenta</Label>
                    <Select value={form.tipo_cuenta} onValueChange={v => setForm(p=>({...p, tipo_cuenta: v}))}>
                      <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>{["Ahorros","Corriente"].map(o=><SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-xs">Número de Cuenta</Label><Input value={form.cuenta_bancaria} onChange={e => setForm(p=>({...p, cuenta_bancaria: e.target.value}))} className="mt-1 rounded-xl" /></div>
                </div>
              </TabsContent>
            </Tabs>

            <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="rounded-xl">Cancelar</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}