import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "../../utils";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChevronRight, Calendar } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function RecentPatients({ patients }) {
  if (!patients || patients.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Pacientes Recientes</h3>
        <div className="text-center py-8">
          <p className="text-slate-400">No hay pacientes registrados</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
      className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100"
    >
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-slate-800">Pacientes Recientes</h3>
        <Link
          to={createPageUrl("Patients")}
          className="text-sm text-teal-600 hover:text-teal-700 font-medium flex items-center gap-1"
        >
          Ver todos
          <ChevronRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="space-y-3">
        {patients.map((patient, index) => (
          <Link
            key={patient.id}
            to={createPageUrl(`PatientProfile?id=${patient.id}`)}
            className="flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50 transition-colors group"
          >
            <Avatar className="h-12 w-12">
              <AvatarImage src={patient.profile_photo} />
              <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-medium">
                {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-slate-800 truncate">
                {patient.first_name} {patient.last_name}
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Calendar className="w-3 h-3" />
                <span>
                  {patient.created_date
                    ? format(new Date(patient.created_date), "d MMM yyyy", { locale: es })
                    : "Sin fecha"}
                </span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-teal-500 transition-colors" />
          </Link>
        ))}
      </div>
    </motion.div>
  );
}