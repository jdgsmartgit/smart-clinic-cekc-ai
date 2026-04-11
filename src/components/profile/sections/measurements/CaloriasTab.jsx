import { motion } from "framer-motion";
import { Flame, TrendingDown, TrendingUp, Zap } from "lucide-react";

const ACTIVITY_FACTORS = {
  "Sedentario": 1.2,
  "Ligero (ejercicio 1-3 días/semana)": 1.375,
  "Moderado (ejercicio 3-5 días/semana)": 1.55,
  "Intenso (ejercicio 6-7 días/semana)": 1.725,
  "Muy intenso (atleta)": 1.9,
};

function StatCard({ icon, label, value, unit, subtitle, color = "teal", big = false }) {
  const colors = {
    teal: { bg: "bg-teal-50", text: "text-teal-700", val: "text-teal-800" },
    purple: { bg: "bg-purple-50", text: "text-purple-600", val: "text-purple-800" },
    green: { bg: "bg-green-50", text: "text-green-600", val: "text-green-800" },
    orange: { bg: "bg-orange-50", text: "text-orange-600", val: "text-orange-800" },
  };
  const c = colors[color] || colors.teal;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${c.bg} rounded-2xl p-5 border border-white shadow-sm`}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xl">{icon}</span>
        <span className={`font-semibold text-sm ${c.text}`}>{label}</span>
      </div>
      <p className={`${big ? "text-4xl" : "text-3xl"} font-black ${c.val} mt-2`}>
        {value} <span className="text-base font-normal">{unit}</span>
      </p>
      {subtitle && <p className="text-xs text-slate-500 mt-2 leading-relaxed">{subtitle}</p>}
    </motion.div>
  );
}

export default function CaloriasTab({ latest, sex }) {
  if (!latest || !latest.weight || !latest.height) {
    return (
      <div className="text-center py-20 text-slate-400">
        <div className="text-5xl mb-3">🔥</div>
        <p>Registra peso y talla para calcular las calorías.</p>
      </div>
    );
  }

  // Estimate age from patient props if available
  const age = latest._age || 30; // fallback 30
  const activityKey = latest._activity || "Sedentario";
  const factor = ACTIVITY_FACTORS[activityKey] || 1.2;

  // Harris-Benedict revised (Mifflin-St Jeor variant)
  let tmb;
  if (sex === "Femenino") {
    tmb = 10 * latest.weight + 6.25 * latest.height - 5 * age - 161;
  } else {
    tmb = 10 * latest.weight + 6.25 * latest.height - 5 * age + 5;
  }
  tmb = Math.round(tmb);
  const tdee = Math.round(tmb * factor);
  const adelgazar = Math.round(tdee * 0.85);
  const ganarPeso = Math.round(tdee * 1.15);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-bold text-slate-800 text-lg">Resultados Harris-Benedict</h3>
        <p className="text-sm text-slate-500">Estimaciones calóricas basadas en tu metabolismo y nivel de actividad</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard
          icon="⚡"
          label="Tasa Metabólica Basal (TMB)"
          value={`${tmb.toLocaleString("es-CO")}`}
          unit="kcal/día"
          subtitle="Energía mínima que tu cuerpo necesita para mantener sus funciones vitales en reposo."
          color="purple"
        />
        <StatCard
          icon="🔥"
          label="Consumo Total de Energía Diaria (TDEE)"
          value={`${tdee.toLocaleString("es-CO")}`}
          unit="kcal/día"
          subtitle="Energía total que gastas al día según tu TMB y nivel de actividad física."
          color="teal"
        />
      </div>

      <div>
        <h4 className="font-semibold text-slate-700 mb-3">Objetivos Calóricos</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <StatCard
            icon="🥗"
            label="Para Adelgazar"
            value={`${adelgazar.toLocaleString("es-CO")}`}
            unit="kcal/día"
            subtitle="Ingesta calórica aproximada para perder peso de forma progresiva y saludable (déficit del 15%)."
            color="green"
          />
          <StatCard
            icon="💪"
            label="Para Ganar Peso"
            value={`${ganarPeso.toLocaleString("es-CO")}`}
            unit="kcal/día"
            subtitle="Ingesta calórica aproximada para incrementar tu masa corporal de manera progresiva (superávit del 15%)."
            color="orange"
          />
        </div>
      </div>

      <div className="bg-slate-50 rounded-2xl p-4 text-sm text-slate-500 border border-slate-100">
        <p className="font-semibold text-slate-700 mb-1">ℹ️ Nota</p>
        <p>Los cálculos se basan en la fórmula de Harris-Benedict (Mifflin-St Jeor) con los datos de la última medición registrada. 
        El nivel de actividad física afecta directamente el TDEE. Registra el nivel de actividad para obtener resultados más precisos.</p>
      </div>
    </div>
  );
}