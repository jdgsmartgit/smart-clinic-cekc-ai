import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

const CATEGORIAS_EQUIPO_SESION = ["Equipamiento estético", "Equipamiento médico"];

const moneda = (valor) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2 }).format(valor || 0);

const labelEquipo = (item) =>
  [item.nombre, item.marca, item.modelo, item.codigo_interno].filter(Boolean).join(" · ");

export default function EquipoSesionFields({ form, onChange }) {
  const [open, setOpen] = useState(false);
  const [texto, setTexto] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const { tenant, empresa, sede } = useTenant();
  const query = {
    ...(tenant?.id && { tenant_id: tenant.id }),
    ...(empresa?.id && { empresa_id: empresa.id }),
    ...(sede?.id && { sede_id: sede.id }),
    estado: "Operativo",
    $or: [
      { categoria: { $in: CATEGORIAS_EQUIPO_SESION } },
      { tipo_equipo: "Camilla" },
    ],
  };
  const { data: activos = [], isLoading } = useQuery({
    queryKey: ["activos_operativos_sede", tenant?.id, empresa?.id, sede?.id || "todas"],
    queryFn: async () => {
      const page = await base44.entities.ActivoFijo.filter(query, { sort: "nombre", limit: 100 });
      return page.items ?? page;
    },
    enabled: Boolean(tenant?.id && empresa?.id),
  });

  const activo = activos.find((item) => item.id === form.activo_fijo_id);

  useEffect(() => {
    if (activo) setTexto(labelEquipo(activo));
  }, [activo?.id]);

  const term = texto.trim().toLowerCase();
  const filtered = activos.filter((item) =>
    !term || (activo && texto === labelEquipo(activo)) || labelEquipo(item).toLowerCase().includes(term)
  );

  const seleccionar = (item) => {
    onChange({ activo_fijo_id: item.id });
    setTexto(labelEquipo(item));
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open || filtered.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && activeIndex >= 0) { e.preventDefault(); seleccionar(filtered[activeIndex]); }
    else if (e.key === "Escape") setOpen(false);
  };

  const cantidad = Number(form.cantidad) || 1;
  const tiempo = Number(form.tiempo_minutos) || 0;
  const costo = activo?.costo_minuto ?? null;
  const total = costo === null ? null : cantidad * tiempo * costo;

  return (
    <div className="col-span-full rounded-xl border border-teal-200 bg-teal-50 p-3 space-y-3">
      <div className="relative">
        <Label className="text-xs text-teal-800">Activo fijo / Equipo *</Label>
        <Input
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setOpen(true); setActiveIndex(-1); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className="mt-1 h-8 text-sm rounded-lg bg-white"
          placeholder={isLoading ? "Cargando equipos..." : "Buscar equipo..."}
          autoComplete="off"
        />
        {open && (
          <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-500 text-center">
                {isLoading ? "Cargando..." : "No se encontraron equipos operativos"}
              </p>
            ) : filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${idx === activeIndex ? "bg-teal-100 text-teal-800" : "hover:bg-teal-50 hover:text-teal-700"}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => { e.preventDefault(); seleccionar(item); }}
              >
                <span className="font-medium truncate">{labelEquipo(item)}</span>
                {item.costo_minuto != null && <span className="text-slate-400 ml-2 shrink-0">{moneda(item.costo_minuto)}/min</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {activo && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div>
            <p className="text-teal-600">Equipo</p>
            <p className="font-semibold text-slate-700">{activo.nombre}</p>
          </div>
          <div>
            <p className="text-teal-600">Costo por minuto</p>
            <p className="font-semibold text-slate-700">
              {costo === null ? "Pendiente de parámetros" : moneda(costo)}
            </p>
          </div>
          <div>
            <p className="text-teal-600">Costo del equipo</p>
            <p className="font-semibold text-teal-800">
              {total === null ? "Pendiente" : moneda(total)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}