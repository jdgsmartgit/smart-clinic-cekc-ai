import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function EditarPagoDialog({ factura, open, onClose }) {
  const queryClient = useQueryClient();
  const [abono, setAbono] = useState(0);
  const [metodo, setMetodo] = useState("Efectivo");
  const [notas, setNotas] = useState("");

  useEffect(() => {
    if (factura) {
      setAbono(factura.abono || 0);
      setMetodo(factura.metodo_pago || "Efectivo");
      setNotas(factura.notas || "");
    }
  }, [factura]);

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.Factura.update(factura.id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas"] }); toast.success("Pago actualizado"); onClose(); }
  });
  const deleteMutation = useMutation({
    mutationFn: () => base44.entities.Factura.delete(factura.id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["facturas"] }); toast.success("Factura eliminada"); onClose(); }
  });

  if (!factura) return null;
  const total = factura.total || 0;
  const saldo = Math.max(0, total - (parseFloat(abono) || 0));
  let estado = "Pendiente";
  if ((parseFloat(abono) || 0) >= total && total > 0) estado = "Pagado";
  else if ((parseFloat(abono) || 0) > 0) estado = "Abono";

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Registrar Pago · {factura.numero_factura}</DialogTitle></DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 text-sm space-y-1">
            <p className="font-semibold text-slate-800">{factura.paciente_nombre}</p>
            <p className="text-slate-500">{factura.servicio}{factura.numero_sesion ? ` · Sesión #${factura.numero_sesion}` : ""}</p>
            <p className="text-slate-500">Total: <strong>${total.toLocaleString("es-CO")}</strong></p>
          </div>
          <div>
            <Label>Abono ($)</Label>
            <Input type="number" min="0" max={total} value={abono} onChange={e => setAbono(e.target.value)} className="mt-1 rounded-xl" />
          </div>
          <div>
            <Label>Método de Pago</Label>
            <Select value={metodo} onValueChange={setMetodo}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>{["Efectivo","Transferencia","Tarjeta débito","Tarjeta crédito","Nequi/Daviplata","Otro"].map(m=><SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Notas</Label>
            <Input value={notas} onChange={e => setNotas(e.target.value)} className="mt-1 rounded-xl" placeholder="Observaciones..." />
          </div>
          <div className={`rounded-xl px-4 py-3 text-sm space-y-1 ${estado === "Pagado" ? "bg-green-50" : estado === "Abono" ? "bg-yellow-50" : "bg-orange-50"}`}>
            <div className="flex justify-between"><span className="text-slate-500">Saldo</span><span className="font-semibold">${saldo.toLocaleString("es-CO")}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Estado</span>
              <span className={`font-bold ${estado === "Pagado" ? "text-green-600" : estado === "Abono" ? "text-yellow-600" : "text-orange-600"}`}>{estado}</span>
            </div>
          </div>
          <div className="flex justify-between pt-1">
            <Button variant="outline" size="sm" onClick={() => { if (confirm("¿Eliminar esta factura?")) deleteMutation.mutate(); }} disabled={deleteMutation.isPending} className="rounded-xl text-red-600 border-red-200 hover:bg-red-50">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
              <Button onClick={() => updateMutation.mutate({ abono: parseFloat(abono)||0, saldo, estado_pago: estado, metodo_pago: metodo, notas })} disabled={updateMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null} Guardar
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}