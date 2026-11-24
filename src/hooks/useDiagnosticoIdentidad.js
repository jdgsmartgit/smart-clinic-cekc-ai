import { useState } from 'react';
import { assertSameSession, identityMatches, readMembershipDiagnosis, readMembershipPage, readSessionIdentity } from '@/lib/diagnosticoIdentidad';

export default function useDiagnosticoIdentidad() {
  const [identity, setIdentity] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const execute = async () => {
    setBusy(true);
    setIdentity(null);
    setResult(null);
    setError('');
    try {
      const current = await readSessionIdentity();
      setIdentity(current);
      if (!identityMatches(current)) return;
      const diagnosis = await readMembershipDiagnosis(current);
      await assertSameSession(current);
      setResult(diagnosis);
    } catch (failure) {
      if (failure?.message === 'SESSION_CHANGED') setIdentity(null);
      setError(failure?.message === 'SESSION_CHANGED'
        ? 'La sesión cambió durante la consulta. Resultado descartado; vuelve a ejecutar.'
        : 'No se pudo completar la lectura autenticada. No se confirma ausencia de membresía ni correspondencia de tenant. No se intentó ampliar permisos.');
    } finally {
      setBusy(false);
    }
  };

  const loadMore = async () => {
    if (busy || !result?.page.has_more) return;
    setBusy(true);
    setError('');
    try {
      await assertSameSession(identity);
      const page = await readMembershipPage(identity, result.page.next_cursor);
      await assertSameSession(identity);
      setResult((previous) => ({ ...previous, page: { ...page, items: [...new Map([...previous.page.items, ...page.items].map((row) => [row.id, row])).values()] } }));
    } catch (failure) {
      setResult(null);
      if (failure?.message === 'SESSION_CHANGED') setIdentity(null);
      setError('No se pudo completar la paginación con la misma sesión. Vuelve a ejecutar el diagnóstico; no se conserva un dictamen parcial.');
    } finally {
      setBusy(false);
    }
  };

  return { identity, result, busy, error, execute, loadMore };
}