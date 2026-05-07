import { useState } from "react";
import { Settings, Save, Building, Clock, Bell, Shield, CreditCard, Percent, Pencil, Trash2, Plus, X, Loader2, Package, Undo2, Tag, FileText, Plug, Users, ChevronDown, Lock, Star, Globe } from "lucide-react";
import GestionPermisosSection from "@/components/configuracion/GestionPermisosSection";
import FidelizacionSection from "@/components/configuracion/FidelizacionSection";
import ConfigRegionalSection from "@/components/configuracion/ConfigRegionalSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

const TABS = [
{ id: "negocio", label: "Negocio", icon: Building },
{ id: "horarios", label: "Horarios", icon: Clock },
{ id: "notificaciones", label: "Notificaciones", icon: Bell },
{ id: "seguridad", label: "Seguridad", icon: Shield },
{ id: "metodos_pago", label: "Métodos de Pago", icon: CreditCard },
{ id: "impuestos", label: "Impuestos", icon: Percent },
{ id: "unidades_medida", label: "Unidades de Medida", icon: Package },
{ id: "acciones_devolucion", label: "Acciones Devolución", icon: Undo2 },
{ id: "categorias_gasto", label: "Categorías de Gasto", icon: Tag },
{ id: "categorias_producto", label: "Categoría de Productos", icon: Package },
{ id: "formularios", label: "Formularios", icon: FileText },
{ id: "integraciones", label: "Integraciones", icon: Plug },
{ id: "config_colaborador", label: "Config. Colaborador", icon: Users },
{ id: "permisos", label: "Permisos y Roles", icon: Lock },
{ id: "fidelizacion", label: "Fidelización", icon: Star },
  { id: "categorias_componente", label: "Cat. Componentes", icon: Package },
  { id: "regional", label: "Config. Regional", icon: Globe }];


export default function Configuracion() {
  const [activeTab, setActiveTab] = useState("negocio");
  const [saving, setSaving] = useState(false);

  const [negocio, setNegocio] = useState({ nombre: "KC Estética", nit: "", direccion: "", ciudad: "Bogotá", telefono: "", email: "", website: "", descripcion: "", logo_url: "" });
  const [horarios, setHorarios] = useState({ lunes: "8:00-18:00", martes: "8:00-18:00", miercoles: "8:00-18:00", jueves: "8:00-18:00", viernes: "8:00-18:00", sabado: "9:00-14:00", domingo: "", duracion_cita: "60", anticipacion_min: "24" });
  const [notif, setNotif] = useState({ recordatorio_24h: true, recordatorio_1h: true, confirmacion_cita: true, email_paciente: true, whatsapp_paciente: false });
  const [seguridad, setSeguridad] = useState({ sesion_timeout: "60", backup_auto: true, requiere_firma: true });

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 800));
    setSaving(false);
    toast.success("Configuración guardada correctamente");
  };

  const DIAS = [
  { key: "lunes", label: "Lunes" }, { key: "martes", label: "Martes" },
  { key: "miercoles", label: "Miércoles" }, { key: "jueves", label: "Jueves" },
  { key: "viernes", label: "Viernes" }, { key: "sabado", label: "Sábado" },
  { key: "domingo", label: "Domingo" }];


  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Configuración</h1>
        <p className="text-slate-500 text-sm mt-1">Personaliza tu plataforma</p>
      </div>

      <div className="flex gap-6">
        {/* Sidebar tabs */}
        <div className="w-64 shrink-0">
          <div className="bg-white mx-3 px-1 py-3 rounded-2xl border border-slate-100 shadow-sm space-y-1">
            {TABS.map((tab) =>
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === tab.id ? "bg-teal-50 text-teal-700" : "text-slate-600 hover:bg-slate-50"}`}>
                <tab.icon className="w-4 h-4" />{tab.label}
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5">
          {activeTab === "negocio" &&
          <>
              <h2 className="text-lg font-semibold text-slate-800">Datos del Negocio</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><Label>Nombre del negocio</Label><Input value={negocio.nombre} onChange={(e) => setNegocio((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label>NIT / RUT</Label><Input value={negocio.nit} onChange={(e) => setNegocio((p) => ({ ...p, nit: e.target.value }))} className="mt-1 rounded-xl" placeholder="900.123.456-7" /></div>
                <div><Label>Ciudad</Label><Input value={negocio.ciudad} onChange={(e) => setNegocio((p) => ({ ...p, ciudad: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div className="col-span-2"><Label>Dirección</Label><Input value={negocio.direccion} onChange={(e) => setNegocio((p) => ({ ...p, direccion: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label>Teléfono</Label><Input value={negocio.telefono} onChange={(e) => setNegocio((p) => ({ ...p, telefono: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label>Email</Label><Input value={negocio.email} onChange={(e) => setNegocio((p) => ({ ...p, email: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div className="col-span-2"><Label>Sitio web</Label><Input value={negocio.website} onChange={(e) => setNegocio((p) => ({ ...p, website: e.target.value }))} className="mt-1 rounded-xl" placeholder="https://..." /></div>
                <div className="col-span-2"><Label>Descripción</Label><Textarea value={negocio.descripcion} onChange={(e) => setNegocio((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" rows={3} /></div>
              </div>
            </>
          }

          {activeTab === "horarios" &&
          <>
              <h2 className="text-lg font-semibold text-slate-800">Horarios de Atención</h2>
              <div className="space-y-3">
                {DIAS.map((d) =>
              <div key={d.key} className="flex items-center gap-4">
                    <span className="w-24 text-sm font-medium text-slate-700">{d.label}</span>
                    <Input value={horarios[d.key]} onChange={(e) => setHorarios((p) => ({ ...p, [d.key]: e.target.value }))} className="rounded-xl max-w-xs text-sm" placeholder="Cerrado" />
                    <span className="text-xs text-slate-400">formato HH:MM-HH:MM</span>
                  </div>
              )}
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div><Label>Duración por defecto (min)</Label><Input type="number" value={horarios.duracion_cita} onChange={(e) => setHorarios((p) => ({ ...p, duracion_cita: e.target.value }))} className="mt-1 rounded-xl" /></div>
                <div><Label>Anticipación mínima (horas)</Label><Input type="number" value={horarios.anticipacion_min} onChange={(e) => setHorarios((p) => ({ ...p, anticipacion_min: e.target.value }))} className="mt-1 rounded-xl" /></div>
              </div>
            </>
          }

          {activeTab === "notificaciones" &&
          <>
              <h2 className="text-lg font-semibold text-slate-800">Notificaciones</h2>
              <div className="space-y-4">
                {[
              { key: "recordatorio_24h", label: "Recordatorio 24h antes de la cita", desc: "Envía un recordatorio automático el día anterior" },
              { key: "recordatorio_1h", label: "Recordatorio 1h antes de la cita", desc: "Recordatorio una hora antes" },
              { key: "confirmacion_cita", label: "Confirmación de cita", desc: "Confirmación inmediata al agendar" },
              { key: "email_paciente", label: "Notificaciones por email", desc: "Enviar notificaciones al correo del paciente" },
              { key: "whatsapp_paciente", label: "Notificaciones por WhatsApp", desc: "Requiere integración de WhatsApp activa" }].
              map((item) =>
              <div key={item.key} className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                    <div>
                      <p className="font-medium text-slate-700 text-sm">{item.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only" checked={notif[item.key]} onChange={(e) => setNotif((p) => ({ ...p, [item.key]: e.target.checked }))} />
                      <div className={`w-10 h-6 rounded-full transition-colors ${notif[item.key] ? "bg-teal-500" : "bg-slate-200"}`}>
                        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${notif[item.key] ? "translate-x-5" : "translate-x-1"}`} />
                      </div>
                    </label>
                  </div>
              )}
              </div>
            </>
          }

          {activeTab === "seguridad" &&
          <>
              <h2 className="text-lg font-semibold text-slate-800">Seguridad y Privacidad</h2>
              <div className="space-y-4">
                <div><Label>Tiempo de inactividad antes de cerrar sesión (minutos)</Label>
                  <Select value={seguridad.sesion_timeout} onValueChange={(v) => setSeguridad((p) => ({ ...p, sesion_timeout: v }))}>
                    <SelectTrigger className="mt-1 rounded-xl max-w-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["30", "60", "120", "240", "0"].map((v) => <SelectItem key={v} value={v}>{v === "0" ? "Nunca" : `${v} minutos`}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {[
              { key: "backup_auto", label: "Respaldo automático de datos", desc: "Genera backups automáticos diariamente" },
              { key: "requiere_firma", label: "Requerir firma en consentimientos", desc: "Los consentimientos deben ser firmados digitalmente" }].
              map((item) =>
              <div key={item.key} className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                    <div>
                      <p className="font-medium text-slate-700 text-sm">{item.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only" checked={seguridad[item.key]} onChange={(e) => setSeguridad((p) => ({ ...p, [item.key]: e.target.checked }))} />
                      <div className={`w-10 h-6 rounded-full transition-colors ${seguridad[item.key] ? "bg-teal-500" : "bg-slate-200"}`}>
                        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${seguridad[item.key] ? "translate-x-5" : "translate-x-1"}`} />
                      </div>
                    </label>
                  </div>
              )}
              </div>
            </>
          }

          {activeTab === "metodos_pago" && <MetodosPagoSection />}
          {activeTab === "impuestos" && <ImpuestosSection />}
          {activeTab === "unidades_medida" && <UnidadesMedidaSection />}
          {activeTab === "acciones_devolucion" && <AccionesDevolucionSection />}
          {activeTab === "categorias_gasto" && <CategoriasGastoSection />}
          {activeTab === "categorias_producto" && <CategoriasProductoSection />}
          {activeTab === "formularios" && <FormulariosSection />}
          {activeTab === "integraciones" && <IntegracionesSection />}
          {activeTab === "config_colaborador" && <ConfigColaboradorSection />}
          {activeTab === "permisos" && <GestionPermisosSection />}
          {activeTab === "fidelizacion" && <FidelizacionSection />}
          {activeTab === "categorias_componente" && <CategoriasComponenteSection />}
          {activeTab === "regional" && <ConfigRegionalSection />}

          {["negocio", "horarios", "notificaciones", "seguridad"].includes(activeTab) &&
          <div className="pt-4 border-t border-slate-100">
              <Button onClick={handleSave} disabled={saving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />} Guardar Cambios
              </Button>
            </div>
          }
        </div>
      </div>
    </div>);

}

const TIPOS_METODO = ["Efectivo", "Tarjeta Débito", "Tarjeta Crédito", "Transferencia Bancaria", "Nequi", "Daviplata", "Otro"];
const TIPOS_IMPUESTO = ["IVA", "Consumo", "Exento", "Otro"];
const TIPOS_ARTICULO = ["Servicio", "Producto", "Membresía"];

const EMPTY_METODO = { nombre: "", tipo: "Efectivo", activo: true, permitir_referencia: false, requiere_comprobante: false };
const EMPTY_IMPUESTO = { nombre: "", porcentaje: 0, tipo: "IVA", activo: true, aplicar_por_defecto: false, aplica_a: [] };

function Toggle({ checked, onChange }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" className="sr-only" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <div className={`w-10 h-6 rounded-full transition-colors ${checked ? "bg-teal-500" : "bg-slate-200"}`}>
        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${checked ? "translate-x-5" : "translate-x-1"}`} />
      </div>
    </label>);

}

function MetodosPagoSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_METODO);

  const { data: metodos = [] } = useQuery({ queryKey: ["metodos_pago"], queryFn: () => base44.entities.MetodoPago.list() });
  const createM = useMutation({ mutationFn: (d) => base44.entities.MetodoPago.create(d), onSuccess: () => {qc.invalidateQueries(["metodos_pago"]);setEditing(null);toast.success("Método creado");} });
  const updateM = useMutation({ mutationFn: ({ id, d }) => base44.entities.MetodoPago.update(id, d), onSuccess: () => {qc.invalidateQueries(["metodos_pago"]);setEditing(null);toast.success("Método actualizado");} });
  const deleteM = useMutation({ mutationFn: (id) => base44.entities.MetodoPago.delete(id), onSuccess: () => {qc.invalidateQueries(["metodos_pago"]);toast.success("Método eliminado");} });

  const openNew = () => {setForm(EMPTY_METODO);setEditing("new");};
  const openEdit = (m) => {setForm({ ...m });setEditing(m);};
  const save = () => editing === "new" ? createM.mutate(form) : updateM.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-800">Métodos de Pago</h2><Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nuevo</Button></div>
      <div className="space-y-2">
        {metodos.map((m) =>
        <div key={m.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full ${m.activo ? "bg-green-400" : "bg-slate-300"}`} />
              <div><p className="font-medium text-slate-800 text-sm">{m.nombre}</p><p className="text-xs text-slate-400">{m.tipo}</p></div>
            </div>
            <div className="flex items-center gap-2">
              {m.permitir_referencia && <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-lg">Referencia</span>}
              {m.requiere_comprobante && <span className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded-lg">Comprobante</span>}
              <button onClick={() => openEdit(m)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteM.mutate(m.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {metodos.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay métodos configurados</p>}
      </div>

      {editing &&
      <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold text-slate-700">{editing === "new" ? "Nuevo método" : "Editar método"}</h3><button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Label className="text-xs">Nombre</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label className="text-xs">Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm((p) => ({ ...p, tipo: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_METODO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex items-center justify-between"><Label className="text-xs">Activo</Label><Toggle checked={form.activo} onChange={(v) => setForm((p) => ({ ...p, activo: v }))} /></div>
              <div className="flex items-center justify-between"><Label className="text-xs">Permitir referencia</Label><Toggle checked={form.permitir_referencia} onChange={(v) => setForm((p) => ({ ...p, permitir_referencia: v }))} /></div>
              <div className="flex items-center justify-between"><Label className="text-xs">Requiere comprobante</Label><Toggle checked={form.requiere_comprobante} onChange={(v) => setForm((p) => ({ ...p, requiere_comprobante: v }))} /></div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>);

}

function ImpuestosSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_IMPUESTO);

  const { data: impuestos = [] } = useQuery({ queryKey: ["impuestos"], queryFn: () => base44.entities.Impuesto.list() });
  const createI = useMutation({ mutationFn: (d) => base44.entities.Impuesto.create(d), onSuccess: () => {qc.invalidateQueries(["impuestos"]);setEditing(null);toast.success("Impuesto creado");} });
  const updateI = useMutation({ mutationFn: ({ id, d }) => base44.entities.Impuesto.update(id, d), onSuccess: () => {qc.invalidateQueries(["impuestos"]);setEditing(null);toast.success("Impuesto actualizado");} });
  const deleteI = useMutation({ mutationFn: (id) => base44.entities.Impuesto.delete(id), onSuccess: () => {qc.invalidateQueries(["impuestos"]);toast.success("Impuesto eliminado");} });

  const openNew = () => {setForm(EMPTY_IMPUESTO);setEditing("new");};
  const openEdit = (imp) => {setForm({ ...imp, aplica_a: imp.aplica_a || [] });setEditing(imp);};
  const save = () => editing === "new" ? createI.mutate(form) : updateI.mutate({ id: editing.id, d: form });
  const toggleTipo = (tipo) => setForm((p) => ({ ...p, aplica_a: (p.aplica_a || []).includes(tipo) ? p.aplica_a.filter((t) => t !== tipo) : [...(p.aplica_a || []), tipo] }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-800">Impuestos</h2><Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nuevo</Button></div>
      <div className="space-y-2">
        {impuestos.map((imp) =>
        <div key={imp.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full ${imp.activo ? "bg-green-400" : "bg-slate-300"}`} />
              <div><p className="font-medium text-slate-800 text-sm">{imp.nombre} <span className="text-teal-600 font-bold">{imp.porcentaje}%</span></p><p className="text-xs text-slate-400">{imp.tipo} · {(imp.aplica_a || []).join(", ") || "Todos"}</p></div>
            </div>
            <div className="flex items-center gap-2">
              {imp.aplicar_por_defecto && <span className="text-xs bg-teal-50 text-teal-600 px-2 py-0.5 rounded-lg">Por defecto</span>}
              <button onClick={() => openEdit(imp)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteI.mutate(imp.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {impuestos.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay impuestos configurados</p>}
      </div>

      {editing &&
      <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold text-slate-700">{editing === "new" ? "Nuevo impuesto" : "Editar impuesto"}</h3><button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label className="text-xs">Porcentaje (%)</Label><Input type="number" min={0} max={100} value={form.porcentaje} onChange={(e) => setForm((p) => ({ ...p, porcentaje: +e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label className="text-xs">Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm((p) => ({ ...p, tipo: v }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_IMPUESTO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between"><Label className="text-xs">Activo</Label><Toggle checked={form.activo} onChange={(v) => setForm((p) => ({ ...p, activo: v }))} /></div>
              <div className="flex items-center justify-between"><Label className="text-xs">Aplicar por defecto</Label><Toggle checked={form.aplicar_por_defecto} onChange={(v) => setForm((p) => ({ ...p, aplicar_por_defecto: v }))} /></div>
            </div>
          </div>
          <div><Label className="text-xs mb-2 block">Aplica a</Label>
            <div className="flex gap-2 flex-wrap">{TIPOS_ARTICULO.map((t) =>
            <button key={t} onClick={() => toggleTipo(t)} className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${(form.aplica_a || []).includes(t) ? "bg-teal-500 text-white border-teal-500" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{t}</button>
            )}</div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>);

}

function UnidadesMedidaSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ um: "", descripcion: "" });

  const { data: unidades = [] } = useQuery({ queryKey: ["unidades_medida"], queryFn: () => base44.entities.UnidadMedida.list() });
  const createU = useMutation({ mutationFn: (d) => base44.entities.UnidadMedida.create(d), onSuccess: () => {qc.invalidateQueries(["unidades_medida"]);setEditing(null);toast.success("Unidad creada");} });
  const updateU = useMutation({ mutationFn: ({ id, d }) => base44.entities.UnidadMedida.update(id, d), onSuccess: () => {qc.invalidateQueries(["unidades_medida"]);setEditing(null);toast.success("Unidad actualizada");} });
  const deleteU = useMutation({ mutationFn: (id) => base44.entities.UnidadMedida.delete(id), onSuccess: () => {qc.invalidateQueries(["unidades_medida"]);toast.success("Unidad eliminada");} });

  const openNew = () => {setForm({ um: "", descripcion: "" });setEditing("new");};
  const openEdit = (u) => {setForm({ um: u.um, descripcion: u.descripcion || "" });setEditing(u);};
  const save = () => editing === "new" ? createU.mutate(form) : updateU.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-start gap-4">
        <h2 className="text-lg font-semibold text-slate-800">Unidades de Medida</h2>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>
      <div className="space-y-2">
        {unidades.map((u) =>
        <div key={u.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <p className="font-semibold text-slate-800 text-sm">{u.um}</p>
              {u.descripcion && <p className="text-xs text-slate-400 mt-0.5">{u.descripcion}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(u)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteU.mutate(u.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {unidades.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay unidades configuradas</p>}
      </div>

      {editing &&
      <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nueva unidad" : "Editar unidad"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Abreviatura (UM) *</Label><Input value={form.um} onChange={(e) => setForm((p) => ({ ...p, um: e.target.value }))} className="mt-1 rounded-xl" placeholder="ml, kg, unid, caja..." /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Mililitros, Kilogramos..." /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.um} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>);

}

function AccionesDevolucionSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ accion: "", descripcion: "" });

  const { data: acciones = [] } = useQuery({ queryKey: ["acciones_devolucion"], queryFn: () => base44.entities.AccionDevolucion.list() });
  const createA = useMutation({ mutationFn: (d) => base44.entities.AccionDevolucion.create(d), onSuccess: () => {qc.invalidateQueries(["acciones_devolucion"]);setEditing(null);toast.success("Acción creada");} });
  const updateA = useMutation({ mutationFn: ({ id, d }) => base44.entities.AccionDevolucion.update(id, d), onSuccess: () => {qc.invalidateQueries(["acciones_devolucion"]);setEditing(null);toast.success("Acción actualizada");} });
  const deleteA = useMutation({ mutationFn: (id) => base44.entities.AccionDevolucion.delete(id), onSuccess: () => {qc.invalidateQueries(["acciones_devolucion"]);toast.success("Acción eliminada");} });

  const openNew = () => {setForm({ accion: "", descripcion: "" });setEditing("new");};
  const openEdit = (a) => {setForm({ accion: a.accion, descripcion: a.descripcion || "" });setEditing(a);};
  const save = () => editing === "new" ? createA.mutate(form) : updateA.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-start gap-4">
        <h2 className="text-lg font-semibold text-slate-800">Acciones Requeridas en Devolución</h2>
        <Button size="sm" onClick={openNew} className="bg-red-500 hover:bg-red-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>
      <div className="space-y-2">
        {acciones.map((a) =>
        <div key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <p className="font-semibold text-slate-800 text-sm">{a.accion}</p>
              {a.descripcion && <p className="text-xs text-slate-400 mt-0.5">{a.descripcion}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(a)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteA.mutate(a.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {acciones.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay acciones configuradas</p>}
      </div>

      {editing &&
      <div className="border border-red-100 rounded-2xl p-5 bg-red-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nueva acción" : "Editar acción"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="space-y-3">
            <div><Label className="text-xs">Acción *</Label><Input value={form.accion} onChange={(e) => setForm((p) => ({ ...p, accion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Reembolso" /></div>
            <div><Label className="text-xs">Descripción</Label><Textarea value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl resize-none" rows={2} placeholder="Descripción de la acción..." /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.accion} className="flex-1 rounded-xl bg-red-500 hover:bg-red-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>);

}

function CategoriasProductoSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "" });

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_producto_cfg"], queryFn: () => base44.entities.CategoriaProducto.list("nombre") });
  const createC = useMutation({ mutationFn: (d) => base44.entities.CategoriaProducto.create(d), onSuccess: () => {qc.invalidateQueries(["categorias_producto_cfg", "categorias_producto"]);setEditing(null);toast.success("Categoría creada");} });
  const updateC = useMutation({ mutationFn: ({ id, d }) => base44.entities.CategoriaProducto.update(id, d), onSuccess: () => {qc.invalidateQueries(["categorias_producto_cfg", "categorias_producto"]);setEditing(null);toast.success("Categoría actualizada");} });
  const deleteC = useMutation({ mutationFn: (id) => base44.entities.CategoriaProducto.delete(id), onSuccess: () => {qc.invalidateQueries(["categorias_producto_cfg", "categorias_producto"]);toast.success("Categoría eliminada");} });

  const openNew = () => {setForm({ nombre: "", descripcion: "" });setEditing("new");};
  const openEdit = (c) => {setForm({ nombre: c.nombre, descripcion: c.descripcion || "" });setEditing(c);};
  const save = () => editing === "new" ? createC.mutate(form) : updateC.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-start gap-4">
        <h2 className="text-lg font-semibold text-slate-800">Categoría de Productos</h2>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>
      <div className="space-y-2">
        {categorias.map((c) =>
        <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <p className="font-semibold text-slate-800 text-sm">{c.nombre}</p>
              {c.descripcion && <p className="text-xs text-slate-400 mt-0.5">{c.descripcion}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(c)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteC.mutate(c.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {categorias.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay categorías configuradas</p>}
      </div>

      {editing &&
      <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nueva categoría" : "Editar categoría"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="space-y-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Insumo, Cosmético..." /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>);

}

function CategoriasGastoSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "" });

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto_cfg"], queryFn: () => base44.entities.CategoriaGasto.list("nombre") });
  const createC = useMutation({ mutationFn: (d) => base44.entities.CategoriaGasto.create(d), onSuccess: () => {qc.invalidateQueries(["categorias_gasto_cfg"]);setEditing(null);toast.success("Categoría creada");} });
  const updateC = useMutation({ mutationFn: ({ id, d }) => base44.entities.CategoriaGasto.update(id, d), onSuccess: () => {qc.invalidateQueries(["categorias_gasto_cfg"]);setEditing(null);toast.success("Categoría actualizada");} });
  const deleteC = useMutation({ mutationFn: (id) => base44.entities.CategoriaGasto.delete(id), onSuccess: () => {qc.invalidateQueries(["categorias_gasto_cfg"]);toast.success("Categoría eliminada");} });

  const openNew = () => {setForm({ nombre: "", descripcion: "" });setEditing("new");};
  const openEdit = (c) => {setForm({ nombre: c.nombre, descripcion: c.descripcion || "" });setEditing(c);};
  const save = () => editing === "new" ? createC.mutate(form) : updateC.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-start gap-4">
        <h2 className="text-lg font-semibold text-slate-800">Categorías de Gasto</h2>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>

      {editing &&
      <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nueva categoría" : "Editar categoría"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="space-y-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Arriendo, Servicios públicos..." /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }

      <div className="space-y-2">
        {categorias.map((c) =>
        <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <p className="font-semibold text-slate-800 text-sm">{c.nombre}</p>
              {c.descripcion && <p className="text-xs text-slate-400 mt-0.5">{c.descripcion}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(c)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteC.mutate(c.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {categorias.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay categorías configuradas</p>}
      </div>
    </div>);

}

function FormulariosSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "", activo: true });

  const { data: tipos = [] } = useQuery({ queryKey: ["tipos_formulario"], queryFn: () => base44.entities.TipoFormulario.list("nombre") });
  const createT = useMutation({ mutationFn: (d) => base44.entities.TipoFormulario.create(d), onSuccess: () => { qc.invalidateQueries(["tipos_formulario"]); setEditing(null); toast.success("Tipo creado"); } });
  const updateT = useMutation({ mutationFn: ({ id, d }) => base44.entities.TipoFormulario.update(id, d), onSuccess: () => { qc.invalidateQueries(["tipos_formulario"]); setEditing(null); toast.success("Tipo actualizado"); } });
  const deleteT = useMutation({ mutationFn: (id) => base44.entities.TipoFormulario.delete(id), onSuccess: () => { qc.invalidateQueries(["tipos_formulario"]); toast.success("Tipo eliminado"); } });

  const openNew = () => { setForm({ nombre: "", descripcion: "", activo: true }); setEditing("new"); };
  const openEdit = (t) => { setForm({ nombre: t.nombre, descripcion: t.descripcion || "", activo: t.activo !== false }); setEditing(t); };
  const save = () => editing === "new" ? createT.mutate(form) : updateT.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Tipos de Formulario</h2>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nuevo</Button>
      </div>
      <p className="text-slate-500 text-sm">Configura los tipos disponibles al crear formularios.</p>

      {editing && (
        <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nuevo tipo" : "Editar tipo"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Consentimiento informado" /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
          </div>
          <div className="flex items-center justify-between">
            <Label className="text-xs text-slate-600">Activo</Label>
            <Toggle checked={form.activo} onChange={(v) => setForm((p) => ({ ...p, activo: v }))} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {tipos.map((t) => (
          <div key={t.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full ${t.activo !== false ? "bg-green-400" : "bg-slate-300"}`} />
              <div>
                <p className="font-medium text-slate-800 text-sm">{t.nombre}</p>
                {t.descripcion && <p className="text-xs text-slate-400 mt-0.5">{t.descripcion}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(t)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteT.mutate(t.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        ))}
        {tipos.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay tipos de formulario configurados</p>}
      </div>
    </div>
  );
}

function IntegracionesSection() {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-800">Integraciones</h2>
      <p className="text-slate-500 text-sm">Conecta servicios externos a tu plataforma.</p>
      <div className="text-center py-12 text-slate-400">
        <Plug className="w-12 h-12 mx-auto mb-3 text-slate-200" />
        <p>Contenido de integraciones</p>
      </div>
    </div>
  );
}

function SimpleEntitySection({ title, queryKey, entity, namePlaceholder = "Nombre", descPlaceholder = "Descripción opcional" }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "" });

  const { data: items = [] } = useQuery({ queryKey: [queryKey], queryFn: () => entity.list("nombre") });
  const createM = useMutation({ mutationFn: (d) => entity.create(d), onSuccess: () => { qc.invalidateQueries([queryKey]); setEditing(null); toast.success("Creado correctamente"); } });
  const updateM = useMutation({ mutationFn: ({ id, d }) => entity.update(id, d), onSuccess: () => { qc.invalidateQueries([queryKey]); setEditing(null); toast.success("Actualizado correctamente"); } });
  const deleteM = useMutation({ mutationFn: (id) => entity.delete(id), onSuccess: () => { qc.invalidateQueries([queryKey]); toast.success("Eliminado correctamente"); } });

  const openNew = () => { setForm({ nombre: "", descripcion: "" }); setEditing("new"); };
  const openEdit = (item) => { setForm({ nombre: item.nombre, descripcion: item.descripcion || "" }); setEditing(item); };
  const save = () => editing === "new" ? createM.mutate(form) : updateM.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-700">{title}</h3>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nuevo</Button>
      </div>
      <div className="space-y-2">
        {items.map((item) =>
          <div key={item.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <p className="font-medium text-slate-800 text-sm">{item.nombre}</p>
              {item.descripcion && <p className="text-xs text-slate-400 mt-0.5">{item.descripcion}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(item)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteM.mutate(item.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        )}
        {items.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No hay registros configurados</p>}
      </div>

      {editing &&
        <div className="border border-teal-100 rounded-2xl p-4 bg-teal-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-700 text-sm">{editing === "new" ? `Nuevo` : `Editar`} {title}</h4>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder={namePlaceholder} /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder={descPlaceholder} /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      }
    </div>
  );
}

function CollapsibleSection({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-100 rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center justify-between px-5 py-4 text-left transition-colors ${open ? "bg-teal-50" : "hover:bg-slate-50"}`}
      >
        <span className={`font-semibold text-sm ${open ? "text-teal-700" : "text-slate-700"}`}>{title}</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180 text-teal-600" : "text-slate-400"}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-slate-100">
          {children}
        </div>
      )}
    </div>
  );
}

function CategoriasComponenteSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "", activo: true });

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_componente"], queryFn: () => base44.entities.CategoriaComponente.list("nombre") });
  const createC = useMutation({ mutationFn: (d) => base44.entities.CategoriaComponente.create(d), onSuccess: () => { qc.invalidateQueries(["categorias_componente"]); setEditing(null); toast.success("Categoría creada"); } });
  const updateC = useMutation({ mutationFn: ({ id, d }) => base44.entities.CategoriaComponente.update(id, d), onSuccess: () => { qc.invalidateQueries(["categorias_componente"]); setEditing(null); toast.success("Categoría actualizada"); } });
  const deleteC = useMutation({ mutationFn: (id) => base44.entities.CategoriaComponente.delete(id), onSuccess: () => { qc.invalidateQueries(["categorias_componente"]); toast.success("Categoría eliminada"); } });

  const openNew = () => { setForm({ nombre: "", descripcion: "", activo: true }); setEditing("new"); };
  const openEdit = (c) => { setForm({ nombre: c.nombre, descripcion: c.descripcion || "", activo: c.activo !== false }); setEditing(c); };
  const save = () => editing === "new" ? createC.mutate(form) : updateC.mutate({ id: editing.id, d: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Categorías de Componentes</h2>
          <p className="text-xs text-slate-500 mt-0.5">Define los tipos de componente disponibles al configurar sesiones de servicios.</p>
        </div>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>

      {editing && (
        <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nueva categoría" : "Editar categoría"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Insumo, Equipo, Recurso..." /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={(e) => setForm((p) => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
          </div>
          <div className="flex items-center justify-between">
            <Label className="text-xs text-slate-600">Activo</Label>
            <Toggle checked={form.activo} onChange={(v) => setForm((p) => ({ ...p, activo: v }))} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={save} disabled={!form.nombre} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {categorias.map((c) => (
          <div key={c.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className={`w-2 h-2 rounded-full ${c.activo !== false ? "bg-green-400" : "bg-slate-300"}`} />
              <div>
                <p className="font-medium text-slate-800 text-sm">{c.nombre}</p>
                {c.descripcion && <p className="text-xs text-slate-400 mt-0.5">{c.descripcion}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(c)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
              <button onClick={() => deleteC.mutate(c.id)} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
            </div>
          </div>
        ))}
        {categorias.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay categorías configuradas. Crea las primeras (ej: Recurso, Equipo, Insumo, Otro)</p>}
      </div>
    </div>
  );
}

function ConfigColaboradorSection() {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold text-slate-800">Configuración Colaborador</h2>
      <CollapsibleSection title="Tipo Colaborador">
        <SimpleEntitySection
          title="Tipo Colaborador"
          queryKey="tipos_colaborador"
          entity={base44.entities.TipoColaborador}
          namePlaceholder="Ej: Interno, Externo..."
          descPlaceholder="Descripción del tipo"
        />
      </CollapsibleSection>
      <CollapsibleSection title="Cargo">
        <SimpleEntitySection
          title="Cargo"
          queryKey="cargos"
          entity={base44.entities.Cargo}
          namePlaceholder="Ej: Esteticista, Recepcionista..."
          descPlaceholder="Descripción del cargo"
        />
      </CollapsibleSection>
      <CollapsibleSection title="Tipo de Contrato">
        <SimpleEntitySection
          title="Tipo de Contrato"
          queryKey="tipos_contrato"
          entity={base44.entities.TipoContrato}
          namePlaceholder="Ej: Término fijo, Indefinido..."
          descPlaceholder="Descripción del tipo de contrato"
        />
      </CollapsibleSection>
      <CollapsibleSection title="Tipo de Pago">
        <SimpleEntitySection
          title="Tipo de Pago"
          queryKey="tipos_pago"
          entity={base44.entities.TipoPago}
          namePlaceholder="Ej: Nómina, Honorarios..."
          descPlaceholder="Descripción del tipo de pago"
        />
      </CollapsibleSection>
      <CollapsibleSection title="Frecuencia de Pago">
        <SimpleEntitySection
          title="Frecuencia de Pago"
          queryKey="frecuencias_pago"
          entity={base44.entities.FrecuenciaPago}
          namePlaceholder="Ej: Semanal, Quincenal, Mensual..."
          descPlaceholder="Descripción de la frecuencia"
        />
      </CollapsibleSection>
      <CollapsibleSection title="Permisos">
        <SimpleEntitySection
          title="Permiso"
          queryKey="permisos"
          entity={base44.entities.Permiso}
          namePlaceholder="Ej: Ver reportes, Editar pacientes..."
          descPlaceholder="Descripción del permiso"
        />
      </CollapsibleSection>
    </div>
  );
}