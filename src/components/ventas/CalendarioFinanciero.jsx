import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRegional } from "@/lib/RegionalContext";
import { fmtMonto } from "@/utils/formatDate";

const DAYS_BASE = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

const PRIMER_DIA_MAP = {
  "Domingo": 0, "Lunes": 1, "Martes": 2, "Miércoles": 3,
  "Jueves": 4, "Viernes": 5, "Sábado": 6,
};

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function getTodayStr(zonaHoraria) {
  if (!zonaHoraria) return toDateStr(new Date());
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: zonaHoraria, year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
  } catch { return toDateStr(new Date()); }
}

function parseDateLocal(str) {
  // Parse YYYY-MM-DD as local date (no UTC shift)
  if (!str) return null;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getMonthDates(base, weekStart = 0) {
  const year = base.getFullYear(), month = base.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const dates = [];
  for (let i = 0; i < startOffset; i++) {
    const d = new Date(first); d.setDate(d.getDate() - (startOffset - i));
    dates.push({ date: d, outside: true });
  }
  for (let i = 1; i <= daysInMonth; i++) dates.push({ date: new Date(year, month, i), outside: false });
  while (dates.length % 7 !== 0) {
    const d = new Date(dates[dates.length-1].date); d.setDate(d.getDate()+1);
    dates.push({ date: d, outside: true });
  }
  return dates;
}

function getWeekDates(base, weekStart = 0) {
  const d = new Date(base);
  const diff = (d.getDay() - weekStart + 7) % 7;
  d.setDate(d.getDate() - diff);
  return Array.from({ length: 7 }, (_, i) => { const dd = new Date(d); dd.setDate(d.getDate()+i); return dd; });
}

function getYearWeeks(year) {
  // Returns months with totals for annual view
  return Array.from({ length: 12 }, (_, m) => new Date(year, m, 1));
}

function DayCell({ date, outside, data, fmt, todayStr }) {
  const ds = toDateStr(date);
  const isFuture = ds > todayStr;
  const isToday = ds === todayStr;
  const { fac, gas, pag } = data || { fac: 0, gas: 0, pag: 0 };
  const bal = fac - gas;

  return (
    <div className={`min-h-[90px] p-1.5 border-r border-b border-slate-100 flex flex-col
      ${outside ? "bg-slate-50/60" : "bg-white"}
      ${isToday ? "ring-1 ring-inset ring-teal-400" : ""}
    `}>
      <div className={`text-xs font-bold mb-1 w-6 h-6 flex items-center justify-center rounded-full shrink-0
        ${isToday ? "bg-teal-500 text-white" : outside ? "text-slate-300" : "text-slate-600"}
      `}>
        {date.getDate()}
      </div>
      {!isFuture && !outside && (
        <div className="space-y-0.5 flex-1">
          <div className="flex items-center justify-between text-[10px] leading-tight">
            <span className="font-bold text-teal-600">FAC</span>
            <span className="text-teal-700 font-semibold truncate ml-1">{fac > 0 ? fmt(fac) : <span className="text-slate-300">—</span>}</span>
          </div>
          <div className="flex items-center justify-between text-[10px] leading-tight">
            <span className="font-bold text-red-500">GAS</span>
            <span className="text-red-600 font-semibold truncate ml-1">{gas > 0 ? fmt(gas) : <span className="text-slate-300">—</span>}</span>
          </div>
          <div className="flex items-center justify-between text-[10px] leading-tight border-t border-slate-100 pt-0.5">
            <span className={`font-bold ${bal >= 0 ? "text-emerald-600" : "text-orange-500"}`}>BAL</span>
            <span className={`font-semibold truncate ml-1 ${bal >= 0 ? "text-emerald-700" : "text-orange-600"}`}>{fmt(bal)}</span>
          </div>
          <div className="flex items-center justify-between text-[10px] leading-tight">
            <span className="font-bold text-purple-500">PAG</span>
            <span className="text-purple-700 font-semibold truncate ml-1">{pag > 0 ? fmt(pag) : <span className="text-slate-300">—</span>}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CalendarioFinanciero({ facturas = [], gastos = [], transacciones = [] }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n || 0, regionalConfig);
  const [view, setView] = useState("mes");
  const [base, setBase] = useState(new Date());

  const zonaHoraria = regionalConfig?.zona_horaria || "America/Bogota";
  const todayStr = getTodayStr(zonaHoraria);
  const weekStart = PRIMER_DIA_MAP[regionalConfig?.primer_dia_semana] ?? 0;
  const DAYS = Array.from({ length: 7 }, (_, i) => DAYS_BASE[(i + weekStart) % 7]);

  // Build daily index
  const dailyData = useMemo(() => {
    const map = {};
    const add = (map, key, field, val) => {
      if (!map[key]) map[key] = { fac: 0, gas: 0, pag: 0 };
      map[key][field] = (map[key][field] || 0) + (val || 0);
    };
    // Slice to first 10 chars gives YYYY-MM-DD; never parse as Date to avoid UTC shift
    facturas.forEach(f => {
      const d = (f.fecha_emision || f.fecha || f.created_date || "").slice(0, 10);
      if (d) add(map, d, "fac", f.total);
    });
    gastos.forEach(g => {
      const d = (g.fecha || g.created_date || "").slice(0, 10);
      if (d) add(map, d, "gas", g.valor || 0);
    });
    transacciones.forEach(t => {
      const d = (t.fecha || t.created_date || "").slice(0, 10);
      if (d) add(map, d, "pag", t.monto);
    });
    return map;
  }, [facturas, gastos, transacciones]);

  const navigate = (dir) => {
    const d = new Date(base);
    if (view === "mes") d.setMonth(d.getMonth() + dir);
    else if (view === "semana") d.setDate(d.getDate() + dir * 7);
    else d.setFullYear(d.getFullYear() + dir);
    setBase(d);
  };

  const title = () => {
    if (view === "mes") return `${MONTHS[base.getMonth()]} ${base.getFullYear()}`;
    if (view === "semana") {
      const w = getWeekDates(base, weekStart);
      return `${w[0].getDate()} ${MONTHS[w[0].getMonth()]} — ${w[6].getDate()} ${MONTHS[w[6].getMonth()]} ${w[6].getFullYear()}`;
    }
    return `${base.getFullYear()}`;
  };

  // Aggregate by month for annual view
  const monthlyData = useMemo(() => {
    if (view !== "anual") return [];
    return Array.from({ length: 12 }, (_, m) => {
      const year = base.getFullYear();
      let fac = 0, gas = 0, pag = 0;
      Object.entries(dailyData).forEach(([ds, v]) => {
        const dt = parseDateLocal(ds);
        if (dt && dt.getFullYear() === year && dt.getMonth() === m) {
          fac += v.fac; gas += v.gas; pag += v.pag;
        }
      });
      return { month: MONTHS[m], fac, gas, pag, bal: fac - gas };
    });
  }, [dailyData, base, view]);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <h3 className="font-semibold text-slate-700 flex items-center gap-2">📅 Calendario Financiero</h3>
        <div className="flex items-center gap-2">
          {/* View switcher */}
          <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1">
            {["semana","mes","anual"].map(v => (
              <button key={v} onClick={() => setView(v)}
                className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${view === v ? "bg-white shadow text-teal-700" : "text-slate-500 hover:text-slate-700"}`}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          {/* Navigation */}
          <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-slate-100"><ChevronLeft className="w-4 h-4 text-slate-500" /></button>
          <span className="text-sm font-semibold text-slate-700 min-w-[160px] text-center">{title()}</span>
          <button onClick={() => navigate(1)} className="p-1.5 rounded-lg hover:bg-slate-100"><ChevronRight className="w-4 h-4 text-slate-500" /></button>
          <button onClick={() => setBase(new Date())} className="px-2 py-1 text-xs bg-slate-100 rounded-lg text-slate-600 hover:bg-slate-200">Hoy</button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex gap-4 mb-3 text-[10px] flex-wrap">
        <span className="flex items-center gap-1"><span className="font-bold text-teal-600">FAC</span> Facturado</span>
        <span className="flex items-center gap-1"><span className="font-bold text-red-500">GAS</span> Gastos</span>
        <span className="flex items-center gap-1"><span className="font-bold text-emerald-600">BAL</span> Balance</span>
        <span className="flex items-center gap-1"><span className="font-bold text-purple-500">PAG</span> Pagos</span>
      </div>

      {/* Weekly view */}
      {view === "semana" && (() => {
        const week = getWeekDates(base);
        return (
          <div className="grid grid-cols-7 border-l border-t border-slate-100 rounded-xl overflow-hidden">
            {DAYS.map(d => <div key={d} className="text-center py-2 text-xs font-semibold text-slate-500 bg-slate-50 border-r border-b border-slate-100">{d}</div>)}
            {week.map((date, i) => (
              <DayCell key={i} date={date} outside={false} data={dailyData[toDateStr(date)]} fmt={fmt} todayStr={todayStr} />
            ))}
          </div>
        );
      })()}

      {/* Monthly view */}
      {view === "mes" && (() => {
        const dates = getMonthDates(base, weekStart);
        return (
          <div className="border-l border-t border-slate-100 rounded-xl overflow-hidden">
            <div className="grid grid-cols-7">
              {DAYS.map(d => <div key={d} className="text-center py-2 text-xs font-semibold text-slate-500 bg-slate-50 border-r border-b border-slate-100">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {dates.map(({ date, outside }, i) => (
                <DayCell key={i} date={date} outside={outside} data={dailyData[toDateStr(date)]} fmt={fmt} todayStr={todayStr} />
              ))}
            </div>
          </div>
        );
      })()}

      {/* Annual view */}
      {view === "anual" && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {["Mes","Facturado","Gastos","Balance","Pagos"].map(h => (
                  <th key={h} className="text-left pb-2 px-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {monthlyData.map((m, i) => (
                <tr key={m.month} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-medium text-slate-700">{m.month}</td>
                  <td className="py-2.5 px-3 text-teal-700 font-semibold">{m.fac > 0 ? fmt(m.fac) : <span className="text-slate-300">—</span>}</td>
                  <td className="py-2.5 px-3 text-red-600 font-semibold">{m.gas > 0 ? fmt(m.gas) : <span className="text-slate-300">—</span>}</td>
                  <td className={`py-2.5 px-3 font-bold ${m.bal >= 0 ? "text-emerald-600" : "text-orange-600"}`}>{(m.fac > 0 || m.gas > 0) ? fmt(m.bal) : <span className="text-slate-300">—</span>}</td>
                  <td className="py-2.5 px-3 text-purple-700 font-semibold">{m.pag > 0 ? fmt(m.pag) : <span className="text-slate-300">—</span>}</td>
                </tr>
              ))}
              {/* Totals */}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                <td className="py-2.5 px-3 text-slate-700">Total</td>
                <td className="py-2.5 px-3 text-teal-700">{fmt(monthlyData.reduce((s,m)=>s+m.fac,0))}</td>
                <td className="py-2.5 px-3 text-red-600">{fmt(monthlyData.reduce((s,m)=>s+m.gas,0))}</td>
                <td className={`py-2.5 px-3 ${monthlyData.reduce((s,m)=>s+m.bal,0) >= 0 ? "text-emerald-600" : "text-orange-600"}`}>{fmt(monthlyData.reduce((s,m)=>s+m.bal,0))}</td>
                <td className="py-2.5 px-3 text-purple-700">{fmt(monthlyData.reduce((s,m)=>s+m.pag,0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}