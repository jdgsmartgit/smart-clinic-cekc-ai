import { Link, useNavigate } from "react-router-dom";
import { User, Bell, CreditCard, FileText, Heart, Moon, Star, Shield, LogOut } from "lucide-react";
import { usePortalPatient } from "@/lib/PortalPatientContext";

const secciones = [
  { icon: User, label: "Mi Perfil", path: "/portal/perfil", color: "bg-rose-100 text-rose-500" },
  { icon: Bell, label: "Notificaciones", path: "/portal/notificaciones", color: "bg-amber-100 text-amber-600" },
  { icon: CreditCard, label: "Estado de Cuenta", path: "/portal/cuenta", color: "bg-teal-100 text-teal-600" },
  { icon: FileText, label: "Historia Clínica", path: "/portal/historia", color: "bg-purple-100 text-purple-500" },
  { icon: Heart, label: "Recomendaciones", path: "/portal/recomendaciones", color: "bg-pink-100 text-pink-500" },
  { icon: Moon, label: "Ciclo Menstrual", path: "/portal/ciclo", color: "bg-indigo-100 text-indigo-500" },
  { icon: Star, label: "Fidelización", path: "/portal/fidelizacion", color: "bg-yellow-100 text-yellow-600" },
  { icon: Shield, label: "Documentos Legales", path: "/portal/documentos", color: "bg-slate-100 text-slate-500" },
];

export default function PatientMas() {
  const { logout } = usePortalPatient();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/portal/login", { replace: true });
  };

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Más opciones ✨</h2>

      <div className="grid grid-cols-2 gap-3">
        {secciones.map(s => (
          <Link key={s.path} to={s.path}
            className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100 hover:shadow-md transition-shadow flex flex-col items-center gap-2 text-center">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${s.color}`}>
              <s.icon className="w-5 h-5" />
            </div>
            <span className="text-xs font-semibold text-slate-700">{s.label}</span>
          </Link>
        ))}
      </div>

      <button
        onClick={handleLogout}
        className="w-full flex items-center justify-center gap-2 bg-white border border-red-100 text-red-400 hover:bg-red-50 rounded-2xl py-3 text-sm font-medium transition-colors"
      >
        <LogOut className="w-4 h-4" /> Cerrar sesión
      </button>
    </div>
  );
}