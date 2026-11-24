import React from 'react';

export default function IdentidadResultado({ result }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5 text-card-foreground" aria-live="polite">
      <h2 className="font-semibold">Resultado de membresía</h2>
      <p className="text-sm text-muted-foreground">{result.complete ? 'Cobertura de las coincidencias por ID y correo exactos de esta identidad, con los permisos actuales de su propia sesión.' : 'Cobertura parcial: únicamente registros visibles con las reglas actuales.'}</p>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Membresías encontradas{!result.complete && ' (visibles)'}</dt><dd className="text-xl font-semibold">{result.total}</dd></div>
        <div><dt className="text-muted-foreground">Membresías activas{!result.complete && ' (visibles)'}</dt><dd className="text-xl font-semibold">{result.active}</dd></div>
        <div><dt className="text-muted-foreground">Tenant resuelto</dt><dd className="break-all font-mono">{result.resolvedTenant || 'No resuelto de forma concluyente'}</dd></div>
        <div><dt className="text-muted-foreground">Correspondencia con CEKC</dt><dd className="font-semibold">{result.tenantPass ? 'PASS' : 'FAIL'}{!result.resolvedTenant && ' (no validada)'}</dd></div>
        <div><dt className="text-muted-foreground">Estado de membresía</dt><dd className="break-words font-mono">{result.membershipState}</dd></div>
        <div><dt className="text-muted-foreground">Dictamen general</dt><dd className="break-words font-mono font-semibold">{result.dictamen}</dd></div>
      </dl>
      {!result.complete && <p className="rounded-md border p-3 text-sm">Las reglas actuales garantizan la lectura de las membresías vinculadas a tu ID, pero no las asociadas solo por correo sin user_id. Por eso un cero no demuestra ausencia y una sola membresía visible no descarta otras activas; el tenant sí se verifica sobre la membresía activa visible.</p>}
      {result.active === 0 && <p className="text-sm text-destructive">{result.total === 0 ? 'Ausencia de membresía: no se encontraron coincidencias por ID ni por correo exacto.' : 'Existen membresías, pero ninguna está activa.'} IDENTITY_PASS solo valida la identidad. La comprobación de membresía ha fallado.</p>}
      {result.active > 1 && <p className="text-sm text-destructive">Hay múltiples membresías activas. No se elige una arbitrariamente ni se resuelve un tenant.</p>}
      {result.dictamen === 'TENANT_MISMATCH' && <p className="text-sm text-destructive">La membresía activa no tiene asignado el tenant CEKC esperado.</p>}
      <p className="text-xs text-muted-foreground">Activo sigue el criterio existente: activo distinto de false. Este resultado no ejecuta ni autoriza QA-AGENTE-01.</p>
    </section>
  );
}