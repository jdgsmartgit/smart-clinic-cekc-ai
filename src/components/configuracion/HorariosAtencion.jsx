import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { CalendarClock, Clock3, Plus, Save, Trash2, Info, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const DIAS = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"],
  ["jueves", "Jueves"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"]
];
const DIA_DEFAULT = { activo: false, apertura: "09:00", cierre: "18:00", pausa_inicio: "", pausa_fin: "" };
const HORARIO_DEFAULT = Object.fromEntries(DIAS.map(([key]) => [key, { ...DIA_DEFAULT }]));
const fmtDia = d => ({ ...DIA_DEFAULT, ...(d || {}) });

export default function HorariosAtencion() {
  const qc = useQueryClient();
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || "";
  const empresaId = empresa?.id || usuarioTenant?.empresa_id || "";
  const sedeFija = usuarioTenant?.sede_id || "";
  const [sedeSeleccionada, setSedeSeleccionada] = useState(sede?.id || sedeFija || "");
  const [semana, setSemana] = useState(HORARIO_DEFAULT);
  const [excepciones, setExcepciones] = useState([]);
  const [nuevaExcepcion, setNuevaExcepcion] = useState({ fecha: "", tipo: "CERRADO", apertura: "09:00", cierre: "18:00", motivo: "" });
  const [replicaDialogOpen, setReplicaDialogOpen] = useState(false);
  const [replicaOrigen, setReplicaOrigen] = useState("");
  const [replicaTargets, setReplicaTargets] = useState([]);

  useEffect(() => {
    if (sede?.id) setSedeSeleccionada(sede.id);
    else if (sedeFija) setSedeSeleccionada(sedeFija);
  }, [sede?.id, sedeFija]);

  useEffect(() => {
    setReplicaDialogOpen(false);
    setReplicaOrigen("");
    setReplicaTargets([]);
  }, [sedeSeleccionada]);

  const { data: sedes = [], isLoading: cargandoSedes } = useQuery({
    queryKey: ["horarios_sedes", tenantId, empresaId],
    enabled: Boolean(tenantId && empresaId),
    queryFn: async () => {
      const result = await base44.entities.Sede.filter({ tenant_id: tenantId, empresa_id: empresaId }, "nombre", 200);
      return result.items ?? result;
    }
  });
  const sedeActual = sedes.find(s => s.id === sedeSeleccionada) || sede || null;
  const scope = useMemo(() => ({ tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeSeleccionada }), [tenantId, empresaId, sedeSeleccionada]);

  const { data: registros = [], isLoading } = useQuery({
    queryKey: ["horario_atencion", tenantId, empresaId, sedeSeleccionada],
    enabled: Boolean(scope.tenant_id && scope.empresa_id && scope.sede_id),
    queryFn: async () => {
      const result = await base44.entities.HorarioAtencion.filter(scope, null, 10);
      return result.items ?? result;
    }
  });
  const actual = registros.find(r => r.activo !== false) || registros[0] || null;

  const { data: regionales = [] } = useQuery({
    queryKey: ["horario_regional", tenantId, empresaId, sedeSeleccionada],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const result = await base44.entities.ConfiguracionRegional.filter({ tenant_id: tenantId, ...(empresaId ? { empresa_id: empresaId } : {}), ...(sedeSeleccionada ? { sede_id: sedeSeleccionada } : {}) }, null, 10);
      return result.items ?? result;
    }
  });
  const zonaHoraria = regionales.find(r => r.sede_id === sedeSeleccionada)?.zona_horaria
    || regionales.find(r => r.empresa_id === empresaId)?.zona_horaria
    || regionales.find(r => r.tenant_id === tenantId)?.zona_horaria
    || "America/Bogota";

  useEffect(() => {
    if (!actual) {
      setSemana(HORARIO_DEFAULT);
      setExcepciones([]);
      return;
    }
    setSemana(Object.fromEntries(DIAS.map(([key]) => [key, fmtDia(actual.horario_semanal?.[key])])));
    setExcepciones(Array.isArray(actual.excepciones) ? actual.excepciones : []);
  }, [actual?.id, actual?.fecha_modificacion]);

  const guardar = useMutation({
    mutationFn: async (variables = {}) => {
      const semanaGuardar = variables.horarioOverride || semana;
      const excepcionesGuardar = Array.isArray(variables.excepcionesOverride) ? variables.excepcionesOverride : excepciones;
      if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) throw new Error("Selecciona una sede válida.");
      for (const [key, label] of DIAS) {
        const d = fmtDia(semanaGuardar[key]);
        if (d.activo) {
          if (!d.apertura || !d.cierre || d.apertura >= d.cierre) throw new Error(`Revisa el horario de ${label}: la apertura debe ser anterior al cierre.`);
          if (Boolean(d.pausa_inicio) !== Boolean(d.pausa_fin)) throw new Error(`Completa inicio y fin de la pausa de ${label}.`);
          if (d.pausa_inicio && (d.pausa_inicio <= d.apertura || d.pausa_fin >= d.cierre || d.pausa_inicio >= d.pausa_fin)) throw new Error(`La pausa de ${label} debe estar dentro del horario de atención.`);
        }
      }
      const data = {
        ...scope,
        zona_horaria: zonaHoraria,
        horario_semanal: Object.fromEntries(DIAS.map(([key]) => [key, fmtDia(semanaGuardar[key])])),
        excepciones: excepcionesGuardar.map(e => ({
          fecha: String(e.fecha || ""),
          tipo: e.tipo === "HORARIO_ESPECIAL" ? "HORARIO_ESPECIAL" : "CERRADO",
          ...(e.tipo === "HORARIO_ESPECIAL" ? { apertura: e.apertura || "", cierre: e.cierre || "" } : {}),
          motivo: String(e.motivo || "")
        })),
        activo: true,
        modificado_por: usuarioTenant?.email || "Sistema",
        fecha_modificacion: new Date().toISOString()
      };
      const guardado = actual?.id
        ? await base44.entities.HorarioAtencion.update(actual.id, data)
        : await base44.entities.HorarioAtencion.create({ ...data, creado_por: usuarioTenant?.email || "Sistema", fecha_creacion: new Date().toISOString() });
      if (Array.isArray(variables.excepcionesOverride)) {
        const verificacion = await base44.entities.HorarioAtencion.filter(scope, null, 10);
        const registrosVerificados = verificacion.items ?? verificacion;
        const registroVerificado = registrosVerificados.find(r => r.id === (guardado?.id || actual?.id)) || registrosVerificados[0];
        const persistidas = registroVerificado?.excepciones || [];
        const esperadas = data.excepciones;
        if (JSON.stringify(persistidas) !== JSON.stringify(esperadas)) {
          throw new Error("Base44 no confirmó la persistencia de las excepciones. Revisa el esquema y vuelve a intentar.");
        }
      }
      return guardado;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["horario_atencion"] });
      toast.success("Horario de atención guardado.");
    },
    onError: e => toast.error(e.message || "No se pudo guardar el horario.")
  });

  const abrirReplica = () => {
    const origenInicial = DIAS.find(([key]) => semana[key]?.activo === true)?.[0] || DIAS[0][0];
    setReplicaOrigen(origenInicial);
    setReplicaTargets(DIAS.map(([key]) => key).filter(key => key !== origenInicial));
    setReplicaDialogOpen(true);
  };

  const confirmarReplica = () => {
    if (!replicaOrigen) return toast.error("Selecciona el día de origen.");
    if (!replicaTargets.length) return toast.error("Selecciona al menos un día destino.");
    const plantilla = fmtDia(semana[replicaOrigen]);
    setSemana(prev => ({
      ...prev,
      ...Object.fromEntries(replicaTargets.map(key => [key, { ...plantilla }]))
    }));
    setReplicaDialogOpen(false);
    toast.success("Horario copiado. Recuerda guardar los cambios.");
  };

  const guardarExcepciones = () => {
    if (!excepciones.length) return toast.error("Agrega al menos una excepción antes de guardar.");
    guardar.mutate({ excepcionesOverride: excepciones });
  };

  const actualizarDia = (key, cambios) => setSemana(prev => ({ ...prev, [key]: { ...fmtDia(prev[key]), ...cambios } }));
  const agregarExcepcion = () => {
    if (!nuevaExcepcion.fecha) return toast.error("Selecciona la fecha de la excepción.");
    if (excepciones.some(e => e.fecha === nuevaExcepcion.fecha)) return toast.error("Ya existe una excepción para esa fecha.");
    if (nuevaExcepcion.tipo === "HORARIO_ESPECIAL" && (!nuevaExcepcion.apertura || !nuevaExcepcion.cierre || nuevaExcepcion.apertura >= nuevaExcepcion.cierre)) return toast.error("Define un rango horario válido.");
    setExcepciones(prev => [...prev, { ...nuevaExcepcion }].sort((a, b) => a.fecha.localeCompare(b.fecha)));
    setNuevaExcepcion({ fecha: "", tipo: "CERRADO", apertura: "09:00", cierre: "18:00", motivo: "" });
  };

  if (!tenantId || !empresaId) return <div className="p-6 text-sm text-amber-700 bg-amber-50 rounded-xl">No se pudo resolver el tenant y la empresa del usuario.</div>;
  if (cargandoSedes) return <div className="p-6 text-sm text-slate-500">Cargando sedes...</div>;
  if (!sedes.length) return <div className="p-6 text-sm text-amber-700 bg-amber-50 rounded-xl">No hay sedes activas configuradas para esta empresa.</div>;

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700"><CalendarClock className="w-5 h-5"/><span className="text-xs font-semibold uppercase tracking-wide">Configuración operativa</span></div>
          <h2 className="text-xl font-bold text-slate-800 mt-1">Horarios de atención</h2>
          <p className="text-sm text-slate-500 mt-1">Define los días y horas en que cada sede recibe pacientes.</p>
        </div>
        <div className="w-full md:w-72">
          <Label>Sede</Label>
          <Select value={sedeSeleccionada} onValueChange={setSedeSeleccionada} disabled={Boolean(sedeFija)}>
            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecciona una sede"/></SelectTrigger>
            <SelectContent>{sedes.filter(s => s.estado !== "Inactiva").map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-xl border border-sky-100 bg-sky-50 p-3 flex gap-2 text-sm text-sky-800">
        <Info className="w-4 h-4 shrink-0 mt-0.5"/>
        <p>Este horario es independiente por sede y usa la zona horaria <strong>{zonaHoraria}</strong>. No representa disponibilidad de citas ni confirma espacios libres en agenda.</p>
      </div>

      {!sedeSeleccionada ? <div className="rounded-xl border bg-white p-6 text-sm text-slate-500">Selecciona una sede para consultar o configurar su horario.</div> : isLoading ? <div className="p-6 text-sm text-slate-500">Cargando horario...</div> : <>
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div className="flex items-center gap-2"><Clock3 className="w-5 h-5 text-teal-600"/><h3 className="font-semibold text-slate-800">Horario semanal · {sedeActual?.nombre || "Sede"}</h3></div><Button type="button" variant="outline" size="sm" onClick={abrirReplica}><Copy className="w-4 h-4 mr-2"/>Copiar horario a otros días</Button></div>
          <div className="space-y-3">
            {DIAS.map(([key, label]) => {
              const d = fmtDia(semana[key]);
              return <div key={key} className="grid grid-cols-1 lg:grid-cols-[130px_90px_1fr_1fr_1fr_1fr] gap-3 items-center rounded-xl border border-slate-100 p-3">
                <span className="font-medium text-sm text-slate-700">{label}</span>
                <div className="flex items-center gap-2"><Switch checked={Boolean(d.activo)} onCheckedChange={v => actualizarDia(key, { activo: v })}/><span className="text-xs text-slate-500">{d.activo ? "Abierto" : "Cerrado"}</span></div>
                <div><Label className="text-xs">Apertura</Label><Input type="time" value={d.apertura} disabled={!d.activo} onChange={e => actualizarDia(key, { apertura: e.target.value })}/></div>
                <div><Label className="text-xs">Cierre</Label><Input type="time" value={d.cierre} disabled={!d.activo} onChange={e => actualizarDia(key, { cierre: e.target.value })}/></div>
                <div><Label className="text-xs">Inicio pausa (opcional)</Label><Input type="time" value={d.pausa_inicio} disabled={!d.activo} onChange={e => actualizarDia(key, { pausa_inicio: e.target.value })}/></div>
                <div><Label className="text-xs">Fin pausa (opcional)</Label><Input type="time" value={d.pausa_fin} disabled={!d.activo} onChange={e => actualizarDia(key, { pausa_fin: e.target.value })}/></div>
              </div>;
            })}
          </div>
          <Button onClick={() => guardar.mutate()} disabled={guardar.isPending || !sedeSeleccionada}><Save className="w-4 h-4 mr-2"/>{guardar.isPending ? "Guardando..." : "Guardar horario semanal"}</Button>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div><h3 className="font-semibold text-slate-800">Excepciones por fecha</h3><p className="text-xs text-slate-500 mt-1">Registra cierres o jornadas especiales sin alterar el horario semanal.</p></div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div><Label>Fecha</Label><Input type="date" value={nuevaExcepcion.fecha} onChange={e => setNuevaExcepcion(p => ({ ...p, fecha: e.target.value }))}/></div>
            <div><Label>Tipo</Label><Select value={nuevaExcepcion.tipo} onValueChange={v => setNuevaExcepcion(p => ({ ...p, tipo: v }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="CERRADO">Cerrado</SelectItem><SelectItem value="HORARIO_ESPECIAL">Horario especial</SelectItem></SelectContent></Select></div>
            {nuevaExcepcion.tipo === "HORARIO_ESPECIAL" && <><div><Label>Apertura</Label><Input type="time" value={nuevaExcepcion.apertura} onChange={e => setNuevaExcepcion(p => ({ ...p, apertura: e.target.value }))}/></div><div><Label>Cierre</Label><Input type="time" value={nuevaExcepcion.cierre} onChange={e => setNuevaExcepcion(p => ({ ...p, cierre: e.target.value }))}/></div></>}
            <div><Label>Motivo (opcional)</Label><Input value={nuevaExcepcion.motivo} onChange={e => setNuevaExcepcion(p => ({ ...p, motivo: e.target.value }))} placeholder="Festivo, mantenimiento..."/></div>
            <Button type="button" variant="outline" onClick={agregarExcepcion}><Plus className="w-4 h-4 mr-2"/>Agregar</Button>
          </div>
          {excepciones.length === 0 ? <p className="text-sm text-slate-400">No hay excepciones registradas.</p> : <div className="divide-y border rounded-xl">{excepciones.map((e, i) => <div key={e.fecha} className="flex items-center justify-between gap-3 p-3"><div className="text-sm"><strong>{e.fecha}</strong><span className="text-slate-500 ml-2">{e.tipo === "CERRADO" ? "Cerrado" : `Horario especial ${e.apertura}–${e.cierre}`}</span>{e.motivo && <p className="text-xs text-slate-400">{e.motivo}</p>}</div><Button variant="ghost" size="icon" onClick={() => setExcepciones(prev => prev.filter((_, index) => index !== i))}><Trash2 className="w-4 h-4 text-red-500"/></Button></div>)}</div>}
          <Button onClick={guardarExcepciones} disabled={guardar.isPending || !sedeSeleccionada || excepciones.length === 0}><Save className="w-4 h-4 mr-2"/>{guardar.isPending ? "Guardando..." : "Guardar excepciones"}</Button>
        </section>
      </>}
      <Dialog open={replicaDialogOpen} onOpenChange={setReplicaDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Copiar horario a otros días</DialogTitle>
            <DialogDescription>Selecciona el día que tiene el horario modelo y los días que recibirán una copia. La copia no se guarda automáticamente.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Día de origen</Label>
              <Select value={replicaOrigen} onValueChange={value => { setReplicaOrigen(value); setReplicaTargets(prev => prev.filter(key => key !== value)); }}>
                <SelectTrigger><SelectValue placeholder="Selecciona el día modelo"/></SelectTrigger>
                <SelectContent>{DIAS.map(([key, label]) => <SelectItem key={key} value={key}>{label}{semana[key]?.activo ? " · Abierto" : " · Cerrado"}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <Label htmlFor="replica-todos" className="font-medium">Seleccionar todos los días destino</Label>
              <Checkbox id="replica-todos" checked={replicaTargets.length === DIAS.length - 1} onCheckedChange={checked => setReplicaTargets(checked ? DIAS.map(([key]) => key).filter(key => key !== replicaOrigen) : [])} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {DIAS.filter(([key]) => key !== replicaOrigen).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={replicaTargets.includes(key)} onCheckedChange={checked => setReplicaTargets(prev => checked ? [...prev, key] : prev.filter(item => item !== key))} />
                  {label}
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">Se copiarán el estado de apertura, las horas y las pausas. Los días destino seleccionados serán reemplazados; después podrás ajustarlos individualmente.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReplicaDialogOpen(false)}>Cancelar</Button>
            <Button onClick={confirmarReplica} disabled={!replicaOrigen || !replicaTargets.length}>Copiar horario</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
