import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Receipt, Building2, Tag, RefreshCw, BarChart2, List, Home } from "lucide-react";
import { Link } from "react-router-dom";
import ListaGastosTab from "@/components/gastos/ListaGastosTab";
import ProveedoresTab from "@/components/gastos/ProveedoresTab";
import CategoriasGastoTab from "@/components/gastos/CategoriasGastoTab";
import GastosRecurrentesTab from "@/components/gastos/GastosRecurrentesTab";
import ReporteGastos from "@/components/gastos/ReporteGastos";

const TABS = [
  { key: "lista", label: "Gastos", icon: List },
  { key: "recurrentes", label: "Recurrentes", icon: RefreshCw },
  { key: "proveedores", label: "Proveedores", icon: Building2 },
  { key: "categorias", label: "Categorías", icon: Tag },
  { key: "reportes", label: "Reportes", icon: BarChart2 },
];

export default function Gastos() {
  const [tab, setTab] = useState("lista");
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });

  // Profesionales no pueden ver gastos
  if (user?.role === "profesional") {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500">No tienes acceso al módulo de gastos.</p>
        </div>
      </div>
    );
  }

  const userRole = user?.role || "user";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navigation */}
      <div className="bg-white border-b border-slate-100 shadow-sm sticky top-0 z-20">
        <div className="flex items-center overflow-x-auto gap-0.5 px-2 py-1">
          <Link to="/" className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-xl whitespace-nowrap transition-all text-slate-500 hover:bg-slate-50 shrink-0">
            <Home className="w-4 h-4" /> Inicio
          </Link>
          <div className="w-px h-6 bg-slate-200 mx-1 shrink-0" />
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl whitespace-nowrap transition-all ${tab === t.key ? "bg-teal-50 text-teal-700 border border-teal-100" : "text-slate-600 hover:bg-slate-50"}`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {tab === "lista" && <ListaGastosTab userRole={userRole} />}
        {tab === "recurrentes" && <GastosRecurrentesTab />}
        {tab === "proveedores" && <ProveedoresTab />}
        {tab === "categorias" && <CategoriasGastoTab />}
        {tab === "reportes" && <ReporteGastos />}
      </div>
    </div>
  );
}