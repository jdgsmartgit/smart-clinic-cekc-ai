import React, { createContext, useContext, useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

const DEFAULT_CONFIG = {
  pais: "CO",
  idioma: "es-CO",
  moneda: "COP",
  simbolo_moneda: "$",
  formato_fecha: "DD/MM/YYYY",
  separador_decimal: ",",
  separador_miles: ".",
  primer_dia_semana: "lunes",
  zona_horaria: "America/Bogota",
  formato_hora: "12h",
  prefijo_telefono: "+57",
};

const RegionalContext = createContext({ config: DEFAULT_CONFIG, recargar: () => {} });

export function RegionalProvider({ children }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  const cargar = async () => {
    try {
      const registros = await base44.entities.ConfiguracionRegional.list();
      if (registros && registros.length > 0) {
        setConfig({ ...DEFAULT_CONFIG, ...registros[0] });
      }
    } catch (_) {
      // Si falla, usa defaults
    }
  };

  useEffect(() => { cargar(); }, []);

  return (
    <RegionalContext.Provider value={{ config, recargar: cargar }}>
      {children}
    </RegionalContext.Provider>
  );
}

export function useRegional() {
  return useContext(RegionalContext);
}