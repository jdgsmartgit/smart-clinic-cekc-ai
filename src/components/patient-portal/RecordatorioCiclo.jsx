import { useState, useEffect } from "react";
import { Bell, X, ClipboardList } from "lucide-react";
import { format } from "date-fns";

export default function RecordatorioCiclo({ patientId, onRegistrar }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!patientId) return;
    const key = `ciclo_recordatorio_${patientId}`;
    const hoy = format(new Date(), "yyyy-MM-dd");
    const ultima = localStorage.getItem(key);
    if (ultima !== hoy) setVisible(true);
  }, [patientId]);

  const dismiss = () => {
    const key = `ciclo_recordatorio_${patientId}`;
    const hoy = format(new Date(), "yyyy-MM-dd");
    localStorage.setItem(key, hoy);
    setVisible(false);
  };

  const handleRegistrar = () => {
    dismiss();
    onRegistrar?.();
  };

  if (!visible) return null;

  return (
    <div className="bg-gradient-to-r from-rose-50 to-pink-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
        <Bell className="w-4 h-4 text-rose-500" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-bold text-rose-700 mb-0.5">¡Registra tu día de hoy! 🌸</p>
        <p className="text-xs text-rose-500 leading-relaxed">
          Llevar un registro diario de tus síntomas y estado de ánimo te ayuda a conocer mejor tu ciclo y mejorar tu bienestar.
        </p>
        <button
          onClick={handleRegistrar}
          className="mt-2 flex items-center gap-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors"
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Registrar ahora
        </button>
      </div>
      <button onClick={dismiss} className="text-rose-300 hover:text-rose-500 transition-colors shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}