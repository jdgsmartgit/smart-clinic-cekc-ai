import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ArrowDownToLine, CheckCircle2, Clock3, RefreshCw } from "lucide-react";

const destinoLabel = (retiro) => retiro.destino_nombre_snapshot || retiro.tipo_destino || "Destino no disponible";

const ESTADOS = {
  PENDIENTE_RECEPCION: "Pendiente de recepción",
  RECIBIDO: "Recibido",
  RECHAZADO: "Rechazado",
  REVERSADO: "Reversado",
};

const money = (value) => new Intl.NumberFormat("es-CO", {
  style: "currency", currency: "COP", maximumFractionDigits: 0,
}).format(Number(value) || 0);

export default function RetirosCajaPanel() {
  const { empresa, sede, usuarioTenant } = useTenant();
  const queryClient = useQueryClient();
  const [monto, setMonto] = useState("");
  const [destinoId, setDestinoId] = useState("");
  const [receptor, setReceptor] = useState("");
  const [motivo, setMotivo] = useState("");
  const [notas, setNotas] = useState("");
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [error, setError] = useState("");

  const scope = { empresa_id: empresa?.id, sede_id: sede?.id };
  const puedeRegistrar = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede", "operador"].includes(usuarioTenant?.rol);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["retiros_caja", scope.empresa_id, scope.sede_id],
    enabled: !!scope.empresa_id && !!scope.sede_id,
    queryFn: async () => {
      const response = await base44.functions.invoke("gestionarCaja", {
        action: "listar_retiros_caja", ...scope,
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible cargar los retiros.");
      return result;
    },
  });

  const registrar = useMutation({
    mutationFn: async () => {
      const value = Number(monto);
      if (!Number.isFinite(value) || value <= 0) throw new Error("El monto debe ser mayor que cero.");
      if (!destinoId) throw new Error("Selecciona un destino configurado.");
      if (!receptor) throw new Error("Selecciona quién recibe el efectivo.");
      if (motivo.trim().length < 8) throw new Error("El motivo debe tener al menos 8 caracteres.");
      const response = await base44.functions.invoke("gestionarCaja", {
        action: "registrar_retiro_caja",
        ...scope,
        monto: value,
        destino_id: destinoId,
        recibido_por_user_id: receptor,
        motivo: motivo.trim(),
        notas: notas.trim(),
        idempotency_key: crypto.randomUUID(),
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible registrar el retiro.");
      return result;
    },
    onSuccess: () => {
      toast.success("Retiro registrado. Falta la confirmación del receptor.");
      setMonto(""); setMotivo(""); setNotas(""); setReceptor(""); setDestinoId("");
      setMostrarFormulario(false);
      queryClient.invalidateQueries({ queryKey: ["retiros_caja"] });
      queryClient.invalidateQueries({ queryKey: ["movimientos_caja"] });
      queryClient.invalidateQueries({ queryKey: ["cierres_caja"] });
    },
    onError: (e) => setError(e?.message || "No fue posible registrar el retiro."),
  });

  const procesarTesoreria = useMutation({
    mutationFn: async (retiroId) => {
      const response = await base44.functions.invoke("gestionarTesoreria", {
        action: "procesar_retiro", ...scope, tenant_id: usuarioTenant?.tenant_id, retiro_id: retiroId,
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible contabilizar el traslado en Tesorería.");
      if (result.action === "pending_configuration") throw new Error(result.error || "Falta configurar las cuentas del traslado.");
      return result;
    },
    onSuccess: () => {
      toast.success("Traslado contabilizado en Tesorería.");
      queryClient.invalidateQueries({ queryKey: ["retiros_caja"] });
      queryClient.invalidateQueries({ queryKey: ["tesoreria_cuentas_destinos"] });
    },
    onError: (e) => toast.error(e?.message || "No fue posible procesar el traslado."),
  });

  const confirmar = new useMutation({
    mutationFn: async (retiroId) => {
      const response = await base44.functions.invoke("gestionarCaja", {
        action: "confirmar_recepcion_retiro", retiro_id: retiroId,
      });
      const result = response?.data ?? response;
      if (!result?.success) throw new Error(result?.error || "No fue posible confirmar la recepción.");
      return result;
    },
    onSuccess: () => {
      toast.success("Recepción confirmada. El retiro ya afecta el efectivo esperado.");
      queryClient.invalidateQueries({ queryKey: ["retiros_caja"] });
      queryClient.invalidateQueries({ queryKey: ["movimientos_caja"] });
      queryClient.invalidateQueries({ queryKey: ["cierres_caja"] });
    },
    onError: (e) => toast.error(e?.message || "No fue posible confirmar la recepción."),
  });

  const miembros = data?.miembros || [];
  const retiros = data?.retiros || [];
  const userId = data?.current_user_id;
  const totalPendiente = useMemo(() => retiros
    .filter((r) => r.estado === "PENDIENTE_RECEPCION")
    .reduce((sum, r) => sum + Number(r.monto || 0), 0), [retiros]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-slate-800 font-semibold"><ArrowDownToLine className="w-5 h-5 text-teal-600" /> Retiros de efectivo</div>
          <p className="text-xs text-slate-500 mt-1">Entrega, recepción y trazabilidad del dinero retirado de caja.</p>
        </div>
        {puedeRegistrar && <Button size="sm" onClick={() => { setError(""); setMostrarFormulario(v => !v); }} className="bg-teal-600 hover:bg-teal-700 text-white">{mostrarFormulario ? "Cerrar" : "Registrar retiro"}</Button>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-amber-50 p-3">
          <p className="text-xs text-amber-800">Pendiente de confirmación</p>
          <p className="text-lg font-bold text-amber-900">{money(totalPendiente)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Retiros registrados</p>
          <p className="text-lg font-bold text-slate-800">{retiros.length}</p>
        </div>
      </div>

      {mostrarFormulario && (
        <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-4 space-y-3">
          <p className="font-semibold text-sm text-slate-800">Registrar salida de efectivo</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-600 space-y-1">Monto (COP)
              <Input type="number" min="1" step="1" value={monto} onChange={e => setMonto(e.target.value)} placeholder="Ej. 800000" />
            </label>
            <label className="text-xs font-medium text-slate-600 space-y-1">Destino<select className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-sm" value={destinoId} onChange={e => setDestinoId(e.target.value)}><option value="">Seleccionar destino...</option>{(data?.destinos || []).map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}</select></label>
            <label className="text-xs font-medium text-slate-600 space-y-1 sm:col-span-2">Recibe el efectivo
              <select className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-sm" value={receptor} onChange={e => setReceptor(e.target.value)}>
                <option value="">Seleccionar receptor...</option>
                {miembros.map(m => <option key={m.user_id} value={m.user_id}>{m.nombre} · {m.rol}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-600 space-y-1">Motivo obligatorio
            <Textarea rows={2} maxLength={500} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej. Recogida de efectivo para consignación bancaria..." />
          </label>
          <label className="block text-xs font-medium text-slate-600 space-y-1">Notas adicionales (opcional)
            <Textarea rows={2} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Observaciones o referencia..." />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end">
            <Button disabled={registrar.isPending} onClick={() => { setError(""); registrar.mutate(); }} className="bg-teal-600 hover:bg-teal-700 text-white">{registrar.isPending ? "Registrando..." : "Registrar y solicitar confirmación"}</Button>
          </div>
          <p className="text-xs text-slate-500">El retiro descuenta el efectivo esperado desde que se registra la entrega. La confirmación del receptor completa la trazabilidad.</p>
        </div>
      )}

      {!scope.empresa_id || !scope.sede_id ? (
        <p className="text-sm text-amber-700 rounded-lg bg-amber-50 p-3">Selecciona una empresa y una sede para gestionar sus retiros.</p>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate-700">Últimos retiros</p><Button size="icon" variant="ghost" onClick={() => refetch()} aria-label="Actualizar"><RefreshCw className="w-4 h-4" /></Button></div>
        {isLoading && <p className="text-sm text-slate-400 py-3">Cargando retiros...</p>}
        {isError && <div className="text-sm text-red-600">No fue posible cargar los retiros. <button className="underline" onClick={() => refetch()}>Reintentar</button></div>}
        {!isLoading && !isError && retiros.length === 0 && <p className="text-sm text-slate-400 py-3">Aún no hay retiros registrados para esta sede.</p>}
        {retiros.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-100 p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-semibold text-slate-800">{money(r.monto)}</p><p className="text-xs text-slate-500">{destinoLabel(r)} · {r.fecha_operativa}</p></div>
              <span className={`text-[11px] rounded-full px-2 py-1 ${r.estado === "RECIBIDO" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-800"}`}>{ESTADOS[r.estado] || r.estado}</span>
            </div>
            <p className="text-sm text-slate-600">{r.motivo}</p>
            <p className="text-xs text-slate-400">Entrega: {r.entregado_por_email} · Recibe: {r.recibido_por_email}</p>
            {r.estado === "PENDIENTE_RECEPCION" && r.recibido_por_user_id === userId && (
              <Button size="sm" disabled={confirmar.isPending} onClick={() => confirmar.mutate(r.id)} className="bg-teal-600 hover:bg-teal-700 text-white"><CheckCircle2 className="w-4 h-4 mr-1" /> Confirmar recepción</Button>
            )}
            {r.estado === "PENDIENTE_RECEPCION" && <p className="text-xs text-amber-700 flex items-center gap-1"><Clock3 className="w-3 h-3" /> Pendiente de recepción. El saldo de Tesorería aún no se traslada.</p>}
            {r.estado === "RECIBIDO" && r.tesoreria_estado !== "CONTABILIZADO" && <div className="space-y-1"><p className="text-xs text-amber-700">Tesorería: {r.tesoreria_estado || "PENDIENTE"} · {r.tesoreria_error || "Pendiente de contabilizar"}</p>{usuarioTenant?.rol && ["superadmin", "admin_tenant", "admin_empresa"].includes(usuarioTenant.rol) && <Button size="sm" variant="outline" disabled={procesarTesoreria.isPending} onClick={() => procesarTesoreria.mutate(r.id)}>{procesarTesoreria.isPending ? "Procesando..." : "Reintentar contabilización"}</Button>}</div>}
            {r.tesoreria_estado === "CONTABILIZADO" && <p className="text-xs text-green-700">Traslado contabilizado en Tesorería · {r.tesoreria_transferencia_id}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}