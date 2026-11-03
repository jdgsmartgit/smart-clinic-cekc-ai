import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Home, PackageCheck, ArrowRightLeft, Undo2, Building2, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import OrdenesCompraTab from "@/components/compras/OrdenesCompraTab";
import TransferenciasTab from "@/components/compras/TransferenciasTab";
import DevolucionesTab from "@/components/compras/DevolucionesTab";
import ProveedoresTab from "@/components/gastos/ProveedoresTab";
import { useTenant } from "@/lib/TenantContext";

const TABS = [
  { key: "ordenes", label: "Órdenes de Compra", icon: PackageCheck },
  { key: "transferencias", label: "Transferencias", icon: ArrowRightLeft },
  { key: "devoluciones", label: "Devoluciones", icon: Undo2 },
  { key: "proveedores", label: "Proveedores", icon: Building2 },
];

// Role mapping: admin → admin, user → user, anything else → viewer
function resolveRole(rawRole) {
  if (rawRole === "admin") return "admin";
  if (rawRole === "user") return "user";
  return "viewer";
}

export default function Compras() {
  const [tab, setTab] = useState("ordenes");
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me() });
  const { usuarioTenant, isSuperAdmin } = useTenant();

  // La interfaz toma el nivel administrativo del ámbito validado, no del rol global de Base44.
  const esAdminTenant = isSuperAdmin || ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);
  const userRole = esAdminTenant ? "admin" : resolveRole(user?.role);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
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
        {tab === "ordenes" && <OrdenesCompraTab userRole={userRole} />}
        {tab === "transferencias" && <TransferenciasTab userRole={userRole} />}
        {tab === "devoluciones" && <DevolucionesTab userRole={userRole} />}
        {tab === "proveedores" && <ProveedoresTab />}
      </div>
    </div>
  );
}