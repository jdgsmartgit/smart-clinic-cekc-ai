import React from "react";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Phone, Mail, Calendar, Edit2, MessageCircle } from "lucide-react";
import { differenceInYears, format } from "date-fns";
import { es } from "date-fns/locale";

export default function PatientHeader({ patient, onEdit }) {
  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), new Date(birthDate));
  };

  const age = getAge(patient.birth_date);

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100"
    >
      <div className="flex flex-col md:flex-row md:items-center gap-6">
        <Avatar className="h-24 w-24 shadow-lg">
          <AvatarImage src={patient.profile_photo} />
          <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-bold text-2xl">
            {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-800">
              {patient.first_name} {patient.last_name}
            </h1>
            <Badge
              className={`${
                patient.status === "Activo"
                  ? "bg-green-100 text-green-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {patient.status || "Activo"}
            </Badge>
          </div>

          <p className="text-slate-500 mb-3">
            {patient.document_type} {patient.document_number}
            {age && <span className="mx-2">•</span>}
            {age && <span>{age} años</span>}
            {patient.sex && <span className="mx-2">•</span>}
            {patient.sex}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
            {patient.phone && (
              <a href={`tel:${patient.phone}`} className="flex items-center gap-1 hover:text-teal-600 transition-colors">
                <Phone className="w-4 h-4" />
                {patient.phone}
              </a>
            )}
            {patient.whatsapp && (
              <a
                href={`https://wa.me/${patient.whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-green-600 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            )}
            {patient.email && (
              <a href={`mailto:${patient.email}`} className="flex items-center gap-1 hover:text-teal-600 transition-colors">
                <Mail className="w-4 h-4" />
                {patient.email}
              </a>
            )}
            {patient.created_date && (
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                Desde {format(new Date(patient.created_date), "MMMM yyyy", { locale: es })}
              </span>
            )}
          </div>
        </div>

        <Button
          variant="outline"
          onClick={onEdit}
          className="rounded-xl self-start"
        >
          <Edit2 className="w-4 h-4 mr-2" />
          Editar
        </Button>
      </div>
    </motion.div>
  );
}