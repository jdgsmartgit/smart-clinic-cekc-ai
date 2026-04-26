import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Save, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";

const SINTOMAS_OPCIONES = [
  "Cólicos", "Dolor de cabeza", "Hinchazón", "Fatiga", "Náuseas",
  "Sensibilidad en senos", "Dolor de espalda", "Acné", "Mareos",
  "Problemas digestivos", "Insomnio", "Retención de líquidos"
];

const ANIMO_OPCIONES = [
  { label: "😊 Feliz", value: "Feliz" },
  { label: "⚡ Enérgica", value: "Enérgica" },
  { label: "😔 Triste", value: "Triste" },
  { label: "😤 Irritable", value: "Irritable" },
  { label: "😰 Ansiosa", value: "Ansiosa" },
  { label: "😌 Calmada", value: "Calmada" },
  { label: "💪 Motivada", value: "Motivada" },
  { label: "😶 Desanimada", value: "Desanimada" },
  { label: "🌪️ Sensible", value: "Sensible" },
  { label: "🧘 Tranquila", value: "Tranquila" },
];

const OTROS_OPCIONES = [
  "Antojo de dulce", "Antojo de salado", "Mucho apetito", "Poco apetito",
  "Sueño excesivo", "Mucha energía", "Libido alta", "Libido baja",
  "Memoria afectada", "Alta concentración"
];

function MultiSelect({ opciones, seleccionados, onChange, renderLabel }) {
  return (
    <div className="flex flex-wrap gap-2">
      {opciones.map((op) => {
        const val = typeof op === "string" ? op : op.value;
        const label = typeof op === "string" ? op : op.label;
        const sel = seleccionados.includes(val);
        return (
          <button
            key={val}
            type="button"
            onClick={() => onChange(sel ? seleccionados.filter(s => s !== val) : [...seleccionados, val])}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              sel
                ? "bg-rose-500 text-white border-rose-500"
                : "bg-white text-slate-600 border-slate-200 hover:border-rose-300"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function Seccion({ titulo, children, defaultOpen = false }) {
  const [abierta, setAbierta] = useState(defaultOpen);
  return (
    <div className="border border-slate-100 rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setAbierta(a => !a)}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 text-left"
      >
        <span className="text-sm font-semibold text-slate-700">{titulo}</span>
        {abierta ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      {abierta && <div className="px-4 py-3 bg-white">{children}</div>}
    </div>
  );
}

export default function RegistroDiarioForm({ pacienteId, onGuardado }) {
  const qc = useQueryClient();
  const hoy = format(new Date(), "yyyy-MM-dd");

  const [fecha, setFecha] = useState(hoy);
  const [form, setForm] = useState({
    sintomas: [],
    estado_animo: [],
    actividad_sexual: "",
    moco_cervical: "",
    manchado: "Sin manchado",
    otros: [],
    notas: "",
  });

  const { data: registros = [] } = useQuery({
    queryKey: ["registro_diario_ciclo", pacienteId],
    queryFn: () => base44.entities.RegistroDiarioCiclo.filter({ paciente_id: pacienteId }),
    enabled: !!pacienteId,
  });

  // Cargar registro existente cuando cambia la fecha
  useEffect(() => {
    const existente = registros.find(r => r.fecha_registro === fecha);
    if (existente) {
      setForm({
        sintomas: existente.sintomas || [],
        estado_animo: existente.estado_animo || [],
        actividad_sexual: existente.actividad_sexual || "",
        moco_cervical: existente.moco_cervical || "",
        manchado: existente.manchado || "Sin manchado",
        otros: existente.otros || [],
        notas: existente.notas || "",
      });
    } else {
      setForm({ sintomas: [], estado_animo: [], actividad_sexual: "", moco_cervical: "", manchado: "Sin manchado", otros: [], notas: "" });
    }
  }, [fecha, registros]);

  const registroExistente = registros.find(r => r.fecha_registro === fecha);

  const saveMutation = useMutation({
    mutationFn: () => {
      const data = { ...form, paciente_id: pacienteId, fecha_registro: fecha };
      return registroExistente
        ? base44.entities.RegistroDiarioCiclo.update(registroExistente.id, data)
        : base44.entities.RegistroDiarioCiclo.create(data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["registro_diario_ciclo", pacienteId] });
      toast.success("Registro guardado ✨");
      onGuardado?.();
    },
  });

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  // Días con registro (para marcar en selector)
  const diasConRegistro = new Set(registros.map(r => r.fecha_registro));

  return (
    <div className="space-y-3">
      {/* Selector de fecha */}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <label className="text-xs text-slate-400 mb-1 block">Fecha del registro</label>
          <input
            type="date"
            value={fecha}
            max={hoy}
            onChange={e => setFecha(e.target.value)}
            className="border border-rose-200 rounded-xl px-3 py-2 text-sm w-full focus:outline-none focus:ring-1 focus:ring-rose-300"
          />
        </div>
        {registroExistente && (
          <div className="mt-5">
            <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full font-semibold">✓ Ya registrado</span>
          </div>
        )}
      </div>

      {/* Síntomas */}
      <Seccion titulo="🤕 Síntomas" defaultOpen={true}>
        <MultiSelect
          opciones={SINTOMAS_OPCIONES}
          seleccionados={form.sintomas}
          onChange={v => set("sintomas", v)}
        />
        {form.sintomas.length === 0 && (
          <p className="text-xs text-slate-400 mt-2 italic">Toca los síntomas que sientes hoy</p>
        )}
      </Seccion>

      {/* Estado de ánimo */}
      <Seccion titulo="💭 Estado de ánimo" defaultOpen={true}>
        <MultiSelect
          opciones={ANIMO_OPCIONES}
          seleccionados={form.estado_animo}
          onChange={v => set("estado_animo", v)}
        />
      </Seccion>

      {/* Actividad sexual */}
      <Seccion titulo="💕 Actividad sexual">
        <div className="flex flex-wrap gap-2">
          {["No", "Sí", "Protegida", "Sin protección"].map(op => (
            <button
              key={op}
              type="button"
              onClick={() => set("actividad_sexual", form.actividad_sexual === op ? "" : op)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                form.actividad_sexual === op
                  ? "bg-pink-500 text-white border-pink-500"
                  : "bg-white text-slate-600 border-slate-200 hover:border-pink-300"
              }`}
            >
              {op}
            </button>
          ))}
        </div>
      </Seccion>

      {/* Moco cervical */}
      <Seccion titulo="💧 Moco cervical">
        <div className="space-y-1">
          {[
            { val: "No observado", desc: "No presté atención" },
            { val: "Seco", desc: "Sin flujo notable" },
            { val: "Pegajoso", desc: "Grueso y pegajoso" },
            { val: "Cremoso", desc: "Blanco/amarillento, cremoso" },
            { val: "Acuoso", desc: "Transparente y líquido" },
            { val: "Clara de huevo", desc: "Elástico, resbaladizo — señal de ovulación" },
          ].map(({ val, desc }) => (
            <button
              key={val}
              type="button"
              onClick={() => set("moco_cervical", form.moco_cervical === val ? "" : val)}
              className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                form.moco_cervical === val
                  ? "bg-blue-50 border-blue-400 text-blue-700"
                  : "bg-white border-slate-100 text-slate-600 hover:border-blue-200"
              }`}
            >
              <span className="font-semibold">{val}</span>
              <span className="text-slate-400 ml-1">— {desc}</span>
            </button>
          ))}
        </div>
      </Seccion>

      {/* Manchado */}
      <Seccion titulo="🩸 Manchado / Flujo">
        <div className="flex flex-wrap gap-2">
          {[
            { val: "Sin manchado", emoji: "⚪" },
            { val: "Leve", emoji: "🔴" },
            { val: "Moderado", emoji: "🔴🔴" },
            { val: "Abundante", emoji: "🔴🔴🔴" },
          ].map(({ val, emoji }) => (
            <button
              key={val}
              type="button"
              onClick={() => set("manchado", val)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                form.manchado === val
                  ? "bg-red-100 border-red-400 text-red-700 font-semibold"
                  : "bg-white text-slate-600 border-slate-200 hover:border-red-200"
              }`}
            >
              {emoji} {val}
            </button>
          ))}
        </div>
      </Seccion>

      {/* Otros */}
      <Seccion titulo="✨ Otros">
        <MultiSelect
          opciones={OTROS_OPCIONES}
          seleccionados={form.otros}
          onChange={v => set("otros", v)}
        />
      </Seccion>

      {/* Notas */}
      <Seccion titulo="📝 Notas libres">
        <textarea
          value={form.notas}
          onChange={e => set("notas", e.target.value)}
          placeholder="Escribe aquí cualquier cosa que quieras recordar sobre hoy... cómo te sentiste, qué comiste, cómo dormiste, algo especial que pasó..."
          rows={3}
          className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-rose-300 placeholder:text-slate-300"
        />
      </Seccion>

      {/* Botón guardar */}
      <button
        onClick={() => saveMutation.mutate()}
        disabled={saveMutation.isPending}
        className="w-full bg-rose-500 hover:bg-rose-600 text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
      >
        {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        {registroExistente ? "Actualizar registro" : "Guardar registro del día"}
      </button>

      {/* Historial reciente */}
      {registros.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-semibold text-slate-400 uppercase mb-2">Últimos registros</p>
          <div className="space-y-1.5">
            {[...registros]
              .sort((a, b) => new Date(b.fecha_registro) - new Date(a.fecha_registro))
              .slice(0, 5)
              .map(r => (
                <button
                  key={r.id}
                  onClick={() => setFecha(r.fecha_registro)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                    r.fecha_registro === fecha
                      ? "bg-rose-50 border-rose-300 text-rose-700"
                      : "bg-slate-50 border-slate-100 text-slate-600 hover:border-rose-200"
                  }`}
                >
                  <span className="font-semibold">
                    {format(new Date(r.fecha_registro + "T00:00:00"), "EEEE d 'de' MMMM", { locale: es })}
                  </span>
                  {r.estado_animo?.length > 0 && (
                    <span className="ml-2 text-slate-400">{r.estado_animo.slice(0, 2).join(", ")}</span>
                  )}
                  {r.sintomas?.length > 0 && (
                    <span className="ml-1 text-slate-300">· {r.sintomas.length} síntoma{r.sintomas.length > 1 ? "s" : ""}</span>
                  )}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}