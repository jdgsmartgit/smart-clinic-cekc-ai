import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

const CATEGORIAS_EQUIPO_SESION = ["Equipamiento estético", "Equipamiento médico"];

const moneda = (valor) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2 }).format(valor || 0);

export default function EquipoSesionFields({ form, onChange }) {
  const [open, setOpen] = useState(false);
  const { tenant, empresa, sede } = useTenant();
  const query = {
    ...(tenant?.id && { tenant_id: tenant.id }),
    ...(empresa?.id && { empresa_id: empresa.id }),
    ...(sede?.id && { sede_id: sede.id }),
    estado: "Operativo",
    categoria: { $in: CATEGORIAS_EQUIPO_SESION },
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
  const cantidad = Number(form.cantidad) || 1;
  const tiempo = Number(form.tiempo_minutos) || 0;
  const costo = activo?.costo_minuto ?? null;
  const total = costo === null ? null : cantidad * tiempo * costo;

  const labelEquipo = (item) =>
    [item.nombre, item.marca, item.modelo, item.codigo_interno].filter(Boolean).join(" · ");

  return (
    <div className="col-span-full rounded-xl border border-teal-200 bg-teal-50 p-3 space-y-3">
      <div>
        <Label className="text-xs text-teal-800">Activo fijo / Equipo *</Label>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="mt-1 h-9 w-full justify-between bg-white text-sm font-normal text-slate-700 hover:bg-slate-50 border-input"
            >
              <span className="truncate">
                {activo
                  ? labelEquipo(activo)
                  : isLoading
                  ? "Cargando equipos..."
                  : "Buscar y seleccionar equipo operativo..."}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder="Digita nombre, marca, modelo o código..." />
              <CommandList>
                <CommandEmpty className="py-4 text-center text-xs text-slate-500">
                  {isLoading ? "Cargando..." : "No se encontraron equipos operativos"}
                </CommandEmpty>
                <CommandGroup>
                  {activos.map((item) => {
                    const text = labelEquipo(item);
                    const isSelected = item.id === form.activo_fijo_id;
                    return (
                      <CommandItem
                        key={item.id}
                        value={`${item.nombre} ${item.marca || ""} ${item.modelo || ""} ${item.codigo_interno || ""} ${item.id}`}
                        onSelect={() => {
                          onChange({ activo_fijo_id: item.id });
                          setOpen(false);
                        }}
                        className="cursor-pointer text-xs flex items-center justify-between py-2"
                      >
                        <span className="truncate">{text}</span>
                        <Check
                          className={cn(
                            "ml-2 h-4 w-4 shrink-0 text-teal-600",
                            isSelected ? "opacity-100" : "opacity-0"
                          )}
                        />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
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