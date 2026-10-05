import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const usuarios = await base44.asServiceRole.entities.UsuarioTenant.filter({ user_id: user.id }, { limit: 1 });
    const contexto = usuarios.items?.[0];
    if (!contexto) return Response.json({ error: 'No se encontró el contexto de sede del usuario' }, { status: 403 });
    const query = { tenant_id: contexto.tenant_id, empresa_id: contexto.empresa_id, sede_id: contexto.sede_id };
    const componentesPage = await base44.asServiceRole.entities.ComponenteSesion.filter({ ...query, tipo_componente: 'Equipo' }, { limit: 1000 });
    const activosPage = await base44.asServiceRole.entities.ActivoFijo.filter(query, { sort: 'nombre', limit: 1000 });
    const activos = activosPage.items ?? [];
    const reporte = (componentesPage.items ?? []).map((componente) => {
      const candidato = activos.find((activo) => activo.nombre?.trim().toLowerCase() === componente.nombre_componente?.trim().toLowerCase()) || null;
      const costoCalculado = candidato?.costo_minuto ?? null;
      const costoActual = componente.valor_unitario ?? null;
      return { componente_id: componente.id, nombre_componente: componente.nombre_componente, valor_unitario_actual: costoActual, tiempo_minutos: componente.tiempo_minutos ?? null, costo_total: componente.costo_total ?? null, activo_fijo_posible_id: candidato?.id ?? null, activo_fijo_posible_nombre: candidato?.nombre ?? null, costo_minuto_calculable: costoCalculado, diferencia_valor_unitario: costoActual !== null && costoCalculado !== null ? costoCalculado - costoActual : null, estado_migracion: componente.activo_fijo_id ? 'YA_VINCULADO' : candidato && costoCalculado !== null ? 'PENDIENTE_REVISION' : candidato ? 'ACTIVO_SIN_COSTO' : 'SIN_COINCIDENCIA' };
    });
    return Response.json({ reporte, limite: 1000, truncado: componentesPage.has_more === true });
  } catch (error) { return Response.json({ error: error.message }, { status: 500 }); }
}