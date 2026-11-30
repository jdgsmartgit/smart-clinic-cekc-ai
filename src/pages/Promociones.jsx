import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Percent, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { useRegional } from "@/lib/RegionalContext";
import { ROLES_GESTION_PROMOCIONES } from "@/lib/promociones";
import { invocarPromociones } from "@/lib/promocionesApi";
import { useCatalogoPromociones } from "@/hooks/useCatalogoPromociones";
import SelectorBuscable from "@/components/integraciones/zernio/SelectorBuscable";
import PromocionesFiltros from "@/components/promociones/PromocionesFiltros";
import PromocionCard from "@/components/promociones/PromocionCard";
import ProximasVencer from "@/components/promociones/ProximasVencer";
import PromocionFormDialog from "@/components/promociones/PromocionFormDialog";
import HistorialPromocionDialog from "@/components/promociones/HistorialPromocionDialog";
import MotivoDialog from "@/components/promociones/MotivoDialog";

export default function Promociones() {
  const { tenant, empresa, usuarioTenant, isSuperAdmin, loading: tenantLoading } = useTenant();
  const { config } = useRegional();
  const qc = useQueryClient();
  const [tenantSel, setTenantSel] = useState("");
  const tenantId = isSuperAdmin ? (tenantSel || tenant?.id || "") : (tenant?.id || usuarioTenant?.tenant_id || "");
  const puedeGestionar = isSuperAdmin || ROLES_GESTION_PROMOCIONES.includes(usuarioTenant?.rol);
  const puedeElegirEmpresa = isSuperAdmin || ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);

  const [filtros, setFiltros] = useState({ q: "", estado: "TODAS", desde: "", hasta: "", empresa_id: "", sede_id: "" });
  const [pagina, setPagina] = useState(0);
  const qDiferida = useDeferredValue(filtros.q);
  const [formulario, setFormulario] = useState({ abierto: false, promo: null });
  const [historialDe, setHistorialDe] = useState(null);
  const [motivoPara, setMotivoPara] = useState(null);

  const { data: tenants = [] } = useQuery({
    queryKey: ["promociones_tenants"], enabled: isSuperAdmin,
    queryFn: () => base44.entities.Tenant.list("nombre_clinica", 200),
  });
  const { data: catalogo } = useCatalogoPromociones(tenantId);
  const vacioCatalogo = { servicios: [], productos: [], categorias: [], empresas: [], sedes: [] };

  const listado = useQuery({
    queryKey: ["promociones", tenantId, { ...filtros, q: qDiferida }, pagina],
    enabled: !!tenantId && puedeGestionar,
    queryFn: () => invocarPromociones("listar", { tenantId, pagina, tamano: 25, filtros: { ...filtros, q: qDiferida } }),
  });
  const proximas = useQuery({
    queryKey: ["promociones_proximas", tenantId], enabled: !!tenantId && puedeGestionar,
    queryFn: () => invocarPromociones("proximas", { tenantId }),
  });
  const refrescar = () => { qc.invalidateQueries({ queryKey: ["promociones"] }); qc.invalidateQueries({ queryKey: ["promociones_proximas"] }); };

  const cambiarEstado = useMutation({
    mutationFn: ({ promo, accion, motivo }) => invocarPromociones("cambiar_estado", { tenantId, id: promo.id, accion, motivo_cambio: motivo }),
    onSuccess: () => { toast.success("Estado actualizado."); setMotivoPara(null); refrescar(); },
    onError: (e) => toast.error(e.message),
  });
  const duplicar = useMutation({
    mutationFn: (promo) => invocarPromociones("duplicar", { tenantId, id: promo.id }),
    onSuccess: () => { toast.success("Promoción duplicada como borrador."); refrescar(); },
    onError: (e) => toast.error(e.message),
  });

  const filtrosSedes = (catalogo?.sedes || []).filter((s) => !filtros.empresa_id || s.empresa_id === filtros.empresa_id).map((s) => ({ value: s.id, label: s.nombre }));
  const promociones = listado.data?.promociones || [];
  const total = listado.data?.total || 0;
  const cambiarFiltros = (fn) => { setPagina(0); setFiltros(fn); };

  if (!tenantLoading && !puedeGestionar) {
    return <div className="max-w-xl mx-auto rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">Solo los administradores pueden gestionar promociones. Los precios promocionales vigentes se aplican automáticamente en el POS.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-sage-100 p-2.5 text-sage-700"><Percent className="w-5 h-5" /></div>
          <div>
            <h1 className="text-xl font-semibold text-sage-600">Promociones y descuentos</h1>
            <p className="text-xs text-slate-500">El precio normal nunca se modifica; el motor del servidor decide la promoción aplicable.</p>
          </div>
        </div>
        <Button className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2" disabled={!tenantId} onClick={() => setFormulario({ abierto: true, promo: null })}>
          <Plus className="w-4 h-4" /> Nueva promoción
        </Button>
      </header>

      {isSuperAdmin && (
        <div className="rounded-2xl border border-sage-200 bg-white p-4 space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">Tenant de trabajo</label>
          <SelectorBuscable value={tenantId} onChange={setTenantSel} placeholder="Selecciona el tenant"
            options={tenants.filter((t) => t.estado === "Activo").map((t) => ({ value: t.id, label: t.nombre_clinica }))} vacioLabel="Seleccionar" />
          <p className="text-[11px] text-slate-500">La selección se valida de nuevo en el servidor.</p>
        </div>
      )}

      <ProximasVencer promociones={proximas.data?.promociones || []} cfg={config} />
      <PromocionesFiltros filtros={filtros} setFiltros={cambiarFiltros} empresas={catalogo?.empresas || []} sedes={filtrosSedes} />

      {listado.isLoading && <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>}
      {listado.error && <p className="text-sm text-red-600">{listado.error.message}</p>}
      {!tenantId && <p className="text-sm text-amber-700">Selecciona un tenant para consultar sus promociones.</p>}
      {listado.data && !promociones.length && <p className="text-center text-sm text-slate-400 py-8">No hay promociones con estos filtros.</p>}

      <div className="grid gap-3">
        {promociones.map((p) => (
          <PromocionCard key={p.id} promo={p} cfg={config} puedeGestionar={p.editable}
            onEditar={(x) => setFormulario({ abierto: true, promo: x })}
            onDuplicar={(x) => duplicar.mutate(x)}
            onPausar={(x) => setMotivoPara({ promo: x, accion: "pausar", titulo: "Pausar promoción", descripcion: "Mientras esté pausada no se aplicará en ningún canal." })}
            onReanudar={(x) => cambiarEstado.mutate({ promo: x, accion: "reanudar" })}
            onCancelar={(x) => setMotivoPara({ promo: x, accion: "cancelar", titulo: "Cancelar promoción", descripcion: "La cancelación es definitiva. Las ventas ya registradas conservan su historial." })}
            onPublicar={(x) => cambiarEstado.mutate({ promo: x, accion: "publicar" })}
            onHistorial={setHistorialDe} />
        ))}
      </div>

      {total > 25 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <Button size="sm" variant="outline" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)} className="rounded-lg">Anterior</Button>
          <span>Página {pagina + 1} de {Math.ceil(total / 25)}</span>
          <Button size="sm" variant="outline" disabled={(pagina + 1) * 25 >= total} onClick={() => setPagina((p) => p + 1)} className="rounded-lg">Siguiente</Button>
        </div>
      )}

      <PromocionFormDialog
        abierto={formulario.abierto} promo={formulario.promo} catalogo={catalogo || vacioCatalogo} tenantId={tenantId} cfg={config}
        zona={listado.data?.zona_horaria || config?.zona_horaria} empresaDefault={puedeElegirEmpresa ? "" : (empresa?.id || usuarioTenant?.empresa_id || "")}
        puedeElegirEmpresa={puedeElegirEmpresa}
        onCerrar={() => setFormulario({ abierto: false, promo: null })}
        onGuardada={() => { setFormulario({ abierto: false, promo: null }); refrescar(); }}
      />
      <HistorialPromocionDialog promo={historialDe} tenantId={tenantId} cfg={config} onCerrar={() => setHistorialDe(null)} />
      <MotivoDialog abierto={!!motivoPara} titulo={motivoPara?.titulo} descripcion={motivoPara?.descripcion} cargando={cambiarEstado.isPending}
        onCerrar={() => setMotivoPara(null)}
        onConfirmar={(motivo) => cambiarEstado.mutate({ promo: motivoPara.promo, accion: motivoPara.accion, motivo })} />
    </div>
  );
}