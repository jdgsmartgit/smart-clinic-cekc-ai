import { createContext, useContext, useState, useEffect } from "react";

const PortalPatientContext = createContext(null);

const SESSION_KEY = "portal_patient_session";

export function PortalPatientProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const login = (accesoData) => {
    const s = {
      accesoId: accesoData.id,
      patientId: accesoData.patient_id,
      patientNombre: accesoData.patient_nombre,
      patientEmail: accesoData.patient_email,
      permisos: accesoData.permisos || {},
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSession(s);
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  };

  return (
    <PortalPatientContext.Provider value={{ session, login, logout }}>
      {children}
    </PortalPatientContext.Provider>
  );
}

export function usePortalPatient() {
  return useContext(PortalPatientContext);
}