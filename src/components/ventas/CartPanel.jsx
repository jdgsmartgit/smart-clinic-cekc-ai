import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ShoppingCart, User, UserPlus, X, Pencil, Trash2, MoreHorizontal, Tag, Plus, Minus, FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EditLineaDialog from "./EditLineaDialog";

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

function calcDescLinea(item) {
  if (item.descuento_tipo === "Porcentaje") return (item.precio * item.cantidad) * (item.descuento_valor || 0) / 100;
  if (item.descuento_tipo === "Monto fijo") return item.descuento_valor || 0;
  return 0;
}

export default function CartPanel({
  items, setItems, cliente, setCliente, comentario, setComentario,
  descGlobal, setDescGlobal, cargosGlobal, setCargosGlobal,
  descGlobalPct, setDescGlobalPct, cargosGlobalPct, setCargosGlobalPct,
  propina, setPropina, ovNumero, onGuardarCotizacion, onNext, pacientes
}) {
  const [editLinea, setEditLinea] = useState(null);
  const [showCliente, setShowCliente] = useState(false);
  const [showExtras, setShowExtras] = useState(null); // 'descuento'|'cargos'|'propina'|'descPct'|'cargosPct'
  const [searchCliente, setSearchCliente] = useState("");
  const [showConfirmCot, setShowConfirmCot] = useState(false);
  const [showLoadCot, setShowLoadCot] = useState(false);
  const [pendingCliente, setPendingCliente] = useState(null);

  // Cotizaciones pendientes del cliente seleccionado
  const { data: cotizacionesCliente = [] } = useQuery({
    queryKey: ["cotizaciones_cliente", cliente?.id],
    queryFn: () => base44.entities.Cotizacion.filter({ cliente_id: cliente?.id }),
    enabled: !!cliente?.id,
  });
  const cotPendientes = cotizacionesCliente.filter(c => c.estado !== "Convertido_OV" && c.estado !== "Facturado");

  // Totals
  const subtotalSinDesc = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const descLineas = items.reduce((s, i) => s + calcDescLinea(i), 0);
  const cargosLineas = items.reduce((s, i) => s + (i.cargos_linea || 0), 0);
  const subtotalBase = subtotalSinDesc - descLineas + cargosLineas;
  const descGlobalPctAmt = subtotalBase * (descGlobalPct || 0) / 100;
  const cargosGlobalPctAmt = subtotalBase * (cargosGlobalPct || 0) / 100;
  const subtotal = subtotalBase - (descGlobal || 0) - descGlobalPctAmt + (cargosGlobal || 0) + cargosGlobalPctAmt + (propina || 0);

  // Impuestos por línea
  const totalImpuestos = 0; // handled in VentaPOS with dynamic taxes
  const total = subtotal + totalImpuestos;

  const removeItem = (idx) => setItems(p => p.filter((_, i) => i !== idx));
  const changeQty = (idx, delta) => setItems(p => p.map((it, i) => i === idx ? { ...it, cantidad: Math.max(1, (it.cantidad || 1) + delta) } : it));
  const saveLinea = (updated) => { setItems(p => p.map(it => it._id === updated._id ? updated : it)); setEditLinea(null); };

  const clientesFiltered = (pacientes || []).filter(p => {
    const q = searchCliente.toLowerCase();
    return `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) || (p.document_number || "").includes(q);
  });

  const handleSelectCliente = (p) => {
    setPendingCliente(p);
    setShowCliente(false);
    setSearchCliente("");
    setCliente(p);
    // check for pending cotizaciones after a tick
    setTimeout(() => setShowLoadCot(true), 300);
  };

  const handleLoadCotizacion = (cot) => {
    try {
      const lineas = JSON.parse(cot.lineas_json || "[]");
      setItems(lineas);
    } catch {}
    setShowLoadCot(false);
  };

  return (
    <div className="w-[380px] shrink-0 flex flex-col bg-white border-l border-slate-100 h-full">
      {/* Cliente */}
      <div className="px-4 pt-3 pb-2 border-b border-slate-100 space-y-2">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setCliente(null)} className={`flex-1 rounded-xl text-xs h-8 ${!cliente ? "bg-slate-800 text-white border-slate-800" : ""}`}>
            <User className="w-3 h-3 mr-1" /> Cliente de Paso
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowCliente(true)} className={`flex-1 rounded-xl text-xs h-8 ${cliente ? "bg-teal-500 text-white border-teal-500" : ""}`}>
            <UserPlus className="w-3 h-3 mr-1" /> {cliente ? `${cliente.first_name} ${cliente.last_name}` : "Seleccionar Cliente"}
          </Button>
        </div>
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
        <span className="text-xs font-mono text-teal-600 font-bold">{ovNumero}</span>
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
        {descLineas > 0 && <div className="flex justify-between text-red-500"><span>Descuento línea</span><span>-{fmt(descLineas)}</span></div>}
        {cargosLineas > 0 && <div className="flex justify-between text-slate-500"><span>Cargos línea</span><span>+{fmt(cargosLineas)}</span></div>}
        {(descGlobal || 0) > 0 && <div className="flex justify-between text-red-500"><span>Descuento global</span><span>-{fmt(descGlobal)}</span></div>}
        {(descGlobalPct || 0) > 0 && <div className="flex justify-between text-red-500"><span>Descuento global {descGlobalPct}%</span><span>-{fmt(descGlobalPctAmt)}</span></div>}
        {(cargosGlobal || 0) > 0 && <div className="flex justify-between text-slate-500"><span>Cargos global</span><span>+{fmt(cargosGlobal)}</span></div>}
        {(cargosGlobalPct || 0) > 0 && <div className="flex justify-between text-slate-500"><span>Cargos global {cargosGlobalPct}%</span><span>+{fmt(cargosGlobalPctAmt)}</span></div>}
        {(propina || 0) > 0 && <div className="flex justify-between text-slate-500"><span>Propina</span><span>+{fmt(propina)}</span></div>}
        <div className="flex justify-between text-slate-600 border-t pt-1"><span>Subtotal</span><span>{fmt(subtotal)}</span></div>
        <div className="flex justify-between font-bold text-slate-800 text-base border-t pt-1"><span>Total</span><span className="text-teal-700">{fmt(total)}</span></div>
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
            <DropdownMenuItem onClick={() => setShowExtras("descuento")}>Descuento global (monto)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("descPct")}>Descuento global (%)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("cargos")}>Cargos globales (monto)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("cargosPct")}>Cargos globales (%)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowExtras("propina")}>Propina</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="outline" onClick={() => setShowConfirmCot(true)} disabled={items.length === 0} className="rounded-xl text-sm flex-1 gap-1">
          <FileQuestion className="w-4 h-4" /> Guardar Cotización
        </Button>
        <Button onClick={onNext} disabled={items.length === 0} className="rounded-xl bg-teal-500 hover:bg-teal-600 text-white flex-1 text-sm">Pago →</Button>
      </div>

      {/* Edit linea dialog */}
      <EditLineaDialog linea={editLinea} open={!!editLinea} onClose={() => setEditLinea(null)} onSave={saveLinea} />

      {/* Select cliente dialog */}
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

      {/* Confirm save cotización */}
      <Dialog open={showConfirmCot} onOpenChange={setShowConfirmCot}>
        <DialogContent className="max-w-xs">
          <DialogHeader><DialogTitle>Guardar Cotización</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600">¿Está seguro de crear cotización?</p>
          <div className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setShowConfirmCot(false)} className="flex-1 rounded-xl">No</Button>
            <Button onClick={() => { setShowConfirmCot(false); onGuardarCotizacion && onGuardarCotizacion(); }} className="flex-1 rounded-xl bg-teal-500 text-white">Sí</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Load cotización dialog */}
      <Dialog open={showLoadCot && cotPendientes.length > 0} onOpenChange={o => !o && setShowLoadCot(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Cotizaciones Pendientes</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-600">Este cliente tiene cotizaciones pendientes. ¿Desea cargar una?</p>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {cotPendientes.map(c => (
              <button key={c.id} onClick={() => handleLoadCotizacion(c)} className="w-full text-left px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-sm">
                <p className="font-semibold text-teal-700">{c.numero}</p>
                <p className="text-xs text-slate-500">{c.estado} · {fmt(c.total)}</p>
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={() => setShowLoadCot(false)} className="w-full rounded-xl">Continuar sin cargar</Button>
        </DialogContent>
      </Dialog>

      {/* Extras dialog */}
      <Dialog open={!!showExtras} onOpenChange={o => !o && setShowExtras(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>
              {showExtras === "descuento" ? "Descuento Global (Monto)" :
               showExtras === "descPct" ? "Descuento Global (%)" :
               showExtras === "cargos" ? "Cargos Globales (Monto)" :
               showExtras === "cargosPct" ? "Cargos Globales (%)" : "Propina"}
            </DialogTitle>
          </DialogHeader>
          <Label className="text-xs text-slate-500">
            {["descPct","cargosPct"].includes(showExtras) ? "Ingrese el porcentaje (%)" : "Ingrese el monto (COP)"}
          </Label>
          <Input type="number" min={0} max={showExtras?.endsWith("Pct") || showExtras === "descPct" || showExtras === "cargosPct" ? 100 : undefined}
            defaultValue={
              showExtras === "descuento" ? descGlobal :
              showExtras === "descPct" ? descGlobalPct :
              showExtras === "cargos" ? cargosGlobal :
              showExtras === "cargosPct" ? cargosGlobalPct : propina
            } id="extras-input" className="rounded-xl" />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowExtras(null)} className="flex-1 rounded-xl">Cancelar</Button>
            <Button onClick={() => {
              const val = +document.getElementById("extras-input").value;
              if (showExtras === "descuento") setDescGlobal(val);
              else if (showExtras === "descPct") setDescGlobalPct(val);
              else if (showExtras === "cargos") setCargosGlobal(val);
              else if (showExtras === "cargosPct") setCargosGlobalPct(val);
              else setPropina(val);
              setShowExtras(null);
            }} className="flex-1 rounded-xl bg-teal-500 text-white">Aplicar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}