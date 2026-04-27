import { Outlet, useLocation, Link, useNavigate } from "react-router-dom";
import { LayoutDashboard, User, CalendarDays, Bell, MessageCircle, FileText, TrendingUp, CreditCard, Heart, LogOut } from "lucide-react";
import { usePortalPatient } from "@/lib/PortalPatientContext";

const navItems = [
  { label: "Inicio", icon: LayoutDashboard, path: "/portal" },
  { label: "Citas", icon: CalendarDays, path: "/portal/citas" },
  { label: "Evolución", icon: TrendingUp, path: "/portal/evolucion" },
  { label: "Mensajes", icon: MessageCircle, path: "/portal/chat" },
  { label: "Más", icon: Heart, path: "/portal/mas" },
];

export default function PatientPortalLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = usePortalPatient();

  const handleLogout = () => {
    logout();
    navigate("/portal/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-amber-50/40" style={{ fontFamily: "'Segoe UI', sans-serif" }}>
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-40 bg-white/90 backdrop-blur border-b border-amber-100 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-200 to-amber-200 flex items-center justify-center">
            <Heart className="w-4 h-4 text-rose-500" />
          </div>
          <span className="font-semibold text-amber-900 text-sm">Mi Portal</span>
        </div>
        <div className="flex items-center gap-1">
          <Link to="/portal/notificaciones" className="relative p-2">
            <Bell className="w-5 h-5 text-amber-700" />
          </Link>
          <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Cerrar sesión">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-14 pb-20 min-h-screen">
        <Outlet />
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-amber-100 flex items-center justify-around px-2 h-16 shadow-lg">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path || 
            (item.path !== "/portal" && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all ${
                isActive 
                  ? "text-rose-500 bg-rose-50" 
                  : "text-slate-400 hover:text-amber-700"
              }`}
            >
              <item.icon className={`w-5 h-5 ${isActive ? "text-rose-500" : ""}`} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}