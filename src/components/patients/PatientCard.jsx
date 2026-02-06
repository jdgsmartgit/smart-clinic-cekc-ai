import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "../../utils";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Phone, Mail, Calendar, ChevronRight } from "lucide-react";
import { format, differenceInYears } from "date-fns";
import { es } from "date-fns/locale";

export default function PatientCard({ patient, index = 0 }) {
  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), new Date(birthDate));
  };

  const age = getAge(patient.birth_date);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
    >
      <Link
        to={createPageUrl(`PatientProfile?id=${patient.id}`)}
        className="block bg-white rounded-2xl p-5 shadow-sm hover:shadow-md border border-slate-100 transition-all duration-300 group"
      >
        <div className="flex items-start gap-4">
          <Avatar className="h-14 w-14 shadow-sm">
            <AvatarImage src={patient.profile_photo} />
            <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-semibold text-lg">
              {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
            </AvatarFallback>
          </Avatar>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-slate-800 truncate">
                {patient.first_name} {patient.last_name}
              </h3>
              <Badge
                variant="secondary"
                className={`text-xs ${
                  patient.status === "Activo"
                    ? "bg-green-100 text-green-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {patient.status || "Activo"}
              </Badge>
            </div>
            
            <p className="text-sm text-slate-500 mb-2">
              {patient.document_type} {patient.document_number}
              {age && <span className="mx-2">•</span>}
              {age && <span>{age} años</span>}
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              {patient.phone && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {patient.phone}
                </span>
              )}
              {patient.email && (
                <span className="flex items-center gap-1 truncate max-w-[200px]">
                  <Mail className="w-3 h-3" />
                  {patient.email}
                </span>
              )}
            </div>
          </div>

          <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-teal-500 transition-colors flex-shrink-0" />
        </div>
      </Link>
    </motion.div>
  );
}