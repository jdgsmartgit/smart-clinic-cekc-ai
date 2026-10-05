import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { calcularCostoMinutoActivo, fechaHoraRegional, VERSION_CALCULO_COSTO_MINUTO } from '../../shared/costoMinutoActivo.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const { activoId, datos, configuracionRegional, dryRun } = await req.json();
    const calculo = calcularCostoMinutoActivo(datos);
    if (dryRun) return Response.json({ calculo });
    const activos = activoId ? await base44.asServiceRole.entities.ActivoFijo.filter({ id: activoId }, { limit: 1 }) : { items: [] };
    const existente = activos.items?.[0] || null;
    const usuarios = await base44.asServiceRole.entities.UsuarioTenant.filter({ user_id: user.id }, { limit: 1 });
    const usuarioTenant = usuarios.items?.[0] || null;
    const scope = existente ? { tenant_id: existente.tenant_id, empresa_id: existente.empresa_id, sede_id: existente.sede_id } : { tenant_id: datos.tenant_id, empresa_id: datos.empresa_id, sede_id: datos.sede_id };
    if (usuarioTenant && (scope.tenant_id !== usuarioTenant.tenant_id || scope.empresa_id !== usuarioTenant.empresa_id || scope.sede_id !== usuarioTenant.sede_id)) return Response.json({ error: 'El activo no pertenece a la sede actual' }, { status: 403 });
    const ahora = fechaHoraRegional(configuracionRegional);
    const payload = { ...datos, ...scope, tco: calculo.tco, minutos_productivos_vida_util: calculo.minutos_productivos_vida_util, costo_minuto: calculo.costo_minuto, fecha_calculo_costo_minuto: ahora, version_calculo_costo_minuto: VERSION_CALCULO_COSTO_MINUTO, modificado_por: user.full_name || user.email || 'Sistema', fecha_modificacion: ahora };
    let activo;
    if (existente) activo = await base44.asServiceRole.entities.ActivoFijo.update(activoId, payload);
    else activo = await base44.asServiceRole.entities.ActivoFijo.create({ ...payload, creado_por: user.full_name || user.email || 'Sistema', fecha_creacion: ahora });
    return Response.json({ activo, calculo });
  } catch (error) { return Response.json({ error: error.message }, { status: 500 }); }
}