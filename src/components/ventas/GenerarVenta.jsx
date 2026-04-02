import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingCart, Plus, Minus, X, Search, User, UserPlus, Package,
  Layers, CreditCard, Gift, Star, ChevronRight, ChevronLeft, Check,
  Save, Printer, Mail, MessageSquare, Download, FileText, Percent,
  DollarSign, Tag, Loader2, Settings, Trash2, Users, Calendar,
  Sparkles, ArrowRight, MessageCircle, Banknote, AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format } from "date-fns";
import jsPDF from "jspdf";

const STEPS = [
  { id: 1, label: "Cliente", icon: User },
  { id: 2, label: "Carrito", icon: ShoppingCart },
  { id: 3, label: "Ajustes", icon: Tag },
  { id: 4, label: "Pago", icon: CreditCard },
  { id: 5, label: "Finalizar", icon: Check },
];

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);

function genNumero(prefix) {
  const now = new Date();
  const y = now.getFullYear();
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `${prefix}-${y}-${rand}`;
}

export default function GenerarVenta({ ordenId = null, onClose }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [cliente, setCliente] = useState(null);
  const [cart, setCart] = useState([]);
  const [ajustes, setAjustes] = useState({ descuento_tipo: "monto", descuento_valor: 0, cargo_servicio: 0, propina: 0, comentario: "" });
  const [pagos, setPagos] = useState([]);
  const [ordenGuardada, setOrdenGuardada] = useState(null);
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [sendOptions, setSendOptions] = useState({ whatsapp: false, email: false, pdf: false });
  const [quickAccessEdit, setQuickAccessEdit] = useState(false);

  // Data queries
  const { data: servicios = [] } = useQuery({ queryKey: ["servicios"], queryFn: () => base44.entities.Servicio.list() });
  const { data: productos = [] } = useQuery({ queryKey: ["inventario"], queryFn: () => base44.entities.Inventario.list() });
  const { data: membresias = [] } = useQuery({ queryKey: ["membresias"], queryFn: () => base44.entities.Membresia.list() });
  const { data: tarjetas = [] } = useQuery({ queryKey: ["tarjetas_regalo"], queryFn: () => base44.entities.TarjetaRegalo.filter({ estado: "Activa" }) });
  const { data: metodosPago = [] } = useQuery({ queryKey: ["metodos_pago"], queryFn: () => base44.entities.MetodoPago.filter({ activo: true }) });
  const { data: pacientes = [] } = useQuery({ queryKey: ["patients"], queryFn: () => base44.entities.Patient.list() });
  const { data: citas = [] } = useQuery({ queryKey: ["citas_recientes"], queryFn: () => base44.entities.Cita.filter({ estado: "Confirmada" }) });

  const { data: ventasConfig } = useQuery({
    queryKey: ["ventas_config"],
    queryFn: async () => {
      const me = await base44.auth.me();
      const configs = await base44.entities.VentasConfig.filter({ user_id: me.id });
      return configs[0] || null;
    }
  });

  const [accesosRapidos, setAccesosRapidos] = useState(["Servicio", "Producto", "Membresía", "Tarjeta Regalo"]);

  useEffect(() => {
    if (ventasConfig?.accesos_rapidos?.length) setAccesosRapidos(ventasConfig.accesos_rapidos);
  }, [ventasConfig]);

  // Load existing orden if resuming
  useEffect(() => {
    if (!ordenId) return;
    const loadOrden = async () => {
      const orden = await base44.entities.OrdenVenta.filter({ id: ordenId });
      if (!orden.length) return;
      const o = orden[0];
      setOrdenGuardada(o);
      setCliente({ nombre: o.cliente_nombre, email: o.cliente_email, whatsapp: o.cliente_whatsapp, id: o.cliente_id, es_temporal: o.es_cliente_temporal });
      setAjustes({ descuento_tipo: o.descuento_tipo || "monto", descuento_valor: o.descuento_valor || 0, cargo_servicio: o.cargo_servicio || 0, propina: o.propina || 0, comentario: o.comentario || "" });
      const items = await base44.entities.ItemOrdenVenta.filter({ orden_id: ordenId });
      setCart(items.map(i => ({ ...i, _key: i.id })));
      setStep(2);
    };
    loadOrden();
  }, [ordenId]);

  // Calculations
  const subtotal = useMemo(() => cart.reduce((s, i) => s + (i.subtotal || 0), 0), [cart]);
  const descuentoMonto = useMemo(() => ajustes.descuento_tipo === "porcentaje" ? subtotal * (ajustes.descuento_valor || 0) / 100 : (ajustes.descuento_valor || 0), [subtotal, ajustes]);
  const total = useMemo(() => Math.max(0, subtotal - descuentoMonto + (ajustes.cargo_servicio || 0) + (ajustes.propina || 0)), [subtotal, descuentoMonto, ajustes]);
  const totalPagado = useMemo(() => pagos.reduce((s, p) => s + (p.monto || 0), 0), [pagos]);
  const saldo = total - totalPagado;

  const addToCart = (tipo, item, precio, qty = 1) => {
    const existing = cart.find(c => c.referencia_id === item.id && c.tipo === tipo);
    if (existing) {
      setCart(prev => prev.map(c => c.referencia_id === item.id && c.tipo === tipo ? { ...c, cantidad: c.cantidad + qty, subtotal: (c.cantidad + qty) * c.precio_unitario } : c));
    } else {
      const nombre = item.nombre || `${item.first_name || ""} ${item.last_name || ""}`.trim() || item.codigo || "Item";
      setCart(prev => [...prev, { _key: Date.now(), tipo, referencia_id: item.id, nombre, cantidad: qty, precio_unitario: precio, subtotal: precio * qty }]);
    }
    toast.success(`${tipo} añadido al carrito`);
  };

  const removeFromCart = (key) => setCart(prev => prev.filter(c => c._key !== key));
  const updateQty = (key, qty) => {
    if (qty < 1) return;
    setCart(prev => prev.map(c => c._key === key ? { ...c, cantidad: qty, subtotal: qty * c.precio_unitario } : c));
  };

  const saveAsDraft = async () => {
    if (!cliente) { toast.error("Selecciona un cliente"); return; }
    setSaving(true);
    try {
      const orderData = {
        numero_orden: ordenGuardada?.numero_orden || genNumero("OV"),
        cliente_id: cliente.id || "",
        cliente_nombre: cliente.nombre,
        cliente_email: cliente.email || "",
        cliente_whatsapp: cliente.whatsapp || "",
        es_cliente_temporal: cliente.es_temporal || false,
        estado: "Borrador",
        subtotal, descuento_tipo: ajustes.descuento_tipo, descuento_valor: ajustes.descuento_valor || 0,
        descuento_monto: descuentoMonto, cargo_servicio: ajustes.cargo_servicio || 0,
        propina: ajustes.propina || 0, total, comentario: ajustes.comentario || ""
      };
      let orden;
      if (ordenGuardada) {
        orden = await base44.entities.OrdenVenta.update(ordenGuardada.id, orderData);
        await Promise.all(cart.filter(c => c.id).map(c => base44.entities.ItemOrdenVenta.update(c.id, { ...c, orden_id: ordenGuardada.id })));
        const newItems = cart.filter(c => !c.id);
        await Promise.all(newItems.map(c => base44.entities.ItemOrdenVenta.create({ ...c, orden_id: ordenGuardada.id })));
      } else {
        orden = await base44.entities.OrdenVenta.create(orderData);
        await Promise.all(cart.map(c => base44.entities.ItemOrdenVenta.create({ ...c, orden_id: orden.id })));
        setOrdenGuardada(orden);
      }
      queryClient.invalidateQueries({ queryKey: ["ordenes_venta"] });
      toast.success("Borrador guardado");
    } finally { setSaving(false); }
  };

  const finalizarVenta = async () => {
    if (saldo > 0) { toast.error("Queda saldo pendiente por registrar"); return; }
    setFinishing(true);
    try {
      const orderData = {
        numero_orden: ordenGuardada?.numero_orden || genNumero("OV"),
        cliente_id: cliente?.id || "",
        cliente_nombre: cliente?.nombre || "Cliente",
        cliente_email: cliente?.email || "",
        cliente_whatsapp: cliente?.whatsapp || "",
        es_cliente_temporal: cliente?.es_temporal || false,
        estado: "Confirmada",
        subtotal, descuento_tipo: ajustes.descuento_tipo, descuento_valor: ajustes.descuento_valor || 0,
        descuento_monto: descuentoMonto, cargo_servicio: ajustes.cargo_servicio || 0,
        propina: ajustes.propina || 0, total, comentario: ajustes.comentario || ""
      };
      let orden;
      if (ordenGuardada) {
        orden = await base44.entities.OrdenVenta.update(ordenGuardada.id, orderData);
      } else {
        orden = await base44.entities.OrdenVenta.create(orderData);
        await Promise.all(cart.map(c => base44.entities.ItemOrdenVenta.create({ ...c, orden_id: orden.id })));
      }
      const estadoPago = totalPagado === 0 ? "Pendiente de pago" : totalPagado < total ? "Pagada Parcial" : "Pagada Total";
      const numFactura = genNumero("FA");
      const factura = await base44.entities.FacturaVenta.create({
        numero_factura: numFactura, orden_id: orden.id,
        cliente_id: cliente?.id || "", cliente_nombre: cliente?.nombre || "Cliente",
        cliente_email: cliente?.email || "", cliente_whatsapp: cliente?.whatsapp || "",
        estado_factura: "Facturada", estado_pago: estadoPago,
        subtotal, descuento_monto: descuentoMonto, cargo_servicio: ajustes.cargo_servicio || 0,
        propina: ajustes.propina || 0, total, total_pagado: totalPagado, saldo,
        comentario: ajustes.comentario || "", fecha_factura: format(new Date(), "yyyy-MM-dd"),
        items_snapshot: JSON.stringify(cart)
      });
      await base44.entities.OrdenVenta.update(orden.id, { factura_id: factura.id });
      await Promise.all(pagos.map(p => base44.entities.PagoVenta.create({ ...p, factura_id: factura.id, orden_id: orden.id, cliente_nombre: cliente?.nombre || "" })));

      // Send options
      if (sendOptions.whatsapp && cliente?.whatsapp) {
        const msg = encodeURIComponent(`Hola ${cliente.nombre}, tu factura ${numFactura} por ${fmt(total)} ha sido generada. ¡Gracias!`);
        window.open(`https://wa.me/${cliente.whatsapp.replace(/\D/g, "")}?text=${msg}`, "_blank");
      }
      if (sendOptions.email && cliente?.email) {
        await base44.integrations.Core.SendEmail({ to: cliente.email, subject: `Factura ${numFactura}`, body: `Hola ${cliente.nombre},\n\nTu factura ${numFactura} por ${fmt(total)} ha sido generada.\n\nGracias por tu preferencia.` });
        toast.success("Email enviado");
      }
      if (sendOptions.pdf) generatePDF(factura, cart);

      queryClient.invalidateQueries({ queryKey: ["ordenes_venta"] });
      queryClient.invalidateQueries({ queryKey: ["facturas_venta"] });
      queryClient.invalidateQueries({ queryKey: ["pagos_venta"] });
      toast.success(`Venta finalizada. Factura ${numFactura}`);
      onClose?.();
    } finally { setFinishing(false); }
  };

  const generatePDF = (factura, items) => {
    const doc = new jsPDF();
    doc.setFontSize(20); doc.text("FACTURA DE VENTA", 20, 20);
    doc.setFontSize(12); doc.text(`No. ${factura.numero_factura}`, 20, 32);
    doc.text(`Cliente: ${factura.cliente_nombre}`, 20, 42);
    doc.text(`Fecha: ${factura.fecha_factura}`, 20, 52);
    doc.setFontSize(10);
    let y = 68;
    items.forEach(item => { doc.text(`${item.nombre} x${item.cantidad} - ${fmt(item.subtotal)}`, 20, y); y += 10; });
    doc.text(`Subtotal: ${fmt(factura.subtotal)}`, 120, y + 5);
    if (factura.descuento_monto > 0) { y += 10; doc.text(`Descuento: -${fmt(factura.descuento_monto)}`, 120, y + 5); }
    if (factura.cargo_servicio > 0) { y += 10; doc.text(`Cargo servicio: ${fmt(factura.cargo_servicio)}`, 120, y + 5); }
    doc.setFontSize(14); doc.text(`TOTAL: ${fmt(factura.total)}`, 120, y + 25);
    doc.save(`${factura.numero_factura}.pdf`);
  };

  const saveConfig = async () => {
    const me = await base44.auth.me();
    const configs = await base44.entities.VentasConfig.filter({ user_id: me.id });
    if (configs.length) await base44.entities.VentasConfig.update(configs[0].id, { accesos_rapidos: accesosRapidos });
    else await base44.entities.VentasConfig.create({ user_id: me.id, accesos_rapidos: accesosRapidos });
    toast.success("Configuración guardada");
    setQuickAccessEdit(false);
    queryClient.invalidateQueries({ queryKey: ["ventas_config"] });
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Step indicator */}
      <div className="flex items-center justify-between mb-6 bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
        <div className="flex items-center gap-1 overflow-x-auto">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const done = step > s.id;
            const active = step === s.id;
            return (
              <React.Fragment key={s.id}>
                {idx > 0 && <div className={`w-8 h-0.5 flex-shrink-0 ${done ? "bg-emerald-400" : "bg-slate-200"}`} />}
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl flex-shrink-0 transition-all ${active ? "bg-emerald-500 text-white" : done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                  {done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  <span className="text-xs font-medium hidden sm:inline">{s.label}</span>
                </div>
              </React.Fragment>
            );
          })}
        </div>
        <div className="flex gap-2 ml-4 flex-shrink-0">
          <Button variant="outline" size="sm" onClick={saveAsDraft} disabled={saving || !cliente} className="rounded-xl">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 mr-1" />} Borrador
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-4">
          {/* Step 1: Cliente */}
          {step === 1 && <ClienteStep cliente={cliente} setCliente={setCliente} pacientes={pacientes} onNext={() => setStep(2)} />}

          {/* Step 2: Carrito */}
          {step === 2 && (
            <CartalogoStep
              servicios={servicios} productos={productos} membresias={membresias}
              tarjetas={tarjetas} citas={citas} addToCart={addToCart}
              accesosRapidos={accesosRapidos} setAccesosRapidos={setAccesosRapidos}
              quickAccessEdit={quickAccessEdit} setQuickAccessEdit={setQuickAccessEdit}
              saveConfig={saveConfig}
            />
          )}

          {/* Step 3: Ajustes */}
          {step === 3 && (
            <AjustesStep ajustes={ajustes} setAjustes={setAjustes} subtotal={subtotal} />
          )}

          {/* Step 4: Pago */}
          {step === 4 && (
            <PagoStep pagos={pagos} setPagos={setPagos} metodosPago={metodosPago} total={total} totalPagado={totalPagado} saldo={saldo} />
          )}

          {/* Step 5: Finalizar */}
          {step === 5 && (
            <FinalizarStep sendOptions={sendOptions} setSendOptions={setSendOptions} cliente={cliente} cart={cart} />
          )}

          {/* Navigation */}
          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(s => Math.max(1, s - 1))} disabled={step === 1} className="rounded-xl">
              <ChevronLeft className="w-4 h-4 mr-1" /> Anterior
            </Button>
            {step < 5 ? (
              <Button onClick={() => {
                if (step === 1 && !cliente) { toast.error("Selecciona un cliente"); return; }
                if (step === 2 && cart.length === 0) { toast.error("Agrega al menos un item"); return; }
                setStep(s => s + 1);
              }} className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl">
                Siguiente <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={finalizarVenta} disabled={finishing || saldo > 0} className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl">
                {finishing ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Check className="w-4 h-4 mr-1" />}
                Finalizar Venta
              </Button>
            )}
          </div>
        </div>

        {/* Cart Summary */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <h3 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-emerald-600" /> Carrito
              <Badge className="ml-auto bg-emerald-100 text-emerald-700">{cart.length}</Badge>
            </h3>
            {cart.length === 0 ? (
              <p className="text-slate-400 text-sm text-center py-4">Carrito vacío</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {cart.map(item => (
                  <div key={item._key} className="flex items-center gap-2 p-2 bg-slate-50 rounded-xl">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-800 truncate">{item.nombre}</p>
                      <p className="text-xs text-slate-500">{fmt(item.precio_unitario)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQty(item._key, item.cantidad - 1)} className="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                      <span className="text-xs w-4 text-center">{item.cantidad}</span>
                      <button onClick={() => updateQty(item._key, item.cantidad + 1)} className="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                    </div>
                    <span className="text-xs font-semibold text-slate-700 w-16 text-right">{fmt(item.subtotal)}</span>
                    <button onClick={() => removeFromCart(item._key)} className="text-red-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-2">
            <div className="flex justify-between text-sm text-slate-600"><span>Subtotal</span><span>{fmt(subtotal)}</span></div>
            {descuentoMonto > 0 && <div className="flex justify-between text-sm text-red-500"><span>Descuento</span><span>-{fmt(descuentoMonto)}</span></div>}
            {ajustes.cargo_servicio > 0 && <div className="flex justify-between text-sm text-slate-600"><span>Cargo servicio</span><span>{fmt(ajustes.cargo_servicio)}</span></div>}
            {ajustes.propina > 0 && <div className="flex justify-between text-sm text-slate-600"><span>Propina</span><span>{fmt(ajustes.propina)}</span></div>}
            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-2 text-base"><span>Total</span><span className="text-emerald-600">{fmt(total)}</span></div>
            {totalPagado > 0 && <div className="flex justify-between text-sm text-emerald-600"><span>Pagado</span><span>{fmt(totalPagado)}</span></div>}
            {saldo > 0 && <div className="flex justify-between text-sm font-medium text-orange-600"><span>Saldo</span><span>{fmt(saldo)}</span></div>}
          </div>

          {cliente && (
            <div className="bg-emerald-50 rounded-2xl p-3 border border-emerald-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-emerald-200 flex items-center justify-center"><User className="w-4 h-4 text-emerald-700" /></div>
                <div>
                  <p className="text-sm font-medium text-emerald-800">{cliente.nombre}</p>
                  <p className="text-xs text-emerald-600">{cliente.es_temporal ? "Cliente único" : "Paciente registrado"}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ClienteStep({ cliente, setCliente, pacientes, onNext }) {
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ nombre: "", email: "", whatsapp: "" });

  const filtered = pacientes.filter(p => {
    const n = `${p.first_name} ${p.last_name}`.toLowerCase();
    return n.includes(search.toLowerCase()) || (p.document_number || "").includes(search) || (p.phone || "").includes(search);
  }).slice(0, 8);

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2"><User className="w-5 h-5 text-emerald-600" /> Seleccionar Cliente</h3>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar paciente por nombre, documento..." className="pl-9 rounded-xl" />
      </div>
      {search && (
        <div className="space-y-1">
          {filtered.map(p => (
            <button key={p.id} onClick={() => { setCliente({ id: p.id, nombre: `${p.first_name} ${p.last_name}`, email: p.email || "", whatsapp: p.whatsapp || p.phone || "", es_temporal: false }); setSearch(""); }} className={`w-full flex items-center gap-3 p-3 rounded-xl text-left hover:bg-emerald-50 transition-colors ${cliente?.id === p.id ? "bg-emerald-50 border border-emerald-200" : "border border-transparent"}`}>
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-sm font-medium text-emerald-700">{p.first_name?.charAt(0)}</div>
              <div><p className="text-sm font-medium">{p.first_name} {p.last_name}</p><p className="text-xs text-slate-500">{p.document_number} · {p.phone}</p></div>
              {cliente?.id === p.id && <Check className="w-4 h-4 text-emerald-600 ml-auto" />}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-3 pt-2">
        <Button variant="outline" onClick={() => setShowNew(true)} className="rounded-xl flex-1"><UserPlus className="w-4 h-4 mr-2" /> Nuevo cliente</Button>
        <Button variant="outline" onClick={() => setCliente({ nombre: "Cliente Único", email: "", whatsapp: "", es_temporal: true })} className="rounded-xl flex-1"><Users className="w-4 h-4 mr-2" /> Único</Button>
      </div>
      {cliente && <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-xl border border-emerald-200"><Check className="w-4 h-4 text-emerald-600" /><span className="text-sm font-medium text-emerald-800">Cliente: {cliente.nombre}</span></div>}

      <Dialog open={showNew} onOpenChange={setShowNew}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nuevo Cliente Rápido</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-3">
            <div><Label>Nombre *</Label><Input value={newForm.nombre} onChange={e => setNewForm(p => ({ ...p, nombre: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label>Email</Label><Input value={newForm.email} onChange={e => setNewForm(p => ({ ...p, email: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <div><Label>WhatsApp</Label><Input value={newForm.whatsapp} onChange={e => setNewForm(p => ({ ...p, whatsapp: e.target.value }))} className="mt-1 rounded-xl" /></div>
            <Button onClick={() => { if (!newForm.nombre) { toast.error("Nombre requerido"); return; } setCliente({ ...newForm, es_temporal: false }); setShowNew(false); }} className="w-full bg-emerald-500 text-white rounded-xl">Usar este cliente</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CartalogoStep({ servicios, productos, membresias, tarjetas, citas, addToCart, accesosRapidos, setAccesosRapidos, quickAccessEdit, setQuickAccessEdit, saveConfig }) {
  const [activeTab, setActiveTab] = useState("Servicio");
  const [search, setSearch] = useState("");
  const ALL_TYPES = ["Servicio", "Producto", "Membresía", "Tarjeta Regalo"];

  const getItems = () => {
    const q = search.toLowerCase();
    switch (activeTab) {
      case "Servicio": return servicios.filter(s => s.nombre?.toLowerCase().includes(q));
      case "Producto": return productos.filter(p => p.nombre?.toLowerCase().includes(q));
      case "Membresía": return membresias.filter(m => m.nombre?.toLowerCase().includes(q) && m.activa);
      case "Tarjeta Regalo": return tarjetas.filter(t => t.codigo?.toLowerCase().includes(q));
      case "Sesión Cita": return citas.filter(c => (c.paciente_nombre || "").toLowerCase().includes(q));
      default: return [];
    }
  };

  const getPrice = (item) => {
    if (activeTab === "Servicio") return item.precio || 0;
    if (activeTab === "Producto") return item.precio_venta || 0;
    if (activeTab === "Membresía") return item.precio || 0;
    if (activeTab === "Tarjeta Regalo") return item.monto_restante || item.monto_original || 0;
    return 0;
  };

  const getLabel = (item) => {
    if (activeTab === "Sesión Cita") return `${item.paciente_nombre} - ${item.servicio} (${item.fecha})`;
    return item.nombre || item.codigo || "Item";
  };

  const ICONS = { "Servicio": Layers, "Producto": Package, "Membresía": Star, "Tarjeta Regalo": Gift, "Sesión Cita": Calendar };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-800 flex items-center gap-2"><ShoppingCart className="w-5 h-5 text-emerald-600" /> Catálogo</h3>
        <Button variant="ghost" size="sm" onClick={() => setQuickAccessEdit(!quickAccessEdit)} className="rounded-xl"><Settings className="w-4 h-4 mr-1" /> Personalizar</Button>
      </div>

      {quickAccessEdit && (
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-600 mb-2">Accesos rápidos visibles:</p>
          <div className="flex flex-wrap gap-2">
            {ALL_TYPES.map(t => (
              <button key={t} onClick={() => setAccesosRapidos(p => p.includes(t) ? p.filter(x => x !== t) : [...p, t])} className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${accesosRapidos.includes(t) ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-600"}`}>{t}</button>
            ))}
          </div>
          <Button size="sm" onClick={saveConfig} className="mt-2 bg-emerald-500 text-white rounded-xl">Guardar</Button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 flex-wrap">
        {[...accesosRapidos, "Sesión Cita"].map(t => {
          const Icon = ICONS[t] || Package;
          return (
            <button key={t} onClick={() => setActiveTab(t)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${activeTab === t ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
              <Icon className="w-3.5 h-3.5" />{t}
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder={`Buscar ${activeTab}...`} className="pl-9 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto">
        {getItems().map(item => (
          <div key={item.id} className="flex items-center justify-between p-3 border border-slate-100 rounded-xl hover:border-emerald-200 hover:bg-emerald-50/40 transition-all">
            <div>
              <p className="text-sm font-medium text-slate-800">{getLabel(item)}</p>
              {activeTab === "Producto" && <p className="text-xs text-slate-500">Stock: {item.stock_actual}</p>}
              {activeTab === "Tarjeta Regalo" && <p className="text-xs text-slate-500">Código: {item.codigo}</p>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-emerald-700">{fmt(getPrice(item))}</span>
              <Button size="sm" onClick={() => addToCart(activeTab, item, getPrice(item))} className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl h-8 w-8 p-0"><Plus className="w-4 h-4" /></Button>
            </div>
          </div>
        ))}
        {getItems().length === 0 && <p className="text-slate-400 text-sm text-center py-6">No hay {activeTab}s disponibles</p>}
      </div>
    </div>
  );
}

function AjustesStep({ ajustes, setAjustes, subtotal }) {
  const descMonto = ajustes.descuento_tipo === "porcentaje" ? subtotal * (ajustes.descuento_valor || 0) / 100 : (ajustes.descuento_valor || 0);
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Tag className="w-5 h-5 text-emerald-600" /> Ajustes de Precio</h3>
      <div className="space-y-4">
        <div>
          <Label>Descuento</Label>
          <div className="flex gap-2 mt-1">
            <Select value={ajustes.descuento_tipo} onValueChange={v => setAjustes(p => ({ ...p, descuento_tipo: v }))}>
              <SelectTrigger className="w-36 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monto"><DollarSign className="w-3 h-3 inline mr-1" />Monto</SelectItem>
                <SelectItem value="porcentaje"><Percent className="w-3 h-3 inline mr-1" />Porcentaje</SelectItem>
              </SelectContent>
            </Select>
            <Input type="number" min="0" value={ajustes.descuento_valor || ""} onChange={e => setAjustes(p => ({ ...p, descuento_valor: parseFloat(e.target.value) || 0 }))} placeholder={ajustes.descuento_tipo === "porcentaje" ? "%" : "Monto"} className="rounded-xl" />
          </div>
          {descMonto > 0 && <p className="text-xs text-red-500 mt-1">Descuento aplicado: -{fmt(descMonto)}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Cargo por servicio</Label><Input type="number" min="0" value={ajustes.cargo_servicio || ""} onChange={e => setAjustes(p => ({ ...p, cargo_servicio: parseFloat(e.target.value) || 0 }))} placeholder="0" className="mt-1 rounded-xl" /></div>
          <div><Label>Propina</Label><Input type="number" min="0" value={ajustes.propina || ""} onChange={e => setAjustes(p => ({ ...p, propina: parseFloat(e.target.value) || 0 }))} placeholder="0" className="mt-1 rounded-xl" /></div>
        </div>
        <div><Label>Comentario</Label><Textarea value={ajustes.comentario || ""} onChange={e => setAjustes(p => ({ ...p, comentario: e.target.value }))} placeholder="Notas internas sobre esta venta..." className="mt-1 rounded-xl" rows={3} /></div>
      </div>
    </div>
  );
}

function PagoStep({ pagos, setPagos, metodosPago, total, totalPagado, saldo }) {
  const [nuevoMonto, setNuevoMonto] = useState("");
  const [nuevoMetodo, setNuevoMetodo] = useState("");
  const [nuevaRef, setNuevaRef] = useState("");

  const addPago = () => {
    if (!nuevoMetodo || !nuevoMonto) { toast.error("Selecciona método y monto"); return; }
    const metodo = metodosPago.find(m => m.id === nuevoMetodo);
    setPagos(prev => [...prev, { _key: Date.now(), metodo_pago_id: nuevoMetodo, metodo_pago_nombre: metodo?.nombre || "", monto: parseFloat(nuevoMonto), fecha_pago: format(new Date(), "yyyy-MM-dd"), referencia: nuevaRef }]);
    setNuevoMonto(""); setNuevoMetodo(""); setNuevaRef("");
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-4">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2"><CreditCard className="w-5 h-5 text-emerald-600" /> Registro de Pago</h3>
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
        <div className="flex justify-between"><span className="text-sm text-emerald-700">Total</span><span className="font-bold text-emerald-800">{fmt(total)}</span></div>
        <div className="flex justify-between mt-1"><span className="text-sm text-emerald-700">Pagado</span><span className="text-emerald-600">{fmt(totalPagado)}</span></div>
        {saldo > 0 && <div className="flex justify-between mt-1 border-t border-emerald-200 pt-1"><span className="text-sm font-medium text-orange-700">Saldo pendiente</span><span className="font-bold text-orange-600">{fmt(saldo)}</span></div>}
        {saldo <= 0 && <div className="flex items-center gap-2 mt-2 text-emerald-700"><Check className="w-4 h-4" /><span className="text-sm font-medium">Pago completo</span></div>}
      </div>

      {pagos.length > 0 && (
        <div className="space-y-2">
          {pagos.map(p => (
            <div key={p._key} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
              <div><p className="text-sm font-medium">{p.metodo_pago_nombre}</p>{p.referencia && <p className="text-xs text-slate-500">Ref: {p.referencia}</p>}</div>
              <div className="flex items-center gap-2"><span className="font-semibold text-slate-700">{fmt(p.monto)}</span><button onClick={() => setPagos(prev => prev.filter(x => x._key !== p._key))}><X className="w-4 h-4 text-red-400" /></button></div>
            </div>
          ))}
        </div>
      )}

      <div className="border border-slate-200 rounded-xl p-4 space-y-3">
        <p className="text-sm font-medium text-slate-700">Agregar pago</p>
        <Select value={nuevoMetodo} onValueChange={setNuevoMetodo}>
          <SelectTrigger className="rounded-xl"><SelectValue placeholder="Método de pago" /></SelectTrigger>
          <SelectContent>{metodosPago.map(m => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}</SelectContent>
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input type="number" value={nuevoMonto} onChange={e => setNuevoMonto(e.target.value)} placeholder={`Monto (saldo: ${fmt(saldo)})`} className="rounded-xl" />
          <Input value={nuevaRef} onChange={e => setNuevaRef(e.target.value)} placeholder="Referencia (opcional)" className="rounded-xl" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setNuevoMonto(String(Math.max(0, saldo)))} className="rounded-xl text-xs">Saldo total</Button>
          <Button onClick={addPago} className="bg-emerald-500 text-white rounded-xl ml-auto"><Plus className="w-4 h-4 mr-1" />Agregar</Button>
        </div>
      </div>
    </div>
  );
}

function FinalizarStep({ sendOptions, setSendOptions, cliente, cart }) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 space-y-5">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Sparkles className="w-5 h-5 text-emerald-600" /> Finalizar y Enviar</h3>
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
        <p className="text-sm text-emerald-700 font-medium">Resumen: {cart.length} items para <span className="font-bold">{cliente?.nombre}</span></p>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-700">¿Cómo enviar la factura?</p>
        {[
          { key: "whatsapp", icon: MessageSquare, label: "WhatsApp", disabled: !cliente?.whatsapp },
          { key: "email", icon: Mail, label: "Email", disabled: !cliente?.email },
          { key: "pdf", icon: Download, label: "Descargar PDF" },
          { key: "print", icon: Printer, label: "Imprimir", action: () => window.print() },
        ].map(opt => (
          <label key={opt.key} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${sendOptions[opt.key] ? "border-emerald-300 bg-emerald-50" : "border-slate-200 hover:bg-slate-50"} ${opt.disabled ? "opacity-40 cursor-not-allowed" : ""}`}>
            <input type="checkbox" checked={!!sendOptions[opt.key]} disabled={opt.disabled} onChange={e => setSendOptions(p => ({ ...p, [opt.key]: e.target.checked }))} className="w-4 h-4 accent-emerald-500" />
            <opt.icon className="w-4 h-4 text-slate-600" />
            <span className="text-sm font-medium text-slate-700">{opt.label}</span>
            {opt.disabled && <span className="text-xs text-slate-400 ml-auto">Sin datos</span>}
          </label>
        ))}
      </div>
      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-amber-700">Al finalizar se generará la factura y se registrarán los pagos. Esta acción no se puede deshacer.</p>
      </div>
    </div>
  );
}