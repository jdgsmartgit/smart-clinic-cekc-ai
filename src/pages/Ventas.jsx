import { useState } from "react";
import { ShoppingCart, FileText, Archive, CreditCard, Lock, Clock, BarChart2 } from "lucide-react";
import VentaPOS from "@/components/ventas/VentaPOS";
import OrdenesVentaTab from "@/components/ventas/OrdenesVentaTab";
import FacturasTab from "@/components/ventas/FacturasTab";
import TransaccionesTab from "@/components/ventas/TransaccionesTab";
import CierreCajaTab from "@/components/ventas/CierreCajaTab";
import HistoricoCajaTab from "@/components/ventas/HistoricoCajaTab";
import DashboardVentas from "@/components/ventas/DashboardVentas";

const TABS = [
  { key: "venta", label: "Venta", icon: ShoppingCart },
  { key: "ordenes", label: "Órdenes de Venta", icon: FileText },
  { key: "facturas", label: "Facturas", icon: FileText },
  { key: "archivadas", label: "Archivadas", icon: Archive },
  { key: "transacciones", label: "Transacciones", icon: CreditCard },
  { key: "cierre", label: "Cierre", icon: Lock },
  { key: "historico", label: "Histórico Caja", icon: Clock },
  { key: "dashboard", label: "Dashboard", icon: BarChart2 },
];

export default function Ventas() {
  const [tab, setTab] = useState("venta");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation */}
      <div className="bg-white border-b border-slate-100 shadow-sm sticky top-0 z-20">
        <div className="flex items-center overflow-x-auto gap-0.5 px-2 py-1">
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

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {tab === "venta" && <VentaPOS />}
        {tab === "ordenes" && <OrdenesVentaTab />}
        {tab === "facturas" && <FacturasTab archivadas={false} />}
        {tab === "archivadas" && <FacturasTab archivadas={true} />}
        {tab === "transacciones" && <TransaccionesTab />}
        {tab === "cierre" && <CierreCajaTab />}
        {tab === "historico" && <HistoricoCajaTab />}
        {tab === "dashboard" && <DashboardVentas />}
      </div>
    </div>
  );
}