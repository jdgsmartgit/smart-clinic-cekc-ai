import React, { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Send, CheckCircle2, Mail, Copy, MessageCircle, Link, Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export default function InvitarPacienteDialog({ open, onClose, acceso }) {
  const queryClient = useQueryClient();
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invitationUrl, setInvitationUrl] = useState("");
  const [generatingToken, setGeneratingToken] = useState(false);

  // Generar token al abrir el diálogo
  useEffect(() => {
    if (open && acceso?.id) {
      generateToken();
    }
  }, [open, acceso?.id]);

  const generateToken = async () => {
    setGeneratingToken(true);
    try {
      // Invitar al paciente como usuario de la app (rol "user") para que pueda hacer login
      if (acceso?.patient_email) {
        try {
          await base44.users.inviteUser(acceso.patient_email, "user");
        } catch (e) {
          // Si ya existe el usuario, ignorar el error
        }
      }
      const res = await base44.functions.invoke("generarTokenInvitacion", { accesoId: acceso.id });
      const token = res.data.token;
      const url = `${window.location.origin}/portal/invitacion?token=${token}`;
      setInvitationUrl(url);
    } catch (err) {
      toast.error("Error generando enlace de invitación");
    } finally {
      setGeneratingToken(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(invitationUrl);
    setCopied(true);
    toast.success("Enlace copiado al portapapeles");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    const nombre = acceso?.patient_nombre || "Paciente";
    const mensaje = encodeURIComponent(
      `Hola ${nombre} 👋, te invitamos a acceder a tu portal de paciente de Smart Clinic 🌸\n\nPara activar tu acceso:\n\n1️⃣ Abre este enlace:\n${invitationUrl}\n\n2️⃣ Revisa tu correo (${acceso?.patient_email}) — recibirás un mensaje de Smart Clinic para *crear tu contraseña*. Revisa también la carpeta de spam.\n\n3️⃣ Una vez creada tu contraseña, ingresa al portal con tu correo y la clave que tú misma creaste.\n\n⏳ El enlace de activación expira en 7 días.\n\n¡Te esperamos!`
    );
    window.open(`https://wa.me/?text=${mensaje}`, "_blank");
  };

  const invitarMutation = useMutation({
    mutationFn: async () => {
      await base44.functions.invoke('enviarInvitacionPortal', {
        accesoId: acceso.id,
        patientEmail: acceso.patient_email,
        patientNombre: acceso.patient_nombre,
        invitationUrl,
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
    setCopied(false);
    setInvitationUrl("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar Invitación al Portal</DialogTitle>
        </DialogHeader>

        <div className="py-2 space-y-4">
          {/* Paciente info */}
          <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-sm font-semibold text-slate-600 shrink-0">
              {acceso?.patient_nombre?.charAt(0) || "?"}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">{acceso?.patient_nombre}</p>
              <p className="text-xs text-slate-500">{acceso?.patient_email}</p>
            </div>
          </div>

          {sent ? (
            <div className="text-center py-4">
              <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
              <p className="font-semibold text-slate-800">¡Invitación enviada por correo!</p>
              <p className="text-sm text-slate-500 mt-1">
                Enviada a <strong>{acceso?.patient_email}</strong>
              </p>
              <Button onClick={handleClose} className="mt-4 rounded-xl bg-teal-500 hover:bg-teal-600 text-white">
                Cerrar
              </Button>
            </div>
          ) : (
            <>
              {/* Enlace generado */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <Link className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-xs font-semibold text-slate-500 uppercase">Enlace de invitación</span>
                  </div>
                  <button
                    onClick={generateToken}
                    disabled={generatingToken}
                    className="text-xs text-teal-600 hover:text-teal-700 flex items-center gap-1 disabled:opacity-50"
                    title="Regenerar enlace"
                  >
                    <RefreshCw className={`w-3 h-3 ${generatingToken ? "animate-spin" : ""}`} />
                    Regenerar
                  </button>
                </div>
                {generatingToken ? (
                  <div className="flex items-center gap-2 py-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                    <span className="text-xs text-slate-400">Generando enlace seguro...</span>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 break-all font-mono bg-white rounded-lg px-3 py-2 border border-slate-100">
                    {invitationUrl}
                  </p>
                )}
                <p className="text-[11px] text-slate-400 mt-1.5">⏳ Expira en 7 días</p>
              </div>

              {/* Opciones de envío */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-400 uppercase">Cómo enviar</p>

                {/* Copiar enlace */}
                <button
                  onClick={handleCopyLink}
                  disabled={!invitationUrl}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors text-left disabled:opacity-40"
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${copied ? "bg-green-100" : "bg-slate-100"}`}>
                    {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4 text-slate-600" />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-700">{copied ? "¡Copiado!" : "Copiar enlace"}</p>
                    <p className="text-xs text-slate-400">Pega en WhatsApp, SMS u otro medio</p>
                  </div>
                </button>

                {/* WhatsApp */}
                <button
                  onClick={handleWhatsApp}
                  disabled={!invitationUrl}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-green-200 hover:border-green-300 hover:bg-green-50 transition-colors text-left disabled:opacity-40"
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
                  disabled={invitarMutation.isPending || !invitationUrl}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-teal-200 hover:border-teal-300 hover:bg-teal-50 transition-colors text-left disabled:opacity-40"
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

              <div className="flex justify-end pt-1">
                <Button variant="outline" onClick={handleClose} className="rounded-xl">Cerrar</Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}