import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "./utils";
import { base44 } from "@/api/base44Client";
import {
  LayoutDashboard,
  Users,
  Layers,
  Menu,
  ShoppingCart,
  X,
  LogOut,
  ChevronRight,
  Heart,
  Calendar,
  Package,
  BarChart2,
  Settings,
  Receipt,
  ShoppingBag,
  MessageCircle,
  Bell,
  ShieldCheck,
  Landmark
} from "lucide-react";
import SedeSelector from "@/components/layout/SedeSelector";
import ContextoClinica from "@/components/layout/ContextoClinica";
import { usePermisos } from "@/lib/PermisosContext";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// permisoRequerido: si es null/undefined, el item es visible para todos los usuarios autenticados.
// Los admins nativos de Base44 ven siempre todos los items.
const navItems = [
  { name: "Dashboard", icon: LayoutDashboard, page: "Dashboard", permisoRequerido: "dashboard:ver" },
  { name: "Ventas", icon: ShoppingCart, page: "Ventas", permisoRequerido: "ventas:ver" },
  { name: "Agenda", icon: Calendar, page: "Agenda", permisoRequerido: "agenda:ver" },
  { name: "CRM", icon: MessageCircle, page: "CRM", permisoRequerido: "marketing:mensajeria" },
  { name: "Notificaciones", icon: Bell, page: "Notificaciones", permisoRequerido: "marketing:mensajeria" },
  { name: "Pacientes", icon: Users, page: "Patients", permisoRequerido: "paciente:ver" },
  { name: "Servicios", icon: Layers, page: "Services", permisoRequerido: "servicios:ver" },
  { name: "Inventarios", icon: Package, page: "Inventarios", permisoRequerido: "inventarios:ver" },
  { name: "Compras", icon: ShoppingBag, page: "Compras", permisoRequerido: "compras:ver" },
  { name: "Gastos", icon: Receipt, page: "Gastos", permisoRequerido: "gastos:ver" },
  { name: "Tesorería", icon: Landmark, page: "Tesoreria", permisoRequerido: "tesoreria:ver" },
  { name: "Reportes", icon: BarChart2, page: "Reportes", permisoRequerido: "reportes:ver" },
  { name: "Configuración", icon: Settings, page: "Configuracion", permisoRequerido: "configuracion:ver" },
];

export default function Layout({ children, currentPageName }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [user, setUser] = useState(null);
  const [notificacionesPendientes, setNotificacionesPendientes] = useState(0);
  const { hasPermiso, isAdmin } = usePermisos();
  const { usuarioTenant, isSuperAdmin } = useTenant();
  const puedeAdministrarTenant = ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);
  const puedeMensajeria = hasPermiso("marketing:mensajeria");

  useEffect(() => {
    const loadUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (error) {
        console.error("Error loading user:", error);
      }
    };
    loadUser();
  }, []);

  useEffect(() => {
    if (!puedeMensajeria) return undefined;
    let activo = true;
    const cargarNotificaciones = async () => {
      try {
        const response = await base44.functions.invoke("gestionarSeguimientosComerciales", { action: "notificaciones" });
        const data = response?.data ?? response;
        if (activo) setNotificacionesPendientes(Number(data?.pendientes || 0));
      } catch (error) {
        console.warn("No se pudieron cargar las notificaciones internas:", error?.message || error);
      }
    };
    cargarNotificaciones();
    const intervalId = window.setInterval(cargarNotificaciones, 60000);
    window.addEventListener("focus", cargarNotificaciones);
    return () => { activo = false; window.clearInterval(intervalId); window.removeEventListener("focus", cargarNotificaciones); };
  }, [puedeMensajeria]);

  const handleLogout = () => {
    base44.auth.logout();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-rose-50/30">
      <style>{`
        :root {
          --primary-rose: #F8E8EE;
          --primary-teal: #7EB8B6;
          --primary-dark: #2D3748;
        }
      `}</style>

      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white/80 backdrop-blur-xl border-b border-slate-100 z-50 px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-200 to-teal-200 flex items-center justify-center">
              <Heart className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-slate-800 text-sm hidden sm:block">Smart Clinik</span>
          </div>
          <SedeSelector />
        </div>
        
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 w-9 rounded-full p-0">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 text-sm font-medium">
                    {user.full_name?.charAt(0) || user.email?.charAt(0)}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={handleLogout} className="text-red-600">
                <LogOut className="w-4 h-4 mr-2" />
                Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full bg-white/90 backdrop-blur-xl border-r border-slate-100 z-50 transform transition-all duration-300 ease-out lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-20" : "w-72"}`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className={`h-20 flex items-center border-b border-slate-100 ${collapsed ? "px-0 justify-center" : "px-6 justify-between"}`}>
            <div className={`flex items-center gap-3 ${collapsed ? "justify-center" : ""}`}>
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-200 to-teal-200 flex items-center justify-center shadow-lg shadow-rose-100 shrink-0">
                <Heart className="w-5 h-5 text-white" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <h1 className="font-bold text-slate-800 leading-tight">Smart Clinik</h1>
                  <ContextoClinica />
                </div>
              )}
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <X className="w-5 h-5 text-slate-500" />
            </button>
          </div>

          {/* Collapse toggle — desktop only */}
          <div className="hidden lg:flex justify-end px-3 pt-3">
            <button
              onClick={() => setCollapsed(c => !c)}
              className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400 hover:text-slate-700"
              title={collapsed ? "Expandir menú" : "Colapsar menú"}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronRight className="w-4 h-4 rotate-180" />}
            </button>
          </div>

          {/* Navigation */}
          <nav className={`flex-1 py-4 space-y-1 overflow-y-auto ${collapsed ? "px-2" : "px-4"}`}>
            {navItems.map((item) => {
              // SuperAdmin de plataforma y administradores del tenant pueden abrir el módulo.
              if (item.soloAdmin && !isAdmin && !puedeAdministrarTenant) return null;
              if (item.soloGestionPromociones && !isAdmin && !["superadmin", "admin_tenant", "admin_empresa", "admin_sede"].includes(usuarioTenant?.rol)) return null;
              // Ocultar items sin permiso (excepto admins que ven todo)
              if (item.permisoRequerido && !hasPermiso(item.permisoRequerido)) return null;
              const isActive = currentPageName === item.page;
              return (
                <Link
                  key={item.page}
                  to={item.externalPath || createPageUrl(item.page)}
                  onClick={() => {
                    setSidebarOpen(false);
                    if (item.page === "CRM" && window.innerWidth >= 1024) setCollapsed(true);
                  }}
                  title={collapsed ? item.name : undefined}
                  className={`flex items-center gap-3 rounded-xl transition-all duration-200 group ${
                    collapsed ? "justify-center px-2 py-3" : "px-4 py-3"
                  } ${
                    isActive
                      ? "bg-gradient-to-r from-rose-50 to-teal-50 text-slate-800 shadow-sm"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <item.icon
                    className={`w-5 h-5 shrink-0 transition-colors ${
                      isActive ? "text-teal-600" : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  {!collapsed && (
                    <>
                      <span className={`font-medium text-sm ${isActive ? "text-slate-800" : ""}`}>
                        {item.name}
                      </span>
                      {item.page === "Notificaciones" && notificacionesPendientes > 0 && (
                        <span className="ml-auto min-w-5 rounded-full bg-rose-100 px-1.5 py-0.5 text-center text-[10px] font-semibold text-rose-700">{notificacionesPendientes > 99 ? "99+" : notificacionesPendientes}</span>
                      )}
                      {isActive && (
                        <ChevronRight className="w-4 h-4 ml-auto text-teal-500" />
                      )}
                    </>
                  )}
                </Link>
              );
            })}
            {isSuperAdmin && (
              <Link
                to="/super-admin/dashboard"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl transition-all duration-200 group ${collapsed ? "justify-center px-2 py-3" : "px-4 py-3"} text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 mt-3`}
                title={collapsed ? "Super Admin Global" : undefined}
              >
                <ShieldCheck className="w-5 h-5 shrink-0 text-indigo-600" />
                {!collapsed && <span className="font-semibold text-sm">Super Admin Global</span>}
              </Link>
            )}
          </nav>

          {/* User Section */}
          {user && (
            <div className={`border-t border-slate-100 ${collapsed ? "p-2" : "p-4"}`}>
              {collapsed ? (
                <div className="flex flex-col items-center gap-2">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-medium text-sm">
                      {user.full_name?.charAt(0) || user.email?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <Button variant="ghost" size="icon" onClick={handleLogout} className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50">
                    <LogOut className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-medium">
                      {user.full_name?.charAt(0) || user.email?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{user.full_name || "Usuario"}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={handleLogout} className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50">
                    <LogOut className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className={`${currentPageName === "CRM" ? "h-screen overflow-hidden" : currentPageName === "Patients" ? "h-[calc(100dvh-4rem)] lg:h-dvh overflow-hidden" : "min-h-screen"} pt-16 lg:pt-0 transition-all duration-300 ${collapsed ? "lg:ml-20" : "lg:ml-72"}`}>
        <div
          className={
            (currentPageName === "PatientProfile" || currentPageName === "Inventarios" || currentPageName === "Agenda")
              ? ""
              : currentPageName === "CRM"
                ? "h-full min-h-0 overflow-hidden px-2 py-2"
                : currentPageName === "Patients"
                  ? "h-full min-h-0 overflow-hidden p-3 md:p-6 lg:p-8"
                  : "p-4 md:p-6 lg:p-8"
          }
        >
          {children}
        </div>
      </main>
    </div>
  );
}