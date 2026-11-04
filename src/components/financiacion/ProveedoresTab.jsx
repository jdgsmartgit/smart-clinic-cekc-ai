import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProveedorModal from "./ProveedorModal";
import { useTenant } from "@/lib/TenantContext";

export default function ProveedoresTab() {
  const qc = useQueryClient();
  const { tenant } = useTenant();
  const tenantId = tenant?.id;
  const [modal, setModal] = useState({ open: false, proveedor: null });
  const [delId, setDelId] = useState(null);

  const { data: proveedores = [] } = useQuery({
    queryKey: ["proveedores_financieros", tenantId],
    enabled: !!tenantId,
    queryFn: () => base44.entities.ProveedorFinanciero.filter({ tenant_id: tenantId }, "-created_date"),
  });

  const handleDelete = async (id) => {
    await base44.entities.ProveedorFinanciero.delete(id);
    setDelId(null);
    qc.invalidateQueries({ queryKey: ["proveedores_financieros"] });
  };

  const TIPO_PLAZO_LABEL = { desde_factura: "Desde factura", desde_corte: "Desde corte", siguiente_ciclo: "Sig. ciclo" };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{proveedores.length} proveedor(es) configurado(s)</p>
        <Button size="sm" onClick={() => setModal({ open: true, proveedor: null })}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
          <Plus className="w-4 h-4" /> Nuevo Proveedor
        </Button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {proveedores.map(p => (
          <div key={p.id} className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-xl shrink-0"
                  style={{ backgroundColor: p.color || "#7EB8B6" }}>
                  {p.nombre?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-800">{p.nombre}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${p.estado ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                    {p.estado ? "Activo" : "Inactivo"}
                  </span>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => setModal({ open: true, proveedor: p })}
                  className="p-1.5 hover:bg-teal-50 rounded-lg text-slate-400 hover:text-teal-600 transition-colors">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setDelId(p.id)}
                  className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {p.descripcion && <p className="text-xs text-slate-500 line-clamp-2">{p.descripcion}</p>}
            <div className="pt-2 border-t border-slate-50 grid grid-cols-2 gap-2 text-xs text-slate-500">
              <span>Plazo: <strong className="text-slate-700">{TIPO_PLAZO_LABEL[p.tipo_calculo_plazo] || p.tipo_calculo_plazo}</strong></span>
              <span>Corte: <strong className="text-slate-700">{p.frecuencia_corte || "—"}</strong></span>
              {p.dias_corte && <span className="col-span-2">Días corte: <strong className="text-slate-700">{p.dias_corte}</strong></span>}
            </div>
          </div>
        ))}

        {proveedores.length === 0 && (
          <div className="col-span-3 text-center py-16 text-slate-400 space-y-3">
            <p>No hay proveedores configurados</p>
            <Button size="sm" onClick={() => setModal({ open: true, proveedor: null })}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2">
              <Plus className="w-4 h-4" /> Agregar primer proveedor
            </Button>
          </div>
        )}
      </div>

      <ProveedorModal
        open={modal.open}
        proveedor={modal.proveedor}
        onClose={() => setModal({ open: false, proveedor: null })}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["proveedores_financieros"] });
          setModal({ open: false, proveedor: null });
        }}
      />

      {delId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <h4 className="font-bold text-slate-800 mb-2">¿Eliminar proveedor?</h4>
            <p className="text-sm text-slate-500 mb-4">Esta acción no se puede deshacer.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDelId(null)} className="rounded-xl">Cancelar</Button>
              <Button onClick={() => handleDelete(delId)} className="rounded-xl bg-red-600 hover:bg-red-700 text-white">Eliminar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}