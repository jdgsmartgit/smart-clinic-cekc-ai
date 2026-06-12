import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Pencil, Save, X } from "lucide-react";
import { toast } from "sonner";

export default function InfoTecnicaTab({ activo }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ ...activo });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.ActivoFijo.update(activo.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activo", activo.id] });
      toast.success("Información técnica actualizada");
      setEditing(false);
    },
    onError: () => toast.error("Error al actualizar")
  });

  const f = (key) => ({
    value: form[key] || "",
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value }))
  });

  const fields = [
    { key: "invima", label: "Registro INVIMA" },
    { key: "clasificacion_sanitaria", label: "Clasificación Sanitaria" },
    { key: "voltaje", label: "Voltaje" },
    { key: "potencia", label: "Potencia" },
    { key: "frecuencia_hz", label: "Frecuencia (Hz)" },
    { key: "consumo_electrico", label: "Consumo Eléctrico" },
  ];

  const textAreaFields = [
    { key: "recomendaciones_fabricante", label: "Recomendaciones del Fabricante" },
    { key: "contraindicaciones", label: "Contraindicaciones" },
    { key: "parametros_operativos", label: "Parámetros Operativos" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800">Información Técnica</h3>
        {!editing
          ? <Button variant="outline" size="sm" onClick={() => { setForm({ ...activo }); setEditing(true); }} className="rounded-xl gap-1.5">
              <Pencil className="w-3.5 h-3.5" /> Editar
            </Button>
          : <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(false)} className="rounded-xl"><X className="w-3.5 h-3.5" /></Button>
              <Button size="sm" onClick={() => updateMutation.mutate(form)} disabled={updateMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl gap-1.5">
                {updateMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Guardar
              </Button>
            </div>
        }
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fields.map(({ key, label }) => (
          <div key={key}>
            <Label className="text-xs text-slate-500">{label}</Label>
            {editing
              ? <Input {...f(key)} className="mt-1 rounded-xl" />
              : <p className="mt-1 text-sm text-slate-700">{activo[key] || "—"}</p>}
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {textAreaFields.map(({ key, label }) => (
          <div key={key}>
            <Label className="text-xs text-slate-500">{label}</Label>
            {editing
              ? <textarea
                  value={form[key] || ""}
                  onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-ring"
                />
              : <p className="mt-1 text-sm text-slate-700 bg-slate-50 rounded-xl p-3 min-h-[60px]">{activo[key] || "—"}</p>
            }
          </div>
        ))}
      </div>
    </div>
  );
}