import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock, Building2, CreditCard, UserPlus } from "lucide-react";

function getTimeline(dateStr) {
  if (!dateStr) return "Sin fecha";
  const diff = new Date() - new Date(dateStr);
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Hace ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `Hace ${h}h`;
  return `Hace ${Math.floor(h / 24)}d`;
}

export default function RecentActivity({ tenants, suscripciones, usuarios }) {
  const events = [];
  tenants.slice(0, 5).forEach(t => {
    events.push({ type: "clinica", icon: Building2, color: "text-blue-500", bg: "bg-blue-50", title: t.nombre_clinica, detail: "Nueva clinica registrada", time: getTimeline(t.created_date) });
  });
  suscripciones.slice(0, 3).forEach(s => {
    events.push({ type: "suscripcion", icon: CreditCard, color: "text-emerald-500", bg: "bg-emerald-50", title: s.plan_nombre || "Plan", detail: `Suscripcion ${s.estado}`, time: getTimeline(s.fecha_inicio || s.created_date) });
  });
  usuarios.slice(0, 3).forEach(u => {
    events.push({ type: "usuario", icon: UserPlus, color: "text-violet-500", bg: "bg-violet-50", title: u.nombre || u.email || "Usuario", detail: `Usuario ${u.rol || "nuevo"}`, time: getTimeline(u.created_date) });
  });
  events.sort((a, b) => b.time.localeCompare(a.time));

  return (
    <Card className="bg-white border-slate-200 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" />
          <CardTitle className="text-sm text-slate-700">Actividad Reciente</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {events.slice(0, 12).map((evt, i) => (
            <div key={i} className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg ${evt.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                <evt.icon className={`w-4 h-4 ${evt.color}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-700 truncate">{evt.title}</p>
                <p className="text-xs text-slate-400">{evt.detail}</p>
              </div>
              <span className="text-xs text-slate-400 shrink-0">{evt.time}</span>
            </div>
          ))}
          {events.length === 0 && <p className="text-sm text-slate-400 text-center py-4">Sin actividad reciente</p>}
        </div>
      </CardContent>
    </Card>
  );
}