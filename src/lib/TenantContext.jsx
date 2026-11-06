import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

const TenantContext = createContext(null);

export function TenantProvider({ children, authenticatedUser }) {
  const [contexto, setContexto] = useState({ tenant: null, empresa: null, sede: null });
  const [loading, setLoading] = useState(true);
  const [usuarioTenant, setUsuarioTenant] = useState(null);
  const [hasMembership, setHasMembership] = useState(false);
  const [membershipError, setMembershipError] = useState("");
  const [membershipLookupFailed, setMembershipLookupFailed] = useState(false);
  const [platformSuperAdmin, setPlatformSuperAdmin] = useState(false);

  useEffect(() => {
    const initContext = async () => {
      try {
        const user = authenticatedUser || await base44.auth.me();
        if (!user) {
          setMembershipLookupFailed(true);
          setMembershipError("No fue posible validar la sesión del usuario.");
          return;
        }

        // Primero se intenta resolver la membresía existente. El Invitation Engine
        // solo se invoca cuando el backend confirma que el usuario aún no pertenece a un Tenant.
        let response;
        try {
          response = await base44.functions.invoke("resolverContextoTenant", {});
        } catch (resolverError) {
          const resolverData = resolverError?.response?.data;
          if (resolverData?.code !== "MEMBERSHIP_NOT_FOUND") throw resolverError;

          // La autenticación con el correo invitado permite completar la vinculación.
          // El backend valida expiración, estado, ámbito y unicidad antes de crear UsuarioTenant.
          const acceptanceResponse = await base44.functions.invoke("gestionarInvitacionesTenant", {
            action: "aceptar_pendiente",
          });
          const acceptance = acceptanceResponse?.data ?? acceptanceResponse;
          if (!acceptance?.ok || !acceptance.accepted) throw resolverError;

          response = await base44.functions.invoke("resolverContextoTenant", {});
        }
        const result = response?.data ?? response;

        if (!result?.ok) {
          throw new Error(result?.error || "No fue posible validar la membresía.");
        }

        setHasMembership(Boolean(result.hasMembership));
        setPlatformSuperAdmin(Boolean(result.isSuperAdmin));

        if (result.isSuperAdmin) return;

        setUsuarioTenant(result.usuarioTenant || null);
        setContexto({
          tenant: result.tenant || null,
          empresa: result.empresa || null,
          sede: result.sede || null,
        });
      } catch (e) {
        console.warn("TenantContext init error:", e);
        setMembershipLookupFailed(true);
        setMembershipError(
          e?.response?.data?.error ||
          e?.message ||
          "No fue posible validar tu membresía. El acceso queda bloqueado por seguridad; intenta nuevamente o contacta al administrador."
        );
      } finally {
        setLoading(false);
      }
    };

    initContext();
  }, [authenticatedUser]);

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
    && platformSuperAdmin
    && !hasMembership
    && !membershipLookupFailed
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
      membershipError,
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