import { MapPinned, Building2 } from "lucide-react";
import CostosCabina from "@/pages/CostosCabina";

/**
 * Contenedor de configuración clínica.
 * Las opciones clínicas se organizan en pestañas; Áreas y planos es la primera
 * y reutiliza el formulario existente conectado a ConfiguracionDistribucionCostos
 * y ConfiguracionAreaCosteo.
 */
export default function ConfiguracionDatosClinica() {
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
              <p className="mt-1 text-sm text-slate-500">Administra la información y configuración física de tu clínica.</p>
            </div>
          </div>
          <div className="mt-6 flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Opciones de datos de clínica">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="inline-flex shrink-0 items-center gap-2 border-b-2 border-teal-600 px-4 py-3 text-sm font-semibold text-teal-700"
            >
              <MapPinned className="h-4 w-4" />
              Áreas y planos
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl">
        <CostosCabina />
      </div>
    </div>
  );
}
