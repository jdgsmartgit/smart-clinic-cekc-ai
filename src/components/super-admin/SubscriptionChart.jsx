import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { CreditCard } from "lucide-react";

const STATUS_COLORS = { Activa: "#10b981", Pendiente: "#3b82f6", Suspendida: "#f59e0b", Expirada: "#ef4444", Cancelada: "#94a3b8" };
const STATUS_LABELS = { Activa: "Activa", Pendiente: "Pendiente", Suspendida: "Suspendida", Expirada: "Expirada", Cancelada: "Cancelada" };

export default function SubscriptionChart({ suscripciones }) {
  const counts = {};
  suscripciones.forEach(s => { counts[s.estado] = (counts[s.estado] || 0) + 1; });
  const data = Object.entries(counts).map(([name, value]) => ({
    name: STATUS_LABELS[name] || name, value, color: STATUS_COLORS[name] || "#94a3b8",
  }));
  const total = suscripciones.length;

  return (
    <Card className="bg-white border-slate-200 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-violet-600" />
          <CardTitle className="text-sm text-slate-700">Estado de Suscripciones</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[250px]">
          {total === 0 ? (
            <div className="flex items-center justify-center h-full text-slate-400 text-sm">Sin suscripciones</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={3} dataKey="value">
                  {data.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px", color: "#334155" }}
                  formatter={(value) => [`${value} (${((value / total) * 100).toFixed(1)}%)`, ""]} />
                <Legend formatter={(value) => <span className="text-slate-500 text-xs">{value}</span>} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}