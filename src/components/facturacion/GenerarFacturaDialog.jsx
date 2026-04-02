import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function GenerarFacturaDialog({ open, onClose, citaPreseleccionada }) {
  const queryClient = useQueryClient();
  const today = new Date().toISOString().split("T")[0];

  const [form, setForm] = useState({
    fecha_factura: today,
    subtotal: "",
    descuento: "0",
    abono: "0",
    metodo_pago: "Efectivo",
    estado_pago: "Pendiente",
    notas: "",
  });
  const [selectedCita, setSelectedCita] = useState(null);

  const { data: citas = [] } = useQuery({
    queryKey: ["citas-completadas"],
    queryFn: () => base44.entities.Cita.filter({ estado: "Completada" })
  });

  const { data: facturas = [] } = useQuery({
    queryKey: ["facturas"],
    queryFn: () => base44.entities.Factura.list()
  });

  // Citas sin factura todavía
  const citasFiltradas = citas.filter(c => !facturas.some(f => f.cita_id === c.id));

  useEffect(() => {
    if (citaPreseleccionada) {
      setSelectedCita(citaPreseleccionada);
      setForm(p => ({ ...p, subtotal: citaPreseleccionada.precio || "" }));
    }
  }, [citaPreseleccionada]);

  const set = (key, val) => setForm(p => {
    const updated = { ...p, [key]: val };
    const sub = parseFloat(updated.subtotal) || 0;
    const desc = parseFloat(updated.descuento) || 0;
    const total = Math.max(0, sub - desc);
    const abono = parseFloat(updated.abono) || 0;
    const saldo = Math.max(0, total - abono);
    let estado = "Pendiente";
    if (abono >= total && total > 0) estado = "Pagado";
    else if (abono > 0) estado = "Abono";
    return { ...updated, estado_pago: estado };
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Factura.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["facturas"] });
      queryClient.invalidateQueries({ queryKey: ["citas-completadas"] });
      toast.success("Factura generada exitosamente");
      onClose();
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedCita && !form.paciente_nombre) return toast.error("Selecciona una cita o ingresa el paciente");
    const sub = parseFloat(form.subtotal) || 0;
    const desc = parseFloat(form.descuento) || 0;
    const total = Math.max(0, sub - desc);
    const abono = parseFloat(form.abono) || 0;
    const saldo = Math.max(0, total - abono);
    const numero = `F-${Date.now().toString().slice(-6)}`;
    createMutation.mutate({
      numero_factura: numero,
      cita_id: selectedCita?.id || "",
      paciente_id: selectedCita?.paciente_id || "",
      paciente_nombre: selectedCita?.paciente_nombre || form.paciente_nombre || "",
      profesional: selectedCita?.profesional || "",
      servicio: selectedCita?.servicio || form.servicio || "",
      numero_sesion: selectedCita?.numero_sesion || null,
      fecha_servicio: selectedCita?.fecha || form.fecha_factura,
      fecha_factura: form.fecha_factura,
      subtotal: sub,
      descuento: desc,
      total,
      abono,
      saldo,
      metodo_pago: form.metodo_pago,
      estado_pago: form.estado_pago,
      notas: form.notas,
    });
  };

  const sub = parseFloat(form.subtotal) || 0;
  const desc = parseFloat(form.descuento) || 0;
  const total = Math.max(0, sub - desc);
  const abono = parseFloat(form.abono) || 0;
  const saldo = Math.max(0, total - abono);

  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Generar Factura</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {/* Cita vinculada */}
          <div>
            <Label>Cita completada (opcional)</Label>
            <Select
              value={selectedCita?.id || "manual"}
              onValueChange={v => {
                if (v === "manual") { setSelectedCita(null); return; }
                const c = citas.find(x => x.id === v);
                setSelectedCita(c);
                setForm(p => ({ ...p, subtotal: c?.precio || p.subtotal }));
              }}
            >
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar cita..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">— Sin cita asociada —</SelectItem>
                {citasFiltradas.map(c => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.paciente_nombre} · {c.servicio} · {c.fecha}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedCita && (
            <div className="rounded-xl bg-teal-50 border border-teal-100 px-4 py-3 text-sm text-teal-800 space-y-1">
              <p><strong>Paciente:</strong> {selectedCita.paciente_nombre}</p>
              <p><strong>Servicio:</strong> {selectedCita.servicio}{selectedCita.numero_sesion ? ` · Sesión #${selectedCita.numero_sesion}` : ""}</p>
              {selectedCita.profesional && <p><strong>Profesional:</strong> {selectedCita.profesional}</p>}
              <p><strong>Fecha:</strong> {selectedCita.fecha}</p>
            </div>
          )}

          {!selectedCita && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Paciente *</Label><Input required value={form.paciente_nombre || ""} onChange={e => setForm(p=>({...p, paciente_nombre: e.target.value}))} className="mt-1 rounded-xl" /></div>
              <div><Label>Servicio *</Label><Input required value={form.servicio || ""} onChange={e => setForm(p=>({...p, servicio: e.target.value}))} className="mt-1 rounded-xl" /></div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fecha Factura</Label><Input type="date" value={form.fecha_factura} onChange={e => set("fecha_factura", e.target.value)} className="mt-1 rounded-xl" /></div>
            <div><Label>Método de Pago</Label>
              <Select value={form.metodo_pago} onValueChange={v => set("metodo_pago", v)}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{["Efectivo","Transferencia","Tarjeta débito","Tarjeta crédito","Nequi/Daviplata","Otro"].map(m=><SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Subtotal ($)</Label><Input type="number" min="0" value={form.subtotal} onChange={e => set("subtotal", e.target.value)} className="mt-1 rounded-xl" placeholder="0" /></div>
            <div><Label>Descuento ($)</Label><Input type="number" min="0" value={form.descuento} onChange={e => set("descuento", e.target.value)} className="mt-1 rounded-xl" placeholder="0" /></div>
          </div>

          {/* Resumen de totales */}
          <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>${sub.toLocaleString("es-CO")}</span></div>
            {desc > 0 && <div className="flex justify-between text-red-600"><span>Descuento</span><span>-${desc.toLocaleString("es-CO")}</span></div>}
            <div className="flex justify-between font-bold text-base border-t border-slate-200 pt-1 mt-1"><span>Total</span><span>${total.toLocaleString("es-CO")}</span></div>
          </div>

          <div><Label>Abono ($)</Label>
            <Input type="number" min="0" max={total} value={form.abono} onChange={e => set("abono", e.target.value)} className="mt-1 rounded-xl" placeholder="0" />
          </div>

          {/* Estado y saldo */}
          <div className="rounded-xl px-4 py-3 text-sm space-y-1" style={{ background: form.estado_pago === "Pagado" ? "#f0fdf4" : form.estado_pago === "Abono" ? "#fefce8" : "#fff7ed" }}>
            <div className="flex justify-between"><span className="text-slate-500">Saldo pendiente</span><span className="font-semibold">${saldo.toLocaleString("es-CO")}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Estado</span>
              <span className={`font-semibold ${form.estado_pago === "Pagado" ? "text-green-600" : form.estado_pago === "Abono" ? "text-yellow-600" : "text-orange-600"}`}>{form.estado_pago}</span>
            </div>
          </div>

          <div><Label>Notas</Label><Input value={form.notas} onChange={e => setForm(p=>({...p, notas: e.target.value}))} className="mt-1 rounded-xl" placeholder="Observaciones..." /></div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null} Generar Factura
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}