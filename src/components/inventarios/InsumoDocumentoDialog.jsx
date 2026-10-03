import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { PackageCheck, AlertTriangle, Loader2 } from "lucide-react";
import { fmtFecha, fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

function DatoCabecera({ label, valor }) {
  return (
    <div className="bg-slate-50 rounded-xl px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">{label}</p>
      <p className="text-xs font-medium text-slate-700 truncate">{valor || "—"}</p>
    </div>
  );
}

export default function InsumoDocumentoDialog({ open, onClose, documento }) {
  const { config: regionalConfig } = useRegional();

  const { data: insumos = [], isLoading } = useQuery({
    queryKey: ["insumos_documento", documento],
    queryFn: async () => {
      const page = await base44.entities.InsumoConsumo.filter(
        { orden_insumo: documento },
        { sort: "producto_nombre" }
      );
      return page.items || [];
    },
    enabled: open && !!documento,
  });

  const cabecera = insumos[0] || null;
  const totalCosto = insumos.reduce((s, i) => s + (i.costo_total || 0), 0);
  const fmt = (n) => (n != null && n !== "" ? fmtMonto(Number(n), regionalConfig) : "—");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-teal-700">
            <PackageCheck className="w-5 h-5" />
            Orden de Insumo
            <span className="font-mono text-xs bg-teal-50 text-teal-600 border border-teal-200 px-2 py-0.5 rounded-lg">
              {documento}
            </span>
          </DialogTitle>
          {cabecera && (
            <p className="text-xs text-slate-500 mt-0.5">
              {cabecera.paciente_nombre || "—"}
              {cabecera.treatment_nombre ? ` · ${cabecera.treatment_nombre}` : ""}
            </p>
          )}
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Cargando insumos...
          </div>
        ) : insumos.length === 0 ? (
          <div className="text-center py-10 text-slate-400">
            <PackageCheck className="w-10 h-10 mx-auto mb-2 text-slate-200" />
            <p className="text-sm">Este documento no tiene insumos cargados</p>
          </div>
        ) : (
          <div className="space-y-3 mt-2">
            {/* Encabezado del documento */}
            <div className="grid grid-cols-2 gap-2">
              <DatoCabecera label="Fecha" valor={fmtFecha(cabecera?.fecha, regionalConfig)} />
              <DatoCabecera
                label="Sesión"
                valor={cabecera?.sesion_numero != null ? `#${cabecera.sesion_numero}` : null}
              />
              <DatoCabecera label="Paciente" valor={cabecera?.paciente_nombre} />
              <DatoCabecera label="Tratamiento" valor={cabecera?.treatment_nombre} />
              <DatoCabecera label="Colaborador" valor={cabecera?.colaborador_nombre} />
              <DatoCabecera label="Registrado por" valor={cabecera?.creado_por} />
            </div>

            {/* Insumos cargados */}
            <div className="border border-slate-100 rounded-2xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Insumos cargados ({insumos.length})
              </div>
              {insumos.map((ins) => {
                const pendiente = ins.cantidad === 0 || ins.pendiente_cantidad;
                return (
                  <div
                    key={ins.id}
                    className={`px-3 py-2.5 border-b border-slate-50 ${pendiente ? "bg-amber-50/60" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`text-sm font-medium truncate ${pendiente ? "text-amber-800" : "text-slate-800"}`}>
                          {ins.producto_nombre || "—"}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {ins.codigo || "Sin código"} · {ins.cantidad} {ins.unidad || "ud"} · Unit {fmt(ins.costo_unitario)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-slate-700">{fmt(ins.costo_total)}</p>
                        <Badge
                          className={`text-[10px] mt-0.5 ${
                            ins.origen === "Automatico"
                              ? "bg-teal-100 text-teal-700"
                              : "bg-violet-100 text-violet-700"
                          }`}
                        >
                          {ins.origen === "Automatico" ? "⚙️ Auto" : "✍️ Manual"}
                        </Badge>
                      </div>
                    </div>
                    {pendiente && (
                      <p className="text-[11px] text-amber-600 font-medium mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Cantidad pendiente — cargado: {ins.cantidad} {ins.unidad || "ud"}
                      </p>
                    )}
                  </div>
                );
              })}
              <div className="flex justify-between items-center px-3 py-2 bg-slate-50">
                <span className="text-xs font-medium text-slate-500">Costo total insumos</span>
                <span className="text-sm font-bold text-teal-700">{fmt(totalCosto)}</span>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}