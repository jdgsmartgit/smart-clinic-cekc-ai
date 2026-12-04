import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { ClipboardList, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function SolicitarDatosLead({ conversacion, tenantId, onEnviar }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const solicitar = async () => {
    if (loading || !conversacion?.id || !tenantId) return;
    setLoading(true);
    try {
      const response = await base44.functions.invoke("gestionarCapturaLead", {
        action: "crear",
        tenantId,
        conversationId: conversacion.id,
      });
      const data = response?.data ?? response;
      if (!data?.success || !data?.url) throw new Error(data?.error || "No fue posible generar el formulario.");
      const enviado = await onEnviar({
        texto: `Para continuar con tu registro en Centro Estético Karo Cruz, completa por favor este formulario seguro: ${data.url}\n\nEl enlace estará disponible durante 48 horas.`,
      });
      if (!enviado) throw new Error("No se pudo enviar el enlace. Puedes intentarlo nuevamente.");
      setOpen(false);
    } catch (error) {
      console.error("SolicitarDatosLead:", error);
      window.alert(error?.response?.data?.error || error?.message || "No fue posible enviar el formulario.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !loading && setOpen(value)}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" disabled={!tenantId || !conversacion?.id} title="Solicitar datos de registro" aria-label="Solicitar datos de registro" className="h-9 w-9 shrink-0 rounded-full text-rose-700 hover:bg-rose-50">
          <ClipboardList className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Solicitar datos de registro</DialogTitle>
          <DialogDescription>Se enviará un enlace personalizado para que el lead registre su identificación, nombres, apellidos, celular, correo y autorización de tratamiento de datos.</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">El formulario estará vinculado a esta conversación y tendrá una vigencia de 48 horas. Al completarlo, Smart Clinik actualizará el registro del lead.</div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancelar</Button>
          <Button type="button" onClick={solicitar} disabled={loading} className="bg-rose-700 hover:bg-rose-800">{loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enviando</> : "Generar y enviar formulario"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
