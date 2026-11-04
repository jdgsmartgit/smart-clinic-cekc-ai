import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";

const Dato = ({ etiqueta, valor }) => (
  <div className="min-w-0">
    <p className="text-[11px] uppercase tracking-wide text-slate-400">{etiqueta}</p>
    <p className="text-sm font-medium text-slate-800 break-all">{valor || "—"}</p>
  </div>
);

export default function InfoSesion({ user, userError, esTenantPropietario, esAdmin }) {
  return (
    <Card className="border-slate-200">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          Sesión autenticada
          {user && (
            <Badge variant="secondary" className={esTenantPropietario ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-600"}>
              {esTenantPropietario ? "Tenant propietario" : "Otro tenant"}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {userError && <p className="text-sm text-red-600">{userError}</p>}
        {!user && !userError && <p className="text-sm text-slate-500">Leyendo base44.auth.me()…</p>}
        {user && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Dato etiqueta="Usuario" valor={user.email} />
            <Dato etiqueta="user_id" valor={user.id} />
            <Dato etiqueta="role" valor={user.role} />
            <Dato etiqueta="tenant_id" valor={user.tenant_id} />
            <Dato etiqueta="empresa_id" valor={user.empresa_id} />
            <Dato etiqueta="sede_id" valor={user.sede_id} />
          </div>
        )}
        {esAdmin && (
          <div className="flex gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3">
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-800">
              Esta sesión tiene rol <strong>admin</strong>. Las políticas RLS conceden acceso alternativo a administradores,
              por lo que el resultado no valida el aislamiento entre usuarios normales.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}