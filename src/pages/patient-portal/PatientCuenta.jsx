import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, CheckCircle, Clock, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

const ESTADO_P = {
  "Pagada Total": { color: "bg-green-100 text-green-700", icon: CheckCircle },
  "Pagada Parcial": { color: "bg-yellow-100 text-yellow-700", icon: Clock },
  "Pendiente": { color: "bg-orange-100 text-orange-700", icon: AlertCircle },
};

export default function PatientCuenta() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: facturas = [] } = useQuery({
    queryKey: ["portal_facturas", patient?.id],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const totalFacturado = facturas.reduce((s, f) => s + (f.total || 0), 0);
  const totalPagado = facturas.reduce((s, f) => s + ((f.total || 0) - (f.saldo || 0)), 0);
  const saldoPendiente = facturas.reduce((s, f) => s + (f.saldo || 0), 0);

  const ordenadas = [...facturas].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Estado de Cuenta 💳</h2>

      {/* Resumen */}
      <div className="bg-gradient-to-br from-teal-50 to-amber-50 rounded-3xl p-5 space-y-3 border border-amber-100">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-xs text-slate-400 mb-1">Total facturado</p>
            <p className="text-sm font-bold text-slate-700">{fmt(totalFacturado)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 mb-1">Total pagado</p>
            <p className="text-sm font-bold text-teal-600">{fmt(totalPagado)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 mb-1">Saldo pendiente</p>
            <p className="text-sm font-bold text-orange-600">{fmt(saldoPendiente)}</p>
          </div>
        </div>
        {saldoPendiente > 0 && (
          <div className="bg-orange-50 rounded-2xl p-3 border border-orange-100">
            <p className="text-xs text-orange-700 font-medium">💡 Tienes un saldo pendiente. Comunícate con tu asesora para coordinar el pago.</p>
          </div>
        )}
      </div>

      {/* Facturas */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-slate-500 uppercase">Mis Facturas</p>
        {ordenadas.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-amber-100">
            <CreditCard className="w-8 h-8 text-amber-200 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No hay facturas registradas</p>
          </div>
        ) : (
          ordenadas.map(f => {
            const ep = ESTADO_P[f.estado_pago] || { color: "bg-slate-100 text-slate-600", icon: Clock };
            const Icon = ep.icon;
            return (
              <div key={f.id} className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-bold text-teal-700">{f.numero}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${ep.color}`}>
                    <Icon className="w-3 h-3" /> {f.estado_pago}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-2">
                  {f.created_date ? format(new Date(f.created_date), "d 'de' MMMM yyyy", { locale: es }) : ""}
                </p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-50 rounded-xl p-2">
                    <p className="text-[10px] text-slate-400">Total</p>
                    <p className="text-xs font-bold text-slate-700">{fmt(f.total)}</p>
                  </div>
                  <div className="bg-teal-50 rounded-xl p-2">
                    <p className="text-[10px] text-slate-400">Pagado</p>
                    <p className="text-xs font-bold text-teal-600">{fmt((f.total || 0) - (f.saldo || 0))}</p>
                  </div>
                  <div className="bg-orange-50 rounded-xl p-2">
                    <p className="text-[10px] text-slate-400">Saldo</p>
                    <p className="text-xs font-bold text-orange-600">{fmt(f.saldo)}</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}