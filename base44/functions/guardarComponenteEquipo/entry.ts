import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { fechaHoraRegional } from '../../shared/costoMinutoActivo.ts';
import { esActivoElegibleSesion } from '../../shared/categoriasEquipo.ts';
import { resolverAcceso, puedeAcceder } from '../../shared/tenantScope.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const { componenteId, sesionId, activoFijoId, cantidad, tiempoMinutos, configuracionRegional } = await req.json();
    if (!activoFijoId || typeof activoFijoId !== 'string' || !/^[a-f0-9]{24}$/i.test(activoFijoId)) return Response.json({ error: 'Seleccione un activo válido' }, { status: 422 });
    const activos = await base44.asServiceRole.entities.ActivoFijo.filter({ id: activoFijoId, estado: 'Operativo' }, { limit: 1 });
    const activo = activos.items?.[0];
    if (!activo || !esActivoElegibleSesion(activo)) return Response.json({ error: 'Seleccione un equipo elegible o una camilla operativa' }, { status: 422 });
    // Fail-closed: se exige membresía activa (o admin de plataforma) y que el activo esté en su ámbito.
    const acceso = await resolverAcceso(base44.asServiceRole.entities, user);
    if (acceso.error) return Response.json(acceso.error.body, { status: acceso.error.status });
    if (!puedeAcceder(acceso, activo)) return Response.json({ error: 'El activo no pertenece a la sede actual' }, { status: 403 });
    if (componenteId) {
      const previos = await base44.asServiceRole.entities.ComponenteSesion.filter({ id: componenteId }, { limit: 1 });
      const previo = (previos.items ?? previos)?.[0];
      if (!previo || !puedeAcceder(acceso, previo)) return Response.json({ error: 'El componente no pertenece al ámbito autorizado' }, { status: 403 });
    }
    if (typeof activo.costo_minuto !== 'number') return Response.json({ error: 'El activo no tiene costo por minuto calculado' }, { status: 422 });
    if (!(Number(tiempoMinutos) > 0)) return Response.json({ error: 'Ingrese un tiempo de uso mayor a cero' }, { status: 422 });
    const ahora = fechaHoraRegional(configuracionRegional);
    const unidades = Number(cantidad) > 0 ? Number(cantidad) : 1;
    const esCamilla = activo.tipo_equipo === 'Camilla';
    const payload = { sesion_id: sesionId, tipo_componente: esCamilla ? 'Recurso' : 'Equipo', tipo_costo_directo: esCamilla ? 'RECURSO_CABINA' : 'EQUIPO', nombre_componente: activo.nombre, activo_fijo_id: activo.id, activo_fijo_nombre_snapshot: activo.nombre, activo_fijo_codigo_snapshot: activo.codigo_interno || null, costo_minuto_snapshot: activo.costo_minuto, cantidad: unidades, tiempo_minutos: Number(tiempoMinutos), valor_unitario: activo.costo_minuto, costo_total: unidades * Number(tiempoMinutos) * activo.costo_minuto, tenant_id: activo.tenant_id, empresa_id: activo.empresa_id, sede_id: activo.sede_id, modificado_por: user.full_name || user.email || 'Sistema', fecha_modificacion: ahora };
    const componente = componenteId ? await base44.asServiceRole.entities.ComponenteSesion.update(componenteId, payload) : await base44.asServiceRole.entities.ComponenteSesion.create({ ...payload, creado_por: user.full_name || user.email || 'Sistema', fecha_creacion: ahora });
    return Response.json({ componente });
  } catch (error) { console.error('guardarComponenteEquipo:', error); return Response.json({ error: 'No fue posible guardar el componente.' }, { status: 500 }); }
}