import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingCart, FileText, Receipt, Archive, CreditCard,
  Calculator, BarChart2, Plus
} from "lucide-react";
import { Button } from "@/components/ui/button";
import GenerarVenta from "../components/ventas/GenerarVenta";
import OrdenesVenta from "../components/ventas/OrdenesVenta";
import FacturasVenta from "../components/ventas/FacturasVenta";
import FacturasArchivadas from "../components/ventas/FacturasArchivadas";
import Transacciones from "../components/ventas/Transacciones";
import CierreCajaComp from "../components/ventas/CierreCajaComp";
import DashboardVentas from "../components/ventas/DashboardVentas";

const TABS = [
  { id: "generar", label: "Generar Venta", icon: ShoppingCart },
  { id: "ordenes", label: "Órdenes de Venta", icon: FileText },
  { id: "facturas", label: "Facturas", icon: Receipt },
  { id: "archivadas", label: "Facturas Archivadas", icon: Archive },
  { id: "transacciones", label: "Transacciones", icon: CreditCard },
  { id: "cierre", label: "Cierre de Caja", icon: Calculator },
  { id: "dashboard", label: "Dashboard", icon: BarChart2 },
];

export default function Ventas() {
  const urlParams = new URLSearchParams(window.location.search);
  const tabParam = urlParams.get("tab") || "dashboard";
  const ordenParam = urlParams.get("orden");

  const [activeTab, setActiveTab] = useState(tabParam);
  const [resumeOrdenId, setResumeOrdenId] = useState(ordenParam || null);

  const handleResumeOrden = (ordenId) => {
    setResumeOrdenId(ordenId);
    setActiveTab("generar");
  };

  const handleNuevaVenta = () => {
    setResumeOrdenId(null);
    setActiveTab("generar");
  };

  const ActiveComp = () => {
    switch (activeTab) {
      case "generar":
        return <GenerarVenta key={resumeOrdenId || "new"} ordenId={resumeOrdenId} onClose={() => setActiveTab("ordenes")} />;
      case "ordenes":
        return <OrdenesVenta onResumeOrden={handleResumeOrden} onNuevaVenta={handleNuevaVenta} />;
      case "facturas":
        return <FacturasVenta />;
      case "archivadas":
        return <FacturasArchivadas />;
      case "transacciones":
        return <Transacciones />;
      case "cierre":
        return <CierreCajaComp />;
      case "dashboard":
        return <DashboardVentas onNuevaVenta={handleNuevaVenta} />;
      default:
        return <DashboardVentas onNuevaVenta={handleNuevaVenta} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/20">
      {/* Top Menu */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-slate-100 shadow-sm">
        <div className="px-4 md:px-6">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-3">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl whitespace-nowrap text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-200"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
            <div className="ml-auto pl-2 flex-shrink-0">
              <Button
                onClick={handleNuevaVenta}
                className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl shadow-md shadow-emerald-200 hover:shadow-lg transition-all"
                size="sm"
              >
                <Plus className="w-4 h-4 mr-1" />
                Nueva Venta
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 md:p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <ActiveComp />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}