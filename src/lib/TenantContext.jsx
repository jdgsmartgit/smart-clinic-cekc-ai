import { createContext, useContext, useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

const TenantContext = createContext(null);

export function TenantProvider({ children }) {
  const [contexto, setContexto] = useState({
    tenant: null,
    empresa: null,
    sede: null,
  });
  const [loading, setLoading] = useState(true);

  // Auto-load tenant context from the logged-in user's UsuarioTenant record
  useEffect(() => {
    const initContext = async () => {
      try {
        const user = await base44.auth.me();
        if (!user) { setLoading(false); return; }

        // superadmin (role=admin with no UsuarioTenant) → full access
        if (user.role === "admin") {
          const registros = await base44.entities.UsuarioTenant.filter({ user_id: user.id });
          if (registros.length === 0) { setLoading(false); return; } // pure superadmin
          const ut = registros[0];
          await _cargarContexto(ut);
        } else {
          const registros = await base44.entities.UsuarioTenant.filter({ email: user.email });
          if (registros.length > 0) await _cargarContexto(registros[0]);
        }
      } catch (e) {
        console.warn("TenantContext init error:", e);
      } finally {
        setLoading(false);
      }
    };

    const _cargarContexto = async (ut) => {
      const tenants = ut.tenant_id ? await base44.entities.Tenant.filter({ id: ut.tenant_id }) : [];
      const empresas = ut.empresa_id ? await base44.entities.Empresa.filter({ id: ut.empresa_id }) : [];
      const sedes = ut.sede_id ? await base44.entities.Sede.filter({ id: ut.sede_id }) : [];
      setContexto({
        tenant: tenants[0] || null,
        empresa: empresas[0] || null,
        sede: sedes[0] || null,
      });
    };

    initContext();
  }, []);

  const isSuperAdmin = contexto.tenant === null && contexto.empresa === null;

  // Returns a filter object to append to entity queries for sede/empresa isolation
  const filtroSede = () => {
    if (contexto.sede) return { sede_id: contexto.sede.id };
    if (contexto.empresa) return { empresa_id: contexto.empresa.id };
    if (contexto.tenant) return { tenant_id: contexto.tenant.id };
    return {};
  };

  // Returns all three tenant scope fields to inject into new/updated records
  const scopeData = () => ({
    tenant_id: contexto.tenant?.id || null,
    empresa_id: contexto.empresa?.id || null,
    sede_id: contexto.sede?.id || null,
  });

  return (
    <TenantContext.Provider value={{
      ...contexto,
      isSuperAdmin,
      loading,
      setContexto,
      filtroSede,
      scopeData,
    }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}