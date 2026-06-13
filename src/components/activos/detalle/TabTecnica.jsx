import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Zap, Shield, AlertTriangle } from "lucide-react";

const CLASIFICACIONES = ["Clase I", "Clase IIa", "Clase IIb", "Clase III"];

export default function TabTecnica({ form, onChange }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

      {/* === Regulatorio === */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center">
            <Shield className="w-4 h-4 text-blue-500" />
          </div>
          <h3 className="font-semibold text-slate-700 text-sm">Información regulatoria</h3>
        </div>
        <div className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-slate-600">Registro INVIMA</Label>
            <Input value={form.invima} onChange={e => onChange({ invima: e.target.value })} className="mt-1.5 rounded-xl h-10 font-mono" placeholder="2024DM-XXXXX" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Clasificación sanitaria</Label>
            <Select value={form.clasificacion_sanitaria} onValueChange={v => onChange({ clasificacion_sanitaria: v })}>
              <SelectTrigger className="mt-1.5 rounded-xl h-10"><SelectValue placeholder="Seleccionar clase" /></SelectTrigger>
              <SelectContent>{CLASIFICACIONES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* === Eléctrico === */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center">
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <h3 className="font-semibold text-slate-700 text-sm">Especificaciones eléctricas</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-medium text-slate-600">Voltaje</Label>
            <Input value={form.voltaje} onChange={e => onChange({ voltaje: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="Ej: 110V / 220V" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Potencia (W)</Label>
            <Input type="number" value={form.potencia_watts} onChange={e => onChange({ potencia_watts: e.target.value })} className="mt-1.5 rounded-xl h-10" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Frecuencia (Hz)</Label>
            <Input value={form.frecuencia_hz} onChange={e => onChange({ frecuencia_hz: e.target.value })} className="mt-1.5 rounded-xl h-10" placeholder="50/60 Hz" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600">Consumo eléctrico</Label>
            <Input value={form.consumo_electrico} onChange={e => onChange({ consumo_electrico: e.target.value })} className="mt-1.5 rounded-xl h-10" />
          </div>
        </div>
      </div>

      {/* === Contraindicaciones === */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <h3 className="font-semibold text-slate-700 text-sm">Contraindicaciones</h3>
        </div>
        <Textarea
          value={form.contraindicaciones}
          onChange={e => onChange({ contraindicaciones: e.target.value })}
          className="rounded-xl resize-none"
          rows={5}
          placeholder="Listar contraindicaciones conocidas del equipo..."
        />
      </div>

      {/* === Recomendaciones fabricante === */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-1 h-5 bg-teal-400 rounded-full" />
          <h3 className="font-semibold text-slate-700 text-sm">Recomendaciones del fabricante</h3>
        </div>
        <Textarea
          value={form.recomendaciones_fabricante}
          onChange={e => onChange({ recomendaciones_fabricante: e.target.value })}
          className="rounded-xl resize-none"
          rows={5}
          placeholder="Instrucciones y recomendaciones del fabricante..."
        />
      </div>
    </div>
  );
}