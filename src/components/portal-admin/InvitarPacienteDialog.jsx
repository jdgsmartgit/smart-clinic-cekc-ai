import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Send, CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";

export default function InvitarPacienteDialog({ open, onClose, acceso }) {
  const queryClient = useQueryClient();
  const [sent, setSent] = useState(false);

  const invitarMutation = useMutation({
    mutationFn: async () => {
      // Enviar invitación por email
      await base44.integrations.Core.SendEmail({
        to: acceso.patient_email,
        subject: "Acceso a tu Portal de Paciente - Smart Clinic",
        body: `Hola ${acceso.patient_nombre},\n\nTe damos la bienvenida al Portal de Pacientes de Smart Clinic.\n\nPuedes acceder a tu portal en el siguiente enlace:\n${window.location.origin}/portal\n\nEn el portal podrás:\n- Consultar tus citas agendadas\n- Ver tu evolución y medidas corporales\n- Revisar tus recomendaciones personalizadas\n- Comunicarte con tu asesora\n- Y mucho más\n\nSi tienes alguna pregunta, no dudes en contactarnos.\n\nSaludos,\nEquipo Smart Clinic`
      });
      // Actualizar registro de acceso
      await base44.entities.PortalAcceso.update(acceso.id, {
        invitacion_enviada: true,
        fecha_invitacion: new Date().toISOString(),
        estado: acceso.estado === "Pendiente" ? "Activo" : acceso.estado
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal_accesos"] });
      setSent(true);
      toast.success("Invitación enviada correctamente");
    }
  });

  const handleClose = () => {
    setSent(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar Invitación al Portal</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          {sent ? (
            <div className="text-center py-6">
              <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="font-semibold text-slate-800">¡Invitación enviada!</p>
              <p className="text-sm text-slate-500 mt-1">
                Se ha enviado el correo a <strong>{acceso?.patient_email}</strong>
              </p>
              <Button onClick={handleClose} className="mt-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                Cerrar
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100">
                <Mail className="w-8 h-8 text-blue-500 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-blue-800">Se enviará una invitación a:</p>
                  <p className="text-sm text-blue-700 font-semibold">{acceso?.patient_email}</p>
                  <p className="text-xs text-blue-600 mt-0.5">Paciente: {acceso?.patient_nombre}</p>
                </div>
              </div>
              <p className="text-sm text-slate-500">
                El correo incluirá el enlace al portal y las instrucciones para que el paciente
                acceda a su información.
              </p>
              <div className="flex gap-3 justify-end">
                <Button variant="outline" onClick={handleClose} className="rounded-xl">Cancelar</Button>
                <Button
                  onClick={() => invitarMutation.mutate()}
                  disabled={invitarMutation.isPending}
                  className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
                >
                  {invitarMutation.isPending
                    ? <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    : <Send className="w-4 h-4 mr-2" />}
                  Enviar Invitación
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}