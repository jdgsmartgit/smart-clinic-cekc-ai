import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import PhotoLightbox from "@/components/ui/PhotoLightbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  User,
  Heart,
  ClipboardCheck,
  Ruler,
  Sparkles,
  CalendarDays,
  Camera,
  FileCheck,
  Leaf,
  StickyNote,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ArrowLeft,
  Scale,
  BarChart2,
  FileDown,
  CreditCard,
  Star
} from "lucide-react";
import { differenceInYears } from "date-fns";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "../../utils";

const navItems = [
  { id: "general", label: "Paciente", icon: User },
  { id: "medical", label: "Antecedentes", icon: Heart },
  { id: "assessment", label: "Valoración Inicial", icon: ClipboardCheck },
  { id: "measurements", label: "Mediciones Corporales", icon: Ruler },
  { id: "lifestyle", label: "Hábitos y Estilo de Vida", icon: Leaf },
  { id: "consents", label: "Consentimiento Informado", icon: FileCheck },
  { id: "treatments", label: "Planes de Tratamiento", icon: Sparkles },
  { id: "citas", label: "Citas", icon: CalendarDays },
  { id: "notes", label: "Notas y Seguimiento", icon: StickyNote },
  { id: "weight", label: "Control de Peso y Obesidad", icon: Scale },
  { id: "progress", label: "Comparativa y Progreso", icon: BarChart2 },
  { id: "export", label: "Exportar Historia Clínica", icon: FileDown },
  { id: "cuenta", label: "Estado de Cuenta", icon: CreditCard },
  { id: "fidelizacion", label: "Fidelización", icon: Star },
];

export default function PatientSidebar({
  patient,
  activeSection,
  onSectionChange,
  collapsed,
  onToggleCollapse,
  sectionStatus = {}
}) {
  const navigate = useNavigate();

  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), new Date(birthDate));
  };

  const age = getAge(patient?.birth_date);

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 280 }}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      className="fixed left-0 top-0 h-full bg-white border-r border-slate-200 z-40 flex flex-col shadow-sm"
    >
      {/* Header con info del paciente */}
      <div className="p-4 border-b border-slate-100">
        {/* Botón volver */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(createPageUrl("Patients"))}
          className={cn(
            "mb-3 text-slate-500 hover:text-slate-700 rounded-lg",
            collapsed ? "w-10 h-10 p-0" : "w-full justify-start"
          )}
        >
          <ArrowLeft className="w-4 h-4" />
          {!collapsed && <span className="ml-2 text-sm">Volver a Pacientes</span>}
        </Button>

        {patient && (
          <div className={cn("flex items-center", collapsed ? "justify-center" : "gap-3")}>
            {patient.profile_photo ? (
              <PhotoLightbox src={patient.profile_photo} alt={`${patient.first_name || ""} ${patient.last_name || ""}`.trim()} className={cn("rounded-full shadow-md", collapsed ? "h-10 w-10" : "h-12 w-12")} />
            ) : (
              <Avatar className={cn("shadow-md", collapsed ? "h-10 w-10" : "h-12 w-12")}>
                <AvatarFallback className="bg-gradient-to-br from-teal-100 to-rose-100 text-slate-700 font-semibold">
                  {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
                </AvatarFallback>
              </Avatar>
            )}
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-slate-800 truncate text-sm">
                  {patient.first_name} {patient.last_name}
                </h2>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {age && <span>{age} años</span>}
                  {patient.sex && (
                    <>
                      <span>•</span>
                      <span>{patient.sex}</span>
                    </>
                  )}
                </div>
                <Badge
                  variant="secondary"
                  title={patient.estado_relacion === "PACIENTE" ? "Paciente: realizó una compra efectiva de un servicio o tratamiento." : patient.estado_relacion === "LEAD" ? "Lead: contacto registrado que aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Estado comercial sin clasificar. Se actualizará cuando se determine su relación comercial."}
                  aria-label={`Estado comercial: ${patient.estado_relacion || "Sin clasificar"}. ${patient.estado_relacion === "PACIENTE" ? "Realizó una compra efectiva de un servicio o tratamiento." : patient.estado_relacion === "LEAD" ? "Aún no ha realizado una compra efectiva de un servicio o tratamiento." : "Sin clasificación comercial."}`}
                  className={cn("mt-1 text-xs cursor-help", patient.estado_relacion === "PACIENTE" ? "bg-teal-100 text-teal-800" : patient.estado_relacion === "LEAD" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600")}
                >
                  {patient.estado_relacion || "Sin clasificar"}
                </Badge>
                <Badge 
                  variant="secondary" 
                  className={cn(
                    "mt-1 text-xs",
                    patient.status === "Activo" 
                      ? "bg-green-100 text-green-700" 
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  {patient.status || "Activo"}
                </Badge>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navegación */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        <div className="space-y-1">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            const hasData = sectionStatus[item.id];
            
            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 rounded-xl transition-all duration-200 group relative",
                  collapsed ? "justify-center p-3" : "px-3 py-2.5",
                  isActive
                    ? "bg-gradient-to-r from-teal-50 to-teal-100/50 text-teal-700 shadow-sm"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-800"
                )}
                title={collapsed ? item.label : undefined}
              >
                <div className="relative">
                  <item.icon
                    className={cn(
                      "w-5 h-5 transition-colors flex-shrink-0",
                      isActive ? "text-teal-600" : "text-slate-400 group-hover:text-slate-600"
                    )}
                  />
                  {hasData && !collapsed && (
                    <CheckCircle2 className="absolute -top-1 -right-1 w-3 h-3 text-green-500" />
                  )}
                </div>
                
                {!collapsed && (
                  <>
                    <span className={cn(
                      "text-sm font-medium truncate flex-1 text-left",
                      isActive && "text-teal-700"
                    )}>
                      {item.label}
                    </span>
                    {hasData && (
                      <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                    )}
                  </>
                )}

                {isActive && (
                  <motion.div
                    layoutId="activeIndicator"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-teal-500 rounded-r-full"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Botón de colapso */}
      <div className="p-3 border-t border-slate-100">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleCollapse}
          className={cn(
            "w-full rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          {!collapsed && <span className="text-xs">Contraer menú</span>}
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </Button>
      </div>
    </motion.aside>
  );
}