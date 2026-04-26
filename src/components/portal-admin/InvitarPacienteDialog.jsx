import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Send, CheckCircle2, Mail, Copy, MessageCircle, Link, Check } from "lucide-react";
import { toast } from "sonner";

export default function InvitarPacienteDialog({ open, onClose, acceso }) {
  const queryClient = useQueryClient();
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);

  const portalUrl = `${window.location.origin}/portal`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(portalUrl);
    setCopied(true);
    toast.success("Enlace copiado al portapapeles");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    const nombre = acceso?.patient_nombre || "Paciente";
    const mensaje = encodeURIComponent(
      `Hola ${nombre} 👋, te invitamos a acceder a tu portal de paciente donde podrás ver tu historial, citas y más.\n\n🔗 Ingresa aquí: ${portalUrl}\n\nSi tienes dudas, no dudes en contactarnos.`
    );
    window.open(`https://wa.me/?text=${mensaje}`, "_blank");
  };

  const invitarMutation = useMutation({
    mutationFn: async () => {
      await base44.functions.invoke('enviarInvitacionPortal', {
        accesoId: acceso.id,
        patientEmail: acceso.patient_email,
        patientNombre: acceso.patient_nombre,
        portalUrl,
      });
      if (acceso.estado === "Pendiente") {
        await base44.entities.PortalAcceso.update(acceso.id, { estado: "Activo" });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal_accesos"] });
      setSent(true);
      toast.success("Invitación enviada correctamente");
    }
  });

  const handleClose = () => {
    setSent(false);
    setCopied(false);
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
              <p className="font-semibold text-slate-800">¡Invitación enviada por correo!</p>
              <p className="text-sm text-slate-500 mt-1">
                Se ha enviado el correo a <strong>{acceso?.patient_email}</strong>
              </p>
              {/* Opciones de compartir también tras el envío */}
              <div className="mt-5 space-y-2">
                <p className="text-xs text-slate-400 mb-2">También puedes compartir el enlace directamente:</p>
                <div className="flex gap-2 justify-center">
                  <Button variant="outline" size="sm" onClick={handleCopyLink} className="rounded-xl gap-2">
                    {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "¡Copiado!" : "Copiar enlace"}
                  </Button>
                  <Button size="sm" onClick={handleWhatsApp} className="rounded-xl bg-green-500 hover:bg-green-600 text-white gap-2">
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </Button>
                </div>
              </div>
              <Button onClick={handleClose} className="mt-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                Cerrar
              </Button>
            </div>
          ) : (
            <>
              {/* Paciente info */}
              <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100">
                <Mail className="w-8 h-8 text-blue-500 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-blue-800">Paciente:</p>
                  <p className="text-sm font-semibold text-blue-900">{acceso?.patient_nombre}</p>
                  <p className="text-xs text-blue-600">{acceso?.patient_email}</p>
                </div>
              </div>

              {/* Enlace del portal */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Link className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-500 uppercase">Enlace del portal</span>
                </div>
                <p className="text-xs text-slate-600 break-all font-mono bg-white rounded-lg px-3 py-2 border border-slate-100">
                  {portalUrl}
                </p>
              </div>

              {/* Opciones de envío */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">Opciones de envío</p>

                {/* Copiar enlace */}
                <button
                  onClick={handleCopyLink}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors text-left"
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${copied ? "bg-green-100" : "bg-slate-100"}`}>
                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-700">{copied ? "¡Enlace copiado!" : "Copiar enlace"}</p>
                    <p className="text-xs text-slate-400">Pega el enlace en cualquier medio</p>
                  </div>
                </button>

                {/* WhatsApp */}
                <button
                  onClick={handleWhatsApp}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-green-200 hover:border-green-300 hover:bg-green-50 transition-colors text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-green-100 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-green-800">Compartir por WhatsApp</p>
                    <p className="text-xs text-green-600">Abre WhatsApp con mensaje pre-llenado</p>
                  </div>
                </button>

                {/* Email */}
                <button
                  onClick={() => invitarMutation.mutate()}
                  disabled={invitarMutation.isPending}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-teal-200 hover:border-teal-300 hover:bg-teal-50 transition-colors text-left disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-teal-100 flex items-center justify-center shrink-0">
                    {invitarMutation.isPending
                      ? <Loader2 className="w-4 h-4 text-teal-600 animate-spin" />
                      : <Send className="w-4 h-4 text-teal-600" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-teal-800">Enviar por correo electrónico</p>
                    <p className="text-xs text-teal-600">{acceso?.patient_email}</p>
                  </div>
                </button>
              </div>

              <div className="flex justify-end">
                <Button variant="outline" onClick={handleClose} className="rounded-xl">Cerrar</Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}