import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const BENEFICIOS = [
  { puntos: 100, label: "Descuento 5%", icon: "🎁", descripcion: "En su próximo tratamiento" },
  { puntos: 250, label: "Sesión gratis", icon: "✨", descripcion: "Una sesión complementaria" },
  { puntos: 500, label: "Kit de productos", icon: "💝", descripcion: "Kit de cuidado en casa" },
];

const fmt = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

export default function FidelizacionSection({ patientId }) {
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

  // Cálculo de puntos: 1 punto por cada $1,000 COP pagados
  const totalPagado = facturas.reduce((s, f) => s + Math.max(0, (f.total || 0) - (f.saldo || 0)), 0);
  const puntos = Math.floor(totalPagado / 1000);
  const proximoBeneficio = BENEFICIOS.find(b => b.puntos > puntos);
  const ultimoBeneficio = [...BENEFICIOS].reverse().find(b => puntos >= b.puntos);

  const citasCompletadas = citas.filter(c => c.estado === "Completada").length;
  const totalFacturado = facturas.reduce((s, f) => s + (f.total || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Fidelización ⭐</h2>
        <p className="text-sm text-slate-500 mt-1">Historial de puntos y beneficios del paciente</p>
      </div>

      {/* Tarjeta principal de puntos */}
      <div className="bg-gradient-to-br from-amber-400 to-rose-400 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium opacity-80 uppercase mb-1">Puntos acumulados</p>
            <p className="text-5xl font-black">{puntos}</p>
            <p className="text-sm opacity-80 mt-1">puntos ✨</p>
            {ultimoBeneficio && (
              <span className="mt-2 inline-block text-xs bg-white/20 rounded-full px-3 py-1 font-medium">
                Nivel: {ultimoBeneficio.label}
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
              <span>Progreso hacia: {proximoBeneficio.label}</span>
              <span>{Math.round((puntos / proximoBeneficio.puntos) * 100)}%</span>
            </div>
            <div className="bg-white/20 rounded-full h-2.5">
              <div
                className="bg-white h-2.5 rounded-full transition-all"
                style={{ width: `${Math.min(100, (puntos / proximoBeneficio.puntos) * 100)}%` }}
              />
            </div>
            <p className="text-xs opacity-70 mt-1">
              Faltan {proximoBeneficio.puntos - puntos} puntos para el siguiente beneficio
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

      {/* Beneficios */}
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Beneficios del programa</p>
        <div className="space-y-3">
          {BENEFICIOS.map(b => {
            const desbloqueado = puntos >= b.puntos;
            return (
              <div
                key={b.puntos}
                className={`bg-white rounded-xl p-4 border flex items-center gap-4 shadow-sm transition-opacity ${
                  desbloqueado ? "border-amber-300" : "border-slate-100 opacity-60"
                }`}
              >
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 ${desbloqueado ? "bg-amber-50" : "bg-slate-50"}`}>
                  {b.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-700">{b.label}</p>
                  <p className="text-xs text-slate-400">{b.descripcion}</p>
                  <p className="text-xs text-amber-600 font-medium mt-0.5">{b.puntos} puntos requeridos</p>
                </div>
                {desbloqueado ? (
                  <span className="text-xs bg-green-100 text-green-700 rounded-full px-3 py-1 font-semibold shrink-0">
                    ¡Disponible!
                  </span>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">
                    Faltan {b.puntos - puntos} pts
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cómo funciona */}
      <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
        <p className="text-sm font-medium text-amber-800 mb-1">💡 ¿Cómo se acumulan puntos?</p>
        <p className="text-xs text-amber-700">
          El paciente gana <strong>1 punto por cada $1,000 COP</strong> pagados en tratamientos y servicios.
          Los puntos se calculan automáticamente a partir de las facturas con abonos registrados.
        </p>
      </div>
    </div>
  );
}