import { createContext, useContext, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "./TenantContext";

const PermisosContext = createContext({ permisos: [], isAdmin: false, hasPermiso: () => false, loading: true });

export function PermisosProvider({ children }) {
  const [permisos, setPermisos] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const { tenant, empresa, sede, usuarioTenant, isSuperAdmin, loading: tenantLoading } = useTenant();

  useEffect(() => {
    if (tenantLoading) return;

    const cargar = async () => {
      try {
        const user = await base44.auth.me();
        if (!user) return;

        // Solo el SuperAdmin de plataforma recibe permisos globales.
        // Los administradores de CEKC se autorizan mediante UsuarioTenant + roles asignados.
        if (isSuperAdmin) {
          setIsAdmin(true);
          setPermisos(["*"]);
          return;
        }
        setIsAdmin(false);

        // Cargar exclusivamente los roles asignados. Consultarlos por ID individual
        // evita depender del soporte de operadores $in del filtro del SDK en cliente.
        const assignedRoleIds = [...new Set(user.assigned_roles || [])].filter(Boolean);
        if (assignedRoleIds.length === 0) {
          setPermisos([]);
          return;
        }

        const roleResults = await Promise.all(
          assignedRoleIds.map(async (roleId) => {
            try {
              const result = await base44.entities.Role.filter({ id: roleId });
              return Array.isArray(result) ? result : [];
            } catch (error) {
              console.warn("No se pudo cargar el rol asignado:", roleId, error);
              return [];
            }
          })
        );
        const roles = roleResults.flat();

        // Los roles globales asignados funcionan como plantillas; los roles
        // con ámbito explícito solo aplican dentro del contexto activo.
        const rolesAsignados = roles.filter((r) =>
          r.activo !== false &&
          assignedRoleIds.includes(r.id) &&
          (!r.tenant_id || r.tenant_id === tenant?.id) &&
          (!r.empresa_id || r.empresa_id === empresa?.id) &&
          (!r.sede_id || r.sede_id === sede?.id)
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
  }, [tenantLoading, tenant?.id, empresa?.id, sede?.id, usuarioTenant?.id, isSuperAdmin]);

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