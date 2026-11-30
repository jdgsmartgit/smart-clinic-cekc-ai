import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function MotivoDialog({ abierto, titulo, descripcion, cargando, onConfirmar, onCerrar }) {
  const [motivo, setMotivo] = useState("");
  useEffect(() => { if (abierto) setMotivo(""); }, [abierto]);
  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sage-600">{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (mínimo 5 caracteres)" className="rounded-lg" />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCerrar} className="rounded-xl">Volver</Button>
          <Button onClick={() => onConfirmar(motivo)} disabled={cargando || motivo.trim().length < 5} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white">Confirmar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}