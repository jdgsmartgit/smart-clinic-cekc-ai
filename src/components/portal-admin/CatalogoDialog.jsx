import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { X, Search, Package, Layers, Gift, Star, Send } from "lucide-react";

const TABS = [
  { key: "servicios", label: "Servicios", icon: Layers },
  { key: "productos", label: "Productos", icon: Package },
  { key: "membresias", label: "Membresías", icon: Star },
  { key: "tarjetas", label: "Tarjetas Regalo", icon: Gift },
];

export default function CatalogoDialog({ open, onClose, onSend }) {
  const [tab, setTab] = useState("servicios");
  const [search, setSearch] = useState("");

  const { data: servicios = [] } = useQuery({
    queryKey: ["servicios_cat"],
    queryFn: () => base44.entities.Servicio.list(),
    enabled: open,
  });

  const { data: productos = [] } = useQuery({
    queryKey: ["inventario_cat"],
    queryFn: () => base44.entities.Inventario.filter({ venta_publica: true }),
    enabled: open,
  });

  const { data: membresias = [] } = useQuery({
    queryKey: ["membresias_cat"],
    queryFn: () => base44.entities.Membresia.list(),
    enabled: open,
  });

  // Tarjetas regalo como productos con categoría 'Tarjeta Regalo' o nombre que lo incluya
  const tarjetas = productos.filter(p =>
    p.categoria?.toLowerCase().includes("tarjeta") ||
    p.nombre?.toLowerCase().includes("tarjeta")
  );

  const getItems = () => {
    const q = search.toLowerCase();
    if (tab === "servicios") return servicios.filter(s => s.nombre?.toLowerCase().includes(q));
    if (tab === "productos") return productos.filter(p =>
      !p.categoria?.toLowerCase().includes("tarjeta") &&
      !p.nombre?.toLowerCase().includes("tarjeta") &&
      p.nombre?.toLowerCase().includes(q)
    );
    if (tab === "membresias") return membresias.filter(m => m.nombre?.toLowerCase().includes(q));
    if (tab === "tarjetas") return tarjetas.filter(t => t.nombre?.toLowerCase().includes(q));
    return [];
  };

  const items = getItems();

  const buildMessage = (item) => {
    if (tab === "servicios") {
      return `🌟 *${item.nombre}*\n${item.descripcion ? item.descripcion + "\n" : ""}💰 Precio: $${(item.precio || 0).toLocaleString("es-CO")}\n⏱ Duración: ${item.duracion_minutos || "—"} min · ${item.numero_sesiones || 1} sesión(es)`;
    }
    if (tab === "productos") {
      return `📦 *${item.nombre}*\n${item.descripcion ? item.descripcion + "\n" : ""}💰 Precio: $${(item.precio_venta || 0).toLocaleString("es-CO")}${item.marca ? `\n🏷 Marca: ${item.marca}` : ""}`;
    }
    if (tab === "membresias") {
      return `⭐ *Membresía: ${item.nombre}*\n${item.descripcion ? item.descripcion + "\n" : ""}💰 Precio: $${(item.precio || 0).toLocaleString("es-CO")}${item.duracion_dias ? `\n📅 Duración: ${item.duracion_dias} días` : ""}${item.num_sesiones ? `\n🔄 Sesiones incluidas: ${item.num_sesiones}` : ""}`;
    }
    if (tab === "tarjetas") {
      return `🎁 *Tarjeta Regalo: ${item.nombre}*\n${item.descripcion ? item.descripcion + "\n" : ""}💰 Valor: $${(item.precio_venta || 0).toLocaleString("es-CO")}`;
    }
    return item.nombre;
  };

  const handleSend = (item) => {
    onSend(buildMessage(item));
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="max-w-lg p-0 overflow-hidden rounded-2xl [&>button:last-of-type]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-white">
          <p className="text-sm font-bold text-slate-800">Catálogo — Adjuntar al chat</p>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 bg-white">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => { setTab(key); setSearch(""); }}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors border-b-2 ${
                tab === key ? "border-teal-500 text-teal-600" : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-teal-300 bg-white"
            />
          </div>
        </div>

        {/* Items */}
        <div className="overflow-y-auto max-h-72 divide-y divide-slate-50">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">Sin resultados</div>
          ) : (
            items.map(item => (
              <div key={item.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors group">
                {/* Foto */}
                {item.foto_url || item.foto ? (
                  <img src={item.foto_url || item.foto} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-100" />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                    {tab === "servicios" && <Layers className="w-4 h-4 text-teal-400" />}
                    {tab === "productos" && <Package className="w-4 h-4 text-teal-400" />}
                    {tab === "membresias" && <Star className="w-4 h-4 text-teal-400" />}
                    {tab === "tarjetas" && <Gift className="w-4 h-4 text-teal-400" />}
                  </div>
                )}
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-700 truncate">{item.nombre}</p>
                  {item.descripcion && <p className="text-[10px] text-slate-400 truncate">{item.descripcion}</p>}
                  <p className="text-[11px] font-bold text-teal-600 mt-0.5">
                    ${((item.precio || item.precio_venta || 0)).toLocaleString("es-CO")}
                  </p>
                </div>
                {/* Acción */}
                <button
                  onClick={() => handleSend(item)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-teal-500 hover:bg-teal-600 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-xl shrink-0"
                >
                  <Send className="w-3 h-3" /> Enviar
                </button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}