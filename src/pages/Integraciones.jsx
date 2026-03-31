import { useState } from "react";
import { Plug, CheckCircle, Clock, ExternalLink, MessageCircle, Mail, Calendar, CreditCard, BarChart2, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const INTEGRACIONES = [
  { id: "whatsapp", nombre: "WhatsApp Business", desc: "Envío de recordatorios y mensajes automáticos a pacientes", icon: MessageCircle, color: "bg-green-50 text-green-600", categoria: "Comunicación", disponible: true },
  { id: "email", nombre: "Email / SMTP", desc: "Envío de correos transaccionales, confirmaciones y resultados", icon: Mail, color: "bg-blue-50 text-blue-600", categoria: "Comunicación", disponible: true },
  { id: "gcalendar", nombre: "Google Calendar", desc: "Sincronización de citas con Google Calendar", icon: Calendar, color: "bg-red-50 text-red-600", categoria: "Agenda", disponible: true },
  { id: "payments", nombre: "Pagos en línea", desc: "Pasarela de pagos para cobros y facturación electrónica", icon: CreditCard, color: "bg-purple-50 text-purple-600", categoria: "Finanzas", disponible: false },
  { id: "analytics", nombre: "Google Analytics", desc: "Seguimiento de métricas y comportamiento de usuarios", icon: BarChart2, color: "bg-yellow-50 text-yellow-600", categoria: "Analítica", disponible: false },
  { id: "social", nombre: "Redes Sociales", desc: "Publicación automática de resultados (con consentimiento)", icon: Share2, color: "bg-pink-50 text-pink-600", categoria: "Marketing", disponible: false },
];

export default function Integraciones() {
  const [connected, setConnected] = useState({});
  const [configuring, setConfiguring] = useState(null);
  const [apiKey, setApiKey] = useState("");

  const handleConnect = (integ) => {
    if (!integ.disponible) { toast.info("Próximamente disponible"); return; }
    setConfiguring(integ);
    setApiKey("");
  };

  const handleSave = () => {
    if (!apiKey.trim()) { toast.error("Ingresa la clave de configuración"); return; }
    setConnected(prev => ({ ...prev, [configuring.id]: true }));
    setConfiguring(null);
    toast.success(`${configuring.nombre} conectado correctamente`);
  };

  const handleDisconnect = (id) => {
    setConnected(prev => { const n = {...prev}; delete n[id]; return n; });
    toast.success("Integración desconectada");
  };

  const categorias = [...new Set(INTEGRACIONES.map(i => i.categoria))];

  return (
    <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Integraciones</h1>
        <p className="text-slate-500 text-sm mt-1">Conecta con herramientas y servicios externos</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Disponibles", value: INTEGRACIONES.filter(i=>i.disponible).length },
          { label: "Conectadas", value: Object.keys(connected).length },
          { label: "Próximamente", value: INTEGRACIONES.filter(i=>!i.disponible).length },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm text-center">
            <p className="text-2xl font-bold text-slate-800">{s.value}</p>
            <p className="text-sm text-slate-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {categorias.map(cat => (
        <div key={cat}>
          <h3 className="text-sm font-semibold text-slate-500 uppercase mb-3">{cat}</h3>
          <div className="grid md:grid-cols-2 gap-4">
            {INTEGRACIONES.filter(i => i.categoria === cat).map(integ => {
              const isConnected = connected[integ.id];
              return (
                <div key={integ.id} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl ${integ.color} flex items-center justify-center`}><integ.icon className="w-5 h-5" /></div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-800">{integ.nombre}</p>
                          {isConnected && <CheckCircle className="w-4 h-4 text-green-500" />}
                        </div>
                        <Badge className={`text-xs mt-0.5 ${integ.disponible ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-600"}`}>
                          {integ.disponible ? integ.categoria : "Próximamente"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-slate-500 mt-3">{integ.desc}</p>
                  <div className="mt-4 flex gap-2">
                    {isConnected ? (
                      <Button size="sm" variant="outline" onClick={() => handleDisconnect(integ.id)} className="rounded-xl text-red-500 border-red-200 hover:bg-red-50">Desconectar</Button>
                    ) : (
                      <Button size="sm" onClick={() => handleConnect(integ)} disabled={!integ.disponible} className={`rounded-xl ${integ.disponible ? "bg-teal-500 hover:bg-teal-600 text-white" : "opacity-50 cursor-not-allowed"}`}>
                        {integ.disponible ? "Conectar" : <><Clock className="w-3.5 h-3.5 mr-1" /> Próximamente</>}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <Dialog open={!!configuring} onOpenChange={o => !o && setConfiguring(null)}>
        <DialogContent><DialogHeader><DialogTitle>Conectar {configuring?.nombre}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <p className="text-sm text-slate-500">{configuring?.desc}</p>
            <div><Label>API Key / Token de acceso</Label><Input value={apiKey} onChange={e => setApiKey(e.target.value)} className="mt-1 rounded-xl" placeholder="Ingresa tu clave de acceso..." type="password" /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfiguring(null)} className="rounded-xl">Cancelar</Button>
              <Button onClick={handleSave} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">Conectar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}