import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Building2, CreditCard, DollarSign, Users, TrendingUp, Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import RevenueChart from "@/components/super-admin/RevenueChart";
import SubscriptionChart from "@/components/super-admin/SubscriptionChart";
import PlanDistributionChart from "@/components/super-admin/PlanDistributionChart";
import ClinicGrowthChart from "@/components/super-admin/ClinicGrowthChart";
import RecentActivity from "@/components/super-admin/RecentActivity";

function StatsCard({ label, value, sub, icon: IconComp, color, bgColor }) {
  return (
    <Card className="bg-white border-slate-200 hover:border-slate-300 transition-colors shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{label}</p>
            <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
            {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
          </div>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${bgColor}`}>
            <IconComp className={`w-5 h-5 ${color}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SuperAdminDashboard() {
  const { data: tenants = [], isLoading: tLoading } = useQuery({
    queryKey: ["sa_tenants"], queryFn: () => base44.entities.Tenant.list("-created_date", 200)
  });
  const { data: suscripciones = [], isLoading: sLoading } = useQuery({
    queryKey: ["sa_suscripciones"], queryFn: () => base44.entities.Suscripcion.list("-created_date", 200)
  });
  const { data: planes = [] } = useQuery({
    queryKey: ["sa_planes"], queryFn: () => base44.entities.Plan.list("-created_date", 50)
  });
  const { data: usuarios = [] } = useQuery({
    queryKey: ["sa_all_usuarios"], queryFn: () => base44.entities.UsuarioTenant.list("-created_date", 500)
  });

  const activas = tenants.filter(t => t.estado === "Activo").length;
  const suspendidas = tenants.filter(t => t.estado === "Suspendido").length;
  const subsActivas = suscripciones.filter(s => s.estado === "Activa").length;
  const subsExpiradas = suscripciones.filter(s => s.estado === "Expirada" || s.estado === "Suspendida").length;
  
  const ingresoEstimado = suscripciones
    .filter(s => s.estado === "Activa")
    .reduce((sum, s) => {
      const plan = planes.find(p => p.id === s.plan_id);
      return sum + (plan?.precio_mensual || 0);
    }, 0);

  const isLoading = tLoading || sLoading;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Dashboard Global</h1>
          <p className="text-slate-500 text-sm mt-1">Metricas y rendimiento de la plataforma SaaS</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-400">Actualizado</p>
          <p className="text-sm text-slate-600">{new Date().toLocaleDateString("es-CO")}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl bg-slate-100" />)
        ) : (
          <>
            <StatsCard label="Total Clinicas" value={tenants.length} sub={`${activas} activas`} icon={Building2} color="text-blue-600" bgColor="bg-blue-50" />
            <StatsCard label="Suscripciones" value={subsActivas} sub={`${subsExpiradas} vencidas`} icon={CreditCard} color="text-emerald-600" bgColor="bg-emerald-50" />
            <StatsCard label="Ingreso Est." value={`$${ingresoEstimado.toLocaleString()}`} sub="mensual estimado" icon={DollarSign} color="text-amber-600" bgColor="bg-amber-50" />
            <StatsCard label="Usuarios" value={usuarios.length} sub="en plataforma" icon={Users} color="text-violet-600" bgColor="bg-violet-50" />
            <StatsCard label="Planes" value={planes.length} sub={`${planes.filter(p => p.estado === "Activo").length} activos`} icon={TrendingUp} color="text-rose-600" bgColor="bg-rose-50" />
            <StatsCard label="Suspendidas" value={suspendidas} sub="clinicas" icon={Activity} color="text-orange-600" bgColor="bg-orange-50" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RevenueChart suscripciones={suscripciones} planes={planes} />
        <SubscriptionChart suscripciones={suscripciones} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PlanDistributionChart suscripciones={suscripciones} planes={planes} />
        <ClinicGrowthChart tenants={tenants} />
      </div>

      <RecentActivity tenants={tenants} suscripciones={suscripciones} usuarios={usuarios} />
    </div>
  );
}