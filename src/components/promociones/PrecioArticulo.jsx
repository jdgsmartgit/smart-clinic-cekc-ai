// Muestra el precio normal tachado y el precio promocional devuelto por el motor del servidor.
export default function PrecioArticulo({ precio, promo, fmt }) {
  if (!promo) return <span className="text-sm font-bold text-teal-700">{fmt(precio)}</span>;
  return (
    <span className="flex flex-col leading-tight">
      <span className="text-[11px] text-slate-400 line-through">{fmt(precio)}</span>
      <span className="text-sm font-bold text-emerald-700">{fmt(promo.precio_final)}</span>
    </span>
  );
}