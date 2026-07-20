import { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Loader2, Plus, Minus } from "lucide-react";

const MOTIVOS = [
  "Conteo físico",
  "Merma / vencimiento",
  "Daño o pérdida",
  "Corrección de error",
  "Donación",
  "Uso interno",
  "Otro",
];

export default function AjusteInventarioModal({ open, onClose, items }) {
  const qc = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [productoId, setProductoId] = useState("");
  const [tipo, setTipo] = useState("entrada"); // entrada | salida | ajuste
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState("");
  const [notas, setNotas] = useState("");
  const [autorizadoPor, setAutorizadoPor] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  const producto = items.find(i => i.id === productoId);
  const itemsOrdenados = [...items].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" }));
  const itemsFiltrados = busqueda.trim()
    ? itemsOrdenados.filter(i =>
        (i.nombre || "").toLowerCase().includes(busqueda.toLowerCase()) ||
        (i.codigo || "").toLowerCase().includes(busqueda.toLowerCase())
      )
    : itemsOrdenados;

  const mutation = useMutation({
    mutationFn: async () => {
      const cant = Number(cantidad);
      if (!cant || cant <= 0) throw new Error("Cantidad inválida");
      const freshList = await base44.entities.Inventario.filter({ id: productoId });
      const prodFresh = freshList[0] || producto;
      let nuevoStock;
      if (tipo === "entrada") nuevoStock = (prodFresh.stock_actual || 0) + cant;
      else if (tipo === "salida") nuevoStock = Math.max(0, (prodFresh.stock_actual || 0) - cant);
      else nuevoStock = cant;

      // Generate consecutive: AJP for positive/entry, AJN for negative/exit
      const isPositive = tipo === "entrada" || (tipo === "ajuste" && nuevoStock >= (prodFresh.stock_actual || 0));
      const prefix = isPositive ? "AJP" : "AJN";
      const timestamp = Date.now().toString().slice(-6);
      const consecutivo = `${prefix}-${timestamp}`;

      // Get current user
      let creadoPor = "";
      try { const me = await base44.auth.me(); creadoPor = me?.email || me?.full_name || ""; } catch {}

      const fechaAjuste = new Date().toISOString();

      await base44.entities.Inventario.update(productoId, { stock_actual: nuevoStock });
      await base44.entities.TransaccionInventario.create({
        fecha: fechaAjuste,
        fecha_ajuste: fechaAjuste,
        tipo_movimiento: "Ajuste de Inventario",
        tipo: tipo === "salida" ? "Salida" : "Ingreso",
        documento: consecutivo,
        documento_id: "",
        inventario_id: productoId,
        producto_codigo: prodFresh.codigo || "",
        producto_nombre: prodFresh.nombre || "",
        cantidad: cant,
        nuevo_stock: nuevoStock,
        precio_unitario: prodFresh.precio_compra || 0,
        precio_total: cant * (prodFresh.precio_compra || 0),
        creado_por: creadoPor,
        autorizado_por: autorizadoPor,
        ...tenantScope,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inventario"] });
      qc.invalidateQueries({ queryKey: ["transacciones_inventario"] });
      toast.success("Ajuste de inventario aplicado");
      handleClose();
    },
    onError: (e) => toast.error(e.message),
  });

  const handleClose = () => {
    setProductoId(""); setTipo("entrada"); setCantidad(""); setMotivo(""); setNotas(""); setAutorizadoPor("");
    onClose();
  };

  const stockActual = producto?.stock_actual ?? 0;
  const cantNum = Number(cantidad) || 0;
  const preview =
    tipo === "entrada" ? stockActual + cantNum
    : tipo === "salida" ? Math.max(0, stockActual - cantNum)
    : cantNum;

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) handleClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ajuste de Inventario</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Producto */}
          <div>
            <Label className="text-xs">Producto *</Label>
            <div className="relative mt-1">
              <Input
                value={productoId ? (producto ? `${producto.nombre}${producto.codigo ? ` (${producto.codigo})` : ""}` : busqueda) : busqueda}
                onChange={e => { setBusqueda(e.target.value); setProductoId(""); setShowDropdown(true); }}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                placeholder="Escribe para buscar producto..."
                className="rounded-xl"
              />
              {showDropdown && (
                <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
                  {itemsFiltrados.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-slate-400">Sin resultados</div>
                  ) : itemsFiltrados.map(i => (
                    <button
                      key={i.id}
                      type="button"
                      onMouseDown={() => { setProductoId(i.id); setBusqueda(""); setShowDropdown(false); }}
                      className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 flex items-center justify-between"
                    >
                      <span>{i.nombre}{i.codigo ? <span className="text-slate-400 ml-1">({i.codigo})</span> : ""}</span>
                      <span className="text-xs text-slate-400 ml-2">Stock: {i.stock_actual ?? 0}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tipo de ajuste */}
          <div>
            <Label className="text-xs">Tipo de ajuste *</Label>
            <div className="flex gap-2 mt-1">
              {[
                { key: "entrada", label: "Entrada", icon: Plus, color: "bg-green-50 border-green-300 text-green-700" },
                { key: "salida", label: "Salida", icon: Minus, color: "bg-red-50 border-red-300 text-red-700" },
                { key: "ajuste", label: "Ajuste directo", icon: null, color: "bg-blue-50 border-blue-300 text-blue-700" },
              ].map(t => (
                <button key={t.key} type="button"
                  onClick={() => setTipo(t.key)}
                  className={`flex-1 py-2 px-2 rounded-xl border-2 text-xs font-medium transition-all flex items-center justify-center gap-1
                    ${tipo === t.key ? t.color + " ring-2 ring-offset-1 ring-current" : "border-slate-200 text-slate-500 hover:border-slate-300"}`}>
                  {t.icon && <t.icon className="w-3.5 h-3.5" />}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Cantidad */}
          <div>
            <Label className="text-xs">
              {tipo === "ajuste" ? "Stock final deseado *" : "Cantidad *"}
            </Label>
            <Input
              type="number"
              min="0"
              value={cantidad}
              onChange={e => setCantidad(e.target.value)}
              className="mt-1 rounded-xl"
              placeholder={tipo === "ajuste" ? "Ingresa el stock final" : "Ingresa la cantidad"}
            />
          </div>

          {/* Preview */}
          {productoId && cantidad !== "" && (
            <div className="bg-slate-50 rounded-xl p-3 flex items-center justify-between text-sm">
              <span className="text-slate-500">Stock actual: <b className="text-slate-700">{stockActual}</b></span>
              <span className="text-slate-400">→</span>
              <span className="text-slate-500">Resultado: <b className={preview < stockActual ? "text-red-600" : preview > stockActual ? "text-green-600" : "text-slate-700"}>{preview}</b></span>
            </div>
          )}

          {/* Motivo */}
          <div>
            <Label className="text-xs">Motivo *</Label>
            <Select value={motivo} onValueChange={setMotivo}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue placeholder="Seleccionar motivo..." />
              </SelectTrigger>
              <SelectContent>
                {MOTIVOS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Autorizado por */}
          <div>
            <Label className="text-xs">Autorizado por *</Label>
            <Input
              value={autorizadoPor}
              onChange={e => setAutorizadoPor(e.target.value)}
              className="mt-1 rounded-xl"
              placeholder="Nombre de quien autoriza el ajuste"
            />
          </div>

          {/* Notas */}
          <div>
            <Label className="text-xs">Notas (opcional)</Label>
            <Textarea value={notas} onChange={e => setNotas(e.target.value)} className="mt-1 rounded-xl text-sm" rows={2} placeholder="Observaciones adicionales..." />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={handleClose} className="rounded-xl">Cancelar</Button>
            <Button
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending || !productoId || !cantidad || !motivo || !autorizadoPor}
              className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
            >
              {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Aplicar ajuste"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}