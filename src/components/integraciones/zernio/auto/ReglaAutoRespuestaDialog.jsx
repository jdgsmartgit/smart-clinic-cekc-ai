import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";

const VACIA = {
  nombre: "",
  palabras_clave: [],
  canales: [],
  instruccion: "",
  prioridad: 10,
  activa: true,
};

export default function ReglaAutoRespuestaDialog({ abierto, regla, onCerrar, onGuardar }) {
  const [form, setForm] = useState(VACIA);
  const [claves, setClaves] = useState("");
  const [canales, setCanales] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    setForm({ ...VACIA, ...(regla || {}) });
    setClaves((regla?.palabras_clave || []).join(", "));
    setCanales((regla?.canales || []).join(", "));
  }, [regla, abierto]);

  const set = (campo, valor) => setForm((prev) => ({ ...prev, [campo]: valor }));

  const enviar = async () => {
    setGuardando(true);
    const ok = await onGuardar({
      ...form,
      palabras_clave: claves.split(",").map((item) => item.trim()).filter(Boolean),
      canales: canales.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean),
    });
    setGuardando(false);
    if (ok) setForm(VACIA);
  };

  return (
    <Dialog open={abierto} onOpenChange={(valor) => !valor && onCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{regla?.id ? "Editar regla" : "Nueva regla"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-slate-600">Nombre</Label>
            <Input
              value={form.nombre}
              onChange={(e) => set("nombre", e.target.value)}
              placeholder="Precios de tratamientos faciales"
              className="rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-600">Palabras o frases clave</Label>
            <Input
              value={claves}
              onChange={(e) => setClaves(e.target.value)}
              placeholder="precio, cuánto cuesta, tarifa"
              className="rounded-xl"
            />
            <p className="text-[11px] text-slate-500">Sepáralas con comas. Si la dejas vacía, la regla aplica a todos los mensajes.</p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-600">Canales (opcional)</Label>
            <Input
              value={canales}
              onChange={(e) => setCanales(e.target.value)}
              placeholder="instagram, whatsapp"
              className="rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-600">Instrucción para el asistente</Label>
            <Textarea
              rows={4}
              value={form.instruccion || ""}
              onChange={(e) => set("instruccion", e.target.value)}
              placeholder="Responde con la tarifa del servicio y ofrece agendar una valoración."
              className="rounded-xl resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">Prioridad</Label>
              <Input
                type="number"
                min={1}
                max={999}
                value={form.prioridad}
                onChange={(e) => set("prioridad", Number(e.target.value))}
                className="rounded-xl"
              />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
              <span className="text-xs text-slate-600">Activa</span>
              <Switch checked={form.activa !== false} onCheckedChange={(valor) => set("activa", valor)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={onCerrar} className="rounded-xl">Cancelar</Button>
            <Button
              onClick={enviar}
              disabled={guardando || !form.nombre.trim()}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2"
            >
              {guardando && <Loader2 className="w-4 h-4 animate-spin" />} Guardar regla
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}