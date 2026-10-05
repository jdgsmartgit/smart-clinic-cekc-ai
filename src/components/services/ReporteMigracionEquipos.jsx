import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";

const dinero = (valor) => valor === null || valor === undefined ? "-" : new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2 }).format(valor);

export default function ReporteMigracionEquipos() {
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false); const [reporte, setReporte] = useState([]); const [truncado, setTruncado] = useState(false);
  const generar = async () => { setLoading(true); const response = await base44.functions.invoke("reporteMigracionComponentesEquipo", {}); setReporte(response.data.reporte || []); setTruncado(Boolean(response.data.truncado)); setLoading(false); setOpen(true); };
  return <><Button type="button" variant="outline" size="sm" onClick={generar} className="rounded-xl">Reporte de equipos existentes</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>Diagnóstico de migración de equipos</DialogTitle></DialogHeader>{truncado && <p className="text-xs text-amber-600">Se muestran los primeros 1.000 componentes. Refina el reporte antes de migrar.</p>}<div className="max-h-[60vh] overflow-auto">{loading ? <Loader2 className="mx-auto my-8 animate-spin text-teal-500" /> : <table className="w-full text-xs"><thead><tr className="border-b text-left text-slate-500"><th className="p-2">Componente</th><th className="p-2">Valor actual</th><th className="p-2">Activo posible</th><th className="p-2">Costo/min calculable</th><th className="p-2">Diferencia</th><th className="p-2">Estado</th></tr></thead><tbody>{reporte.map((item) => <tr key={item.componente_id} className="border-b"><td className="p-2">{item.nombre_componente}</td><td className="p-2">{dinero(item.valor_unitario_actual)}</td><td className="p-2">{item.activo_fijo_posible_nombre || "-"}</td><td className="p-2">{dinero(item.costo_minuto_calculable)}</td><td className="p-2">{dinero(item.diferencia_valor_unitario)}</td><td className="p-2">{item.estado_migracion}</td></tr>)}</tbody></table>}</div></DialogContent></Dialog></>;
}