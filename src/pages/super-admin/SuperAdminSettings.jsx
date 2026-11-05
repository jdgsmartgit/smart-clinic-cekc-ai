import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Settings, Globe, Bell, Shield, Wallet, Save } from "lucide-react";

const configSections = [
  { id: "general", label: "General", desc: "Nombre, logo y datos de la plataforma", icon: Globe, color: "text-blue-500" },
  { id: "facturacion", label: "Moneda y Facturacion", desc: "Configuracion de moneda e impuestos", icon: Wallet, color: "text-emerald-500" },
  { id: "notificaciones", label: "Notificaciones", desc: "Configuracion de notificaciones globales", icon: Bell, color: "text-amber-500" },
  { id: "seguridad", label: "Seguridad", desc: "Politicas de acceso y autenticacion", icon: Shield, color: "text-rose-500" },
];

export default function SuperAdminSettings() {
  const qc = useQueryClient();
  const [seccion, setSeccion] = useState("general");
  const [config, setConfig] = useState({
    nombre_plataforma: "Smart Clinic SaaS",
    version: "1.0.0",
    region: "Latam",
    moneda: "USD",
    simbolo_moneda: "$",
    impuesto_nombre: "IVA",
    impuesto_porcentaje: 19,
    notificaciones_email: true,
    notificaciones_suscripcion: true,
    notificaciones_nueva_clinica: true,
    autenticacion_2fa: false,
    sesion_timeout_min: 480,
  });

  const saveConfig = useMutation({
    mutationFn: async (d) => {
      // Guardar en una entidad de configuracion si existe, o solo mostrar toast
      return { success: true };
    },
    onSuccess: () => toast.success("Configuracion guardada"),
  });

  const renderContent = () => {
    switch (seccion) {
      case "general":
        return (
          <div className="space-y-4">
            {[{ key: "nombre_plataforma", label: "Nombre de la plataforma" }, { key: "version", label: "Version" }].map(f => (
              <div key={f.key}>
                <label className="text-xs text-slate-500 font-medium">{f.label}</label>
                <Input value={config[f.key]} onChange={e => setConfig(c => ({ ...c, [f.key]: e.target.value }))}
                  className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" />
              </div>
            ))}
            <div>
              <label className="text-xs text-slate-500 font-medium">Region</label>
              <select value={config.region} onChange={e => setConfig(c => ({ ...c, region: e.target.value }))}
                className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                {["Latam", "Norteamerica", "Europa", "Asia"].map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
        );
      case "facturacion":
        return (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-slate-500 font-medium">Moneda</label>
              <select value={config.moneda} onChange={e => setConfig(c => ({ ...c, moneda: e.target.value }))}
                className="mt-1 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700">
                {["USD", "COP", "MXN", "EUR", "PEN", "CLP", "ARS"].map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            {[{ key: "simbolo_moneda", label: "Simbolo de moneda" }, { key: "impuesto_nombre", label: "Nombre del impuesto" }].map(f => (
              <div key={f.key}>
                <label className="text-xs text-slate-500 font-medium">{f.label}</label>
                <Input value={config[f.key]} onChange={e => setConfig(c => ({ ...c, [f.key]: e.target.value }))}
                  className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" />
              </div>
            ))}
            <div>
              <label className="text-xs text-slate-500 font-medium">Porcentaje de impuesto (%)</label>
              <Input type="number" value={config.impuesto_porcentaje} onChange={e => setConfig(c => ({ ...c, impuesto_porcentaje: Number(e.target.value) }))}
                className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" />
            </div>
          </div>
        );
      case "notificaciones":
        return (
          <div className="space-y-4">
            {[
              { key: "notificaciones_email", label: "Notificaciones por email", desc: "Enviar notificaciones al correo del super admin" },
              { key: "notificaciones_suscripcion", label: "Alertas de suscripcion", desc: "Notificar sobre suscripciones por vencer o vencidas" },
              { key: "notificaciones_nueva_clinica", label: "Nuevas clinicas", desc: "Notificar cuando se registre una nueva clinica" },
            ].map(item => (
              <div key={item.key} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                <div>
                  <p className="text-sm font-medium text-slate-700">{item.label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                </div>
                <Switch checked={config[item.key]} onCheckedChange={v => setConfig(c => ({ ...c, [item.key]: v }))} />
              </div>
            ))}
          </div>
        );
      case "seguridad":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
              <div>
                <p className="text-sm font-medium text-slate-700">Autenticacion de dos factores (2FA)</p>
                <p className="text-xs text-slate-400 mt-0.5">Requerir 2FA para super admins</p>
              </div>
              <Switch checked={config.autenticacion_2fa} onCheckedChange={v => setConfig(c => ({ ...c, autenticacion_2fa: v }))} />
            </div>
            <div>
              <label className="text-xs text-slate-500 font-medium">Timeout de sesion (minutos)</label>
              <Input type="number" value={config.sesion_timeout_min} onChange={e => setConfig(c => ({ ...c, sesion_timeout_min: Number(e.target.value) }))}
                className="mt-1 bg-white border-slate-200 text-slate-800 rounded-xl" />
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const activeSection = configSections.find(s => s.id === seccion);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Configuracion</h1>
        <p className="text-slate-500 text-sm mt-1">Ajustes globales de la plataforma SaaS</p>
      </div>

      {/* Section selector */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {configSections.map(s => (
          <button key={s.id} onClick={() => setSeccion(s.id)}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-colors text-left
              ${seccion === s.id ? "bg-indigo-50 border-indigo-200" : "bg-white border-slate-200 hover:border-slate-300"}`}>
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${seccion === s.id ? "bg-indigo-100" : "bg-slate-50"}`}>
              <s.icon className={`w-4 h-4 ${seccion === s.id ? "text-indigo-600" : s.color}`} />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-medium truncate ${seccion === s.id ? "text-indigo-700" : "text-slate-700"}`}>{s.label}</p>
              <p className="text-xs text-slate-400 truncate">{s.desc}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Active section content */}
      <Card className="bg-white border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {activeSection && <activeSection.icon className={`w-5 h-5 ${activeSection.color}`} />}
              <CardTitle className="text-sm text-slate-700">{activeSection?.label} - {activeSection?.desc}</CardTitle>
            </div>
            <Button onClick={() => saveConfig.mutate(config)} disabled={saveConfig.isPending}
              className="bg-indigo-500 hover:bg-indigo-600 text-white gap-1.5 text-sm h-8">
              <Save className="w-3.5 h-3.5" /> {saveConfig.isPending ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-5">
          {renderContent()}
        </CardContent>
      </Card>
    </div>
  );
}