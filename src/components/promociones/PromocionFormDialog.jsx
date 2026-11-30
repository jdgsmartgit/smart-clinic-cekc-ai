import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { invocarPromociones } from "@/lib/promocionesApi";
import PromocionFormVigencia from "./PromocionFormVigencia";
import PromocionFormAlcance from "./PromocionFormAlcance";
import PromocionFormDescuento from "./PromocionFormDescuento";
import VistaPreviaPrecio from "./VistaPreviaPrecio";

const vacio = (empresaId, zona) => ({
  codigo_promocion: "", nombre: "", descripcion: "", tipo_promocion: "CAMPANA", empresa_id: empresaId || "", sede_id: "", sedes_ids: [],
  fecha_inicio: "", hora_inicio: "00:00:00", fecha_fin: "", hora_fin: "23:59:59", zona_horaria: zona || "America/Bogota",
  activar_automaticamente: true, finalizar_automaticamente: true, tipo_aplicacion: "SERVICIO",
  servicios_ids: [], productos_ids: [], categorias_ids: [], canales_aplicables: ["POS", "COTIZACION", "AGENTE"],
  clientes_tipo: "TODOS", cantidad_minima: "", acumulable: false, prioridad: 10, tipo_descuento: "PORCENTAJE",
  valor_descuento: "", precio_promocional: "", limite_descuento: "", precio_minimo_permitido: "", permitir_precio_cero: false,
  condiciones_comerciales: { pago_inicial_porcentaje: "", saldo_porcentaje: "", saldo_maximo_sesion: "", texto: "" },
});

const desdePromo = (p, zona) => {
  const base = vacio(p.empresa_id, zona);
  const out = { ...base };
  Object.keys(base).forEach((k) => { if (p[k] !== undefined && p[k] !== null) out[k] = p[k]; });
  out.condiciones_comerciales = { ...base.condiciones_comerciales, ...Object.fromEntries(Object.entries(p.condiciones_comerciales || {}).filter(([, v]) => v !== undefined && v !== null)) };
  return out;
};

export default function PromocionFormDialog({ abierto, promo, onCerrar, onGuardada, catalogo, tenantId, cfg, zona, empresaDefault, puedeElegirEmpresa }) {
  const [form, setForm] = useState(vacio(empresaDefault, zona));
  const [motivo, setMotivo] = useState("");
  const [publicar, setPublicar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto) return;
    setForm(promo ? desdePromo(promo, zona) : vacio(empresaDefault, zona));
    setMotivo(""); setPublicar(false); setError("");
  }, [abierto, promo, zona, empresaDefault]);

  const set = (campo, valor) => setForm((prev) => ({ ...prev, [campo]: valor }));

  const guardar = async () => {
    setGuardando(true); setError("");
    try {
      const r = await invocarPromociones("guardar", {
        tenantId, motivo_cambio: motivo,
        promocion: promo ? { ...form, id: promo.id, version: promo.version } : form,
      });
      if (!promo && publicar && r.promocion?.id) {
        await invocarPromociones("cambiar_estado", { tenantId, id: r.promocion.id, accion: "publicar" });
      }
      toast.success(promo ? "Promoción actualizada." : "Promoción creada.");
      onGuardada();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-sage-600">{promo ? `Editar ${promo.codigo_promocion}` : "Nueva promoción"}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="text-xs font-medium text-slate-600">Código</label>
            <Input value={form.codigo_promocion} onChange={(e) => set("codigo_promocion", e.target.value.toUpperCase())} className="rounded-lg h-9 text-xs" /></div>
          <div><label className="text-xs font-medium text-slate-600">Nombre de la campaña</label>
            <Input value={form.nombre} onChange={(e) => set("nombre", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
          <div className="sm:col-span-2"><label className="text-xs font-medium text-slate-600">Descripción</label>
            <Input value={form.descripcion} onChange={(e) => set("descripcion", e.target.value)} className="rounded-lg h-9 text-xs" /></div>
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          <div className="space-y-5">
            <PromocionFormVigencia form={form} set={set} />
            <PromocionFormDescuento form={form} set={set} />
          </div>
          <div className="space-y-5">
            <PromocionFormAlcance form={form} set={set} catalogo={catalogo} puedeElegirEmpresa={puedeElegirEmpresa} />
            <VistaPreviaPrecio form={form} catalogo={catalogo} tenantId={tenantId} cfg={cfg} />
          </div>
        </div>
        {promo ? (
          <div>
            <label className="text-xs font-medium text-slate-600">Motivo del cambio (obligatorio)</label>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Se amplía la vigencia por decisión comercial" className="rounded-lg h-9 text-xs" />
            <p className="text-[10px] text-slate-400 mt-1">Si la promoción ya tiene ventas, el cambio de condiciones exige un motivo detallado y queda en el historial. Las ventas pasadas no se modifican.</p>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <span className="text-xs text-slate-700">Programar al guardar (si no, queda en borrador y no se aplica)</span>
            <Switch checked={publicar} onCheckedChange={setPublicar} />
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCerrar} className="rounded-xl">Cancelar</Button>
          <Button onClick={guardar} disabled={guardando} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
            {guardando && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}