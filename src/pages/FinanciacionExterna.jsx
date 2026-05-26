import { useState } from "react";
import { CreditCard, Layers, Package, BarChart2 } from "lucide-react";
import ProveedoresTab from "@/components/financiacion/ProveedoresTab";
import TransaccionesFinanciadasTab from "@/components/financiacion/TransaccionesFinanciadasTab";
import LotesPagoTab from "@/components/financiacion/LotesPagoTab";
import ReportesFinanciacion from "@/components/financiacion/ReportesFinanciacion";

const TABS = [
  { key: "proveedores",    label: "Proveedores",    icon: CreditCard },
  { key: "transacciones",  label: "Transacciones",  icon: Layers },
  { key: "lotes",          label: "Lotes de Pago",  icon: Package },
  { key: "reportes",       label: "Reportes",        icon: BarChart2 },
];

export default function FinanciacionExterna() {
  const [tab, setTab] = useState("proveedores");

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Financiación Externa / Crédito Tercero</h1>
        <p className="text-slate-500 text-sm mt-1">
          Gestión de proveedores fintech (Sistecrédito, Addi, Crediminuto…), lotes de pago y conciliación financiera
        </p>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-100 overflow-x-auto pb-0">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all whitespace-nowrap border-b-2 -mb-px ${
              tab === t.key
                ? "border-teal-500 text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-t-xl"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      <div>
        {tab === "proveedores"   && <ProveedoresTab />}
        {tab === "transacciones" && <TransaccionesFinanciadasTab />}
        {tab === "lotes"         && <LotesPagoTab />}
        {tab === "reportes"      && <ReportesFinanciacion />}
      </div>
    </div>
  );
}