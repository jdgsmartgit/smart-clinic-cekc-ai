import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { createPageUrl } from "../utils";
import { motion } from "framer-motion";
import { Users, Sparkles, CalendarCheck, TrendingUp, UserPlus, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import StatsCard from "../components/dashboard/StatsCard";
import RecentPatients from "../components/dashboard/RecentPatients";
import ActiveTreatments from "../components/dashboard/ActiveTreatments";

export default function Dashboard() {
  const { data: patients = [], isLoading: loadingPatients } = useQuery({
    queryKey: ["patients"],
    queryFn: () => base44.entities.Patient.list("-created_date", 100),
  });

  const { data: treatments = [], isLoading: loadingTreatments } = useQuery({
    queryKey: ["treatments"],
    queryFn: () => base44.entities.TreatmentPlan.filter({ status: "Activo" }, "-created_date", 50),
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions"],
    queryFn: () => base44.entities.SessionEvolution.list("-session_date", 100),
  });

  const activePatients = patients.filter(p => p.status !== "Inactivo").length;
  const activeTreatments = treatments.length;
  const thisMonthSessions = sessions.filter(s => {
    if (!s.session_date) return false;
    const sessionDate = new Date(s.session_date);
    const now = new Date();
    return sessionDate.getMonth() === now.getMonth() && sessionDate.getFullYear() === now.getFullYear();
  }).length;

  if (loadingPatients || loadingTreatments) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800">
            Bienvenido a KC Estética
          </h1>
          <p className="text-slate-500 mt-1">
            Gestiona las historias clínicas de tus pacientes
          </p>
        </div>
        <Link to={createPageUrl("NewPatient")}>
          <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white shadow-lg shadow-teal-200 rounded-xl h-11 px-5">
            <UserPlus className="w-5 h-5 mr-2" />
            Nuevo Paciente
          </Button>
        </Link>
      </motion.div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total Pacientes"
          value={patients.length}
          subtitle={`${activePatients} activos`}
          icon={Users}
          gradient="bg-gradient-to-br from-blue-400 to-blue-600"
          delay={0}
        />
        <StatsCard
          title="Tratamientos Activos"
          value={activeTreatments}
          subtitle="En curso"
          icon={Sparkles}
          gradient="bg-gradient-to-br from-purple-400 to-purple-600"
          delay={0.1}
        />
        <StatsCard
          title="Sesiones del Mes"
          value={thisMonthSessions}
          subtitle="Realizadas"
          icon={CalendarCheck}
          gradient="bg-gradient-to-br from-teal-400 to-teal-600"
          delay={0.2}
        />
        <StatsCard
          title="Nuevos este mes"
          value={patients.filter(p => {
            if (!p.created_date) return false;
            const created = new Date(p.created_date);
            const now = new Date();
            return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
          }).length}
          subtitle="Pacientes"
          icon={TrendingUp}
          gradient="bg-gradient-to-br from-rose-400 to-rose-600"
          delay={0.3}
        />
      </div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RecentPatients patients={patients.slice(0, 5)} />
        <ActiveTreatments treatments={treatments} patients={patients} sessions={sessions} />
      </div>

      {/* Quick Actions */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.4 }}
        className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-2xl p-6 text-white"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold mb-1">¿Necesitas ayuda?</h3>
            <p className="text-slate-300 text-sm">
              Accede rápidamente a las funciones más utilizadas
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to={createPageUrl("Patients")}>
              <Button variant="secondary" className="rounded-xl">
                Ver Pacientes
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}