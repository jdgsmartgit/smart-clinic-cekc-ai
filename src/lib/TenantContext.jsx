import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

const TenantContext = createContext(null);

export function TenantProvider({ children, authenticatedUser }) {
  const [contexto, setContexto] = useState({ tenant: null, empresa: null, sede: null });
  const [loading, setLoading] = useState(true);
  const [usuarioTenant, setUsuarioTenant] = useState(null);

  const cargarContexto = useCallback(async (ut) => {
    const [tenantData, empresaData] = await Promise.all([
      ut.tenant_id ? base44.entities.Tenant.filter({ id: ut.tenant_id }, null, 1) : Promise.resolve([]),
      ut.empresa_id ? base44.entities.Empresa.filter({ id: ut.empresa_id }, null, 1) : Promise.resolve([]),
    ]);
    const tenant = tenantData[0] || null;
    const empresa = empresaData[0] || null;

    if (tenant && tenant.estado !== "Activo") {
      console.warn("TenantContext: tenant suspendido o inactivo", tenant.estado);
    }

    let sede = null;
    if (ut.sede_id) {
      const sedeData = await base44.entities.Sede.filter({ id: ut.sede_id }, null, 1);
      sede = sedeData[0] || null;
    } else if (empresa) {
      const savedSedeId = localStorage.getItem(`sede_${empresa.id}`);
      if (savedSedeId) {
        const sedeData = await base44.entities.Sede.filter({ id: savedSedeId }, null, 1);
        sede = sedeData[0] || null;
      }
    }

    setContexto({ tenant, empresa, sede });
  }, []);

  useEffect(() => {
    const initContext = async () => {
      try {
        // Usar el user ya autenticado si se pasó como prop, sino obtenerlo
        const user = authenticatedUser || await base44.auth.me();
        if (!user) { setLoading(false); return; }

        // Buscar por user_id primero, luego por email como fallback
        let registros = await base44.entities.UsuarioTenant.filter({ user_id: user.id }, null, 1);
        if (registros.length === 0) {
          registros = await base44.entities.UsuarioTenant.filter({ email: user.email }, null, 1);
        }

        if (registros.length === 0) {
          // Admin puro de Base44 sin UsuarioTenant → acceso total (SuperAdmin)
          setLoading(false);
          return;
        }

        const ut = registros[0];

        // Sincronizar user_id si no está guardado o es distinto
        if (ut.user_id !== user.id) {
          await base44.entities.UsuarioTenant.update(ut.id, {
            user_id: user.id,
            modificado_por: user.email,
            fecha_modificacion: (() => {
              const now = new Date();
              const ms = now.getTime() + (-5 * 60 * 60 * 1000);
              const d = new Date(ms);
              const p = n => String(n).padStart(2, "0");
              return `${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
            })(),
          });
          ut.user_id = user.id;
        }

        setUsuarioTenant(ut);
        await cargarContexto(ut);
      } catch (e) {
        console.warn("TenantContext init error:", e);
      } finally {
        setLoading(false);
      }
    };

    initContext();
  }, [authenticatedUser, cargarContexto]);

  // Persiste la selección de sede en localStorage
  const setContextoWithPersist = useCallback((nuevoContexto) => {
    if (nuevoContexto.empresa) {
      const key = `sede_${nuevoContexto.empresa.id}`;
      if (nuevoContexto.sede) {
        localStorage.setItem(key, nuevoContexto.sede.id);
      } else {
        localStorage.removeItem(key);
      }
    }
    setContexto(nuevoContexto);
  }, []);

  // needsOnboarding: tiene tenant_id asignado pero sin empresa todavía, Y el tenant está activo
  const needsOnboarding = !loading
    && !!usuarioTenant?.tenant_id
    && !usuarioTenant?.empresa_id
    && (contexto.tenant === null || contexto.tenant?.estado === "Activo");

  // isSuperAdmin requiere rol nativo admin y ausencia de membresía.
  // La falta de UsuarioTenant por sí sola nunca concede privilegios globales.
  const isSuperAdmin = !loading
    && authenticatedUser?.role === "admin"
    && contexto.tenant === null
    && contexto.empresa === null
    && usuarioTenant === null;

  // tenantSuspendido: el tenant existe pero está inactivo/suspendido
  const tenantSuspendido = !loading && contexto.tenant && contexto.tenant.estado !== "Activo";

  // Filtro para aislar datos por sede/empresa/tenant activo
  const filtroSede = useCallback(() => {
    if (contexto.sede) return { sede_id: contexto.sede.id };
    if (contexto.empresa) return { empresa_id: contexto.empresa.id };
    if (contexto.tenant) return { tenant_id: contexto.tenant.id };
    return {};
  }, [contexto]);

  // Inyecta los 3 campos de scope en creaciones/actualizaciones
  // Usa el objeto resuelto si está disponible; sino cae al usuarioTenant como fuente de verdad
  const scopeData = useCallback(() => ({
    tenant_id: contexto.tenant?.id || usuarioTenant?.tenant_id || null,
    empresa_id: contexto.empresa?.id || usuarioTenant?.empresa_id || null,
    sede_id: contexto.sede?.id || usuarioTenant?.sede_id || null,
  }), [contexto, usuarioTenant]);

  return (
    <TenantContext.Provider value={{
      ...contexto,
      usuarioTenant,
      isSuperAdmin,
      needsOnboarding,
      tenantSuspendido,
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