export default function ConsecutivoBtn({ label, id, tab, onOpen, icon: Icon }) {
  const handleClick = (e) => {
    if (e.ctrlKey || e.metaKey) {
      window.open(`/Ventas?tab=${tab}&openId=${id}`, "_blank");
      return;
    }
    onOpen();
  };

  const handleMouseDown = (e) => {
    if (e.button === 1) {
      e.preventDefault();
      window.open(`/Ventas?tab=${tab}&openId=${id}`, "_blank");
    }
  };

  return (
    <button
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      className="font-mono font-bold text-teal-700 hover:text-teal-900 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
      title="Clic: ver detalle · Ctrl+Clic o Rueda: nueva pestaña"
    >
      {Icon && <Icon className="w-3.5 h-3.5 opacity-60" />}
      {label}
    </button>
  );
}