import React from "react";
import { Badge } from "@/components/ui/badge";

const CONFIG = {
  Activo:    { className: "bg-green-100 text-green-700 border-green-200",    label: "Activo" },
  Suspendido:{ className: "bg-yellow-100 text-yellow-700 border-yellow-200", label: "Suspendido" },
  Pendiente: { className: "bg-blue-100 text-blue-700 border-blue-200",       label: "Pendiente" },
  Bloqueado: { className: "bg-red-100 text-red-700 border-red-200",          label: "Bloqueado" },
};

export default function EstadoBadge({ estado }) {
  const cfg = CONFIG[estado] || CONFIG.Pendiente;
  return (
    <Badge variant="outline" className={`text-xs font-medium ${cfg.className}`}>
      {cfg.label}
    </Badge>
  );
}