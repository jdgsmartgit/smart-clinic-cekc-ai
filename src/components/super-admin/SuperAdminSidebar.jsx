import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  LayoutDashboard, Building2, CreditCard, Layers, Users,
  DollarSign, BarChart3, Activity, Settings, LogOut,
  ChevronRight, Menu, Shield, ArrowLeft, ClipboardCheck
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const menuItems = [
  { path: "/super-admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/super-admin/clinics", label: "Clinicas", icon: Building2 },
  { path: "/super-admin/subscriptions", label: "Suscripciones", icon: CreditCard },
  { path: "/super-admin/plans", label: "Planes", icon: Layers },
  { path: "/super-admin/users", label: "Membresías", icon: Users },
  { path: "/super-admin/revenue", label: "Ingresos", icon: DollarSign },
  { path: "/super-admin/reports", label: "Reportes", icon: BarChart3 },
  { path: "/super-admin/activity", label: "Actividad", icon: Activity },
  { path: "/super-admin/pcc", label: "Project Control", icon: ClipboardCheck },
  { path: "/super-admin/settings", label: "Configuracion", icon: Settings },
];

export default function SuperAdminSidebar() {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const handleLogout = () => base44.auth.logout();
  const isActive = (path) => location.pathname === path;

  return (
    <>
      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-[60] p-2 bg-white border border-slate-200 rounded-xl shadow-lg"
      >
        <Menu className="w-5 h-5 text-slate-700" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar - always visible on desktop, toggle on mobile */}
      <aside className={`
        fixed top-0 left-0 h-full z-50 w-[260px] flex flex-col bg-white border-r border-slate-200
        ${mobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0
      `}>
        {/* Logo area */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-200 shrink-0">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-slate-800 text-sm leading-tight">Super Admin Global</h1>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide">PLATAFORMA SaaS</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1 overflow-y-auto px-3">
          {menuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={`
                flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-200 group
                ${isActive(item.path)
                  ? "bg-indigo-50 text-indigo-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-800 hover:bg-slate-50"
                }
              `}
            >
              <item.icon className={`w-5 h-5 shrink-0 ${isActive(item.path) ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-500"}`} />
              <span className="text-sm font-medium">{item.label}</span>
              {isActive(item.path) && <ChevronRight className="w-4 h-4 ml-auto text-indigo-500" />}
            </Link>
          ))}
        </nav>

        {/* Ir a la App clínica */}
        <div className="px-3 pb-2">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            Ir a la App Clínica
          </Link>
        </div>

        {/* Bottom user section */}
        <div className="border-t border-slate-100 p-4 shrink-0">
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50">
            <Avatar className="h-9 w-9 ring-2 ring-indigo-200 shrink-0">
              <AvatarFallback className="bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600 text-sm font-bold">
                {user?.full_name?.charAt(0) || "S"}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">{user?.full_name || "Super Admin Global"}</p>
              <p className="text-[10px] text-slate-400 truncate">{user?.email}</p>
            </div>
            <button onClick={handleLogout} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors shrink-0">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}