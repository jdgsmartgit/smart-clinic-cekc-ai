import React, { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import PhotoLightbox from "@/components/ui/PhotoLightbox";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Menu,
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
  { id: "general", label: "Datos del Paciente", icon: User },
  { id: "medical", label: "Antecedentes", icon: Heart },
  { id: "assessment", label: "Valoración Inicial", icon: ClipboardCheck },
  { id: "measurements", label: "Mediciones Corporales", icon: Ruler },
  { id: "treatments", label: "Planes de Tratamiento", icon: Sparkles },
  { id: "citas", label: "Citas", icon: CalendarDays },
  { id: "consents", label: "Consentimientos Informados", icon: FileCheck },
  { id: "lifestyle", label: "Hábitos y Estilo de Vida", icon: Leaf },
  { id: "notes", label: "Seguimiento y Observaciones", icon: StickyNote },
  { id: "weight", label: "Control de Peso y Obesidad", icon: Scale },
  { id: "progress", label: "Comparativa y Progreso", icon: BarChart2 },
  { id: "export", label: "Exportar Historia Clínica", icon: FileDown },
  { id: "cuenta", label: "Estado de Cuenta", icon: CreditCard },
  { id: "fidelizacion", label: "Fidelización", icon: Star },
];

export default function MobileSectionNav({
  patient,
  activeSection,
  onSectionChange,
  sectionStatus = {}
}) {
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();

  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), new Date(birthDate));
  };

  const age = getAge(patient?.birth_date);
  const currentSection = navItems.find(item => item.id === activeSection);

  const handleSectionChange = (sectionId) => {
    onSectionChange(sectionId);
    setOpen(false);
  };

  return (
    <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-white border-b border-slate-200 px-4 py-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-lg">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80 p-0">
              <SheetHeader className="p-4 border-b border-slate-100">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    navigate(createPageUrl("Patients"));
                  }}
                  className="w-full justify-start text-slate-500 hover:text-slate-700 mb-3"
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Volver a Pacientes
                </Button>
                
                {patient && (
                  <div className="flex items-center gap-3">
                    {patient.profile_photo ? (
                      <PhotoLightbox src={patient.profile_photo} alt={`${patient.first_name || ""} ${patient.last_name || ""}`.trim()} className="h-12 w-12 shadow-md" />
                    ) : (
                      <Avatar className="h-12 w-12 shadow-md">
                        <AvatarFallback className="bg-gradient-to-br from-teal-100 to-rose-100 text-slate-700 font-semibold">
                          {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div className="flex-1 min-w-0 text-left">
                      <SheetTitle className="text-base truncate">
                        {patient.first_name} {patient.last_name}
                      </SheetTitle>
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
                        className={`mt-1 text-xs cursor-help ${patient.estado_relacion === "PACIENTE" ? "bg-teal-100 text-teal-800" : patient.estado_relacion === "LEAD" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"}`}
                      >
                        {patient.estado_relacion || "Sin clasificar"}
                      </Badge>
                    </div>
                  </div>
                )}
              </SheetHeader>

              <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-120px)]">
                {navItems.map((item) => {
                  const isActive = activeSection === item.id;
                  const hasData = sectionStatus[item.id];
                  
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSectionChange(item.id)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                        isActive
                          ? "bg-gradient-to-r from-teal-50 to-teal-100/50 text-teal-700"
                          : "text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <item.icon
                        className={cn(
                          "w-5 h-5",
                          isActive ? "text-teal-600" : "text-slate-400"
                        )}
                      />
                      <span className={cn(
                        "text-sm font-medium flex-1 text-left",
                        isActive && "text-teal-700"
                      )}>
                        {item.label}
                      </span>
                      {hasData && (
                        <CheckCircle2 className="w-4 h-4 text-green-500" />
                      )}
                    </button>
                  );
                })}
              </nav>
            </SheetContent>
          </Sheet>

          {patient && (
            <div className="flex items-center gap-2">
              {patient.profile_photo ? (
                <PhotoLightbox src={patient.profile_photo} alt={`${patient.first_name || ""} ${patient.last_name || ""}`.trim()} className="h-8 w-8" />
              ) : (
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-gradient-to-br from-teal-100 to-rose-100 text-slate-700 text-xs font-semibold">
                    {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
                  </AvatarFallback>
                </Avatar>
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate max-w-[150px]">
                  {patient.first_name} {patient.last_name}
                </p>
              </div>
            </div>
          )}
        </div>

        {currentSection && (
          <Badge variant="secondary" className="bg-teal-50 text-teal-700 text-xs">
            {currentSection.label}
          </Badge>
        )}
      </div>
    </div>
  );
}