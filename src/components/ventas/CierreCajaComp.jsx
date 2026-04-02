import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import { Calculator, Check, TrendingUp, TrendingDown, Minus, Save, Loader2, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format, startOfDay, endOfDay } from "date-fns";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

function DiffIcon({ diff }) {
  if (Math.abs(diff) < 1) return <span className="text-green-600 text-lg">✅</span>;
  if (diff > 0) return <span className="text-blue-500 text-lg">⬆️</span>;
  return <span className="text-red-500 text-lg">⬇️</span>;
}

function DiffLabel({ diff }) {
  if (Math.abs(diff) < 1) return <span className="text-green-700 font-medium text-sm">Cuadre exacto</span>;
  if (diff > 0) return <span className="text-blue-700 font-medium text-sm">Sobrante en caja</span>;
  return <span className="text-red-700 font-medium text-sm">Faltante en caja</span>;
}

export default function CierreCajaComp() {
  const queryClient = useQueryClient();
  const [efectivoFisico, setEfectivoFisico] = useState("");
  const [notas, setNotas] = useState("");
  const [fecha, setFecha] = useState(format(new Date(), "yyyy-MM-dd"));
  const [tab, setTab] = useState("cierre");

  const { data: pagosHoy = [] } = useQuery({
    queryKey: ["pagos_hoy", fecha],
    queryFn: async () => {
      const todos = await base44.entities.PagoVenta.filter({ fecha_pago: fecha });
      return todos;
    }
  });

  const { data: cierres = [] } = useQuery({
    queryKey: ["cierres_caja"],
    queryFn: () => base44.entities.CierreCaja.list("-created_date", 30)
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const me = await base44.auth.me();
      return base44.entities.CierreCaja.create({ ...data, usuario_nombre: me.full_name || me.email });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cierres_caja"] }); toast.success("Cierre guardado"); setEfectivoFisico(""); setNotas(""); }
  });

  const byMetodo = useMemo(() => {
    const map = {};
    pagosHoy.forEach(p => { map[p.metodo_pago_nombre] = (map[p.metodo_pago_nombre] || 0) + (p.monto || 0); });
    return map;
  }, [pagosHoy]);

  const efectivoSistema = byMetodo["Efectivo"] || 0;
  const totalOtros = Object.entries(byMetodo).filter(([k]) => k !== "Efectivo").reduce((s, [, v]) => s + v, 0);
  const totalGeneral = pagosHoy.reduce((s, p) => s + (p.monto || 0), 0);
  const fisica = parseFloat(efectivoFisico) || 0;
  const diferencia = fisica - efectivoSistema;

  const handleGuardar = () => {
    saveMutation.mutate({
      fecha_cierre: fecha,
      hora_cierre: format(new Date(), "HH:mm"),
      efectivo_sistema: efectivoSistema,
      efectivo_fisico: fisica,
      diferencia_efectivo: diferencia,
      total_otros_metodos: totalOtros,
      total_general_sistema: totalGeneral,
      desglose_metodos: JSON.stringify(byMetodo),
      notas
    });
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Calculator className="w-6 h-6 text-emerald-600" /> Cierre de Caja</h2>
        <div className="flex gap-2">
          <button onClick={() => setTab("cierre")} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === "cierre" ? "bg-emerald-500 text-white" : "bg-white text-slate-600 border border-slate-200"}`}><Calculator className="w-4 h-4 inline mr-1" />Cierre</button>
          <button onClick={() => setTab("historial")} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === "historial" ? "bg-emerald-500 text-white" : "bg-white text-slate-600 border border-slate-200"}`}><History className="w-4 h-4 inline mr-1" />Historial</button>
        </div>
      </div>

      {tab === "cierre" && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <Label>Fecha de cierre</Label>
            <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="mt-1 rounded-xl w-48" />
          </div>

          {/* Resumen del sistema */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
            <h3 className="font-semibold text-slate-800">💰 Recaudado según sistema</h3>
            <div className="grid grid-cols-1 gap-2">
              <div className="flex justify-between items-center p-3 bg-green-50 rounded-xl border border-green-100">
                <span className="text-sm font-medium text-green-800">💵 Efectivo (sistema)</span>
                <span className="font-bold text-green-700 text-lg">{fmt(efectivoSistema)}</span>
              </div>
              {Object.entries(byMetodo).filter(([k]) => k !== "Efectivo").map(([metodo, total]) => (
                <div key={metodo} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-sm text-slate-700">💳 {metodo}</span>
                  <span className="font-semibold text-slate-800">{fmt(total)}</span>
                </div>
              ))}
              <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-xl border border-emerald-200 mt-2">
                <span className="font-bold text-emerald-800">Total General</span>
                <span className="font-bold text-emerald-700 text-xl">{fmt(totalGeneral)}</span>
              </div>
            </div>
          </div>

          {/* Input efectivo físico */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
            <h3 className="font-semibold text-slate-800">🏧 Conteo físico de caja</h3>
            <div>
              <Label>Efectivo en caja (monto físico contado)</Label>
              <Input type="number" value={efectivoFisico} onChange={e => setEfectivoFisico(e.target.value)} placeholder="Ingresa el monto contado físicamente..." className="mt-1 rounded-xl text-lg" />
            </div>

            {efectivoFisico !== "" && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`p-5 rounded-xl border-2 ${Math.abs(diferencia) < 1 ? "bg-green-50 border-green-300" : diferencia > 0 ? "bg-blue-50 border-blue-300" : "bg-red-50 border-red-300"}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-600">Diferencia (Físico − Sistema)</p>
                    <p className="text-2xl font-bold mt-1">{diferencia >= 0 ? "+" : ""}{fmt(diferencia)}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <DiffIcon diff={diferencia} />
                    <DiffLabel diff={diferencia} />
                  </div>
                </div>
              </motion.div>
            )}

            <div>
              <Label>Notas del cierre</Label>
              <Textarea value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones del cierre..." className="mt-1 rounded-xl" rows={2} />
            </div>
            <Button onClick={handleGuardar} disabled={saveMutation.isPending || !efectivoFisico} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl">
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />} Guardar Cierre
            </Button>
          </div>
        </motion.div>
      )}

      {tab === "historial" && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {cierres.length === 0 ? <div className="text-center py-12 text-slate-400"><History className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>Sin cierres registrados</p></div> : (
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>{["Fecha", "Hora", "Efectivo Sist.", "Efectivo Fís.", "Diferencia", "Total", "Estado", "Usuario"].map(h => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {cierres.map(c => {
                  const diff = c.diferencia_efectivo || 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium">{c.fecha_cierre}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{c.hora_cierre}</td>
                      <td className="px-4 py-3 text-sm">{fmt(c.efectivo_sistema)}</td>
                      <td className="px-4 py-3 text-sm">{fmt(c.efectivo_fisico)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <DiffIcon diff={diff} />
                          <span className={`text-xs font-medium ${Math.abs(diff) < 1 ? "text-green-600" : diff > 0 ? "text-blue-600" : "text-red-600"}`}>{diff >= 0 ? "+" : ""}{fmt(diff)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-emerald-700">{fmt(c.total_general_sistema)}</td>
                      <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-full font-medium ${Math.abs(diff) < 1 ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"}`}>{Math.abs(diff) < 1 ? "✅ Cuadrado" : "⚠️ Descuadre"}</span></td>
                      <td className="px-4 py-3 text-xs text-slate-500">{c.usuario_nombre}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}