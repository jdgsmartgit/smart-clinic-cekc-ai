import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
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
  StickyNote
} from "lucide-react";

const navItems = [
  { id: "general", label: "Datos Generales", icon: User },
  { id: "medical", label: "Antecedentes", icon: Heart },
  { id: "assessment", label: "Valoración", icon: ClipboardCheck },
  { id: "measurements", label: "Mediciones", icon: Ruler },
  { id: "treatments", label: "Tratamientos", icon: Sparkles },
  { id: "sessions", label: "Sesiones", icon: CalendarDays },
  { id: "photos", label: "Fotografías", icon: Camera },
  { id: "consents", label: "Consentimientos", icon: FileCheck },
  { id: "lifestyle", label: "Estilo de Vida", icon: Leaf },
  { id: "notes", label: "Notas", icon: StickyNote },
];

export default function ProfileNavigation({ activeSection, onSectionChange }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      className="bg-white rounded-2xl shadow-sm border border-slate-100 p-3 sticky top-4"
    >
      <nav className="space-y-1">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-200",
                isActive
                  ? "bg-gradient-to-r from-rose-50 to-teal-50 text-slate-800"
                  : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <item.icon
                className={cn(
                  "w-5 h-5",
                  isActive ? "text-teal-600" : "text-slate-400"
                )}
              />
              <span className={cn("font-medium text-sm", isActive && "text-slate-800")}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </motion.div>
  );
}