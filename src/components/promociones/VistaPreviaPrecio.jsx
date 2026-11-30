import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import SelectorBuscable from "@/components/integraciones/zernio/SelectorBuscable";
import { invocarPromociones } from "@/lib/promocionesApi";
import { fmtMonto } from "@/utils/formatDate";

// Vista previa: el cálculo lo hace el servidor con el borrador actual; el navegador solo muestra el resultado.
export default function VistaPreviaPrecio({ form, catalogo, tenantId, cfg }) {
  const [itemClave, setItemClave] = useState("");
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const opciones = [
    ...catalogo.servicios.map((o) => ({ value: `SERVICIO:${o.value}`, label: `Servicio · ${o.label}` })),
    ...catalogo.productos.map((o) => ({ value: `PRODUCTO:${o.value}`, label: `Producto · ${o.label}` })),
  ];

  useEffect(() => {
    if (!itemClave) { setResultado(null); return undefined; }
    const [tipo, id] = itemClave.split(":");
    const espera = setTimeout(async () => {
      setCargando(true);
      setError("");
      try {
        setResultado(await invocarPromociones("previsualizar", { tenantId, promocion: form, item: { tipo, id }, cantidad: 1 }));
      } catch (e) {
        setError(e.message);
        setResultado(null);
      } finally {
        setCargando(false);
      }
    }, 400);
    return () => clearTimeout(espera);
  }, [itemClave, tenantId, JSON.stringify(form)]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = (v) => fmtMonto(v, cfg);
  const c = resultado?.calculo;
  return (
    <section className="space-y-2 rounded-xl border border-sage-200 bg-sage-50/60 p-3">
      <h4 className="text-sm font-semibold text-sage-600">Vista previa de precio</h4>
      <SelectorBuscable value={itemClave} onChange={setItemClave} options={opciones} placeholder="Elige un servicio o producto" vacioLabel="Sin selección" />
      {cargando && <Loader2 className="w-4 h-4 animate-spin text-sage-600" />}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {resultado && (
        <div className="text-xs space-y-1">
          <div className="flex justify-between"><span className="text-slate-500">Precio normal</span><span>{m(resultado.precio_base)}</span></div>
          {c?.valido ? (
            <>
              <div className="flex justify-between"><span className="text-slate-500">Descuento</span><span className="text-rose-600">- {m(c.descuento_unitario)}</span></div>
              <div className="flex justify-between font-semibold text-emerald-700"><span>Precio final</span><span>{m(c.precio_final_unitario)}</span></div>
              {c.limite_aplicado && <p className="text-[10px] text-amber-700">Se aplicó el tope de descuento configurado.</p>}
            </>
          ) : (
            <p className="text-amber-700">Cálculo bloqueado: {c?.motivo}</p>
          )}
          {!resultado.aplicabilidad?.aplicable && (
            <p className="text-[11px] text-slate-500">Fuera de alcance: {resultado.aplicabilidad.motivos.join(", ")}</p>
          )}
        </div>
      )}
    </section>
  );
}