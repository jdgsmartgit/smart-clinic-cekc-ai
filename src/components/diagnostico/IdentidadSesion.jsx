import React from 'react';
import { EXPECTED_EMAIL, EXPECTED_TENANT, identityMatches } from '@/lib/diagnosticoIdentidad';

export default function IdentidadSesion({ identity }) {
  const pass = identityMatches(identity);
  return (
    <section className="rounded-lg border bg-card p-5 text-card-foreground">
      <h2 className="font-semibold">Identidad de la sesión</h2>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Correo esperado</dt><dd className="break-all">{EXPECTED_EMAIL}</dd></div>
        <div><dt className="text-muted-foreground">Tenant CEKC esperado</dt><dd className="break-all font-mono">{EXPECTED_TENANT}</dd></div>
        <div><dt className="text-muted-foreground">Correo autenticado</dt><dd className="break-all">{identity?.email || 'Sin consultar'}</dd></div>
        <div><dt className="text-muted-foreground">ID autenticado</dt><dd className="break-all font-mono">{identity?.id || 'Sin consultar'}</dd></div>
      </dl>
      {identity && <p className={pass ? 'mt-4 font-semibold' : 'mt-4 font-semibold text-destructive'}>{pass ? 'IDENTITY_PASS' : 'IDENTITY_FAIL: la sesión no corresponde al correo esperado. No se consultaron membresías.'}</p>}
    </section>
  );
}