import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { calcularCostoMinutoActivo, fechaHoraRegional, VERSION_CALCULO_COSTO_MINUTO } from '../../shared/costoMinutoActivo.ts';
import { resolverAcceso, puedeAcceder } from '../../shared/tenantScope.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const { activoId, datos, configuracionRegional, dryRun } = await req.json();
    const activos = activoId ? await base44.asServiceRole.entities.ActivoFijo.filter({ id: activoId }, { limit: 1 }) : { items: [] };
    const existente = activos.items?.[0] || null;
    const acceso = await resolverAcceso(base44.asServiceRole.entities, user);
    if (acceso.error) return Response.json(acceso.error.body, { status: acceso.error.status });
    const scope = existente ? { tenant_id: existente.tenant_id, empresa_id: existente.empresa_id, sede_id: existente.sede_id } : { tenant_id: datos?.tenant_id, empresa_id: datos?.empresa_id, sede_id: datos?.sede_id };
    // Fail-closed: exige membresía activa (o admin de plataforma) y ámbito válido, también al crear.
    if (!puedeAcceder(acceso, scope)) return Response.json({ error: 'El activo no pertenece a la sede actual' }, { status: 403 });
    const mantenimiento = activoId ? await base44.asServiceRole.entities.MantenimientoActivo.aggregate({ query: { activo_id: activoId, tenant_id: scope.tenant_id, empresa_id: scope.empresa_id, sede_id: scope.sede_id, costo: { $exists: true } }, sum: ['costo'] }) : { rows: [] };
    const mantenimientoAcumulado = mantenimiento.rows?.[0]?.sum_costo ?? 0;
    // Conserva el valor residual económico ya persistido en el activo; si no existe, se usa 0.
    const residualEconomico = Number.isFinite(datos?.valor_residual) ? datos.valor_residual : (Number.isFinite(existente?.valor_residual) ? existente.valor_residual : 0);
    const calculo = calcularCostoMinutoActivo({ ...datos, mantenimiento_acumulado: mantenimientoAcumulado, valor_residual: residualEconomico });
    if (dryRun) return Response.json({ calculo, mantenimiento_acumulado: mantenimientoAcumulado });
    const ahora = fechaHoraRegional(configuracionRegional);
    const payload = { ...datos, valor_residual: residualEconomico, ...scope, tco: calculo.tco, minutos_productivos_vida_util: calculo.minutos_productivos_vida_util, costo_minuto: calculo.costo_minuto, fecha_calculo_costo_minuto: ahora, version_calculo_costo_minuto: VERSION_CALCULO_COSTO_MINUTO, modificado_por: user.full_name || user.email || 'Sistema', fecha_modificacion: ahora };
    let activo;
    if (existente) activo = await base44.asServiceRole.entities.ActivoFijo.update(activoId, payload);
    else activo = await base44.asServiceRole.entities.ActivoFijo.create({ ...payload, creado_por: user.full_name || user.email || 'Sistema', fecha_creacion: ahora });
    return Response.json({ activo, calculo, mantenimiento_acumulado: mantenimientoAcumulado });
  } catch (error) { console.error('recalcularCostoMinutoActivo:', error); return Response.json({ error: 'No fue posible recalcular el costo por minuto.' }, { status: 500 }); }
}