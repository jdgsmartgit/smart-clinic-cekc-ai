import React, { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { TrendingUp, TrendingDown, Minus, BarChart2, ChevronUp, ChevronDown, RotateCcw } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

const ALL_VARIABLES = [
  { key: "weight",               label: "Peso (kg)",          color: "#14b8a6" },
  { key: "height",               label: "Talla (cm)",         color: "#64748b" },
  { key: "imc",                  label: "IMC",                color: "#f59e0b" },
  { key: "body_fat_percentage",  label: "% Grasa",            color: "#f97316" },
  { key: "water_percentage",     label: "% Agua",             color: "#3b82f6" },
  { key: "muscle_mass_percentage",label: "% Músculo",         color: "#a855f7" },
  { key: "abdomen_high",         label: "Abdomen Alto (cm)",  color: "#ec4899" },
  { key: "abdomen_mid",          label: "Abdomen Medio (cm)", color: "#e11d48" },
  { key: "abdomen_low",          label: "Abdomen Bajo (cm)",  color: "#fb7185" },
  { key: "arm_right",            label: "Brazo Der. (cm)",    color: "#8b5cf6" },
  { key: "arm_left",             label: "Brazo Izq. (cm)",    color: "#7c3aed" },
  { key: "thigh_right",          label: "Muslo Der. (cm)",    color: "#10b981" },
  { key: "thigh_left",           label: "Muslo Izq. (cm)",    color: "#059669" },
  { key: "hip",                  label: "Cadera (cm)",        color: "#0ea5e9" },
  { key: "neck",                 label: "Cuello (cm)",        color: "#6366f1" },
  { key: "perimetro_muneca",     label: "Muñeca (cm)",        color: "#d97706" },
];

function calcIMC(w, h) {
  if (!w || !h) return null;
  return parseFloat((w / Math.pow(h / 100, 2)).toFixed(1));
}

function enrichRecord(m) {
  return { ...m, imc: calcIMC(m.weight, m.height) };
}

function formatChange(diff) {
  if (diff === null || diff === undefined || isNaN(diff)) return null;
  const sign = diff > 0 ? "+" : "";
  return `${sign}${parseFloat(diff.toFixed(2))}`;
}

function TrendIcon({ diff }) {
  if (diff === null || isNaN(diff) || diff === 0) return <Minus className="w-4 h-4 text-slate-400" />;
  if (diff > 0) return <TrendingUp className="w-4 h-4 text-red-500" />;
  return <TrendingDown className="w-4 h-4 text-green-500" />;
}

export default function BodyProgressSection({ measurements }) {
  const safeM = measurements ?? [];
  const [selected, setSelected] = useState(["weight", "body_fat_percentage", "abdomen_mid"]);
  const [yMin, setYMin] = useState(null);   // null = auto
  const [yMax, setYMax] = useState(null);   // null = auto
  const STEP = 5;

  const sorted = useMemo(() =>
    [...safeM]
      .sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date))
      .map(enrichRecord),
    [safeM]
  );

  const initial = sorted[0];
  const current = sorted[sorted.length - 1];

  const toggleVar = (key) => {
    setSelected(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const selectedVars = ALL_VARIABLES.filter(v => selected.includes(v.key));

  // Rango real de datos para calcular auto-escala
  const allValues = useMemo(() => {
    const vals = [];
    sorted.forEach(m => selectedVars.forEach(v => { if (m[v.key] != null) vals.push(m[v.key]); }));
    return vals;
  }, [sorted, selectedVars]);

  const autoMin = allValues.length ? Math.floor(Math.min(...allValues) * 0.95) : 0;
  const autoMax = allValues.length ? Math.ceil(Math.max(...allValues) * 1.05) : 100;

  const effectiveMin = yMin ?? autoMin;
  const effectiveMax = yMax ?? autoMax;

  // Variables visibles: solo las que tienen al menos un valor dentro del rango
  const visibleVars = useMemo(() =>
    selectedVars.filter(v =>
      sorted.some(m => m[v.key] != null && m[v.key] >= effectiveMin && m[v.key] <= effectiveMax)
    ),
    [selectedVars, sorted, effectiveMin, effectiveMax]
  );

  const chartData = sorted.map(m => {
    const row = { date: formatBogota(m.measurement_date, "dd/MM/yy") };
    visibleVars.forEach(v => { row[v.label] = m[v.key] ?? null; });
    return row;
  });

  const summaryCards = selectedVars.map(v => {
    const ini = initial?.[v.key];
    const cur = current?.[v.key];
    const diff = ini != null && cur != null ? cur - ini : null;
    return { ...v, ini, cur, diff };
  });

  if (safeM.length === 0) {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl p-12 shadow-sm border border-slate-100 text-center">
        <BarChart2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <p className="text-slate-500">No hay mediciones registradas para comparar.</p>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Selector de variables */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-base font-semibold text-slate-800 mb-4">Variables a comparar</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {ALL_VARIABLES.map(v => (
            <label key={v.key} className="flex items-center gap-2 cursor-pointer group">
              <Checkbox
                checked={selected.includes(v.key)}
                onCheckedChange={() => toggleVar(v.key)}
              />
              <span className="text-sm text-slate-600 group-hover:text-slate-800 select-none">
                {v.label}
              </span>
            </label>
          ))}
        </div>
      </div>

      {selected.length === 0 && (
        <p className="text-center text-slate-400 text-sm">Selecciona al menos una variable.</p>
      )}

      {selected.length > 0 && (
        <>
          {/* Tarjetas resumen */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {summaryCards.map(v => (
              <div key={v.key} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-500 uppercase font-medium truncate">{v.label}</span>
                  <TrendIcon diff={v.diff} />
                </div>
                <div className="flex items-end gap-2 mt-1">
                  <div>
                    <p className="text-xs text-slate-400">Inicial</p>
                    <p className="text-lg font-bold text-slate-700">{v.ini ?? "-"}</p>
                  </div>
                  <div className="text-slate-300 text-sm pb-1">→</div>
                  <div>
                    <p className="text-xs text-slate-400">Actual</p>
                    <p className="text-lg font-bold text-slate-800">{v.cur ?? "-"}</p>
                  </div>
                </div>
                {v.diff !== null && (
                  <p className={`text-xs font-semibold mt-1 ${v.diff < 0 ? "text-green-600" : v.diff > 0 ? "text-red-500" : "text-slate-400"}`}>
                    Cambio: {formatChange(v.diff)}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Tabla comparativa */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Tabla Comparativa</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 px-3 font-medium text-slate-600">Variable</th>
                    <th className="text-right py-2 px-3 font-medium text-slate-600">
                      Inicial<br />
                      <span className="text-xs font-normal text-slate-400">
                        {initial ? formatBogota(initial.measurement_date, "dd/MM/yyyy") : "—"}
                      </span>
                    </th>
                    <th className="text-right py-2 px-3 font-medium text-slate-600">
                      Actual<br />
                      <span className="text-xs font-normal text-slate-400">
                        {current ? formatBogota(current.measurement_date, "dd/MM/yyyy") : "—"}
                      </span>
                    </th>
                    <th className="text-right py-2 px-3 font-medium text-slate-600">Cambio</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryCards.map(v => (
                    <tr key={v.key} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium text-slate-700">
                        <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: v.color }} />
                        {v.label}
                      </td>
                      <td className="text-right py-2 px-3 text-slate-600">{v.ini ?? "—"}</td>
                      <td className="text-right py-2 px-3 text-slate-800 font-medium">{v.cur ?? "—"}</td>
                      <td className={`text-right py-2 px-3 font-semibold ${v.diff < 0 ? "text-green-600" : v.diff > 0 ? "text-red-500" : "text-slate-400"}`}>
                        {v.diff !== null ? formatChange(v.diff) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Gráfica de evolución */}
          {chartData.length > 1 && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-800">Gráfica de Evolución</h3>
                {/* Control de escala */}
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="font-medium text-slate-600 mb-1">Máx</span>
                    <button onClick={() => setYMax(e => (e ?? autoMax) + STEP)}
                      className="p-1 rounded-lg hover:bg-slate-100 transition-colors"><ChevronUp className="w-4 h-4 text-slate-600" /></button>
                    <span className="font-bold text-slate-700 w-10 text-center">{effectiveMax}</span>
                    <button onClick={() => setYMax(e => Math.max((e ?? autoMax) - STEP, effectiveMin + STEP))}
                      className="p-1 rounded-lg hover:bg-slate-100 transition-colors"><ChevronDown className="w-4 h-4 text-slate-600" /></button>
                  </div>
                  <div className="w-px h-12 bg-slate-200" />
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="font-medium text-slate-600 mb-1">Mín</span>
                    <button onClick={() => setYMin(e => Math.min((e ?? autoMin) + STEP, effectiveMax - STEP))}
                      className="p-1 rounded-lg hover:bg-slate-100 transition-colors"><ChevronUp className="w-4 h-4 text-slate-600" /></button>
                    <span className="font-bold text-slate-700 w-10 text-center">{effectiveMin}</span>
                    <button onClick={() => setYMin(e => (e ?? autoMin) - STEP)}
                      className="p-1 rounded-lg hover:bg-slate-100 transition-colors"><ChevronDown className="w-4 h-4 text-slate-600" /></button>
                  </div>
                  <div className="w-px h-12 bg-slate-200" />
                  <button onClick={() => { setYMin(null); setYMax(null); }}
                    className="flex flex-col items-center gap-1 p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-teal-600" title="Restablecer escala automática">
                    <RotateCcw className="w-4 h-4" />
                    <span className="text-xs">Auto</span>
                  </button>
                </div>
              </div>

              {/* Líneas ocultas por escala */}
              {selectedVars.length > visibleVars.length && (
                <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2 mb-3">
                  ⚠ {selectedVars.filter(v => !visibleVars.find(vv => vv.key === v.key)).map(v => v.label).join(", ")} fuera del rango visible — ajusta la escala para verlas.
                </p>
              )}

              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} domain={[effectiveMin, effectiveMax]} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {visibleVars.map(v => (
                    <Line
                      key={v.key}
                      type="monotone"
                      dataKey={v.label}
                      stroke={v.color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}