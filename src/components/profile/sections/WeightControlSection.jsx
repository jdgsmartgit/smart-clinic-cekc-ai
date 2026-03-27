import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Scale, ClipboardCheck, ClipboardList, CalendarDays, BarChart3 } from "lucide-react";

import WeightAssessmentTab from "./weight/WeightAssessmentTab";
import WeightDiagnosisTab from "./weight/WeightDiagnosisTab";
import WeightPlanTab from "./weight/WeightPlanTab";
import WeightTrackingTab from "./weight/WeightTrackingTab";
import WeightResultsTab from "./weight/WeightResultsTab";
import WeightPhenotypeTab from "./weight/WeightPhenotypeTab";

const TABS = [
  { id: "assessment", label: "Valoración Inicial", icon: Scale },
  { id: "diagnosis", label: "Diagnóstico", icon: ClipboardCheck },
  { id: "phenotype", label: "Fenotipo", icon: ClipboardList },
  { id: "plan", label: "Plan Terapéutico", icon: ClipboardList },
  { id: "tracking", label: "Seguimiento Semanal", icon: CalendarDays },
  { id: "results", label: "Resultados", icon: BarChart3 },
];

export default function WeightControlSection({ patientId, professionalName, patient, initialAssessment, lifestyle }) {
  const [activeTab, setActiveTab] = useState("assessment");

  const { data: latestMeasurement } = useQuery({
    queryKey: ["measurements", patientId],
    queryFn: () => base44.entities.BodyMeasurement.filter({ patient_id: patientId }, "-measurement_date", 1).then(res => res[0] || null),
    enabled: !!patientId,
  });

  const { data: assessment, refetch: refetchAssessment } = useQuery({
    queryKey: ["weightAssessment", patientId],
    queryFn: () => base44.entities.WeightControlAssessment.filter({ patient_id: patientId }).then(res => res[0]),
    enabled: !!patientId,
  });

  const { data: plan, refetch: refetchPlan } = useQuery({
    queryKey: ["weightPlan", patientId],
    queryFn: () => base44.entities.WeightControlPlan.filter({ patient_id: patientId }).then(res => res[0]),
    enabled: !!patientId,
  });

  const { data: trackings = [], refetch: refetchTrackings } = useQuery({
    queryKey: ["weightTrackings", patientId],
    queryFn: () => base44.entities.WeightControlTracking.filter({ patient_id: patientId }, "-tracking_date"),
    enabled: !!patientId,
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-500 to-teal-600 rounded-2xl p-5 text-white shadow-lg shadow-teal-200/40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-lg">Programa de Control de Peso y Obesidad</h3>
            <p className="text-teal-100 text-sm">Valoración integral, seguimiento semanal y resultados</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-100">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-3.5 text-sm font-medium whitespace-nowrap transition-all border-b-2",
                activeTab === tab.id
                  ? "border-teal-500 text-teal-700 bg-teal-50/50"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
              )}
            >
              <tab.icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
            >
              {activeTab === "assessment" && (
                <WeightAssessmentTab
                  patientId={patientId}
                  assessment={assessment}
                  onUpdate={refetchAssessment}
                  professionalName={professionalName}
                  initialAssessment={initialAssessment}
                  lifestyle={lifestyle}
                  latestMeasurement={latestMeasurement}
                  patient={patient}
                />
              )}
              {activeTab === "diagnosis" && (
                <WeightDiagnosisTab assessment={assessment} patient={patient} />
              )}
              {activeTab === "plan" && (
                <WeightPlanTab
                  patientId={patientId}
                  plan={plan}
                  onUpdate={refetchPlan}
                  professionalName={professionalName}
                />
              )}
              {activeTab === "tracking" && (
                <WeightTrackingTab
                  patientId={patientId}
                  trackings={trackings}
                  assessment={assessment}
                  onUpdate={refetchTrackings}
                  professionalName={professionalName}
                />
              )}
              {activeTab === "phenotype" && (
                <WeightPhenotypeTab
                  patientId={patientId}
                  professionalName={professionalName}
                />
              )}
              {activeTab === "results" && (
                <WeightResultsTab
                  assessment={assessment}
                  plan={plan}
                  trackings={trackings}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}