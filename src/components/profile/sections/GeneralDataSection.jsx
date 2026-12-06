import React from "react";
import { motion } from "framer-motion";
import { User, MapPin, Briefcase, Heart, Phone, Building2, StickyNote, AtSign, BadgeCheck } from "lucide-react";
import { differenceInYears, format } from "date-fns";
import { es } from "date-fns/locale";

const InfoItem = ({ label, value, icon: Icon }) => (
  <div className="flex items-start gap-3">
    {Icon && (
      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Icon className="w-4 h-4 text-slate-500" />
      </div>
    )}
    <div>
      <p className="text-xs text-slate-400 uppercase tracking-wide">{label}</p>
      <p className="text-slate-700 font-medium">{value || "No registrado"}</p>
    </div>
  </div>
);

export default function GeneralDataSection({ patient }) {
  const parseLocalDate = (dateStr) => {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), parseLocalDate(birthDate));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
          <BadgeCheck className="w-5 h-5 text-teal-600" />
          Estado del cliente
        </h3>
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <span
            title={patient.estado_relacion === "PACIENTE" ? "Paciente: realizó una compra efectiva de un servicio o tratamiento." : patient.estado_relacion === "LEAD" ? "Lead: contacto registrado que aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Estado comercial sin clasificar. Se actualizará cuando se determine su relación comercial."}
            aria-label={`Estado comercial: ${patient.estado_relacion || "Sin clasificar"}. ${patient.estado_relacion === "PACIENTE" ? "Realizó una compra efectiva de un servicio o tratamiento." : patient.estado_relacion === "LEAD" ? "Aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Sin clasificación comercial."}`}
            className={`inline-flex items-center rounded-full px-3 py-1.5 text-sm font-semibold cursor-help ${patient.estado_relacion === "PACIENTE" ? "bg-teal-100 text-teal-800" : patient.estado_relacion === "LEAD" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"}`}
          >
            {patient.estado_relacion || "Sin clasificar"}
          </span>
          <span className="text-xs text-slate-500">Estado comercial de la persona</span>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
          <User className="w-5 h-5 text-teal-600" />
          Información Personal
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <InfoItem label="Nombres" value={patient.first_name} />
          <InfoItem label="Apellidos" value={patient.last_name} />
          <InfoItem label="Tipo de Documento" value={patient.document_type} />
          <InfoItem label="Número de Documento" value={patient.document_number} />
          <InfoItem 
            label="Fecha de Nacimiento" 
            value={patient.birth_date ? `${format(parseLocalDate(patient.birth_date), "d 'de' MMMM 'de' yyyy", { locale: es })} (${getAge(patient.birth_date)} años)` : null} 
          />
          <InfoItem label="Sexo" value={patient.sex} />
          <InfoItem label="Estado Civil" value={patient.marital_status} />
          <InfoItem label="Ocupación" value={patient.occupation} icon={Briefcase} />
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-teal-600" />
          Información de Contacto
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <InfoItem label="Teléfono" value={patient.phone} icon={Phone} />
          <InfoItem label="WhatsApp" value={patient.whatsapp} />
          <InfoItem label="Correo Electrónico" value={patient.email} />
          <InfoItem label="Perfil Social" value={patient.perfil_social} icon={AtSign} />
          <div className="md:col-span-2 lg:col-span-3">
            <InfoItem label="Dirección" value={patient.address} icon={MapPin} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
          <Heart className="w-5 h-5 text-red-500" />
          Contacto de Emergencia
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <InfoItem label="Nombre" value={patient.emergency_contact_name} />
          <InfoItem label="Teléfono" value={patient.emergency_contact_phone} icon={Phone} />
          <InfoItem label="Parentesco" value={patient.emergency_contact_relationship} />
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h3 className="text-lg font-semibold text-slate-800 mb-6 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-purple-500" />
          Información Adicional
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <InfoItem label="EPS" value={patient.eps} />
          <InfoItem label="IPS" value={patient.ips} />
          {patient.nota && (
            <div className="md:col-span-2 lg:col-span-3">
              <InfoItem label="Nota" value={patient.nota} icon={StickyNote} />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}