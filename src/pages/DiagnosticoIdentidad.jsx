import React from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import useDiagnosticoIdentidad from '@/hooks/useDiagnosticoIdentidad';
import IdentidadSesion from '@/components/diagnostico/IdentidadSesion';
import IdentidadResultado from '@/components/diagnostico/IdentidadResultado';
import MembresiasIdentidad from '@/components/diagnostico/MembresiasIdentidad';

export default function DiagnosticoIdentidad() {
  const { identity, result, busy, error, execute, loadMore } = useDiagnosticoIdentidad();
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="space-y-2">
          <h1 className="flex items-center gap-2 text-xl font-semibold"><ShieldCheck className="h-5 w-5 shrink-0" />Diagnóstico de identidad y membresía</h1>
          <p className="text-sm text-muted-foreground">Vista temporal de Preview, exclusivamente de lectura. Utiliza la sesión que abrió esta vista, sin seleccionar ni suplantar usuarios.</p>
          <p className="text-sm text-muted-foreground">No inicia el contexto normal de tenant, no acepta invitaciones, no invoca funciones ni automatizaciones y no consulta Zernio ni IA. No muestra ni guarda tokens.</p>
        </header>
        <div className="space-y-3 rounded-lg border bg-muted p-4">
          <p className="text-sm">Limitación conocida: las reglas actuales pueden ocultar las membresías asociadas solo por correo. Si ocurre, el diagnóstico no certifica membresía ni tenant. No se cambian permisos para evitarlo.</p>
          <Button onClick={execute} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? 'Consultando sesión...' : 'Ejecutar diagnóstico'}</Button>
        </div>
        <IdentidadSesion identity={identity} />
        {error && <p role="alert" className="rounded-lg border border-destructive p-4 text-sm text-destructive">{error}</p>}
        {result && <><IdentidadResultado result={result} /><MembresiasIdentidad page={result.page} busy={busy} loadMore={loadMore} /></>}
        <footer className="text-xs text-muted-foreground">Las lecturas se filtran por user_id de la sesión o por su correo exacto, como en el mecanismo existente, sin ejecutarlo. Se aplican las reglas de acceso del cliente. Totales calculados en el servidor; listado en páginas de 50. Preview no implica una base de prueba. Los resultados no se persisten.</footer>
      </div>
    </main>
  );
}