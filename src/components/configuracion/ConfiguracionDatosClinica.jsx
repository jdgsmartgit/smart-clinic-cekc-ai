import { useState } from "react";
import { MapPinned, Building2, CalendarClock } from "lucide-react";
import CostosCabina from "@/pages/CostosCabina";
import HorariosAtencion from "@/components/configuracion/HorariosAtencion";

const TABS = [
  { id: "areas", label: "Áreas y planos", icon: MapPinned },
  { id: "horarios", label: "Horarios de atención", icon: CalendarClock }
];

export default function ConfiguracionDatosClinica() {
  const [tab, setTab] = useState("areas");
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-5 py-6 md:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50">
              <Building2 className="h-5 w-5 text-teal-700" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Datos de clínica</h1>
              <p className="mt-1 text-sm text-slate-500">Administra la información y configuración física y operativa de tu clínica.</p>
            </div>
          </div>
          <div className="mt-6 flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Opciones de datos de clínica">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${tab === id ? "border-teal-600 text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl">
        {tab === "areas" ? <CostosCabina /> : <HorariosAtencion />}
      </div>
    </div>
  );
}
