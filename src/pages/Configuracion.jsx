import { useState } from "react";
import { Link } from "react-router-dom";
import FinanciacionExterna from "../pages/FinanciacionExterna";
import Personal from "../pages/Personal";
import Formularios from "../pages/Formularios";
import PortalAdmin from "../pages/PortalAdmin";
import SuperAdmin from "../pages/SuperAdmin";
import { Settings, Save, Bell, Shield, CreditCard, Percent, Pencil, Trash2, Plus, X, Loader2, Package, Undo2, Tag, FileText, Plug, Users, ChevronDown, Lock, Star, Globe, Landmark, Heart, Bookmark, UserCog, Layers, Smartphone, ShieldCheck, ExternalLink, MapPinned } from "lucide-react";
import GestionPermisosSection from "@/components/configuracion/GestionPermisosSection";
import FidelizacionSection from "@/components/configuracion/FidelizacionSection";
import ConfigRegionalSection from "@/components/configuracion/ConfigRegionalSection";
import ConfiguracionDatosClinica from "@/components/configuracion/ConfiguracionDatosClinica";
import ZernioMarketing from "@/components/integraciones/ZernioMarketing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

const CATEGORIES = [
  {
    id: "sistema",
    label: "Sistema",
    icon: Settings,
    items: [
      { id: "integraciones", label: "Integraciones", icon: Plug },
      { id: "notificaciones", label: "Notificaciones", icon: Bell },
      { id: "regional", label: "Regional", icon: Globe },
      { id: "seguridad", label: "Seguridad", icon: Shield },
    ]
  },
  {
    id: "comercial",
    label: "Comercial y Facturación",
    icon: CreditCard,
    items: [
      { id: "acciones_devolucion", label: "Acciones Devolución", icon: Undo2 },
      { id: "financiacion_ext", label: "Financiación Externa", icon: Landmark },
      { id: "impuestos", label: "Impuestos", icon: Percent },
      { id: "metodos_pago", label: "Métodos de Pago", icon: CreditCard },
    ]
  },
  {
    id: "fidelizacion",
    label: "Fidelización",
    icon: Star,
    items: [
      { id: "bonos", label: "Bonos / Gift Card", icon: Heart, isPlaceholder: true },
      { id: "cuponeras", label: "Cuponeras", icon: Bookmark, isPlaceholder: true },
      { id: "fidelizacion", label: "Programas", icon: Star },
    ]
  },
  {
    id: "equipo",
    label: "Equipo",
    icon: Users,
    items: [
      { id: "colaboradores", label: "Colaboradores", icon: Users },
      { id: "config_colaborador", label: "Configuración", icon: UserCog },
    ]
  },
  {
    id: "clinica",
    label: "Clínica",
    icon: FileText,
    items: [
      { id: "datos_clinica", label: "Datos de clínica", icon: MapPinned },
      { id: "formularios_link", label: "Formularios", icon: FileText },
      { id: "tipos_formulario", label: "Tipos de Formulario", icon: Tag },
    ]
  },
  {
    id: "catalogos",
    label: "Catálogos",
    icon: Layers,
    items: [
      { id: "categorias_componente", label: "Categorías Componentes", icon: Layers },
      { id: "tipos_servicio", label: "Tipos de Servicio", icon: Tag },
      { id: "categorias_gasto", label: "Categorías de Gasto", icon: Tag },
      { id: "categorias_producto", label: "Categoría de Productos", icon: Package },
      { id: "unidades_medida", label: "Unidades de Medida", icon: Package },
    ]
  },
  {
    id: "portal",
    label: "Portal Pacientes",
    icon: Smartphone,
    items: [
      { id: "admin_portal", label: "Admin Portal", icon: ShieldCheck },
      { id: "portal_paciente", label: "Portal Paciente", icon: Smartphone, isLink: "/portal" },
    ]
  },
  {
    id: "admin",
    label: "Admin",
    icon: Lock,
    items: [
      { id: "permisos", label: "Permisos y Roles", icon: Lock },
      { id: "super_admin", label: "Super Admin", icon: Settings },
    ]
  },
];


export default function Configuracion() {
  const savedCat = localStorage.getItem("cfg_open_cat") || "sistema";
  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("cfg_active_tab") || localStorage.getItem("cfg_active_tab") || "notificaciones";
    if (requestedTab === "horarios") {
      localStorage.setItem("cfg_active_tab", "notificaciones");
      return "notificaciones";
    }
    return requestedTab;
  });
  const [openCat, setOpenCat] = useState(savedCat);
  const [saving, setSaving] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileView, setMobileView] = useState("list"); // 'list' | 'content'

  const [notif, setNotif] = useState({ recordatorio_24h: true, recordatorio_1h: true, confirmacion_cita: true, email_paciente: true, whatsapp_paciente: false });
  const [seguridad, setSeguridad] = useState({ sesion_timeout: "60", backup_auto: true, requiere_firma: true });

  const selectTab = (id) => {
    setActiveTab(id);
    localStorage.setItem("cfg_active_tab", id);
    setMobileView("content");
  };

  const toggleCat = (id) => {
    const next = openCat === id ? "" : id;
    setOpenCat(next);
    localStorage.setItem("cfg_open_cat", next);
  };

  const handleSave = async () => {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 800));
    setSaving(false);
    toast.success("Configuración guardada correctamente");
  };

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-screen">
      {/* Accordion Sidebar */}
      <aside className="w-72 shrink-0 bg-white border-r border-slate-100 overflow-y-auto hidden lg:flex flex-col pt-6 pb-10">
        <div className="px-5 mb-6">
          <h1 className="text-lg font-bold text-slate-800">Configuración</h1>
          <p className="text-xs text-slate-400 mt-0.5">Personaliza tu plataforma</p>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {CATEGORIES.map((cat) => {
            const isOpen = openCat === cat.id;
            return (
              <div key={cat.id}>
                <button
                  onClick={() => toggleCat(cat.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isOpen ? "bg-teal-50 text-teal-700" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <cat.icon className={`w-4 h-4 shrink-0 ${isOpen ? "text-teal-600" : "text-slate-400"}`} />
                  <span className="flex-1 text-left">{cat.label}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180 text-teal-500" : "text-slate-300"}`} />
                </button>
                {isOpen && (
                  <div className="ml-3 mt-0.5 mb-1 space-y-0.5 border-l-2 border-slate-100 pl-3">
                    {cat.items.map((item) => {
                      if (item.isLink) {
                        return (
                          <Link
                            key={item.id}
                            to={item.isLink}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors group"
                          >
                            <item.icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-500" />
                            <span className="flex-1">{item.label}</span>
                            <ExternalLink className="w-3 h-3 text-slate-300" />
                          </Link>
                        );
                      }
                      if (item.isPlaceholder) {
                        return (
                          <div key={item.id} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-slate-300 cursor-not-allowed">
                            <item.icon className="w-3.5 h-3.5" />
                            <span>{item.label}</span>
                            <span className="ml-auto text-xs bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded">Pronto</span>
                          </div>
                        );
                      }
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => selectTab(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                            isActive
                              ? "bg-teal-600 text-white shadow-sm"
                              : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                          }`}
                        >
                          <item.icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Navigation */}
      <div className="lg:hidden flex flex-col bg-white">
        {/* Mobile sticky header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between shadow-sm">
          {mobileView === "content" ? (
            <button
              onClick={() => setMobileView("list")}
              className="flex items-center gap-2 text-teal-600 font-semibold text-sm"
            >
              <ChevronDown className="w-4 h-4 rotate-90" />
              Volver
            </button>
          ) : (
            <h1 className="text-lg font-bold text-slate-800">Configuración</h1>
          )}
          {mobileView === "content" && (
            <span className="text-sm font-semibold text-slate-700">
              {CATEGORIES.flatMap((c) => c.items).find((i) => i.id === activeTab)?.label || ""}
            </span>
          )}
        </div>

        {/* Category selector + items list (list view only) */}
        {mobileView === "list" && (
          <div className="px-4 pt-4 pb-8">
            {/* Category selector button */}
            <button
              onClick={() => setMobileSheetOpen(true)}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border border-slate-200 bg-white shadow-sm mb-4"
            >
              <div className="flex items-center gap-3">
                {(() => {
                  const cat = CATEGORIES.find((c) => c.id === openCat);
                  return cat ? (
                    <div className="w-8 h-8 rounded-xl bg-teal-50 flex items-center justify-center">
                      <cat.icon className="w-4 h-4 text-teal-600" />
                    </div>
                  ) : null;
                })()}
                <span className="font-semibold text-slate-800 text-[15px]">
                  {CATEGORIES.find((c) => c.id === openCat)?.label || "Seleccionar categoría"}
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            {/* Vertical items list */}
            <div className="space-y-2">
              {CATEGORIES.find((c) => c.id === openCat)?.items.map((item) => {
                if (item.isLink) {
                  return (
                    <Link
                      key={item.id}
                      to={item.isLink}
                      className="flex items-center gap-4 px-4 py-4 rounded-2xl border border-slate-100 bg-white"
                    >
                      <item.icon className="w-5 h-5 text-slate-400 shrink-0" />
                      <span className="flex-1 text-[15px] font-medium text-slate-700">{item.label}</span>
                      <ExternalLink className="w-4 h-4 text-slate-300" />
                    </Link>
                  );
                }
                if (item.isPlaceholder) {
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-4 px-4 py-4 rounded-2xl border border-slate-100 bg-slate-50 opacity-60"
                    >
                      <item.icon className="w-5 h-5 text-slate-300 shrink-0" />
                      <span className="flex-1 text-[15px] font-medium text-slate-400">{item.label}</span>
                      <span className="text-xs bg-slate-200 text-slate-400 px-2.5 py-1 rounded-full">Pronto</span>
                    </div>
                  );
                }
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center gap-4 px-4 py-4 rounded-2xl border transition-all text-left ${
                      isActive
                        ? "border-teal-200 bg-teal-50 border-l-[3px] border-l-teal-500"
                        : "border-slate-100 bg-white"
                    }`}
                  >
                    <item.icon className={`w-5 h-5 shrink-0 ${isActive ? "text-teal-600" : "text-slate-400"}`} />
                    <span className={`flex-1 text-[15px] font-medium ${isActive ? "text-teal-700" : "text-slate-700"}`}>
                      {item.label}
                    </span>
                    <ChevronDown className={`w-4 h-4 -rotate-90 ${isActive ? "text-teal-400" : "text-slate-300"}`} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Sheet — Category picker */}
        {mobileSheetOpen && (
          <>
            <div
              className="fixed inset-0 bg-black/40 z-40"
              onClick={() => setMobileSheetOpen(false)}
            />
            <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl shadow-2xl max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-800">Configuración</h2>
                <button
                  onClick={() => setMobileSheetOpen(false)}
                  className="p-2 rounded-full hover:bg-slate-100"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="px-4 py-3 space-y-1 pb-10">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => { toggleCat(cat.id); setMobileSheetOpen(false); }}
                    className={`w-full flex items-center gap-4 px-4 py-4 rounded-2xl text-left transition-all ${
                      openCat === cat.id ? "bg-teal-50 border border-teal-200" : "hover:bg-slate-50"
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        openCat === cat.id ? "bg-teal-100" : "bg-slate-100"
                      }`}
                    >
                      <cat.icon className={`w-5 h-5 ${openCat === cat.id ? "text-teal-600" : "text-slate-500"}`} />
                    </div>
                    <span className={`flex-1 text-[15px] font-semibold ${openCat === cat.id ? "text-teal-700" : "text-slate-700"}`}>
                      {cat.label}
                    </span>
                    {openCat === cat.id && (
                      <div className="w-2.5 h-2.5 rounded-full bg-teal-500" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Content area */}
      <main className={`flex-1 overflow-y-auto ${mobileView === "list" ? "hidden lg:block" : ""}`}>
        {/* Full-page tabs render without padding wrapper */}
        {activeTab === "financiacion_ext" && <FinanciacionExterna />}
        {activeTab === "colaboradores" && <Personal />}
        {activeTab === "formularios_link" && <Formularios />}
        {activeTab === "datos_clinica" && <ConfiguracionDatosClinica />}
        {activeTab === "admin_portal" && <PortalAdmin />}
        {activeTab === "super_admin" && <SuperAdmin />}

        {!["financiacion_ext","colaboradores","formularios_link","datos_clinica","admin_portal","super_admin"].includes(activeTab) && (
        <div className="max-w-3xl mx-auto p-6 lg:p-8 space-y-6">
          {activeTab === "metodos_pago" && <MetodosPagoSection />}
          {activeTab === "impuestos" && <ImpuestosSection />}
          {activeTab === "unidades_medida" && <UnidadesMedidaSection />}
          {activeTab === "acciones_devolucion" && <AccionesDevolucionSection />}
          {activeTab === "categorias_gasto" && <CategoriasGastoSection />}
          {activeTab === "categorias_producto" && <CategoriasProductoSection />}
          {activeTab === "integraciones" && <IntegracionesSection />}
          {activeTab === "config_colaborador" && <ConfigColaboradorSection />}
          {activeTab === "permisos" && <GestionPermisosSection />}
          {activeTab === "fidelizacion" && <FidelizacionSection />}
          {activeTab === "categorias_componente" && <CategoriasComponenteSection />}
          {activeTab === "tipos_servicio" && <TiposServicioSection />}
          {activeTab === "regional" && <ConfigRegionalSection />}
          {activeTab === "tipos_formulario" && <FormulariosSection />}

          {["notificaciones", "seguridad"].includes(activeTab) &&
          <div className="pt-4 border-t border-slate-100">
              <Button onClick={handleSave} disabled={saving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />} Guardar Cambios
              </Button>
            </div>
          }
        </div>
        )}
      </main>
    </div>);

}

const TIPOS_METODO = ["Efectivo", "Tarjeta Débito", "Tarjeta Crédito", "Transferencia Bancaria", "Nequi", "Daviplata", "Financiación Externa", "Otro"];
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
  const { data: proveedoresFinancieros = [] } = useQuery({ queryKey: ["proveedores_financieros"], queryFn: () => base44.entities.ProveedorFinanciero.filter({ estado: true }) });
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
              <div><p className="font-medium text-slate-800 text-sm">{m.nombre}</p><p className="text-xs text-slate-400">{m.tipo}{m.tipo === "Financiación Externa" && m.proveedor_financiero_id && (() => { const p = proveedoresFinancieros.find(x => x.id === m.proveedor_financiero_id); return p ? ` · ${p.nombre}` : ""; })()}</p></div>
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
              <Select value={form.tipo} onValueChange={(v) => setForm((p) => ({ ...p, tipo: v, proveedor_financiero_id: v !== "Financiación Externa" ? null : p.proveedor_financiero_id }))}><SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger><SelectContent>{TIPOS_METODO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
            </div>
            {form.tipo === "Financiación Externa" && (
              <div className="col-span-2">
                <Label className="text-xs">Proveedor Financiero vinculado *</Label>
                <select value={form.proveedor_financiero_id || ""} onChange={(e) => setForm((p) => ({ ...p, proveedor_financiero_id: e.target.value || null }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                  <option value="">Seleccionar proveedor...</option>
                  {proveedoresFinancieros.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
                {proveedoresFinancieros.length === 0 && <p className="text-xs text-amber-600 mt-1">⚠ No hay proveedores configurados. Créalos primero en Financiación → Proveedores.</p>}
              </div>
            )}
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
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const scope = {
    tenant_id: tenant?.id || usuarioTenant?.tenant_id || null,
    empresa_id: empresa?.id || usuarioTenant?.empresa_id || null,
    sede_id: sede?.id || usuarioTenant?.sede_id || null,
  };
  const defaults = {
    nombre: "", descripcion: "", color: "#6B7280", activa: true,
    costeo_estado_regla: "PENDIENTE", costeo_incluir: false,
    costeo_tipo: "REQUIERE_REVISION", costeo_metodo: "NO_APLICA",
    costeo_recurso: "NO_APLICA", costeo_area_id: "",
  };
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias_gasto_cfg"], queryFn: () => base44.entities.CategoriaGasto.list("nombre") });
  const { data: areasCosteo = [] } = useQuery({
    queryKey: ["areas_costeo_categoria_gasto", scope],
    enabled: !!(scope.tenant_id && scope.empresa_id && scope.sede_id),
    queryFn: async () => {
      const r = await base44.entities.ConfiguracionAreaCosteo.filter({ ...scope, activo: true });
      return r.items ?? r;
    },
  });
  const createC = useMutation({ mutationFn: (d) => base44.entities.CategoriaGasto.create({ ...d, ...scope }), onSuccess: () => { qc.invalidateQueries(["categorias_gasto_cfg"]); qc.invalidateQueries(["categorias_gasto"]); setEditing(null); setForm(null); toast.success("Categoría creada"); }, onError: e => toast.error(e.message || "No se pudo crear la categoría") });
  const updateC = useMutation({ mutationFn: ({ id, d }) => base44.entities.CategoriaGasto.update(id, d), onSuccess: () => { qc.invalidateQueries(["categorias_gasto_cfg"]); qc.invalidateQueries(["categorias_gasto"]); setEditing(null); setForm(null); toast.success("Categoría actualizada"); }, onError: e => toast.error(e.message || "No se pudo actualizar la categoría") });
  const deleteC = useMutation({ mutationFn: (id) => base44.entities.CategoriaGasto.delete(id), onSuccess: () => { qc.invalidateQueries(["categorias_gasto_cfg"]); qc.invalidateQueries(["categorias_gasto"]); toast.success("Categoría eliminada"); }, onError: e => toast.error(e.message || "No se pudo eliminar la categoría") });

  const openNew = () => { setForm({ ...defaults, ...scope }); setEditing("new"); };
  const openEdit = (c) => { setForm({ ...defaults, ...c }); setEditing(c); };
  const set = (key, value) => setForm(p => ({ ...p, [key]: value }));
  const save = () => {
    if (!form?.nombre?.trim()) return toast.error("El nombre de la categoría es obligatorio.");
    if (form.costeo_estado_regla === "ACTIVA") {
      if (form.costeo_incluir && form.costeo_tipo === "REQUIERE_REVISION") return toast.error("Selecciona una clasificación válida antes de activar la regla.");
      if (form.costeo_incluir && form.costeo_metodo === "NO_APLICA") return toast.error("Selecciona un método para una categoría incluida en costeo.");
      if (form.costeo_metodo === "ASIGNACION_DIRECTA" && !form.costeo_area_id) return toast.error("Selecciona el área para la asignación directa.");
    }
    const data = { ...form, nombre: form.nombre.trim(), costeo_incluir: !!form.costeo_incluir };
    if (data.costeo_tipo === "EXCLUIR") { data.costeo_incluir = false; data.costeo_metodo = "NO_APLICA"; data.costeo_area_id = ""; }
    return editing === "new" ? createC.mutate(data) : updateC.mutate({ id: editing.id, d: data });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-start gap-4">
        <h2 className="text-lg font-semibold text-slate-800">Categorías de Gasto</h2>
        <Button size="sm" onClick={openNew} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nueva</Button>
      </div>

      {editing === "new" && form && <CategoriaGastoEditor form={form} set={set} setEditing={setEditing} setForm={setForm} areasCosteo={areasCosteo} save={save} createPending={createC.isPending} updatePending={updateC.isPending} />}

      <div className="space-y-2">
        {categorias.map((c) =>
          <div key={c.id}>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div>
                <p className="font-semibold text-slate-800 text-sm">{c.nombre}</p>
                {c.descripcion && <p className="text-xs text-slate-400 mt-0.5">{c.descripcion}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => openEdit(c)} aria-label={`Editar ${c.nombre}`} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                <button onClick={() => deleteC.mutate(c.id)} aria-label={`Eliminar ${c.nombre}`} className="p-1.5 hover:bg-red-50 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
              </div>
            </div>
            {editing !== "new" && editing?.id === c.id && form && <CategoriaGastoEditor form={form} set={set} setEditing={setEditing} setForm={setForm} areasCosteo={areasCosteo} save={save} createPending={createC.isPending} updatePending={updateC.isPending} />}
          </div>
        )}
        {categorias.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay categorías configuradas</p>}
      </div>
    </div>);

}

function CategoriaGastoEditor({ form, set, setEditing, setForm, areasCosteo, save, createPending, updatePending }) {
  const close = () => { setEditing(null); setForm(null); };
  return (
    <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4 my-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-700">{form.id ? "Editar categoría" : "Nueva categoría"}</h3>
        <button onClick={close} aria-label="Cerrar formulario"><X className="w-4 h-4 text-slate-400" /></button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div><Label className="text-xs">Nombre *</Label><Input value={form.nombre} onChange={e => set("nombre", e.target.value)} className="mt-1 rounded-xl" placeholder="Ej: Arriendo, Servicios..." /></div>
        <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion || ""} onChange={e => set("descripcion", e.target.value)} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
        <div>
          <Label className="text-xs">¿Incluir en el costeo?</Label>
          <Select value={form.costeo_incluir ? "SI" : "NO"} onValueChange={v => set("costeo_incluir", v === "SI")}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="NO">No</SelectItem><SelectItem value="SI">Sí</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Estado de la regla</Label>
          <Select value={form.costeo_estado_regla || "PENDIENTE"} onValueChange={v => set("costeo_estado_regla", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="PENDIENTE">Pendiente de configurar</SelectItem><SelectItem value="ACTIVA">Activa</SelectItem><SelectItem value="INACTIVA">Inactiva</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Clasificación</Label>
          <Select value={form.costeo_tipo || "REQUIERE_REVISION"} onValueChange={v => set("costeo_tipo", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="DIRECTO_SERVICIO">Directo a servicio/sesión</SelectItem><SelectItem value="COMPARTIDO_AREA">Costo del área</SelectItem><SelectItem value="EXCLUIR">Excluir del costeo</SelectItem><SelectItem value="REQUIERE_REVISION">Requiere revisión</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Recurso</Label>
          <Select value={form.costeo_recurso || "NO_APLICA"} onValueChange={v => set("costeo_recurso", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="ESPACIO">Espacio</SelectItem><SelectItem value="SERVICIOS_PUBLICOS">Servicios públicos</SelectItem><SelectItem value="OTRO">Otro</SelectItem><SelectItem value="NO_APLICA">No aplica</SelectItem></SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Método de asignación</Label>
          <Select value={form.costeo_metodo || "NO_APLICA"} onValueChange={v => set("costeo_metodo", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="ASIGNACION_DIRECTA">Directo al área/servicio</SelectItem><SelectItem value="POR_MINUTOS_SESION">Por minutos de sesión</SelectItem><SelectItem value="POR_AREA">Por área ocupada</SelectItem><SelectItem value="NO_APLICA">No aplica</SelectItem></SelectContent>
          </Select>
        </div>
        {form.costeo_metodo === "ASIGNACION_DIRECTA" && <div>
          <Label className="text-xs">Área destino *</Label>
          <Select value={form.costeo_area_id || "sin_area"} onValueChange={v => set("costeo_area_id", v === "sin_area" ? "" : v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar área" /></SelectTrigger>
            <SelectContent><SelectItem value="sin_area">Seleccionar área...</SelectItem>{areasCosteo.map(a => <SelectItem key={a.id} value={a.id}>{a.nombre_area}</SelectItem>)}</SelectContent>
          </Select>
        </div>}
      </div>
      <p className="text-xs text-slate-500">Las reglas solo preparan la clasificación. No generan distribuciones ni modifican gastos históricos.</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={close} className="flex-1 rounded-xl">Cancelar</Button>
        <Button onClick={save} disabled={!form.nombre?.trim() || createPending || updatePending} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar regla</Button>
      </div>
    </div>
  );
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
      <div>
        <h2 className="text-lg font-semibold text-slate-800">Canales sociales conectados</h2>
        <p className="mt-1 text-sm text-slate-500">Administra aquí las cuentas y plataformas vinculadas a la clínica. La bandeja de mensajes permanece en el módulo CRM.</p>
      </div>
      <ZernioMarketing view="channels" />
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

function TiposServicioSection() {
  const qc = useQueryClient();
  const { tenant, empresa, usuarioTenant } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id;
  const empresaId = empresa?.id || usuarioTenant?.empresa_id;
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "", activo: true });

  const { data: tipos = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["tipos_servicio", tenantId, empresaId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.TipoServicio.filter({ tenant_id: tenantId, ...(empresaId ? { empresa_id: empresaId } : {}) }, "orden")
  });

  const crear = useMutation({
    mutationFn: async (data) => {
      const codigo = data.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
      if (!codigo) throw new Error("El nombre no genera un código válido.");
      if (tipos.some(t => t.codigo?.toLowerCase() === codigo.toLowerCase())) throw new Error("Ya existe un tipo con ese código. Usa otro nombre.");
      return base44.entities.TipoServicio.create({
        codigo, nombre: data.nombre.trim(), descripcion: data.descripcion.trim(),
        activo: data.activo, orden: (Math.max(0, ...tipos.map(t => Number(t.orden) || 0)) + 10),
        tenant_id: tenantId, empresa_id: empresaId || null,
        creado_por: usuarioTenant?.nombre || usuarioTenant?.email || "",
        fecha_creacion: new Date().toISOString()
      });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tipos_servicio", tenantId, empresaId] }); setEditing(null); toast.success("Tipo de servicio creado"); },
    onError: e => toast.error(e.message || "No fue posible crear el tipo")
  });
  const actualizar = useMutation({
    mutationFn: ({ id, data }) => base44.entities.TipoServicio.update(id, {
      nombre: data.nombre.trim(), descripcion: data.descripcion.trim(), activo: data.activo,
      modificado_por: usuarioTenant?.nombre || usuarioTenant?.email || "",
      fecha_modificacion: new Date().toISOString()
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tipos_servicio", tenantId, empresaId] }); setEditing(null); toast.success("Tipo de servicio actualizado"); }
  });

  const abrirNuevo = () => { setForm({ nombre: "", descripcion: "", activo: true }); setEditing("new"); };
  const abrirEditar = (tipo) => { setForm({ nombre: tipo.nombre, descripcion: tipo.descripcion || "", activo: tipo.activo !== false }); setEditing(tipo); };
  const guardar = () => editing === "new"
    ? crear.mutate(form)
    : actualizar.mutate({ id: editing.id, data: form });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Tipos de Servicio</h2>
          <p className="text-sm text-slate-500 mt-1">Administra las categorías disponibles al crear y clasificar servicios. El código interno se genera una sola vez y permanece estable.</p>
        </div>
        <Button size="sm" onClick={abrirNuevo} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-2"><Plus className="w-4 h-4" />Nuevo tipo</Button>
      </div>

      {editing && (
        <div className="border border-teal-100 rounded-2xl p-5 bg-teal-50/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-700">{editing === "new" ? "Nuevo tipo de servicio" : "Editar tipo de servicio"}</h3>
            <button onClick={() => setEditing(null)}><X className="w-4 h-4 text-slate-400" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label className="text-xs">Nombre visible *</Label><Input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" placeholder="Ej: Terapias complementarias" /></div>
            <div><Label className="text-xs">Descripción</Label><Input value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} className="mt-1 rounded-xl" placeholder="Descripción opcional" /></div>
          </div>
          <div className="flex items-center justify-between">
            <div><Label className="text-xs text-slate-700">Disponible para nuevos servicios</Label><p className="text-xs text-slate-400">Desactivar no altera los servicios ya clasificados.</p></div>
            <Toggle checked={form.activo} onChange={v => setForm(p => ({ ...p, activo: v }))} />
          </div>
          {editing !== "new" && <p className="text-xs text-slate-500">Código interno protegido: <strong>{editing.codigo}</strong></p>}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={guardar} disabled={!form.nombre.trim() || crear.isPending || actualizar.isPending} className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">Guardar</Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {isLoading ? <p className="text-sm text-slate-400 text-center py-6">Cargando catálogo...</p> : isError ? <div className="text-center py-6 space-y-2"><p className="text-sm text-red-600">No fue posible cargar los tipos de servicio: {error?.message || "Error de lectura"}</p><Button size="sm" variant="outline" onClick={() => refetch()}>Reintentar</Button></div> : tipos.map(tipo => (
          <div key={tipo.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-2 h-2 rounded-full shrink-0 ${tipo.activo !== false ? "bg-green-400" : "bg-slate-300"}`} />
              <div className="min-w-0">
                <p className="font-medium text-slate-800 text-sm">{tipo.nombre}</p>
                <p className="text-xs text-slate-400">{tipo.codigo}{tipo.descripcion ? ` · ${tipo.descripcion}` : ""}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-xs px-2 py-1 rounded-full ${tipo.activo !== false ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>{tipo.activo !== false ? "Activo" : "Inactivo"}</span>
              <button onClick={() => abrirEditar(tipo)} className="p-1.5 hover:bg-white rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
            </div>
          </div>
        ))}
        {!isLoading && !isError && tipos.length === 0 && <p className="text-sm text-slate-400 text-center py-6">No hay tipos de servicio configurados para esta empresa.</p>}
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

function HorariosSection() {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-800">Horarios</h2>
      <p className="text-slate-500 text-sm">Configura los horarios de atención de tu clínica.</p>
      <div className="text-center py-12 text-slate-400">
        <Clock className="w-12 h-12 mx-auto mb-3 text-slate-200" />
        <p>Módulo de horarios próximamente</p>
      </div>
    </div>
  );
}