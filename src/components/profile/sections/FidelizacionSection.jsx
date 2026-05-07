import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

export default function FidelizacionSection({ patientId }) {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const { data: facturas = [] } = useQuery({
    queryKey: ["facturas_fidelizacion", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: citas = [] } = useQuery({
    queryKey: ["citas_fidelizacion", patientId],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: configs = [] } = useQuery({ queryKey: ["config_fidelizacion"], queryFn: () => base44.entities.ConfigFidelizacion.list() });
  const { data: beneficiosDB = [] } = useQuery({ queryKey: ["beneficios_fidelizacion"], queryFn: () => base44.entities.BeneficioFidelizacion.list("orden") });
  const { data: rangosDB = [] } = useQuery({ queryKey: ["rangos_fidelizacion"], queryFn: () => base44.entities.RangoFidelizacion.list("orden") });

  const config = configs[0];
  const montoPorPunto = config?.monto_por_punto || 1000;
  const puntosPorMonto = config?.puntos_por_monto || 1;
  const mensajeAcumulacion = config?.mensaje_acumulacion || `Ganas ${puntosPorMonto} punto${puntosPorMonto !== 1 ? "s" : ""} por cada ${fmt(montoPorPunto)} pagados.`;

  // Cálculo de puntos dinámico
  const totalPagado = facturas.reduce((s, f) => s + Math.max(0, (f.total || 0) - (f.saldo || 0)), 0);
  const puntos = Math.floor((totalPagado / montoPorPunto) * puntosPorMonto);

  // Beneficios y rangos desde BD, con fallback a hardcoded
  const BENEFICIOS_DEFAULT = [
    { puntos_requeridos: 100, nombre: "Descuento 5%", icono: "🎁", descripcion: "En su próximo tratamiento" },
    { puntos_requeridos: 250, nombre: "Sesión gratis", icono: "✨", descripcion: "Una sesión complementaria" },
    { puntos_requeridos: 500, nombre: "Kit de productos", icono: "💝", descripcion: "Kit de cuidado en casa" },
  ];
  const beneficios = beneficiosDB.filter(b => b.activo !== false).length > 0 ? beneficiosDB.filter(b => b.activo !== false) : BENEFICIOS_DEFAULT;
  const rangos = rangosDB.filter(r => r.activo !== false);

  const proximoBeneficio = beneficios.find(b => (b.puntos_requeridos ?? b.puntos) > puntos);
  const ultimoBeneficio = [...beneficios].reverse().find(b => puntos >= (b.puntos_requeridos ?? b.puntos));

  // Rango actual
  const rangoActual = rangos.length > 0
    ? [...rangos].reverse().find(r => puntos >= r.puntos_minimos)
    : null;

  const citasCompletadas = citas.filter(c => c.estado === "Completada").length;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Fidelización ⭐</h2>
          <p className="text-sm text-slate-500 mt-1">Historial de puntos y beneficios del paciente</p>
        </div>
        {rangoActual && (
          <span className="text-sm px-4 py-1.5 rounded-full font-semibold shadow-sm" style={{ backgroundColor: rangoActual.color + "22", color: rangoActual.color, border: `1px solid ${rangoActual.color}44` }}>
            {rangoActual.icono} {rangoActual.nombre}
          </span>
        )}
      </div>

      {/* Tarjeta principal de puntos */}
      <div className="bg-gradient-to-br from-amber-400 to-rose-400 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium opacity-80 uppercase mb-1">Puntos acumulados</p>
            <p className="text-5xl font-black">{puntos}</p>
            <p className="text-sm opacity-80 mt-1">puntos ✨</p>
            {rangoActual && (
              <span className="mt-2 inline-block text-xs bg-white/20 rounded-full px-3 py-1 font-medium">
                {rangoActual.icono} {rangoActual.nombre}
              </span>
            )}
          </div>
          <div className="text-right space-y-2">
            <div className="bg-white/20 rounded-xl p-3 text-center min-w-[90px]">
              <p className="text-2xl font-bold">{citasCompletadas}</p>
              <p className="text-xs opacity-80">citas completadas</p>
            </div>
          </div>
        </div>

        {proximoBeneficio && (
          <div className="mt-5">
            <div className="flex justify-between text-xs mb-1 opacity-90">
              <span>Progreso hacia: {proximoBeneficio.nombre ?? proximoBeneficio.label}</span>
              <span>{Math.round((puntos / (proximoBeneficio.puntos_requeridos ?? proximoBeneficio.puntos)) * 100)}%</span>
            </div>
            <div className="bg-white/20 rounded-full h-2.5">
              <div
                className="bg-white h-2.5 rounded-full transition-all"
                style={{ width: `${Math.min(100, (puntos / (proximoBeneficio.puntos_requeridos ?? proximoBeneficio.puntos)) * 100)}%` }}
              />
            </div>
            <p className="text-xs opacity-70 mt-1">
              Faltan {(proximoBeneficio.puntos_requeridos ?? proximoBeneficio.puntos) - puntos} puntos para el siguiente beneficio
            </p>
          </div>
        )}
      </div>

      {/* Estadísticas */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-100 p-4 text-center shadow-sm">
          <p className="text-2xl font-bold text-teal-600">{facturas.length}</p>
          <p className="text-xs text-slate-500 mt-1">Facturas</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-4 text-center shadow-sm">
          <p className="text-lg font-bold text-slate-700">{fmt(totalPagado)}</p>
          <p className="text-xs text-slate-500 mt-1">Total pagado</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-100 p-4 text-center shadow-sm">
          <p className="text-2xl font-bold text-amber-500">{puntos}</p>
          <p className="text-xs text-slate-500 mt-1">Puntos</p>
        </div>
      </div>

      {/* Rangos disponibles */}
      {rangos.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Clasificación del programa</p>
          <div className="flex flex-wrap gap-2">
            {rangos.map(r => {
              const activo = puntos >= r.puntos_minimos && (r.puntos_maximos === 0 || puntos <= r.puntos_maximos);
              return (
                <span key={r.id} className={`text-xs px-3 py-1.5 rounded-full font-semibold transition-opacity ${!activo ? "opacity-40" : ""}`}
                  style={{ backgroundColor: r.color + "22", color: r.color, border: `1px solid ${r.color}44` }}>
                  {r.icono} {r.nombre} ({r.puntos_minimos}{r.puntos_maximos > 0 ? `–${r.puntos_maximos}` : "+"} pts)
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Beneficios */}
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Beneficios del programa</p>
        <div className="space-y-3">
          {beneficios.map(b => {
            const ptsReq = b.puntos_requeridos ?? b.puntos;
            const desbloqueado = puntos >= ptsReq;
            return (
              <div key={ptsReq} className={`bg-white rounded-xl p-4 border flex items-center gap-4 shadow-sm transition-opacity ${desbloqueado ? "border-amber-300" : "border-slate-100 opacity-60"}`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 ${desbloqueado ? "bg-amber-50" : "bg-slate-50"}`}>
                  {b.icono ?? b.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-700">{b.nombre ?? b.label}</p>
                  <p className="text-xs text-slate-400">{b.descripcion}</p>
                  <p className="text-xs text-amber-600 font-medium mt-0.5">{ptsReq} puntos requeridos</p>
                </div>
                {desbloqueado ? (
                  <span className="text-xs bg-green-100 text-green-700 rounded-full px-3 py-1 font-semibold shrink-0">¡Disponible!</span>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">Faltan {ptsReq - puntos} pts</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cómo funciona */}
      <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
        <p className="text-sm font-medium text-amber-800 mb-1">💡 ¿Cómo se acumulan puntos?</p>
        <p className="text-xs text-amber-700">{mensajeAcumulacion}</p>
      </div>
    </div>
  );
}