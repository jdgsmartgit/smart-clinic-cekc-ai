import React from "react";
import { Navigate } from "react-router-dom";
import { useTenant } from "@/lib/TenantContext";

export default function SuperAdminGuard({ children }) {
  const { isSuperAdmin, loading } = useTenant();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-indigo-200 border-t-indigo-500 rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Verificando acceso de plataforma...</p>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) return <Navigate to="/" replace />;
  return children;
}
