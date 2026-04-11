import { useState } from "react";
import { motion } from "framer-motion";
import { base44 } from "@/api/base44Client";
import { Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/* ── Gauge SVG ─────────────────────────────────────────── */
function GaugeChart({ value, min, max, segments, unit = "" }) {
  const pct = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const angle = -180 + pct * 180; // -180 (left) → 0 (right)

  const R = 70, cx = 90, cy = 90;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const arcPath = (startDeg, endDeg, r) => {
    const s = { x: cx + r * Math.cos(toRad(startDeg)), y: cy + r * Math.sin(toRad(startDeg)) };
    const e = { x: cx + r * Math.cos(toRad(endDeg)), y: cy + r * Math.sin(toRad(endDeg)) };
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  };

  // Build colored arcs from segments
  const totalRange = max - min;
  let paths = [];
  segments.forEach(({ from, to, color }) => {
    const startPct = (from - min) / totalRange;
    const endPct = (to - min) / totalRange;
    const startDeg = -180 + startPct * 180;
    const endDeg = -180 + endPct * 180;
    paths.push({ path: arcPath(startDeg, endDeg, R), color });
  });

  // Needle
  const needleRad = toRad(angle);
  const nx = cx + (R - 10) * Math.cos(needleRad);
  const ny = cy + (R - 10) * Math.sin(needleRad);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 180 100" className="w-40 h-24">
        {/* BG track */}
        <path d={arcPath(-180, 0, R)} fill="none" stroke="#e2e8f0" strokeWidth="12" strokeLinecap="butt" />
        {/* Colored segments */}
        {paths.map((p, i) => (
          <path key={i} d={p.path} fill="none" stroke={p.color} strokeWidth="12" strokeLinecap="butt" />
        ))}
        {/* Needle */}
        <motion.line
          x1={cx} y1={cy}
          x2={nx} y2={ny}
          stroke="#1e293b" strokeWidth="3" strokeLinecap="round"
          initial={{ rotate: -180, originX: cx, originY: cy }}
          animate={{ rotate: 0 }}
          transition={{ duration: 0 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />
        <circle cx={cx} cy={cy} r="5" fill="#1e293b" />
        {/* Center value */}
        <text x={cx} y={cy - 15} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#1e293b">
          {value}{unit}
        </text>
      </svg>
    </div>
  );
}

/* ── Scale row ─────────────────────────────────────────── */
function ScaleRow({ segments, value, unit = "" }) {
  return (
    <div className="w-full space-y-1">
      <div className="flex rounded-lg overflow-hidden h-3">
        {segments.map((s, i) => (
          <div key={i} style={{ background: s.color, flex: s.to - s.from }} />
        ))}
      </div>
      <div className="flex text-[10px] text-slate-400 justify-between">
        {segments.map((s, i) => (
          <span key={i} style={{ flex: s.to - s.from, textAlign: "center" }}>{s.label}</span>
        ))}
      </div>
    </div>
  );
}

/* ── Risk Card ─────────────────────────────────────────── */
function RiskCard({ title, value, type, sex }) {
  const [risks, setRisks] = useState(null);
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    const res = await base44.integrations.Core.InvokeLLM({
      prompt: `Paciente con ${type} = ${value} (sexo: ${sex}). Lista 3-4 riesgos de salud específicos asociados a este valor. Sé conciso, clínico y directo. Devuelve un array JSON de strings.`,
      response_json_schema: { type: "object", properties: { risks: { type: "array", items: { type: "string" } } } }
    });
    setRisks(res.risks || []);
    setLoading(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-red-50 border border-red-100 rounded-2xl p-4"
    >
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-4 h-4 text-red-500" />
        <h4 className="font-semibold text-red-700 text-sm">{title}</h4>
      </div>
      {!risks && !loading && (
        <Button size="sm" variant="outline" onClick={generate} className="border-red-200 text-red-600 hover:bg-red-100 text-xs rounded-xl">
          Generar riesgos con IA
        </Button>
      )}
      {loading && <div className="flex items-center gap-2 text-xs text-red-500"><Loader2 className="w-3 h-3 animate-spin" /> Generando...</div>}
      {risks && (
        <ul className="space-y-1.5">
          {risks.map((r, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-red-700">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400 mt-1.5 shrink-0" />
              {r}
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

/* ── Result Card ───────────────────────────────────────── */
function ResultCard({ icon, title, value, unit, category, categoryColor, segments, min, max, interpretation }) {
  if (value === null || value === undefined) return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 flex items-center justify-center text-slate-300 text-sm min-h-[300px]">
      Sin datos suficientes
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-slate-100 p-5 flex flex-col gap-4"
    >
      <div className="flex items-center gap-2">
        <span className="text-xl">{icon}</span>
        <h3 className="font-bold text-slate-700">{title}</h3>
      </div>
      <div className="text-center">
        <p className="text-4xl font-black text-slate-800">{value}<span className="text-lg font-normal text-slate-500 ml-1">{unit}</span></p>
        <span className={`inline-block mt-1 px-3 py-0.5 rounded-full text-xs font-semibold ${categoryColor}`}>{category}</span>
      </div>
      <GaugeChart value={value} min={min} max={max} segments={segments} unit={unit} />
      <ScaleRow segments={segments} value={value} unit={unit} />
      {interpretation && (
        <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-700 block mb-1">Interpretación</span>
          {interpretation}
        </div>
      )}
    </motion.div>
  );
}

/* ── Helpers ───────────────────────────────────────────── */
const IMC_SEGS = [
  { from: 10, to: 18.5, color: "#93c5fd", label: "Bajo peso" },
  { from: 18.5, to: 25, color: "#4ade80", label: "Normal" },
  { from: 25, to: 30, color: "#fde68a", label: "Sobrepeso" },
  { from: 30, to: 35, color: "#fb923c", label: "Ob. I" },
  { from: 35, to: 40, color: "#f87171", label: "Ob. II" },
  { from: 40, to: 50, color: "#dc2626", label: "Ob. III" },
];
const ICC_SEGS_F = [
  { from: 0.5, to: 0.80, color: "#4ade80", label: "Bajo" },
  { from: 0.80, to: 0.85, color: "#fde68a", label: "Moderado" },
  { from: 0.85, to: 1.5, color: "#f87171", label: "Alto" },
];
const ICC_SEGS_M = [
  { from: 0.5, to: 0.95, color: "#4ade80", label: "Bajo" },
  { from: 0.95, to: 1.0, color: "#fde68a", label: "Moderado" },
  { from: 1.0, to: 1.5, color: "#f87171", label: "Alto" },
];
const FAT_SEGS_F = [
  { from: 5, to: 13, color: "#93c5fd", label: "Esencial" },
  { from: 13, to: 20, color: "#4ade80", label: "Atlético" },
  { from: 20, to: 24, color: "#34d399", label: "Fitness" },
  { from: 24, to: 31, color: "#fde68a", label: "Normal" },
  { from: 31, to: 38, color: "#fb923c", label: "Sobrepeso" },
  { from: 38, to: 55, color: "#f87171", label: "Obesidad" },
];
const FAT_SEGS_M = [
  { from: 2, to: 5, color: "#93c5fd", label: "Esencial" },
  { from: 5, to: 13, color: "#4ade80", label: "Atlético" },
  { from: 13, to: 17, color: "#34d399", label: "Fitness" },
  { from: 17, to: 24, color: "#fde68a", label: "Normal" },
  { from: 24, to: 30, color: "#fb923c", label: "Sobrepeso" },
  { from: 30, to: 55, color: "#f87171", label: "Obesidad" },
];
const MUS_SEGS_F = [
  { from: 10, to: 30, color: "#f87171", label: "Bajo" },
  { from: 30, to: 35, color: "#fde68a", label: "Normal" },
  { from: 35, to: 40, color: "#4ade80", label: "Bueno" },
  { from: 40, to: 65, color: "#34d399", label: "Alto" },
];
const MUS_SEGS_M = [
  { from: 10, to: 33, color: "#f87171", label: "Bajo" },
  { from: 33, to: 39, color: "#fde68a", label: "Normal" },
  { from: 39, to: 44, color: "#4ade80", label: "Bueno" },
  { from: 44, to: 70, color: "#34d399", label: "Alto" },
];

const IMC_INTERP = {
  "Bajo peso": "IMC por debajo del rango saludable. Puede indicar desnutrición o pérdida de masa muscular.",
  "Normal": "Peso saludable acorde a la talla. Buen equilibrio entre masa grasa y muscular.",
  "Sobrepeso": "Exceso de peso moderado. Se recomienda ajustar hábitos alimentarios y actividad física.",
  "Obesidad grado I": "Obesidad leve. Riesgo cardiovascular y metabólico elevado.",
  "Obesidad grado II": "Obesidad moderada. Se requiere intervención terapéutica inmediata.",
  "Obesidad grado III": "Obesidad severa. Alto riesgo de complicaciones graves de salud.",
};
const ICC_INTERP = {
  "Bajo riesgo": "Distribución de grasa corporal saludable. Bajo riesgo cardiovascular.",
  "Riesgo moderado": "Acumulación central de grasa moderada. Vigilar y ajustar hábitos.",
  "Alto riesgo": "Distribución central de grasa elevada. Riesgo cardiovascular significativo.",
};
const FAT_INTERP = {
  "Grasa esencial": "Nivel mínimo de grasa necesaria para funciones vitales.",
  "Atlético": "Nivel de grasa propio de deportistas de alto rendimiento.",
  "Fitness": "Excelente composición corporal con buen tono muscular.",
  "Normal": "Composición corporal dentro de rangos saludables.",
  "Sobrepeso": "Exceso de grasa corporal. Riesgo metabólico moderado.",
  "Obesidad": "Alto porcentaje de grasa. Requiere intervención dietética y actividad física.",
};
const MUS_INTERP = {
  "Bajo": "Masa muscular por debajo de lo esperado. Riesgo de sarcopenia.",
  "Normal": "Masa muscular dentro del rango saludable.",
  "Bueno": "Buena masa muscular que favorece el metabolismo basal.",
  "Alto": "Excelente masa muscular. Indica buen estado físico.",
};

export default function ResultadosTab({ latest, sex }) {
  if (!latest) return (
    <div className="text-center py-20 text-slate-400">
      <div className="text-5xl mb-3">📊</div>
      <p>No hay mediciones registradas aún</p>
    </div>
  );

  const isFemale = sex === "Femenino";

  const imc = latest.weight && latest.height
    ? parseFloat((latest.weight / Math.pow(latest.height / 100, 2)).toFixed(1)) : null;
  const imcCat = imc
    ? imc < 18.5 ? "Bajo peso" : imc < 25 ? "Normal" : imc < 30 ? "Sobrepeso"
      : imc < 35 ? "Obesidad grado I" : imc < 40 ? "Obesidad grado II" : "Obesidad grado III"
    : null;
  const imcColor = imc
    ? imc < 18.5 ? "bg-blue-100 text-blue-700" : imc < 25 ? "bg-green-100 text-green-700"
      : imc < 30 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"
    : "";

  const icc = latest.abdomen_mid && latest.hip
    ? parseFloat((latest.abdomen_mid / latest.hip).toFixed(2)) : null;
  const iccSegs = isFemale ? ICC_SEGS_F : ICC_SEGS_M;
  const iccCat = icc
    ? (isFemale ? (icc < 0.80 ? "Bajo riesgo" : icc <= 0.85 ? "Riesgo moderado" : "Alto riesgo")
      : (icc < 0.95 ? "Bajo riesgo" : icc <= 1.0 ? "Riesgo moderado" : "Alto riesgo"))
    : null;
  const iccColor = iccCat === "Bajo riesgo" ? "bg-green-100 text-green-700"
    : iccCat === "Riesgo moderado" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700";

  const fat = latest.body_fat_percentage;
  const fatSegs = isFemale ? FAT_SEGS_F : FAT_SEGS_M;
  const fatCat = fat
    ? (isFemale
      ? (fat <= 13 ? "Grasa esencial" : fat <= 20 ? "Atlético" : fat <= 24 ? "Fitness" : fat <= 31 ? "Normal" : fat <= 38 ? "Sobrepeso" : "Obesidad")
      : (fat <= 5 ? "Grasa esencial" : fat <= 13 ? "Atlético" : fat <= 17 ? "Fitness" : fat <= 24 ? "Normal" : fat <= 30 ? "Sobrepeso" : "Obesidad"))
    : null;
  const fatColor = fatCat === "Normal" || fatCat === "Atlético" || fatCat === "Fitness" || fatCat === "Grasa esencial"
    ? "bg-green-100 text-green-700" : fatCat === "Sobrepeso" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700";

  const muscle = latest.muscle_mass_percentage;
  const musSegs = isFemale ? MUS_SEGS_F : MUS_SEGS_M;
  const musCat = muscle
    ? (isFemale
      ? (muscle < 30 ? "Bajo" : muscle <= 35 ? "Normal" : muscle <= 40 ? "Bueno" : "Alto")
      : (muscle < 33 ? "Bajo" : muscle <= 39 ? "Normal" : muscle <= 44 ? "Bueno" : "Alto"))
    : null;
  const musColor = musCat === "Bajo" ? "bg-red-100 text-red-700"
    : musCat === "Normal" ? "bg-yellow-100 text-yellow-700" : "bg-green-100 text-green-700";

  const cards = [
    {
      icon: "⚖️", title: "Índice de Masa Corporal (IMC)",
      value: imc, unit: "", category: imcCat, categoryColor: imcColor,
      segments: IMC_SEGS, min: 10, max: 50,
      interpretation: IMC_INTERP[imcCat],
      riskTitle: "Riesgos IMC", riskType: "IMC",
    },
    {
      icon: "🫀", title: "Índice Cintura-Cadera (ICC)",
      value: icc, unit: "", category: iccCat, categoryColor: iccColor,
      segments: iccSegs, min: 0.5, max: 1.5,
      interpretation: ICC_INTERP[iccCat],
      riskTitle: "Riesgos ICC", riskType: "ICC",
    },
    {
      icon: "🧈", title: "Porcentaje de Grasa Corporal",
      value: fat, unit: "%", category: fatCat, categoryColor: fatColor,
      segments: fatSegs, min: isFemale ? 5 : 2, max: 55,
      interpretation: FAT_INTERP[fatCat],
      riskTitle: "Riesgos % Grasa", riskType: "% de grasa corporal",
    },
    {
      icon: "💪", title: "% Masa Muscular",
      value: muscle, unit: "%", category: musCat, categoryColor: musColor,
      segments: musSegs, min: 10, max: isFemale ? 65 : 70,
      interpretation: MUS_INTERP[musCat],
      riskTitle: "Riesgos % Músculo", riskType: "% de masa muscular",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c, i) => (
          <ResultCard key={i} {...c} />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c, i) => (
          c.value !== null && c.value !== undefined
            ? <RiskCard key={i} title={c.riskTitle} value={c.value} type={c.riskType} sex={sex} />
            : <div key={i} className="bg-slate-50 rounded-2xl p-4 text-center text-slate-300 text-xs">Sin datos</div>
        ))}
      </div>
    </div>
  );
}