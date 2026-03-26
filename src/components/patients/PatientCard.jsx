import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPageUrl } from "../../utils";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Phone, Mail, ChevronRight, MoreVertical, Archive, Trash2, Edit, RotateCcw } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { format, differenceInYears } from "date-fns";
import { es } from "date-fns/locale";

export default function PatientCard({ patient, index = 0 }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const getAge = (birthDate) => {
    if (!birthDate) return null;
    return differenceInYears(new Date(), new Date(birthDate));
  };
  const age = getAge(patient.birth_date);

  const archiveMutation = useMutation({
    mutationFn: () => base44.entities.Patient.update(patient.id, { status: patient.status === "Archivado" ? "Activo" : "Archivado" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["patients"] }); toast.success(patient.status === "Archivado" ? "Paciente restaurado" : "Paciente archivado"); },
    onError: () => toast.error("Error")
  });

  const deleteMutation = useMutation({
    mutationFn: () => base44.entities.Patient.delete(patient.id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["patients"] }); toast.success("Paciente eliminado"); },
    onError: () => toast.error("Error")
  });

  const statusBadge = patient.status === "Archivado"
    ? "bg-amber-100 text-amber-700"
    : patient.status === "Inactivo"
    ? "bg-slate-100 text-slate-600"
    : "bg-green-100 text-green-700";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      className="bg-white rounded-2xl p-5 shadow-sm hover:shadow-md border border-slate-100 transition-all duration-300 group"
    >
      <div className="flex items-start gap-4">
        <Link to={createPageUrl(`PatientProfile?id=${patient.id}`)} className="flex-1 flex items-start gap-4">
          <Avatar className="h-14 w-14 shadow-sm flex-shrink-0">
            <AvatarImage src={patient.profile_photo} />
            <AvatarFallback className="bg-gradient-to-br from-rose-100 to-teal-100 text-slate-700 font-semibold text-lg">
              {patient.first_name?.charAt(0)}{patient.last_name?.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-slate-800 truncate">{patient.first_name} {patient.last_name}</h3>
              <Badge variant="secondary" className={`text-xs ${statusBadge}`}>{patient.status || "Activo"}</Badge>
            </div>
            <p className="text-sm text-slate-500 mb-2">
              {patient.document_type} {patient.document_number}
              {age && <span className="mx-2">•</span>}
              {age && <span>{age} años</span>}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              {patient.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{patient.phone}</span>}
              {patient.email && <span className="flex items-center gap-1 truncate max-w-[200px]"><Mail className="w-3 h-3" />{patient.email}</span>}
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-teal-500 transition-colors flex-shrink-0 self-center" />
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400" onClick={(e) => e.stopPropagation()}>
              <MoreVertical className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => navigate(createPageUrl(`EditPatient?id=${patient.id}`))}>
              <Edit className="w-4 h-4 mr-2" />Editar
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => archiveMutation.mutate()}>
              {patient.status === "Archivado"
                ? <><RotateCcw className="w-4 h-4 mr-2" />Restaurar</>
                : <><Archive className="w-4 h-4 mr-2" />Archivar</>}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setConfirmDelete(true)} className="text-red-600">
              <Trash2 className="w-4 h-4 mr-2" />Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar paciente?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará permanentemente a <strong>{patient.first_name} {patient.last_name}</strong> y toda su información. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate()} className="bg-red-500 hover:bg-red-600">Eliminar permanentemente</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}