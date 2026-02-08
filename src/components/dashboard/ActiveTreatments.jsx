import React from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sparkles, Clock, User } from "lucide-react";

export default function ActiveTreatments({ treatments, patients, sessions = [] }) {
  const getPatientName = (patientId) => {
    const patient = patients?.find(p => p.id === patientId);
    return patient ? `${patient.first_name} ${patient.last_name}` : "Paciente";
  };

  const getCompletedSessions = (treatmentId) => {
    return sessions.filter(s => s.treatment_plan_id === treatmentId).length;
  };

  const getProgress = (treatmentId, total) => {
    if (!total) return 0;
    const completed = getCompletedSessions(treatmentId);
    return Math.round((completed / total) * 100);
  };

  const treatmentTypeColors = {
    "Facial": "bg-pink-100 text-pink-700",
    "Corporal": "bg-purple-100 text-purple-700",
    "Sueroterapia": "bg-blue-100 text-blue-700",
    "Médico-estético": "bg-teal-100 text-teal-700",
    "Combinado": "bg-amber-100 text-amber-700"
  };

  if (!treatments || treatments.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100"
      >
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Tratamientos Activos</h3>
        <div className="text-center py-8">
          <Sparkles className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-400">No hay tratamientos activos</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100"
    >
      <h3 className="text-lg font-semibold text-slate-800 mb-6">Tratamientos Activos</h3>
      
      <div className="space-y-4">
        {treatments.slice(0, 5).map((treatment) => {
          const completedSessions = getCompletedSessions(treatment.id);
          const progress = getProgress(treatment.id, treatment.total_sessions);
          return (
            <div
              key={treatment.id}
              className="p-4 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h4 className="font-medium text-slate-800">{treatment.treatment_name}</h4>
                  <div className="flex items-center gap-2 mt-1">
                    <User className="w-3 h-3 text-slate-400" />
                    <span className="text-xs text-slate-500">{getPatientName(treatment.patient_id)}</span>
                  </div>
                </div>
                <Badge className={treatmentTypeColors[treatment.treatment_type] || "bg-slate-100 text-slate-600"}>
                  {treatment.treatment_type}
                </Badge>
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Sesión {completedSessions} de {treatment.total_sessions || 0}
                  </span>
                  <span className="font-medium text-teal-600">{progress}%</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}