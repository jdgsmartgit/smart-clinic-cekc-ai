// Constantes y etiquetas de presentación del módulo de promociones.
// Importante: este archivo NO calcula precios. Todo precio proviene del motor del servidor.

export const ESTADOS_PROMOCION = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  PROGRAMADA: { label: "Programada", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  ACTIVA: { label: "Activa", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  PAUSADA: { label: "Pausada", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  VENCIDA: { label: "Vencida", cls: "bg-stone-100 text-stone-600 border-stone-200" },
  CANCELADA: { label: "Cancelada", cls: "bg-rose-50 text-rose-700 border-rose-200" },
};

export const TIPOS_APLICACION = [
  { value: "SERVICIO", label: "Servicios específicos" },
  { value: "PRODUCTO", label: "Productos específicos" },
  { value: "CATEGORIA", label: "Categorías" },
  { value: "COMBO", label: "Combo (servicios y productos juntos)" },
  { value: "GLOBAL", label: "Todo el catálogo" },
];

export const TIPOS_DESCUENTO = [
  { value: "PORCENTAJE", label: "Porcentaje (%)" },
  { value: "VALOR_FIJO", label: "Valor fijo de descuento" },
  { value: "PRECIO_FIJO", label: "Precio promocional fijo" },
];

export const CANALES = [
  { value: "POS", label: "POS y ventas" },
  { value: "COTIZACION", label: "Cotizaciones" },
  { value: "AGENTE", label: "Agente comercial (CRM)" },
  { value: "ONLINE", label: "Venta en línea" },
  { value: "AGENDA", label: "Agenda" },
];

export const TIPOS_PROMOCION = [
  { value: "CAMPANA", label: "Campaña comercial" },
  { value: "TEMPORADA", label: "Temporada" },
  { value: "LANZAMIENTO", label: "Lanzamiento" },
  { value: "FIDELIZACION", label: "Fidelización" },
  { value: "OTRA", label: "Otra" },
];

export const ROLES_GESTION_PROMOCIONES = ["superadmin", "admin_tenant", "admin_empresa", "admin_sede"];

export const etiquetaDescuento = (promo, fmtMonto) => {
  if (promo.tipo_descuento === "PORCENTAJE") return `${promo.valor_descuento}% de descuento`;
  if (promo.tipo_descuento === "VALOR_FIJO") return `${fmtMonto(promo.valor_descuento)} de descuento`;
  return `Precio promocional ${fmtMonto(promo.precio_promocional)}`;
};