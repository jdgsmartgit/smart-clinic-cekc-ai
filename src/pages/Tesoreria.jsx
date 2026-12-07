import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { usePermisos } from "@/lib/PermisosContext";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Landmark, Wallet, ArrowDownLeft, ArrowUpRight, RefreshCw, Plus, RotateCcw, History, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

const today = (tz) => {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
};
const money = (n, currency = "COP") => new Intl.NumberFormat("es-CO", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(n || 0));
const unwrap = (r) => r?.data ?? r;

export default function Tesoreria() {
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const { hasPermiso, loading: permissionsLoading } = usePermisos();
  const { config } = useRegional();
  const qc = useQueryClient();
  const [accountId, setAccountId] = useState("all");
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [accountForm, setAccountForm] = useState({ codigo: "", nombre: "", tipo: "BANCO", moneda: "COP", entidad_financiera: "", titular: "", numero_cuenta_enmascarado: "", requiere_conciliacion: true, permite_saldo_negativo: false, sede_id: "", metodos_pago_text: "" });
  const [movementForm, setMovementForm] = useState({ cuenta_financiera_id: "", tipo_movimiento: "INGRESO", direccion: "ENTRADA", monto: "", fecha_operativa: today(config?.zona_horaria || "America/Bogota"), categoria: "", tercero_id: "", tercero_nombre_snapshot: "", referencia_externa: "", descripcion: "", comprobante_url: "", idempotency_key: "" });
  const [openingAmount, setOpeningAmount] = useState("");
  const scope = { tenant_id: tenant?.id, empresa_id: empresa?.id, sede_id: sede?.id || "" };
  const enabled = Boolean(scope.tenant_id && scope.empresa_id);
  const canView = hasPermiso("tesoreria:ver") || hasPermiso("tesoreria:administrar");
  const canAdmin = hasPermiso("tesoreria:administrar") || ["admin_tenant", "admin_empresa"].includes(usuarioTenant?.rol);
  const canManage = canAdmin || hasPermiso("tesoreria:movimientos") || ["admin_sede", "tesoreria"].includes(usuarioTenant?.rol);

  const invoke = async (payload) => {
    const result = unwrap(await base44.functions.invoke("gestionarTesoreria", { ...scope, ...payload }));
    if (!result?.success) throw new Error(result?.error || "No fue posible completar la operación.");
    return result;
  };
  const accountsQuery = useQuery({
    queryKey: ["tesoreria-cuentas", scope],
    enabled,
    queryFn: async () => (await invoke({ action: "listar_cuentas" })).cuentas || [],
    staleTime: 15000,
  });
  const accounts = accountsQuery.data || [];
  const catalogsQuery = useQuery({
    queryKey: ["tesoreria-catalogos", scope],
    enabled,
    queryFn: async () => invoke({ action: "listar_catalogos" }),
    staleTime: 60000,
  });
  const categories = catalogsQuery.data?.categorias || [];
  const suppliers = catalogsQuery.data?.terceros || [];
  const selectedAccount = accounts.find(a => a.id === accountId) || null;
  const movementsQuery = useQuery({
    queryKey: ["tesoreria-movimientos", scope, accountId],
    enabled: enabled && canView,
    queryFn: async () => (await invoke({ action: "listar_movimientos", ...(accountId !== "all" ? { cuenta_financiera_id: accountId } : {}), limit: 100 })).movimientos || [],
    staleTime: 15000,
  });
  const movements = movementsQuery.data || [];
  const totals = useMemo(() => accounts.reduce((a, x) => ({ saldo: a.saldo + Number(x.saldo || 0), entradas: a.entradas + Number(x.entradas || 0), salidas: a.salidas + Number(x.salidas || 0) }), { saldo: 0, entradas: 0, salidas: 0 }), [accounts]);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshReport, setRefreshReport] = useState(null);
  const refresh = async () => {
    if (refreshing) return;
    if (!enabled) {
      const message = "No se puede actualizar: falta el contexto de tenant o empresa.";
      setRefreshReport({ ok: [], failed: [{ name: "Contexto", message }] });
      toast.error(message);
      return;
    }
    setRefreshing(true);
    setRefreshReport(null);
    const tasks = [
      { name: "Cuentas financieras", query: accountsQuery },
      { name: "Movimientos", query: movementsQuery },
      { name: "Catálogos", query: catalogsQuery },
      { name: "Conciliaciones", query: reconciliationsQuery },
    ];
    try {
      const results = await Promise.allSettled(
        tasks.map(item => item.query.refetch({ throwOnError: true }))
      );
      const report = { ok: [], failed: [] };
      results.forEach((result, index) => {
        const name = tasks[index].name;
        if (result.status === "fulfilled" && !result.value.isError) {
          report.ok.push(name);
        } else {
          const error = result.status === "rejected" ? result.reason : result.value.error;
          report.failed.push({ name, message: error?.message || "La consulta falló sin devolver un detalle." });
        }
      });
      setRefreshReport(report);
      if (report.failed.length === 0) toast.success("Tesorería actualizada: " + report.ok.length + " consultas correctas.");
      else toast.error("Actualización parcial: " + report.ok.length + " correctas y " + report.failed.length + " con error.");
    } catch (error) {
      const report = { ok: [], failed: [{ name: "Actualización", message: error?.message || "Error inesperado." }] };
      setRefreshReport(report);
      toast.error(report.failed[0].message);
    } finally {
      setRefreshing(false);
    }
  };
  const createAccount = useMutation({
    mutationFn: () => { const { metodos_pago_text, ...data } = accountForm; return invoke({ action: "crear_cuenta", ...data, metodos_pago: metodos_pago_text.split(",").map(x => x.trim()).filter(Boolean), sede_id: accountForm.sede_id || undefined }); },
    onSuccess: () => { toast.success("Cuenta financiera creada."); setShowAccountForm(false); setAccountForm({ codigo: "", nombre: "", tipo: "BANCO", moneda: "COP", entidad_financiera: "", titular: "", numero_cuenta_enmascarado: "", requiere_conciliacion: true, permite_saldo_negativo: false, sede_id: "", metodos_pago_text: "" }); refresh(); },
    onError: e => { if (e.message !== "Operación cancelada.") toast.error(e.message); },
  });
  const createMovement = useMutation({
    mutationFn: () => invoke({ action: "registrar_movimiento", ...movementForm, monto: Number(movementForm.monto), idempotency_key: movementForm.idempotency_key || crypto.randomUUID() }),
    onSuccess: (r) => { toast.success(r.duplicate ? "Movimiento ya registrado; no se duplicó." : "Movimiento contabilizado."); setShowMovementForm(false); setMovementForm(p => ({ ...p, monto: "", categoria: "", tercero_nombre_snapshot: "", referencia_externa: "", descripcion: "", idempotency_key: "" })); refresh(); },
    onError: e => toast.error(e.message),
  });
  const registerOpening = useMutation({
    mutationFn: (a) => invoke({ action: "registrar_apertura", cuenta_financiera_id: a.id, monto: Number(openingAmount), fecha_operativa: today(config?.zona_horaria || "America/Bogota"), idempotency_key: crypto.randomUUID() }),
    onSuccess: () => { toast.success("Saldo inicial registrado."); setOpeningAmount(""); refresh(); },
    onError: e => toast.error(e.message),
  });
  const reverseMovement = useMutation({
    mutationFn: (m) => { const motivo = window.prompt("Motivo del reverso:"); if (motivo === null) throw new Error("Operación cancelada."); return invoke({ action: "reversar_movimiento", movimiento_id: m.id, motivo: motivo.trim() }); },
    onSuccess: r => { toast.success(r.duplicate ? "El reverso ya existía." : "Reverso contabilizado."); refresh(); },
    onError: e => toast.error(e.message),
  });
  const reconcileMovement = useMutation({
    mutationFn: (m) => {
      const amount = window.prompt("Monto que aparece en el extracto:");
      if (amount === null) throw new Error("Operación cancelada.");
      const date = window.prompt("Fecha del extracto (AAAA-MM-DD):", m.fecha_operativa);
      if (date === null) throw new Error("Operación cancelada.");
      const reference = window.prompt("Referencia del extracto (opcional):") || "";
      const note = window.prompt("Observación (opcional):") || "";
      return invoke({ action: "registrar_conciliacion", movimiento_id: m.id, monto_extracto: Number(amount), fecha_extracto: date, referencia_externa: reference, observacion: note });
    },
    onSuccess: r => { toast.success(r.conciliacion?.estado === "CONCILIADO" ? "Movimiento conciliado." : "Diferencia registrada para revisión."); refresh(); qc.invalidateQueries({ queryKey: ["tesoreria-conciliaciones"] }); },
    onError: e => toast.error(e.message),
  });
  const reconciliationsQuery = useQuery({
    queryKey: ["tesoreria-conciliaciones", scope, accountId],
    enabled,
    queryFn: async () => (await invoke({ action: "listar_conciliaciones", ...(accountId !== "all" ? { cuenta_financiera_id: accountId } : {}), limit: 50 })).conciliaciones || [],
    staleTime: 15000,
  });
  const reconciliations = reconciliationsQuery.data || [];

  if (permissionsLoading) return <div className="p-8 text-sm text-slate-500">Validando permisos…</div>;
  if (!canView) return <div className="p-8"><div className="max-w-xl rounded-2xl border bg-white p-6"><AlertTriangle className="mb-3 h-7 w-7 text-amber-500"/><h2 className="font-semibold">Acceso restringido</h2><p className="mt-1 text-sm text-slate-500">No tienes el permiso tesoreria:ver para consultar este módulo.</p></div></div>;

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="flex items-center gap-2 text-teal-700"><Landmark className="h-5 w-5"/><span className="text-xs font-semibold uppercase tracking-wider">Finanzas</span></div><h1 className="mt-1 text-2xl font-bold text-slate-900">Tesorería</h1><p className="text-sm text-slate-500">{empresa?.nombre || "Empresa"}{sede?.nombre ? " · " + sede.nombre : " · Todas las sedes"}</p></div>
        <div className="flex gap-2"><Button variant="outline" onClick={refresh} disabled={refreshing}><RefreshCw className={"mr-2 h-4 w-4 " + (refreshing ? "animate-spin" : "")}/>{refreshing ? "Actualizando…" : "Actualizar"}</Button>{canAdmin && <Button onClick={() => setShowAccountForm(true)} className="bg-teal-600 hover:bg-teal-700"><Plus className="mr-2 h-4 w-4"/>Nueva cuenta</Button>}</div>
      </div>

      {refreshReport && <section className={`rounded-xl border p-4 ${refreshReport.failed.length ? "border-amber-300 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`} role="status" aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-800">{refreshReport.failed.length ? "Resultado de actualización parcial" : "Actualización completada"}</h2>
          <Button size="sm" variant="ghost" onClick={() => setRefreshReport(null)}>Cerrar</Button>
        </div>
        {refreshReport.ok.length > 0 && <p className="mt-2 text-sm text-emerald-800">Correctas: {refreshReport.ok.join(", ")}</p>}
        {refreshReport.failed.map((item, index) => <div key={item.name + index} className="mt-2 text-sm text-rose-800"><strong>{item.name}:</strong> {item.message}</div>)}
      </section>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric title="Saldo total" value={money(totals.saldo)} icon={Wallet}/>
        <Metric title="Entradas contabilizadas" value={money(totals.entradas)} icon={ArrowDownLeft}/>
        <Metric title="Salidas contabilizadas" value={money(totals.salidas)} icon={ArrowUpRight}/>
        <Metric title="Cuentas activas" value={String(accounts.length)} icon={Landmark}/>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Cuentas financieras</h2><p className="text-xs text-slate-500">Saldos calculados desde movimientos contabilizados</p></div>{canManage && <Button size="sm" onClick={() => { setMovementForm(p => ({ ...p, cuenta_financiera_id: accountId === "all" ? (accounts[0]?.id || "") : accountId })); setShowMovementForm(true); }} disabled={!accounts.length}><Plus className="mr-1 h-4 w-4"/>Registrar movimiento</Button>}</div>
        {accountsQuery.isLoading ? <p className="py-8 text-center text-sm text-slate-400">Cargando cuentas…</p> : accounts.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No hay cuentas financieras creadas para este ámbito.</p> :
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{accounts.map(a => <div key={a.id} className={"rounded-xl border p-4 " + (accountId === a.id ? "border-teal-300 bg-teal-50/40" : "border-slate-200")}>
            <button className="w-full text-left" onClick={() => setAccountId(a.id === accountId ? "all" : a.id)}><div className="flex items-start justify-between gap-2"><div><p className="font-semibold text-slate-800">{a.nombre}</p><p className="text-xs text-slate-500">{a.codigo} · {a.tipo}{a.sede_id ? " · Sede" : " · Empresa"}</p></div><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{a.moneda}</span></div><p className="mt-4 text-xl font-bold text-slate-900">{money(a.saldo, a.moneda)}</p><p className="mt-1 text-xs text-slate-500">{a.movimientos_consultados || 0} movimientos</p></button>
            {canAdmin && Number(a.movimientos_consultados || 0) === 0 && <div className="mt-3 flex items-end gap-2 border-t pt-3"><div className="flex-1"><Label className="text-xs">Saldo inicial</Label><Input type="number" min="0.01" value={accountId === a.id ? openingAmount : ""} onChange={e => {setAccountId(a.id);setOpeningAmount(e.target.value);}} placeholder="0"/></div><Button size="sm" disabled={!openingAmount || Number(openingAmount) <= 0 || registerOpening.isPending} onClick={() => registerOpening.mutate(a)}>Registrar</Button></div>}
          </div>)}</div>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><History className="h-5 w-5 text-slate-500"/><div><h2 className="font-semibold text-slate-900">Movimientos</h2><p className="text-xs text-slate-500">Últimos 100 registros del ámbito seleccionado</p></div></div><div className="w-full sm:w-64"><Select value={accountId} onValueChange={setAccountId}><SelectTrigger><SelectValue placeholder="Todas las cuentas"/></SelectTrigger><SelectContent><SelectItem value="all">Todas las cuentas</SelectItem>{accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.nombre}</SelectItem>)}</SelectContent></Select></div></div>
        {movementsQuery.isLoading ? <p className="py-8 text-center text-sm text-slate-400">Cargando movimientos…</p> : movements.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No hay movimientos para mostrar.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="px-3 py-3">Fecha</th><th className="px-3 py-3">Cuenta</th><th className="px-3 py-3">Movimiento</th><th className="px-3 py-3">Descripción / tercero</th><th className="px-3 py-3">Conciliación</th><th className="px-3 py-3 text-right">Valor</th><th className="px-3 py-3"></th></tr></thead><tbody>{movements.map(m => {const reversal = movements.find(x => x.reversa_de_id === m.id); const account = accounts.find(a => a.id === m.cuenta_financiera_id); return <tr key={m.id} className="border-b last:border-0"><td className="px-3 py-3 whitespace-nowrap">{m.fecha_operativa}</td><td className="px-3 py-3">{account?.nombre || "—"}</td><td className="px-3 py-3">{m.tipo_movimiento} · {m.direccion}</td><td className="px-3 py-3 max-w-[240px]"><div className="truncate">{m.descripcion || m.categoria || m.origen_tipo}</div><div className="text-xs text-slate-500">{m.tercero_nombre_snapshot || m.referencia_externa || ""}{m.reversa_de_id ? " · Contrapartida" : reversal ? " · Reversado" : ""}</div></td><td className="px-3 py-3"><span className={"rounded-full px-2 py-1 text-xs " + (m.conciliacion_estado === "CONCILIADO" ? "bg-emerald-100 text-emerald-700" : m.conciliacion_estado === "DIFERENCIA" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600")}>{m.conciliacion_estado || "PENDIENTE"}</span></td><td className={"px-3 py-3 text-right font-semibold " + (m.direccion === "ENTRADA" ? "text-emerald-700" : "text-rose-700")}>{m.direccion === "ENTRADA" ? "+" : "−"}{money(m.monto,m.moneda)}</td><td className="px-3 py-3 text-right whitespace-nowrap">{canManage && account?.requiere_conciliacion && m.estado === "CONTABILIZADO" && m.tipo_movimiento !== "REVERSO" && m.conciliacion_estado !== "CONCILIADO" && <Button variant="outline" size="sm" disabled={reconcileMovement.isPending} onClick={() => reconcileMovement.mutate(m)}>Conciliar</Button>}{canManage && m.estado === "CONTABILIZADO" && m.tipo_movimiento !== "REVERSO" && !reversal && <Button variant="ghost" size="sm" disabled={reverseMovement.isPending} onClick={() => {if (window.confirm("¿Solicitar reverso de este movimiento? Se conservará el original y se creará una contrapartida.")) reverseMovement.mutate(m);}}><RotateCcw className="mr-1 h-4 w-4"/>Reversar</Button>}</td></tr>;})}</tbody></table></div>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
        <div className="mb-3"><h2 className="font-semibold text-slate-900">Historial de conciliación</h2><p className="text-xs text-slate-500">Evidencia de comparación contra extractos bancarios</p></div>
        {reconciliations.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">Aún no hay conciliaciones registradas.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="px-3 py-2">Fecha extracto</th><th className="px-3 py-2">Cuenta</th><th className="px-3 py-2">Referencia</th><th className="px-3 py-2 text-right">Movimiento</th><th className="px-3 py-2 text-right">Extracto</th><th className="px-3 py-2 text-right">Diferencia</th><th className="px-3 py-2">Estado</th></tr></thead><tbody>{reconciliations.map(r => <tr key={r.id} className="border-b last:border-0"><td className="px-3 py-2">{r.fecha_extracto}</td><td className="px-3 py-2">{accounts.find(a => a.id === r.cuenta_financiera_id)?.nombre || "—"}</td><td className="px-3 py-2">{r.referencia_externa || "—"}</td><td className="px-3 py-2 text-right">{money(r.monto_movimiento)}</td><td className="px-3 py-2 text-right">{money(r.monto_extracto)}</td><td className="px-3 py-2 text-right">{money(r.diferencia)}</td><td className="px-3 py-2">{r.estado}</td></tr>)}</tbody></table></div>}
      </section>

      {showAccountForm && <Modal title="Nueva cuenta financiera" onClose={() => setShowAccountForm(false)}><div className="grid gap-3 sm:grid-cols-2"><Field label="Código *"><Input value={accountForm.codigo} onChange={e=>setAccountForm(p=>({...p,codigo:e.target.value}))}/></Field><Field label="Nombre *"><Input value={accountForm.nombre} onChange={e=>setAccountForm(p=>({...p,nombre:e.target.value}))}/></Field><Field label="Tipo"><Select value={accountForm.tipo} onValueChange={v=>setAccountForm(p=>({...p,tipo:v}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{["CAJA","BANCO","CUSTODIA","OTRO"].map(v=><SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></Field><Field label="Moneda"><Input maxLength={3} value={accountForm.moneda} onChange={e=>setAccountForm(p=>({...p,moneda:e.target.value.toUpperCase()}))}/></Field><Field label="Entidad financiera"><Input value={accountForm.entidad_financiera} onChange={e=>setAccountForm(p=>({...p,entidad_financiera:e.target.value}))}/></Field><Field label="Titular"><Input value={accountForm.titular} onChange={e=>setAccountForm(p=>({...p,titular:e.target.value}))}/></Field><Field label="Últimos cuatro dígitos (opcional)"><Input maxLength={4} value={accountForm.numero_cuenta_enmascarado} onChange={e=>setAccountForm(p=>({...p,numero_cuenta_enmascarado:e.target.value.replace(/\\D/g,"").slice(0,4)}))}/></Field><div className="sm:col-span-2"><Field label="Métodos de pago asociados (separados por coma)"><Input value={accountForm.metodos_pago_text} onChange={e=>setAccountForm(p=>({...p,metodos_pago_text:e.target.value}))} placeholder="Tarjeta Débito, Tarjeta Crédito, Transferencia Bancaria, Nequi"/></Field><p className="mt-1 text-xs text-slate-500">El nombre debe coincidir exactamente con el método configurado en POS. Para Efectivo se usa la cuenta CAJA de la sede.</p></div></div><p className="text-xs text-slate-500">No registres números completos de cuenta ni credenciales bancarias.</p><div className="flex justify-end gap-2 pt-2"><Button variant="outline" onClick={()=>setShowAccountForm(false)}>Cancelar</Button><Button disabled={createAccount.isPending || !accountForm.codigo.trim() || accountForm.nombre.trim().length<2} onClick={()=>createAccount.mutate()}>Crear cuenta</Button></div></Modal>}

      {showMovementForm && <Modal title="Registrar movimiento" onClose={()=>setShowMovementForm(false)}><div className="grid gap-3 sm:grid-cols-2"><Field label="Cuenta *"><Select value={movementForm.cuenta_financiera_id} onValueChange={v=>setMovementForm(p=>({...p,cuenta_financiera_id:v}))}><SelectTrigger><SelectValue placeholder="Selecciona cuenta"/></SelectTrigger><SelectContent>{accounts.map(a=><SelectItem key={a.id} value={a.id}>{a.nombre}</SelectItem>)}</SelectContent></Select></Field><Field label="Tipo"><Select value={movementForm.tipo_movimiento} onValueChange={v=>setMovementForm(p=>({...p,tipo_movimiento:v,direccion:v==="EGRESO"?"SALIDA":"ENTRADA"}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="INGRESO">Ingreso</SelectItem><SelectItem value="EGRESO">Egreso</SelectItem></SelectContent></Select></Field><Field label="Monto *"><Input type="number" min="0.01" value={movementForm.monto} onChange={e=>setMovementForm(p=>({...p,monto:e.target.value}))}/></Field><Field label="Fecha operativa"><Input type="date" value={movementForm.fecha_operativa} onChange={e=>setMovementForm(p=>({...p,fecha_operativa:e.target.value}))}/></Field><Field label="Categoría"><Select value={movementForm.categoria || "sin_categoria"} onValueChange={v=>setMovementForm(p=>({...p,categoria:v === "sin_categoria" ? "" : v}))}><SelectTrigger><SelectValue placeholder="Selecciona categoría"/></SelectTrigger><SelectContent><SelectItem value="sin_categoria">Sin categoría</SelectItem>{categories.map(c=><SelectItem key={c.id} value={c.nombre}>{c.nombre}</SelectItem>)}</SelectContent></Select></Field><Field label="Tercero / proveedor"><Select value={movementForm.tercero_id || "sin_tercero"} onValueChange={v=>{const supplier=suppliers.find(x=>x.id===v);setMovementForm(p=>({...p,tercero_id:v === "sin_tercero" ? "" : v,tercero_nombre_snapshot:supplier?.nombre || ""}));}}><SelectTrigger><SelectValue placeholder="Selecciona tercero"/></SelectTrigger><SelectContent><SelectItem value="sin_tercero">Sin tercero</SelectItem>{suppliers.map(s=><SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent></Select></Field><Field label="Referencia"><Input value={movementForm.referencia_externa} onChange={e=>setMovementForm(p=>({...p,referencia_externa:e.target.value}))}/></Field><Field label="URL del comprobante"><Input value={movementForm.comprobante_url} onChange={e=>setMovementForm(p=>({...p,comprobante_url:e.target.value}))} placeholder="https://…"/></Field><Field label="Descripción"><Textarea value={movementForm.descripcion} onChange={e=>setMovementForm(p=>({...p,descripcion:e.target.value}))}/></Field></div><p className="text-xs text-slate-500">Los movimientos se contabilizan al registrarlos. Los egresos validan el saldo disponible; la limitación de concurrencia permanece documentada como deuda técnica.</p><div className="flex justify-end gap-2 pt-2"><Button variant="outline" onClick={()=>setShowMovementForm(false)}>Cancelar</Button><Button disabled={createMovement.isPending || !movementForm.cuenta_financiera_id || Number(movementForm.monto)<=0} onClick={()=>createMovement.mutate()}>Contabilizar</Button></div></Modal>}
    </div>
  );
}

function Metric({title,value,icon:Icon}) { return <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between"><p className="text-xs font-medium text-slate-500">{title}</p><Icon className="h-4 w-4 text-teal-600"/></div><p className="mt-3 text-xl font-bold text-slate-900">{value}</p></div>; }
function Field({label,children}) { return <div className="space-y-1"><Label>{label}</Label>{children}</div>; }
function Modal({title,children,onClose}) { return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-semibold">{title}</h3><Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button></div>{children}</div></div>; }
