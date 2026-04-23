import React from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Calendar, TrendingUp, FileText, CreditCard,
  MessageCircle, Star, FolderOpen, Circle, Gift
} from "lucide-react";

const PERMISOS = [
  { key: "ver_citas",          label: "Citas",           icon: Calendar },
  { key: "ver_evolucion",      label: "Evolución",       icon: TrendingUp },
  { key: "ver_historia",       label: "Historia Clínica",icon: FileText },
  { key: "ver_cuenta",         label: "Estado de Cuenta",icon: CreditCard },
  { key: "usar_chat",          label: "Chat con asesora",icon: MessageCircle },
  { key: "ver_recomendaciones",label: "Recomendaciones", icon: Star },
  { key: "ver_documentos",     label: "Documentos",      icon: FolderOpen },
  { key: "ver_ciclo",          label: "Ciclo Menstrual", icon: Circle },
  { key: "ver_fidelizacion",   label: "Fidelización",    icon: Gift },
];

export default function PermisosEditor({ permisos = {}, onChange }) {
  const defaultPermisos = {
    ver_citas: true, ver_evolucion: true, ver_historia: true,
    ver_cuenta: true, usar_chat: true, ver_recomendaciones: true,
    ver_documentos: true, ver_ciclo: true, ver_fidelizacion: true,
    ...permisos
  };

  const toggle = (key) => {
    onChange({ ...defaultPermisos, [key]: !defaultPermisos[key] });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {PERMISOS.map(({ key, label, icon: Icon }) => (
        <div key={key} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
          <div className="flex items-center gap-2">
            <Icon className="w-4 h-4 text-slate-400" />
            <Label className="text-sm cursor-pointer">{label}</Label>
          </div>
          <Switch
            checked={!!defaultPermisos[key]}
            onCheckedChange={() => toggle(key)}
          />
        </div>
      ))}
    </div>
  );
}