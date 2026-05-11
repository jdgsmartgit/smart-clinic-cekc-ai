import { createContext, useContext, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

const PermisosContext = createContext({ permisos: [], isAdmin: false, hasPermiso: () => false, loading: true });

export function PermisosProvider({ children }) {
  const [permisos, setPermisos] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cargar = async () => {
      try {
        const user = await base44.auth.me();
        if (!user) return;

        // Admin nativo de Base44 tiene todos los permisos
        if (user.role === "admin") {
          setIsAdmin(true);
          setPermisos(["*"]); // wildcard: acceso total
          return;
        }

        // Cargar roles asignados al usuario
        const assignedRoleIds = user.assigned_roles || [];
        if (assignedRoleIds.length === 0) {
          setPermisos([]);
          return;
        }

        const roles = await base44.entities.Role.list();
        const rolesAsignados = roles.filter(
          (r) => r.activo !== false && assignedRoleIds.includes(r.id)
        );

        // Aplanar todos los permisos de todos los roles asignados (sin duplicados)
        const todosPermisos = [...new Set(rolesAsignados.flatMap((r) => r.permissions || []))];
        setPermisos(todosPermisos);
      } catch (e) {
        console.error("Error cargando permisos:", e);
      } finally {
        setLoading(false);
      }
    };

    cargar();
  }, []);

  const hasPermiso = (key) => {
    if (isAdmin) return true;
    if (permisos.includes("*")) return true;
    return permisos.includes(key);
  };

  return (
    <PermisosContext.Provider value={{ permisos, isAdmin, hasPermiso, loading }}>
      {children}
    </PermisosContext.Provider>
  );
}

export function usePermisos() {
  return useContext(PermisosContext);
}