import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { CalendarClock, Loader2, Send, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SelectorBuscable from "./SelectorBuscable";

const fechaLocal = () => {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
};
const errorTexto = (error) => error?.response?.data?.error || error?.message || "No fue posible completar la operación.";

export default function OfertaHorariosDialog({ conversacion, tenantId, servicios = [], onInteresChange }) {
  const [open, setOpen] = useState(false);
  const [dias, setDias] = useState("7");
  const [franja, setFranja] = useState("CUALQUIERA");
  const [fechaInicio, setFechaInicio] = useState(fechaLocal());
  const [generando, setGenerando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [oferta, setOferta] = useState(null);
  const [ofertaId, setOfertaId] = useState("");
  const [servicioId, setServicioId] = useState(conversacion?.servicio_interes_actual_id || "");
  const [errorConsulta, setErrorConsulta] = useState("");

  const servicioIdentificado = Boolean(servicioId);
  const canalSoportado = ["whatsapp", "instagram", "facebook"].includes(String(conversacion?.canal || "").toLowerCase());
  const limpiar = () => { setOferta(null); setOfertaId(""); setDias("7"); setFranja("CUALQUIERA"); setFechaInicio(fechaLocal()); };

  const generar = async () => {
    if (!servicioIdentificado) {
      toast.error("Selecciona el servicio para consultar sus horarios.");
      return;
    }
    setGenerando(true);
    setErrorConsulta("");
    setOferta(null);
    setOfertaId("");
    try {
      if (servicioId !== (conversacion?.servicio_interes_actual_id || "")) {
        const actualizado = await onInteresChange?.(servicioId);
        if (!actualizado) throw new Error("No fue posible guardar el servicio de interés. Inténtalo nuevamente.");
      }
      const response = await base44.functions.invoke("gestionarOfertasHorarios", {
        conversationId: conversacion.conversacion_id,
        profileId: conversacion.profile_id,
        accountId: conversacion.cuenta_id,
        canal: conversacion.canal,
        empresaId: conversacion.empresa_id,
        sedeId: conversacion.sede_id,
        tenantId,
        dias: Number(dias),
        franja,
        fechaInicio,
        maxOpciones: 5,
        servicioId,
      });
      const data = response?.data || {};
      if (!data.success) throw new Error(data.error || "No fue posible generar opciones.");
      if (data.estado === "SIN_DISPONIBILIDAD" || !data.opciones?.length) {
        setOferta({ ...data, opciones: [] });
        toast.warning("No se encontraron horarios disponibles con esos criterios.");
        return;
      }
      setOferta(data);
      setOfertaId(data.oferta_id || "");
      toast.success("Oferta generada. Revisa las opciones antes de enviarla.");
    } catch (error) {
      const detalle = error?.response?.data?.error || error?.data?.error || error?.message || "No fue posible consultar la disponibilidad.";
      const codigo = error?.response?.data?.code || error?.data?.code || "";
      const mensaje = codigo ? `${detalle} (${codigo})` : detalle;
      console.error("[OfertaHorariosDialog] Error al generar oferta", { conversacionId: conversacion?.id, servicioId, fechaInicio, dias, franja, error });
      setErrorConsulta(mensaje);
      toast.error(mensaje);
    } finally {
      setGenerando(false);
    }
  };

  const enviar = async () => {
    if (!ofertaId || enviando) return;
    setEnviando(true);
    try {
      const response = await base44.functions.invoke("enviarOfertaHorarios", { ofertaId, tenantId });
      const data = response?.data || {};
      if (!data.success || data.estado !== "ENVIADA" || !data.message_id) {
        throw new Error(data.error || "El envío no quedó confirmado.");
      }
      toast.success("Oferta de horarios enviada y confirmada por Zernio.");
      setOferta({ ...oferta, estado: "ENVIADA", message_id: data.message_id });
      setOfertaId("");
    } catch (error) {
      toast.error(errorTexto(error));
    } finally {
      setEnviando(false);
    }
  };

  if (!canalSoportado) return null;

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) limpiar(); }}>
      <DialogTrigger asChild>
        <Button type="button" size="icon" variant="outline" title="Ofrecer Horarios" aria-label="Ofrecer Horarios" className="h-9 w-9 shrink-0 rounded-full border-teal-200 text-teal-700 hover:bg-teal-50">
          <CalendarClock className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Ofrecer horarios disponibles</DialogTitle>
          <DialogDescription>Genera opciones para que el contacto indique su preferencia. Esto no crea una cita ni reserva un horario.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>Servicio para consultar disponibilidad</Label>
          <SelectorBuscable
            value={servicioId}
            onChange={(id) => { setServicioId(id); setOferta(null); setOfertaId(""); }}
            options={servicios.map((servicio) => ({ value: servicio.id, label: servicio.nombre }))}
            placeholder="Busca y selecciona un servicio..."
            vacioLabel="No hay servicios disponibles"
          />
          <p className="text-[11px] text-slate-500">Si seleccionas otro servicio, se actualizará el interés comercial de esta conversación antes de consultar.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="oferta-fecha">Fecha inicial</Label>
            <input id="oferta-fecha" type="date" value={fechaInicio} min={fechaLocal()} onChange={(e) => setFechaInicio(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label>Rango de búsqueda</Label>
            <Select value={dias} onValueChange={setDias}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="7">7 días</SelectItem><SelectItem value="15">15 días</SelectItem><SelectItem value="30">30 días</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Franja horaria</Label>
            <Select value={franja} onValueChange={setFranja}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="CUALQUIERA">Cualquier hora</SelectItem>
                <SelectItem value="MANANA">Mañana (6:00–12:00)</SelectItem>
                <SelectItem value="TARDE">Tarde (12:00–18:00)</SelectItem>
                <SelectItem value="NOCHE">Noche (18:00–24:00)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {!servicioIdentificado && <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-800">Selecciona un servicio para habilitar la consulta de disponibilidad.</p>}
        {errorConsulta && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">{errorConsulta}</div>}
        <Button type="button" onClick={generar} disabled={generando || enviando || !servicioIdentificado || !fechaInicio || !tenantId} className="w-full gap-2">
          {generando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {generando ? "Consultando disponibilidad…" : "Consultar y generar opciones"}
        </Button>
        {oferta && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">{oferta.estado === "ENVIADA" ? "Oferta enviada" : "Revisión de horarios"}</p>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">{oferta.estado || "BORRADOR"}</span>
            </div>
            {oferta.opciones?.length ? <ol className="space-y-1.5">
              {oferta.opciones.map((opcion, index) => <li key={opcion.opcion_id} className="flex items-center gap-2 text-sm text-slate-700"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-700">{index + 1}</span><span>{opcion.fecha} · {opcion.hora}</span></li>)}
            </ol> : <p className="text-xs text-slate-500">No se encontraron opciones disponibles. Modifica los criterios e inténtalo nuevamente.</p>}
            {oferta.estado !== "ENVIADA" && ofertaId && <p className="text-xs text-slate-500">La oferta está en borrador. No se enviará hasta que confirmes.</p>}
            {oferta.estado === "ENVIADA" && <p className="text-xs text-emerald-700">Identificador del mensaje: {oferta.message_id}</p>}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cerrar</Button>
          <Button type="button" onClick={enviar} disabled={!ofertaId || enviando || generando} className="gap-2">
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {enviando ? "Enviando…" : "Confirmar y enviar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
