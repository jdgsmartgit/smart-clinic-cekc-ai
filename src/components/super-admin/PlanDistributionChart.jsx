import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Layers } from "lucide-react";

const PLAN_COLORS = ["#6366f1", "#8b5cf6", "#a855f7", "#d946ef"];

export default function PlanDistributionChart({ suscripciones, planes }) {
  const planCounts = {};
  suscripciones.forEach(s => {
    const plan = planes.find(p => p.id === s.plan_id);
    const name = plan?.nombre || "Sin plan";
    planCounts[name] = (planCounts[name] || 0) + 1;
  });
  const data = Object.entries(planCounts).map(([name, value], i) => ({
    name, Clinicas: value, fill: PLAN_COLORS[i % PLAN_COLORS.length],
  }));

  return (
    <Card className="bg-white border-slate-200 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-600" />
          <CardTitle className="text-sm text-slate-700">Clinicas por Plan</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[250px]">
          {data.length === 0 ? (
            <div className="flex items-center justify-center h-full text-slate-400 text-sm">Sin datos</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} width={80} />
                <Tooltip contentStyle={{ backgroundColor: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px", color: "#334155" }} />
                <Bar dataKey="Clinicas" radius={[0, 6, 6, 0]}>
                  {data.map((entry, i) => (<Cell key={i} fill={entry.fill} />))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}