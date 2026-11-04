import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const ESTILOS = {
  ACCESIBLE: "bg-amber-50 text-amber-700 border-amber-200",
  INACCESIBLE: "bg-teal-50 text-teal-700 border-teal-200",
  ERROR: "bg-red-50 text-red-700 border-red-200",
  NO_EJECUTADA: "bg-slate-100 text-slate-600 border-slate-200",
};

const Veredicto = ({ veredicto }) => {
  if (!veredicto) return null;
  const tono = {
    ok: "bg-teal-600 text-white",
    fallo: "bg-red-600 text-white",
    revisar: "bg-amber-500 text-white",
    pendiente: "bg-slate-200 text-slate-700",
  }[veredicto.tono];
  return <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${tono}`}>{veredicto.texto}</span>;
};

const Linea = ({ titulo, resultado }) => (
  <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-slate-600">{titulo}</p>
      <Badge variant="outline" className={ESTILOS[resultado?.tipo] || ESTILOS.NO_EJECUTADA}>
        {resultado?.tipo || "SIN EJECUTAR"}
      </Badge>
    </div>
    <p className="mt-1 text-xs text-slate-600 break-words">{resultado?.detalle || "Aún no ejecutado."}</p>
    {!!resultado?.registros?.length && (
      <ul className="mt-2 space-y-1">
        {resultado.registros.map((r, i) => (
          <li key={r.id || i} className="text-[11px] text-slate-500 font-mono break-all">
            id: {r.id} · tenant_id: {r.tenant_id || "—"}
            {r.referencia ? ` · referencia: ${r.referencia}` : ""}
            {r.numero ? ` · numero: ${r.numero}` : ""}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default function ResultadoConsulta({ titulo, descripcion, veredicto, consulta, porId }) {
  return (
    <Card className="border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{titulo}</CardTitle>
            <p className="text-xs text-slate-500 mt-1">{descripcion}</p>
          </div>
          <Veredicto veredicto={veredicto} />
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Linea titulo="Consulta por campo (filter, respeta RLS)" resultado={consulta} />
        <Linea titulo="Consulta directa por ID (get, respeta RLS)" resultado={porId} />
      </CardContent>
    </Card>
  );
}