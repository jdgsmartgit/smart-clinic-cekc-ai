import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Search, Plus, Zap, ArrowLeft } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/lib/TenantContext";
import { filtrarServiciosElegibles } from "@/lib/elegibilidadServicio";
import { invocarPromociones } from "@/lib/promocionesApi";
import PrecioArticulo from "@/components/promociones/PrecioArticulo";

const TABS = ["Servicios", "Productos", "Membresías", "Tarjetas Regalo"];
const TAB_COLORS = { Sesiones: "bg-purple-100 text-purple-700", Servicios: "bg-teal-100 text-teal-700", Productos: "bg-blue-100 text-blue-700", "Membresías": "bg-orange-100 text-orange-700", "Tarjetas Regalo": "bg-pink-100 text-pink-700" };

const fmt = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n || 0);

export default function ArticulosGrid({ onAdd, onBack }) {
  const [tab, setTab] = useState("Servicios");
  const [search, setSearch] = useState("");
  const { tenant, usuarioTenant, empresa, sede } = useTenant();
  const tenantId = tenant?.id || usuarioTenant?.tenant_id || null;

  const { data: servicios = [] } = useQuery({ queryKey: ["servicios", tenantId], queryFn: () => base44.entities.Servicio.filter({ tenant_id: tenantId }, "nombre", 500), enabled: !!tenantId });
  const { data: configServiciosRows = [] } = useQuery({ queryKey: ["configuracion_servicios", tenantId], queryFn: () => base44.entities.ConfiguracionServicios.filter({ tenant_id: tenantId }, "-fecha_modificacion", 1), enabled: !!tenantId });
  const configServicios = configServiciosRows[0] || { disponibilidad_comercial_activa: true };
  const serviciosVenta = filtrarServiciosElegibles(servicios, configServicios, "POS");
  const { data: inventarios = [] } = useQuery({ queryKey: ["inventarios_venta"], queryFn: () => base44.entities.Inventario.filter({ venta_publica: true }) });
  const { data: productos = [] } = useQuery({ queryKey: ["productos"], queryFn: () => base44.entities.Producto.list() });
  const { data: membresias = [] } = useQuery({ queryKey: ["membresias"], queryFn: () => base44.entities.Membresia.list() });

  const getItems = () => {
    let all = [];
    if (tab === "Servicios") all = serviciosVenta.map(s => ({ id: s.id, codigo: s.id, nombre: s.nombre, precio: s.precio || 0, tipo: "Servicio" }));
    else if (tab === "Sesiones") all = serviciosVenta.map(s => ({ id: s.id, codigo: s.id, nombre: `Sesión: ${s.nombre}`, precio: s.precio ? s.precio / (s.numero_sesiones || 1) : 0, tipo: "Sesión Individual" }));
    else if (tab === "Productos") {
      const fromProductos = productos.map(p => ({ id: p.id, codigo: p.codigo || p.id, nombre: p.nombre, precio: p.precio || 0, tipo: "Producto" }));
      const fromInventario = inventarios.map(p => ({ id: `inv_${p.id}`, codigo: p.codigo || p.id, nombre: p.nombre, precio: p.precio_venta || 0, tipo: "Producto", stock: p.stock_actual ?? null }));
      all = [...fromProductos, ...fromInventario];
    }
    else if (tab === "Membresías") all = membresias.map(m => ({ id: m.id, codigo: m.id, nombre: m.nombre, precio: m.precio || 0, tipo: "Membresía" }));
    else if (tab === "Tarjetas Regalo") all = [{ id: "tg-1", codigo: "TG-100", nombre: "Tarjeta Regalo $100.000", precio: 100000, tipo: "Tarjeta Regalo" }, { id: "tg-2", codigo: "TG-200", nombre: "Tarjeta Regalo $200.000", precio: 200000, tipo: "Tarjeta Regalo" }, { id: "tg-3", codigo: "TG-500", nombre: "Tarjeta Regalo $500.000", precio: 500000, tipo: "Tarjeta Regalo" }];
    if (search) return all.filter(i => i.nombre.toLowerCase().includes(search.toLowerCase()));
    return all;
  };

  const addItem = (item) => {
    if (item.stock !== undefined && item.stock !== null && item.stock <= 0) return;
    onAdd({ ...item, _id: `${item.id}_${Date.now()}`, cantidad: 1, descuento_tipo: "Sin descuento", descuento_valor: 0, cargos_linea: 0 });
  };

  const items = getItems();

  // Precios promocionales: los decide el servidor (motor de promociones); aquí solo se muestran.
  const consultables = items.filter((i) => ["Servicio", "Producto"].includes(i.tipo) && !String(i.id).startsWith("inv_")).slice(0, 100);
  const { data: preciosPromo } = useQuery({
    queryKey: ["precios_promocionales", tenantId, empresa?.id, sede?.id, consultables.map((i) => i.id).join(",")],
    queryFn: async () => {
      const data = await invocarPromociones("precios", {
        tenantId, empresa_id: empresa?.id || "", sede_id: sede?.id || "", canal: "POS",
        lineas: consultables.map((i) => ({ tipo: i.tipo.toUpperCase(), id: i.id, cantidad: 1 })),
      });
      const mapa = {};
      (data.resultados || []).forEach((r) => { if (r.ok && r.tiene_promocion) mapa[`${r.tipo}:${r.id}`] = r; });
      return mapa;
    },
    enabled: !!tenantId && consultables.length > 0,
    staleTime: 60000,
  });

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white">
      {/* Search */}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center gap-2 mb-2 md:hidden">
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-600 hover:text-teal-600 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Volver al carrito
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar ítems..." className="pl-9 rounded-xl" />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 pb-2 overflow-x-auto">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)} className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${tab === t ? TAB_COLORS[t] + " shadow-sm" : "text-slate-500 hover:bg-slate-100"}`}>{t}</button>
        ))}
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {items.length === 0 ? (
          <div className="text-center text-slate-400 text-sm py-10">No hay artículos disponibles</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {items.map(item => (
              <div key={item.id}
                className={`border rounded-2xl p-4 transition-all group ${
                  item.stock !== undefined && item.stock !== null && item.stock <= 0
                    ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                    : "border-slate-100 hover:border-teal-200 hover:shadow-sm cursor-pointer"
                }`}
                onClick={() => addItem(item)}>
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-100 to-teal-200 flex items-center justify-center mb-3">
                  <Zap className="w-5 h-5 text-teal-600" />
                </div>
                <p className="text-sm font-semibold text-slate-800 leading-tight mb-1">{item.nombre}</p>
                <p className="text-xs text-slate-400 mb-1">{item.tipo}</p>
                {item.stock !== undefined && item.stock !== null && (
                  <p className={`text-xs font-medium mb-2 ${item.stock <= 0 ? "text-red-500" : item.stock <= 5 ? "text-orange-500" : "text-green-600"}`}>
                    {item.stock <= 0 ? "Sin stock" : `Stock: ${item.stock}`}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  <PrecioArticulo precio={item.precio} promo={preciosPromo?.[`${String(item.tipo).toUpperCase()}:${item.id}`]} fmt={fmt} />
                  <div className="w-6 h-6 rounded-lg bg-teal-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Plus className="w-3 h-3" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}