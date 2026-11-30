import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import { base44 } from "@/api/base44Client";
import { ShoppingCart, User, UserPlus, X, Pencil, Trash2, MoreHorizontal, Tag, Plus, Minus, ClipboardList, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EditLineaDialog from "./EditLineaDialog";
import { toast } from "sonner";
import { useTenant } from "@/lib/TenantContext";

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

export default function CartPanel({
  items, setItems, cliente, setCliente, comentario, setComentario,
  descGlobal, setDescGlobal, cargosGlobal, setCargosGlobal,
  descGlobalPct, setDescGlobalPct, cargosGlobalPct, setCargosGlobalPct,
  propina, setPropina, ovNumero, fechaVenta, onGuardarCotizacion, onNext, pacientes, onShowArticulos
}) {
  const { config: regionalConfig } = useRegional();
  const { scopeData } = useTenant();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const qc = useQueryClient();
  const [currentUser, setCurrentUser] = useState(null);
  const [editLinea, setEditLinea] = useState(null);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUser(u)).catch(() => {});
  }, []);
  const [showCliente, setShowCliente] = useState(false);
  const [showExtras, setShowExtras] = useState(null);
  const [searchCliente, setSearchCliente] = useState("");
  const [showConfirmCot, setShowConfirmCot] = useState(false);
  const [showLoadCot, setShowLoadCot] = useState(false);
  const [cotsPendientes, setCotsPendientes] = useState([]);

  const { data: cotsCount = [] } = useQuery({ queryKey: ["cots_count"], queryFn: () => base44.entities.Cotizacion.list() });
  const cotNumero = `COT-${String((cotsCount.length || 0) + 1).padStart(5, "0")}`;

  // Totals
  const subtotalSinDesc = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const descLineas = items.reduce((s, i) => s + calcDescLinea(i), 0);
  const cargosLineas = items.reduce((s, i) => s + (i.cargos_linea || 0), 0);
  const subtotalBase = subtotalSinDesc - descLineas + cargosLineas;
  const descGlobalMonto = (descGlobalPct || 0) > 0 ? subtotalBase * (descGlobalPct / 100) : (descGlobal || 0);
  const cargosGlobalMonto = (cargosGlobalPct || 0) > 0 ? subtotalBase * (cargosGlobalPct / 100) : (cargosGlobal || 0);
  const subtotal = subtotalBase - descGlobalMonto + cargosGlobalMonto + (propina || 0);
  const total = subtotal; // impuestos calculados por línea en VentaPOS

  const removeItem = (idx) => setItems(p => p.filter((_, i) => i !== idx));
  const changeQty = (idx, delta) => setItems(p => p.map((it, i) => i === idx ? { ...it, cantidad: Math.max(1, (it.cantidad || 1) + delta) } : it));
  const saveLinea = (updated) => { setItems(p => p.map(it => it._id === updated._id ? updated : it)); setEditLinea(null); };

  const clientesFiltered = (pacientes || []).filter(p => {
    const q = searchCliente.toLowerCase();
    return `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) || (p.document_number || "").includes(q);
  });

  const handleSelectCliente = async (p) => {
    setCliente(p);
    setShowCliente(false);
    setSearchCliente("");
    // Buscar cotizaciones pendientes
    const cots = await base44.entities.Cotizacion.filter({ cliente_id: p.id });
    const pendientes = cots.filter(c => c.estado !== "Convertido_OV" && c.estado !== "Facturado");
    if (pendientes.length > 0) {
      setCotsPendientes(pendientes);
      setShowLoadCot(true);
    }
  };

  const cargarCotizacion = async (cot) => {
    // Cargar líneas desde la entidad LineaCotizacion
    const lineasDB = await base44.entities.LineaCotizacion.filter({ cotizacion_id: cot.id });
    const lineas = lineasDB.map((l, i) => ({
      _id: `cot_${i}_${Date.now()}`,
      nombre: l.articulo_nombre,
      tipo: l.articulo_tipo,
      precio: l.precio_unitario || 0,
      cantidad: l.cantidad || 1,
      descuento_tipo: l.descuento_tipo || "Sin descuento",
      descuento_valor: l.descuento_valor || 0,
      cargos_linea: l.cargos_linea || 0,
      notas: l.nota_linea || "",
      impuesto_id: l.impuesto_id || ""
    }));
    setItems(lineas);
    setShowLoadCot(false);
    toast.success("Cotización cargada al carrito");
  };

  const crearCotizacion = async () => {
    const now = new Date();
    const fechaHoraLocal = now.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) + " " + now.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false });
    const usuarioActual = currentUser?.full_name || currentUser?.email || "Desconocido";
    // 1. Crear encabezado de cotización
    const cot = await base44.entities.Cotizacion.create({
      numero_cotizacion: cotNumero,
      cliente_id: cliente?.id || null,
      cliente_nombre: cliente ? `${cliente.first_name} ${cliente.last_name}` : "Cliente de Paso",
      fecha: fechaHoraLocal,
      estado: "Cotizado",
      subtotal,
      total,
      notas: comentario,
      creado_por: usuarioActual,
      ...scopeData()
    });
    // 2. Crear líneas de cotización como entidad separada
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const descValor = it.descuento_tipo === "Porcentaje"
        ? (it.precio * it.cantidad) * (it.descuento_valor || 0) / 100
        : (it.descuento_tipo === "Monto fijo" ? it.descuento_valor || 0 : 0);
      const subtotalLinea = (it.precio || 0) * (it.cantidad || 1) - descValor + (it.cargos_linea || 0);
      await base44.entities.LineaCotizacion.create({
        cotizacion_id: cot.id,
        numero_linea: i + 1,
        articulo_id: it.articulo_id || "",
        articulo_nombre: it.nombre,
        articulo_tipo: it.tipo || "Servicio",
        descripcion: it.descripcion || "",
        cantidad: it.cantidad || 1,
        precio_unitario: it.precio || 0,
        descuento_tipo: it.descuento_tipo || "Sin descuento",
        descuento_valor: it.descuento_valor || 0,
        cargos_linea: it.cargos_linea || 0,
        subtotal_linea: subtotalLinea,
        precio_total: subtotalLinea,
        nota_linea: it.notas || "",
        ...scopeData()
      });
    }
    qc.invalidateQueries(["cotizaciones"]);
    setShowConfirmCot(false);
    toast.success(`Cotización ${cotNumero} creada`);
  };

  return (
    <div className="w-full md:w-[380px] shrink-0 flex flex-col bg-white border-l border-slate-100 h-full">
      {/* Cliente */}
      <div className="px-4 pt-3 pb-2 border-b border-slate-100 space-y-2">
        <Button size="sm" variant="outline" onClick={() => setShowCliente(true)} className={`w-full rounded-xl text-xs h-9 ${cliente ? "bg-teal-500 text-white border-teal-500 hover:bg-teal-600" : "border-orange-300 text-orange-700 hover:bg-orange-50"}`}>
          <UserPlus className="w-3 h-3 mr-1" />
          {cliente ? `${cliente.first_name} ${cliente.last_name}` : "⚠ Seleccionar Cliente (obligatorio)"}
        </Button>
        {cliente && (
          <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl">
            <span>Cliente: <strong>{cliente.first_name} {cliente.last_name}</strong></span>
            <button onClick={() => setCliente(null)}><X className="w-3 h-3" /></button>
          </div>
        )}
      </div>

      {/* Cart header */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-100">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <ShoppingCart className="w-4 h-4 text-teal-500" />
          Carrito ({items.length})
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-teal-600 font-bold">{ovNumero}</span>
          <button onClick={onShowArticulos} className="md:hidden w-7 h-7 rounded-xl bg-teal-500 text-white flex items-center justify-center hover:bg-teal-600 transition-colors">
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {items.length === 0 && (
          <div className="text-center text-slate-400 text-sm py-10">
            <ShoppingCart className="w-8 h-8 mx-auto mb-2 opacity-30" />
            Agrega artículos al carrito
          </div>
        )}
        {items.map((item, idx) => {
          const desc = calcDescLinea(item);
          const lineTotal = item.precio * item.cantidad - desc + (item.cargos_linea || 0);
          return (
            <div key={item._id} className="bg-slate-50 rounded-xl p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {desc > 0 && <Tag className="w-3 h-3 text-red-500 shrink-0" />}
                    <p className="font-medium text-slate-800 truncate">{item.nombre}</p>
                  </div>
                  <p className="text-xs text-slate-500">{item.tipo}</p>
                  {item.promo_aplicada && <p className="text-[11px] text-emerald-700">Promoción: {item.promo_aplicada.nombre}</p>}
                  {item.notas && <p className="text-xs text-slate-400 italic mt-0.5">{item.notas}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => setEditLinea(item)} className="p-1 hover:bg-slate-200 rounded-lg"><Pencil className="w-3.5 h-3.5 text-slate-400" /></button>
                  <button onClick={() => removeItem(idx)} className="p-1 hover:bg-red-100 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
                </div>
              </div>
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-1.5">
                  <button onClick={() => changeQty(idx, -1)} className="w-6 h-6 rounded-lg bg-white border flex items-center justify-center hover:bg-slate-100"><Minus className="w-3 h-3" /></button>
                  <span className="text-xs w-5 text-center">{item.cantidad}</span>
                  <button onClick={() => changeQty(idx, 1)} className="w-6 h-6 rounded-lg bg-white border flex items-center justify-center hover:bg-slate-100"><Plus className="w-3 h-3" /></button>
                </div>
                <div className="text-right">
                  {desc > 0 && <div className="text-xs text-slate-400 line-through">{fmt(item.precio * item.cantidad)}</div>}
                  <div className="font-bold text-slate-800">{fmt(lineTotal)}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals */}
      <div className="border-t border-slate-100 px-4 py-3 space-y-1 text-sm">
        <div className="flex justify-between text-slate-500"><span>Subtotal sin descuento</span><span>{fmt(subtotalSinDesc)}</span></div>
        {descLineas > 0 && <div className="flex justify-between text-red-500"><span>Desc. línea</span><span>-{fmt(descLineas)}</span></div>}
        {cargosLineas > 0 && <div className="flex justify-between text-slate-500"><span>Cargos línea</span><span>+{fmt(cargosLineas)}</span></div>}
        {descGlobalMonto > 0 && <div className="flex justify-between text-red-500"><span>Desc. Global{descGlobalPct > 0 ? ` (${descGlobalPct}%)` : ""}</span><span>-{fmt(descGlobalMonto)}</span></div>}
        {cargosGlobalMonto > 0 && <div className="flex justify-between text-slate-500"><span>Cargos Global{cargosGlobalPct > 0 ? ` (${cargosGlobalPct}%)` : ""}</span><span>+{fmt(cargosGlobalMonto)}</span></div>}
        {(propina || 0) > 0 && <div className="flex justify-between text-slate-500"><span>Propina</span><span>+{fmt(propina)}</span></div>}
        <div className="flex justify-between font-bold text-slate-800 text-base border-t pt-1"><span>Total</span><span className="text-teal-700">{fmt(total)}</span></div>
      </div>

      {/* Fecha de venta */}
      <div className="px-4 pb-2">
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          <CalendarDays className="w-4 h-4 text-amber-600 shrink-0" />
          <Label className="text-xs text-amber-700 shrink-0">Fecha de venta:</Label>
          <span className="text-xs text-amber-800 font-medium flex-1">{fechaVenta}</span>
        </div>
      </div>

      {/* Comentario */}
      <div className="px-4 pb-2">
        <Textarea value={comentario} onChange={e => setComentario(e.target.value)} placeholder="💬 Comentario..." className="text-xs rounded-xl resize-none" rows={2} />
      </div>

      {/* Actions */}
      <div className="px-4 pb-4 flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="rounded-xl h-9 w-9 shrink-0"><MoreHorizontal className="w-4 h-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={() => setShowExtras("descPct")}>Descuento global %</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("cargosPct")}>Cargos globales %</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("descuento")}>Descuento global (monto)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("cargos")}>Cargos globales (monto)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("propina")}>Propina</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="outline" onClick={() => setShowConfirmCot(true)} disabled={items.length === 0} className="rounded-xl text-sm flex-1 gap-1">
          <ClipboardList className="w-4 h-4" /> Cotizar
        </Button>
        <Button onClick={onNext} disabled={items.length === 0 || !cliente} title={!cliente ? "Debes seleccionar un cliente" : ""} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white flex-1 text-sm disabled:opacity-50">Pago →</Button>
      </div>

      <EditLineaDialog linea={editLinea} open={!!editLinea} onClose={() => setEditLinea(null)} onSave={saveLinea} />

      {/* Select cliente */}
      <Dialog open={showCliente} onOpenChange={setShowCliente}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Seleccionar Cliente</DialogTitle></DialogHeader>
          <Input value={searchCliente} onChange={e => setSearchCliente(e.target.value)} placeholder="Buscar..." className="rounded-xl" />
          <div className="max-h-60 overflow-y-auto space-y-1 mt-2">
            {clientesFiltered.slice(0, 20).map(p => (
              <button key={p.id} onClick={() => handleSelectCliente(p)} className="w-full text-left px-3 py-2 rounded-xl hover:bg-teal-50 text-sm">
                <p className="font-medium">{p.first_name} {p.last_name}</p>
                <p className="text-xs text-slate-400">{p.document_number}</p>
              </button>
            ))}
            {clientesFiltered.length === 0 && <p className="text-sm text-slate-400 text-center py-4">No se encontraron clientes</p>}
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmar cotización */}
      <Dialog open={showConfirmCot} onOpenChange={setShowConfirmCot}>
        <DialogContent className="max-w-xs">
          <DialogHeader><DialogTitle>¿Crear cotización?</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600">Se creará la cotización <strong>{cotNumero}</strong> con los artículos actuales.</p>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setShowConfirmCot(false)} className="flex-1 rounded-xl">No</Button>
            <Button onClick={crearCotizacion} className="flex-1 rounded-xl bg-teal-500 text-white">Sí</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cargar cotización pendiente */}
      <Dialog open={showLoadCot} onOpenChange={o => !o && setShowLoadCot(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Cotizaciones Pendientes</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-500 mb-2">Este cliente tiene cotizaciones pendientes. ¿Desea cargar una?</p>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {cotsPendientes.map(c => (
              <button key={c.id} onClick={() => cargarCotizacion(c)} className="w-full flex items-center justify-between p-3 bg-teal-50 hover:bg-teal-100 rounded-xl text-sm">
                <span className="font-mono font-bold text-teal-700">{c.numero_cotizacion}</span>
                <span className="text-slate-500">{fmt(c.total)}</span>
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={() => setShowLoadCot(false)} className="w-full rounded-xl mt-2">Continuar sin cargar</Button>
        </DialogContent>
      </Dialog>

      {/* Extras (descuento %, cargos %, propina) */}
      <Dialog open={!!showExtras} onOpenChange={o => !o && setShowExtras(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>
              {showExtras === "descPct" ? "Descuento Global %" :
               showExtras === "cargosPct" ? "Cargos Globales %" :
               showExtras === "descuento" ? "Descuento Global (monto)" :
               showExtras === "cargos" ? "Cargos Globales (monto)" : "Propina"}
            </DialogTitle>
          </DialogHeader>
          <Label className="text-xs text-slate-500">
            {["descPct","cargosPct"].includes(showExtras) ? "Ingrese el porcentaje (%)" : "Ingrese el monto (COP)"}
          </Label>
          <Input type="number" min={0}
            defaultValue={
              showExtras === "descPct" ? descGlobalPct :
              showExtras === "cargosPct" ? cargosGlobalPct :
              showExtras === "descuento" ? descGlobal :
              showExtras === "cargos" ? cargosGlobal : propina
            } id="extras-input" className="rounded-xl" />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowExtras(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={() => {
              const val = +document.getElementById("extras-input").value;
              if (showExtras === "descPct") { setDescGlobalPct(val); setDescGlobal(0); }
              else if (showExtras === "cargosPct") { setCargosGlobalPct(val); setCargosGlobal(0); }
              else if (showExtras === "descuento") { setDescGlobal(val); setDescGlobalPct(0); }
              else if (showExtras === "cargos") { setCargosGlobal(val); setCargosGlobalPct(0); }
              else setPropina(val);
              setShowExtras(null);
            }} className="flex-1 rounded-xl bg-teal-500 text-white">Aplicar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}