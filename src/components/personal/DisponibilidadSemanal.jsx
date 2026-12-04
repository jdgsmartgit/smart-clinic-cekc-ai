import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const DIAS = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"],
  ["jueves", "Jueves"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"]
];

export default function DisponibilidadSemanal({ horario, pausas, onHorarioChange, onPausasChange }) {
  const actualizarDia = (dia, cambios) => onHorarioChange({ ...horario, [dia]: { ...(horario[dia] || {}), ...cambios } });
  const pausasDia = dia => pausas.filter(p => p.dia === dia);
  return (
    <section className="col-span-2 space-y-3 rounded-xl border border-slate-200 p-3">
      <div><h3 className="font-semibold text-sm text-slate-800">Disponibilidad y jornada semanal</h3><p className="text-xs text-slate-500">Define los días y horas en que el colaborador puede recibir citas.</p></div>
      {DIAS.map(([dia, nombre]) => {
        const config = horario[dia] || { activo: false, apertura: "09:00", cierre: "18:00" };
        const pausasActuales = pausasDia(dia);
        return <div key={dia} className="rounded-lg bg-slate-50 p-3 space-y-2">
          <div className="flex items-center justify-between"><Label className="font-medium">{nombre}</Label><div className="flex items-center gap-2"><span className="text-xs text-slate-500">{config.activo ? "Disponible" : "No disponible"}</span><Switch checked={config.activo === true} onCheckedChange={activo => actualizarDia(dia, { activo })} /></div></div>
          {config.activo && <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Desde</Label><Input type="time" value={config.apertura || "09:00"} onChange={e => actualizarDia(dia, { apertura: e.target.value })} /></div>
            <div><Label className="text-xs">Hasta</Label><Input type="time" value={config.cierre || "18:00"} onChange={e => actualizarDia(dia, { cierre: e.target.value })} /></div>
            <div className="col-span-2 space-y-2">
              <div className="flex items-center justify-between"><Label className="text-xs">Pausas del colaborador</Label><Button type="button" size="sm" variant="outline" onClick={() => onPausasChange([...pausas, { dia, inicio: "12:00", fin: "13:00" }])}><Plus className="w-3 h-3 mr-1" /> Añadir pausa</Button></div>
              {pausasActuales.length === 0 && <p className="text-xs text-slate-500">Sin pausas individuales. Se aplican las pausas configuradas para la sede.</p>}
              {pausasActuales.map((p, i) => <div key={i} className="flex items-end gap-2"><div className="flex-1"><Label className="text-xs">Inicio</Label><Input type="time" value={p.inicio} onChange={e => onPausasChange(pausas.map((x, j) => x.dia === dia && pausasActuales.indexOf(x) === i ? { ...x, inicio: e.target.value } : x))} /></div><div className="flex-1"><Label className="text-xs">Fin</Label><Input type="time" value={p.fin} onChange={e => onPausasChange(pausas.map((x, j) => x.dia === dia && pausasActuales.indexOf(x) === i ? { ...x, fin: e.target.value } : x))} /></div><Button type="button" variant="ghost" size="icon" onClick={() => onPausasChange(pausas.filter((x, j) => !(x.dia === dia && pausasActuales.indexOf(x) === i)))}><Trash2 className="w-4 h-4 text-red-500" /></Button></div>)}
            </div>
          </div>}
        </div>;
      })}
    </section>
  );
}
