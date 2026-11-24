import React from 'react';
import { Button } from '@/components/ui/button';

export default function MembresiasIdentidad({ page, busy, loadMore }) {
  return (
    <section className="rounded-lg border bg-card p-5 text-card-foreground">
      <h2 className="font-semibold">Membresías relevantes visibles</h2>
      <p className="mt-1 text-xs text-muted-foreground">Solo se muestran identificador, estado y tenant de las coincidencias con la identidad autenticada. No se consultan datos de las clínicas.</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b"><th className="p-2">ID de membresía</th><th className="p-2">Estado</th><th className="p-2">Tenant ID</th></tr></thead>
          <tbody>{page.items.map((membership) => <tr key={membership.id} className="border-b">
            <td className="p-2 font-mono">{membership.id}</td>
            <td className="p-2">{membership.activo === false ? 'Inactiva' : membership.activo === true ? 'Activa' : 'Activa (criterio heredado)'}</td>
            <td className="p-2 font-mono">{membership.tenant_id || 'Sin tenant'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!page.items.length && <p className="mt-3 text-sm text-muted-foreground">No se encontraron registros visibles para esta identidad.</p>}
      {page.has_more && <Button className="mt-4" variant="outline" disabled={busy} onClick={loadMore}>{busy ? 'Consultando...' : 'Cargar más membresías'}</Button>}
    </section>
  );
}