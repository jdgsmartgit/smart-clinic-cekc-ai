import { createContext, useContext, useState } from "react";

const TenantContext = createContext(null);

export function TenantProvider({ children }) {
  const [contexto, setContexto] = useState({
    tenant: null,
    empresa: null,
    sede: null,
  });

  const isSuperAdmin = contexto.tenant === null && contexto.empresa === null;

  // Returns a filter object to append to entity queries for sede/empresa isolation
  const filtroSede = () => {
    if (contexto.sede) return { sede_id: contexto.sede.id };
    if (contexto.empresa) return { empresa_id: contexto.empresa.id };
    if (contexto.tenant) return { tenant_id: contexto.tenant.id };
    return {};
  };

  return (
    <TenantContext.Provider value={{
      ...contexto,
      isSuperAdmin,
      setContexto,
      filtroSede,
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