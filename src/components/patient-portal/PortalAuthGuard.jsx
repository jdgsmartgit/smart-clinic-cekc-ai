import { Navigate } from "react-router-dom";
import { usePortalPatient } from "@/lib/PortalPatientContext";

/**
 * Protege las rutas del portal paciente.
 * Si no hay sesión de portal activa, redirige al login del portal.
 */
export default function PortalAuthGuard({ children }) {
  const { session } = usePortalPatient();

  if (!session) {
    return <Navigate to="/portal/login" replace />;
  }

  return children;
}