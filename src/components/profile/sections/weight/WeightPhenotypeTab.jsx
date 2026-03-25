import React, { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Save, Loader2, Brain, Heart, Activity, Flame, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";

const SCALE = [
  { value: 0, label: "Nunca" },
  { value: 1, label: "Rara vez" },
  { value: 2, label: "Algunas veces" },
  { value: 3, label: "Frecuentemente" },
  { value: 4, label: "Siempre" },
];

const QUESTIONS = [
  {
    key: "brain_hunger_score",
    phenotype: "Cerebro hambriento",
    icon: Brain,
    color: "teal",
    question: "¿Después de comer una comida normal, siente que aún podría seguir comiendo porque no se siente completamente satisfecho?",
    description: "Relacionado con señales de saciedad en el cerebro",
  },
  {
    key: "emotional_hunger_score",
    phenotype: "Hambre emocional",
    icon: Heart,
    color: "rose",
    question: "¿Suele comer cuando está estresado, triste o ansioso, incluso si no tiene hambre física?",
    description: "Relacionado con el componente emocional de la alimentación",
  },
  {
    key: "gut_hunger_score",
    phenotype: "Intestino hambriento",
    icon: Activity,
    color: "amber",
    question: "¿Siente hambre nuevamente poco tiempo después de haber comido?",
    description: "Relacionado con hormonas intestinales y digestión",
  },
  {
    key: "slow_burner_score",
    phenotype: "Quemador lento",
    icon: Flame,
    color: "purple",
    question: "¿Le cuesta bajar de peso incluso cuando siente que come poco o hace dieta?",
    description: "Relacionado con metabolismo basal y termogénesis",
  },
];

const colorMap = {
  teal:   { badge: "bg-teal-100 text-teal-700 border-teal-200",   result: "from-teal-50 to-teal-100/50 border-teal-200 text-teal-800",   icon: "text-teal-600",   btn: "bg-teal-500 border-teal-500", btnOff: "border-teal-200 text-teal-600 hover:bg-teal-50" },
  rose:   { badge: "bg-rose-100 text-rose-700 border-rose-200",   result: "from-rose-50 to-rose-100/50 border-rose-200 text-rose-800",   icon: "text-rose-500",   btn: "bg-rose-500 border-rose-500",  btnOff: "border-rose-200 text-rose-600 hover:bg-rose-50" },
  amber:  { badge: "bg-amber-100 text-amber-700 border-amber-200", result: "from-amber-50 to-amber-100/50 border-amber-200 text-amber-800", icon: "text-amber-500", btn: "bg-amber-500 border-amber-500", btnOff: "border-amber-200 text-amber-600 hover:bg-amber-50" },
  purple: { badge: "bg-purple-100 text-purple-700 border-purple-200", result: "from-purple-50 to-purple-100/50 border-purple-200 text-purple-800", icon: "text-purple-500", btn: "bg-purple-500 border-purple-500", btnOff: "border-purple-200 text-purple-600 hover:bg-purple-50" },
};

const getPredominant = (scores) => {
  let max = -1, winner = null;
  QUESTIONS.forEach(q => {
    const v = scores[q.key] ?? -1;
    if (v > max) { max = v; winner = q; }
  });
  return max >= 0 ? winner : null;
};

const EMPTY_SCORES = { brain_hunger_score: null, emotional_hunger_score: null, gut_hunger_score: null, slow_burner_score: null };

export default function WeightPhenotypeTab({ patientId, professionalName }) {
  const queryClient = useQueryClient();
  const [scores, setScores] = useState(EMPTY_SCORES);
  const [observations, setObservations] = useState("");
  const [saved, setSaved] = useState(false);

  const { data: previousTests = [] } = useQuery({
    queryKey: ["phenotypeTests", patientId],
    queryFn: () => base44.entities.ObesityPhenotypeQuickTest.filter({ patient_id: patientId }, "-test_date"),
    enabled: !!patientId,
  });

  const allAnswered = QUESTIONS.every(q => scores[q.key] !== null);
  const predominant = allAnswered ? getPredominant(scores) : null;

  const mutation = useMutation({
    mutationFn: (data) => base44.entities.ObesityPhenotypeQuickTest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["phenotypeTests", patientId] });
      toast.success("Test guardado correctamente");
      setSaved(true);
    },
    onError: () => toast.error("Error al guardar"),
  });

  const handleSave = () => {
    if (!allAnswered) { toast.error("Responde todas las preguntas antes de guardar"); return; }
    mutation.mutate({
      patient_id: patientId,
      test_date: format(new Date(), "yyyy-MM-dd"),
      ...scores,
      predominant_phenotype: predominant?.phenotype || "",
      observations,
      professional_name: professionalName || "",
    });
  };

  const handleReset = () => {
    setScores(EMPTY_SCORES);
    setObservations("");
    setSaved(false);
  };

  return (
    <div className="space-y-5">
      {/* Instrucciones */}
      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-sm text-slate-600">
        <p className="font-medium text-slate-700 mb-1">Instrucciones</p>
        <p>Selecciona la opción que mejor describe la experiencia habitual del paciente. Responde las 4 preguntas para obtener el fenotipo predominante.</p>
      </div>

      {/* Preguntas */}
      <div className="space-y-4">
        {QUESTIONS.map(({ key, phenotype, icon: Icon, color, question, description }) => {
          const c = colorMap[color];
          const selected = scores[key];
          return (
            <div key={key} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-50">
                <div className="flex items-start gap-3">
                  <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0", `bg-${color}-50`)}>
                    <Icon className={cn("w-5 h-5", c.icon)} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge className={cn("text-xs", c.badge)}>{phenotype}</Badge>
                      {selected !== null && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                    </div>
                    <p className="text-sm font-medium text-slate-800">{question}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{description}</p>
                  </div>
                </div>
              </div>
              <div className="flex p-3 gap-2">
                {SCALE.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => { setScores(p => ({ ...p, [key]: value })); setSaved(false); }}
                    className={cn(
                      "flex-1 flex flex-col items-center py-2 px-1 rounded-xl border text-xs font-medium transition-all",
                      selected === value
                        ? cn("text-white shadow-sm", c.btn)
                        : cn("bg-white", c.btnOff)
                    )}
                  >
                    <span className="text-base font-bold">{value}</span>
                    <span className={cn("text-[10px] hidden sm:block", selected === value ? "text-white/80" : "text-slate-400")}>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Resultado en tiempo real */}
      {predominant && (
        <div className={cn("rounded-2xl border p-5 bg-gradient-to-br", colorMap[predominant.color].result)}>
        <p className="text-sm font-medium mb-1 opacity-70">Fenotipo predominante</p>
        <div className="flex items-center gap-3">
          {(() => { const PhenoIcon = predominant.icon; return <PhenoIcon className={cn("w-8 h-8", colorMap[predominant.color].icon)} />; })()}
            <div>
              <p className="text-xl font-bold">{predominant.phenotype}</p>
              <p className="text-sm opacity-70 mt-0.5">{predominant.description}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {QUESTIONS.map(q => (
              <div key={q.key} className="text-center">
                <p className="text-xs opacity-60 mb-1 truncate">{q.phenotype.split(" ")[0]}</p>
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold mx-auto",
                  q.key === predominant.key ? "bg-white shadow" : "bg-white/50"
                )}>
                  {scores[q.key] ?? "-"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Observaciones */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
        <Label className="text-xs text-slate-600">Observaciones clínicas</Label>
        <Textarea
          value={observations}
          onChange={e => { setObservations(e.target.value); setSaved(false); }}
          placeholder="Notas adicionales sobre el fenotipo del paciente..."
          className="mt-1 rounded-xl" rows={3}
        />
      </div>

      {/* Acción */}
      <div className="flex items-center justify-between">
        {saved && (
          <span className="text-sm text-green-600 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" /> Test guardado
          </span>
        )}
        <div className="flex gap-3 ml-auto">
          {saved && (
            <Button type="button" variant="outline" onClick={handleReset} className="rounded-xl">
              Nuevo test
            </Button>
          )}
          <Button
            type="button"
            onClick={handleSave}
            disabled={!allAnswered || mutation.isPending}
            className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Guardar Test
          </Button>
        </div>
      </div>

      {/* Historial de tests anteriores */}
      {previousTests.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-50">
            <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" /> Historial de tests ({previousTests.length})
            </p>
          </div>
          <div className="divide-y divide-slate-50">
            {previousTests.map(t => {
              const q = QUESTIONS.find(q => q.phenotype === t.predominant_phenotype);
              return (
                <div key={t.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-700">{t.predominant_phenotype || "Sin resultado"}</p>
                    <p className="text-xs text-slate-400">{format(new Date(t.test_date), "dd 'de' MMMM yyyy", { locale: es })}</p>
                  </div>
                  <div className="flex gap-1">
                    {QUESTIONS.map(qq => (
                      <div key={qq.key} className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-xs font-medium text-slate-600">
                        {t[qq.key] ?? "-"}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}