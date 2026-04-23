import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Loader2, Send, Megaphone } from "lucide-react";
import { toast } from "sonner";

export default function NotificacionMasivaDialog({ open, onClose, accesos = [] }) {
  const [form, setForm] = useState({ titulo: "", mensaje: "", tipo: "Administrativo", destinatarios: "todos" });
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    setLoading(true);
    const activos = accesos.filter(a =>
      form.destinatarios === "todos" ? a.estado === "Activo" : a.estado === form.destinatarios
    );

    try {
      for (const acc of activos) {
        await base44.entities.NotificacionPaciente.create({
          paciente_id: acc.patient_id,
          titulo: form.titulo,
          mensaje: form.mensaje,
          tipo: form.tipo,
          leido: false,
          fecha_envio: new Date().toISOString().split("T")[0]
        });
      }
      toast.success(`Notificación enviada a ${activos.length} pacientes`);
      onClose();
      setForm({ titulo: "", mensaje: "", tipo: "Administrativo", destinatarios: "todos" });
    } catch (e) {
      toast.error("Error al enviar notificaciones");
    } finally {
      setLoading(false);
    }
  };

  const activos = accesos.filter(a => a.estado === "Activo");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-teal-600" />
            Enviar Notificación Masiva
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="p-3 bg-teal-50 rounded-xl border border-teal-100 text-sm text-teal-700">
            <strong>{activos.length}</strong> pacientes con acceso activo al portal
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={v => setForm(f => ({ ...f, tipo: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Administrativo","Cita","Tratamiento","Motivación","Agua","Nutrición"].map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Destinatarios</Label>
              <Select value={form.destinatarios} onValueChange={v => setForm(f => ({ ...f, destinatarios: v }))}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos los activos</SelectItem>
                  <SelectItem value="Activo">Solo activos</SelectItem>
                  <SelectItem value="Suspendido">Suspendidos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Título *</Label>
            <Input
              value={form.titulo}
              onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
              className="mt-1 rounded-xl"
              placeholder="Ej: Recordatorio de cita"
            />
          </div>

          <div>
            <Label>Mensaje *</Label>
            <Textarea
              value={form.mensaje}
              onChange={e => setForm(f => ({ ...f, mensaje: e.target.value }))}
              className="mt-1 rounded-xl"
              rows={4}
              placeholder="Escribe el mensaje para los pacientes..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
            <Button
              onClick={handleSend}
              disabled={loading || !form.titulo || !form.mensaje}
              className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Send className="w-4 h-4 mr-2" />}
              Enviar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}