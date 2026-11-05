import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, Clock } from "lucide-react";

function getTimeline(dateStr) {
  if (!dateStr) return "Sin fecha";
  const diff = new Date() - new Date(dateStr);
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Hace ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `Hace ${h}h`;
  return `Hace ${Math.floor(h / 24)}d`;
}

export default function SuperAdminActivity() {
  const { data: tenants = [] } = useQuery({ queryKey: ["sa_tenants"], queryFn: () => base44.entities.Tenant.list("-created_date", 200) });
  const { data: suscripciones = [] } = useQuery({ queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 200) });
  const { data: usuarios = [] } = useQuery({ queryKey: ["sa_all_usuarios"], queryFn: () => base44.entities.UsuarioTenant.list("-created_date", 500) });

  const events = [];
  tenants.slice(0, 10).forEach(t => events.push({ tipo: "Clinica creada", detalle: t.nombre_clinica, fecha: t.created_date, color: "text-blue-500", bg: "bg-blue-50" }));
  suscripciones.slice(0, 5).forEach(s => events.push({ tipo: "Suscripcion", detalle: `${s.plan_nombre || "Plan"} - ${s.estado}`, fecha: s.fecha_inicio || s.created_date, color: "text-emerald-500", bg: "bg-emerald-50" }));
  usuarios.slice(0, 5).forEach(u => events.push({ tipo: "Usuario creado", detalle: u.nombre || u.email, fecha: u.created_date, color: "text-violet-500", bg: "bg-violet-50" }));
  events.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Actividad</h1>
        <p className="text-slate-500 text-sm mt-1">Registro de eventos en la plataforma</p>
      </div>
      <Card className="bg-white border-slate-200 shadow-sm">
        <CardContent className="p-0">
          <div className="divide-y divide-slate-50">
            {events.slice(0, 30).map((evt, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 transition-colors">
                <div className={`w-9 h-9 rounded-lg ${evt.bg} flex items-center justify-center shrink-0`}><Activity className={`w-4 h-4 ${evt.color}`} /></div>
                <div className="flex-1 min-w-0"><p className="text-sm text-slate-700 truncate">{evt.detalle}</p><p className="text-xs text-slate-400">{evt.tipo}</p></div>
                <div className="flex items-center gap-1 text-xs text-slate-400 shrink-0"><Clock className="w-3 h-3" /><span>{getTimeline(evt.fecha)}</span></div>
              </div>
            ))}
            {events.length === 0 && <div className="text-center py-12 text-slate-400">Sin actividad registrada</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}