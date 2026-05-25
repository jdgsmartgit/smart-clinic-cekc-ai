import { createContext, useContext, useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

const TenantContext = createContext(null);

export function TenantProvider({ children }) {
  const [contexto, setContexto] = useState({ tenant: null, empresa: null, sede: null });
  const [loading, setLoading] = useState(true);
  const [usuarioTenant, setUsuarioTenant] = useState(null);

  useEffect(() => {
    const initContext = async () => {
      try {
        const user = await base44.auth.me();
        if (!user) { setLoading(false); return; }

        // superadmin nativo de Base44 sin UsuarioTenant → acceso total
        if (user.role === "admin") {
          const registros = await base44.entities.UsuarioTenant.filter({ user_id: user.id });
          if (registros.length === 0) { setLoading(false); return; }
          const ut = registros[0];
          setUsuarioTenant(ut);
          await _cargarContexto(ut);
        } else {
          const registros = await base44.entities.UsuarioTenant.filter({ email: user.email });
          if (registros.length > 0) {
            setUsuarioTenant(registros[0]);
            await _cargarContexto(registros[0]);
          }
        }
      } catch (e) {
        console.warn("TenantContext init error:", e);
      } finally {
        setLoading(false);
      }
    };

    const _cargarContexto = async (ut) => {
      const [tenants, empresas] = await Promise.all([
        ut.tenant_id ? base44.entities.Tenant.filter({ id: ut.tenant_id }) : Promise.resolve([]),
        ut.empresa_id ? base44.entities.Empresa.filter({ id: ut.empresa_id }) : Promise.resolve([]),
      ]);
      const tenant = tenants[0] || null;
      const empresa = empresas[0] || null;

      // Restaurar sede desde localStorage si no hay sede_id fija en UsuarioTenant
      const savedSedeId = localStorage.getItem(`sede_${ut.empresa_id || "global"}`);
      let sede = null;
      if (ut.sede_id) {
        const sedes = await base44.entities.Sede.filter({ id: ut.sede_id });
        sede = sedes[0] || null;
      } else if (savedSedeId && empresa) {
        const sedes = await base44.entities.Sede.filter({ id: savedSedeId });
        sede = sedes[0] || null;
      }

      setContexto({ tenant, empresa, sede });
    };

    initContext();
  }, []);

  // Persiste la selección de sede en localStorage
  const setContextoWithPersist = (nuevoContexto) => {
    if (nuevoContexto.empresa) {
      const key = `sede_${nuevoContexto.empresa.id || "global"}`;
      if (nuevoContexto.sede) {
        localStorage.setItem(key, nuevoContexto.sede.id);
      } else {
        localStorage.removeItem(key);
      }
    }
    setContexto(nuevoContexto);
  };

  // needsOnboarding: el usuario tiene tenant_id asignado pero aún no tiene empresa configurada
  const needsOnboarding = !loading && !!usuarioTenant?.tenant_id && !usuarioTenant?.empresa_id;

  // isSuperAdmin: no tiene ningún contexto asignado (Base44 admin puro)
  const isSuperAdmin = !loading && contexto.tenant === null && contexto.empresa === null;

  // Filtro para aislar datos por sede/empresa/tenant activo
  const filtroSede = () => {
    if (contexto.sede) return { sede_id: contexto.sede.id };
    if (contexto.empresa) return { empresa_id: contexto.empresa.id };
    if (contexto.tenant) return { tenant_id: contexto.tenant.id };
    return {};
  };

  // Inyecta los 3 campos de scope en creaciones/actualizaciones
  const scopeData = () => ({
    tenant_id: contexto.tenant?.id || null,
    empresa_id: contexto.empresa?.id || null,
    sede_id: contexto.sede?.id || null,
  });

  return (
    <TenantContext.Provider value={{
      ...contexto,
      isSuperAdmin,
      needsOnboarding,
      loading,
      setContexto: setContextoWithPersist,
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