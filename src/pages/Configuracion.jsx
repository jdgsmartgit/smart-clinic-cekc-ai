import { useState } from "react";
import { Settings, Save, Building, Clock, Bell, Shield, Palette, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const TABS = [
  { id: "negocio", label: "Negocio", icon: Building },
  { id: "horarios", label: "Horarios", icon: Clock },
  { id: "notificaciones", label: "Notificaciones", icon: Bell },
  { id: "seguridad", label: "Seguridad", icon: Shield },
];

export default function Configuracion() {
  const [activeTab, setActiveTab] = useState("negocio");
  const [saving, setSaving] = useState(false);

  const [negocio, setNegocio] = useState({ nombre: "KC Estética", nit: "", direccion: "", ciudad: "Bogotá", telefono: "", email: "", website: "", descripcion: "", logo_url: "" });
  const [horarios, setHorarios] = useState({ lunes: "8:00-18:00", martes: "8:00-18:00", miercoles: "8:00-18:00", jueves: "8:00-18:00", viernes: "8:00-18:00", sabado: "9:00-14:00", domingo: "", duracion_cita: "60", anticipacion_min: "24" });
  const [notif, setNotif] = useState({ recordatorio_24h: true, recordatorio_1h: true, confirmacion_cita: true, email_paciente: true, whatsapp_paciente: false });
  const [seguridad, setSeguridad] = useState({ sesion_timeout: "60", backup_auto: true, requiere_firma: true });

  const handleSave = async () => {
    setSaving(true);
    await new Promise(r => setTimeout(r, 800));
    setSaving(false);
    toast.success("Configuración guardada correctamente");
  };

  const DIAS = [
    { key: "lunes", label: "Lunes" }, { key: "martes", label: "Martes" },
    { key: "miercoles", label: "Miércoles" }, { key: "jueves", label: "Jueves" },
    { key: "viernes", label: "Viernes" }, { key: "sabado", label: "Sábado" },
    { key: "domingo", label: "Domingo" },
  ];

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Configuración</h1>
        <p className="text-slate-500 text-sm mt-1">Personaliza tu plataforma</p>
      </div>

      <div className="flex gap-6">
        {/* Sidebar tabs */}
        <div className="w-48 shrink-0">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-2 space-y-1">
            {TABS.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === tab.id ? "bg-teal-50 text-teal-700" : "text-slate-600 hover:bg-slate-50"}`}>
                <tab.icon className="w-4 h-4" />{tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-5">
          {activeTab === "negocio" && (
            <>
              <h2 className="text-lg font-semibold text-slate-800">Datos del Negocio</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><Label>Nombre del negocio</Label><Input value={negocio.nombre} onChange={e => setNegocio(p=>({...p, nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div><Label>NIT / RUT</Label><Input value={negocio.nit} onChange={e => setNegocio(p=>({...p, nit: e.target.value}))} className="mt-1 rounded-xl" placeholder="900.123.456-7" /></div>
                <div><Label>Ciudad</Label><Input value={negocio.ciudad} onChange={e => setNegocio(p=>({...p, ciudad: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div className="col-span-2"><Label>Dirección</Label><Input value={negocio.direccion} onChange={e => setNegocio(p=>({...p, direccion: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div><Label>Teléfono</Label><Input value={negocio.telefono} onChange={e => setNegocio(p=>({...p, telefono: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div><Label>Email</Label><Input value={negocio.email} onChange={e => setNegocio(p=>({...p, email: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div className="col-span-2"><Label>Sitio web</Label><Input value={negocio.website} onChange={e => setNegocio(p=>({...p, website: e.target.value}))} className="mt-1 rounded-xl" placeholder="https://..." /></div>
                <div className="col-span-2"><Label>Descripción</Label><Textarea value={negocio.descripcion} onChange={e => setNegocio(p=>({...p, descripcion: e.target.value}))} className="mt-1 rounded-xl" rows={3} /></div>
              </div>
            </>
          )}

          {activeTab === "horarios" && (
            <>
              <h2 className="text-lg font-semibold text-slate-800">Horarios de Atención</h2>
              <div className="space-y-3">
                {DIAS.map(d => (
                  <div key={d.key} className="flex items-center gap-4">
                    <span className="w-24 text-sm font-medium text-slate-700">{d.label}</span>
                    <Input value={horarios[d.key]} onChange={e => setHorarios(p=>({...p, [d.key]: e.target.value}))} className="rounded-xl max-w-xs text-sm" placeholder="Cerrado" />
                    <span className="text-xs text-slate-400">formato HH:MM-HH:MM</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div><Label>Duración por defecto (min)</Label><Input type="number" value={horarios.duracion_cita} onChange={e => setHorarios(p=>({...p, duracion_cita: e.target.value}))} className="mt-1 rounded-xl" /></div>
                <div><Label>Anticipación mínima (horas)</Label><Input type="number" value={horarios.anticipacion_min} onChange={e => setHorarios(p=>({...p, anticipacion_min: e.target.value}))} className="mt-1 rounded-xl" /></div>
              </div>
            </>
          )}

          {activeTab === "notificaciones" && (
            <>
              <h2 className="text-lg font-semibold text-slate-800">Notificaciones</h2>
              <div className="space-y-4">
                {[
                  { key: "recordatorio_24h", label: "Recordatorio 24h antes de la cita", desc: "Envía un recordatorio automático el día anterior" },
                  { key: "recordatorio_1h", label: "Recordatorio 1h antes de la cita", desc: "Recordatorio una hora antes" },
                  { key: "confirmacion_cita", label: "Confirmación de cita", desc: "Confirmación inmediata al agendar" },
                  { key: "email_paciente", label: "Notificaciones por email", desc: "Enviar notificaciones al correo del paciente" },
                  { key: "whatsapp_paciente", label: "Notificaciones por WhatsApp", desc: "Requiere integración de WhatsApp activa" },
                ].map(item => (
                  <div key={item.key} className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                    <div>
                      <p className="font-medium text-slate-700 text-sm">{item.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only" checked={notif[item.key]} onChange={e => setNotif(p=>({...p, [item.key]: e.target.checked}))} />
                      <div className={`w-10 h-6 rounded-full transition-colors ${notif[item.key] ? "bg-teal-500" : "bg-slate-200"}`}>
                        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${notif[item.key] ? "translate-x-5" : "translate-x-1"}`} />
                      </div>
                    </label>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === "seguridad" && (
            <>
              <h2 className="text-lg font-semibold text-slate-800">Seguridad y Privacidad</h2>
              <div className="space-y-4">
                <div><Label>Tiempo de inactividad antes de cerrar sesión (minutos)</Label>
                  <Select value={seguridad.sesion_timeout} onValueChange={v => setSeguridad(p=>({...p, sesion_timeout: v}))}>
                    <SelectTrigger className="mt-1 rounded-xl max-w-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["30","60","120","240","0"].map(v => <SelectItem key={v} value={v}>{v === "0" ? "Nunca" : `${v} minutos`}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {[
                  { key: "backup_auto", label: "Respaldo automático de datos", desc: "Genera backups automáticos diariamente" },
                  { key: "requiere_firma", label: "Requerir firma en consentimientos", desc: "Los consentimientos deben ser firmados digitalmente" },
                ].map(item => (
                  <div key={item.key} className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                    <div>
                      <p className="font-medium text-slate-700 text-sm">{item.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only" checked={seguridad[item.key]} onChange={e => setSeguridad(p=>({...p, [item.key]: e.target.checked}))} />
                      <div className={`w-10 h-6 rounded-full transition-colors ${seguridad[item.key] ? "bg-teal-500" : "bg-slate-200"}`}>
                        <div className={`w-4 h-4 bg-white rounded-full shadow mt-1 transition-transform ${seguridad[item.key] ? "translate-x-5" : "translate-x-1"}`} />
                      </div>
                    </label>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="pt-4 border-t border-slate-100">
            <Button onClick={handleSave} disabled={saving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />} Guardar Cambios
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}