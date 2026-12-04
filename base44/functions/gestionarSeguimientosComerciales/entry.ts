import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { permisosDeUsuario, json } from "../../shared/zernioApi.ts";

const PERMISO = "marketing:mensajeria";
const ESTADOS = ["PENDIENTE", "EN_GESTION", "COMPLETADO", "CANCELADO"];
const filas = (value) => Array.isArray(value) ? value : (value?.items || []);
const scopeValido = (membership, row) => {
  if (!membership || membership.tenant_id !== row.tenant_id) return false;
  if (["superadmin", "admin_tenant"].includes(membership.rol)) return true;
  if (membership.empresa_id !== row.empresa_id) return false;
  if (membership.rol === "admin_empresa") return true;
  return !row.sede_id || membership.sede_id === row.sede_id;
};
const ahoraISO = () => new Date().toISOString();
const texto = (v, max=500) => String(v ?? "").trim().slice(0,max);

function fechaHoraEnZona(instant, zona) {
  const partes = new Intl.DateTimeFormat("en-CA", {timeZone: zona, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).formatToParts(instant);
  const get = (key) => partes.find((p) => p.type === key)?.value || "";
  return {fecha:`${get("year")}-${get("month")}-${get("day")}`, hora:`${get("hour")}:${get("minute")}`};
}
function diaSemana(fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  return ["domingo","lunes","martes","miercoles","jueves","viernes","sabado"][d.getUTCDay()];
}
function minutos(hora) {
  const m=String(hora||"").match(/^(\d{2}):(\d{2})$/);
  return m ? Number(m[1])*60+Number(m[2]) : null;
}
function validarDisponibilidad({sedeHorario, empleado, bloqueos, vencimiento, zona}) {
  if (!empleado || !empleado.horario_semanal) return {validada:false,motivo:"EMPLEADO_SIN_JORNADA"};
  if (empleado.estado === "Vacaciones" || empleado.estado === "Inactivo") return {error:"El empleado está inactivo o en vacaciones."};
  if (!sedeHorario?.horario_semanal) return {validada:false,motivo:"SEDE_SIN_HORARIO"};
  const local=fechaHoraEnZona(vencimiento,zona), dia=diaSemana(local.fecha);
  const excepcion=(sedeHorario.excepciones||[]).find(x=>x.fecha===local.fecha);
  if (excepcion?.tipo==="CERRADO") return {error:"La sede está cerrada en la fecha seleccionada."};
  const jornadaSede=sedeHorario.horario_semanal?.[dia]||{};
  const apertura=minutos(excepcion?.tipo==="HORARIO_ESPECIAL"?excepcion.apertura:jornadaSede.apertura);
  const cierre=minutos(excepcion?.tipo==="HORARIO_ESPECIAL"?excepcion.cierre:jornadaSede.cierre);
  if (!(excepcion?.tipo==="HORARIO_ESPECIAL" || jornadaSede.activo===true) || apertura==null || cierre==null) return {error:"La sede no tiene atención configurada para ese día."};
  const jornada=empleado.horario_semanal?.[dia];
  if (!jornada || jornada.activo!==true || minutos(jornada.apertura)==null || minutos(jornada.cierre)==null) return {validada:false,motivo:"EMPLEADO_SIN_JORNADA_DIA"};
  const slot=minutos(local.hora), inicio=Math.max(apertura,minutos(jornada.apertura)), fin=Math.min(cierre,minutos(jornada.cierre));
  if (slot==null || slot<inicio || slot>=fin) return {error:"La hora está fuera de la jornada coincidente de sede y empleado."};
  const pausasSede=jornadaSede.pausa_inicio && jornadaSede.pausa_fin ? [[minutos(jornadaSede.pausa_inicio),minutos(jornadaSede.pausa_fin)]] : [];
  const pausasEmpleado=(empleado.pausas_agenda||[]).filter(p=>p.dia===dia).map(p=>[minutos(p.inicio),minutos(p.fin)]);
  if ([...pausasSede,...pausasEmpleado].some(([a,b])=>a!=null&&b!=null&&slot>=a&&slot<b)) return {error:"La hora coincide con una pausa de sede o empleado."};
  for (const bloqueo of bloqueos||[]) {
    if (bloqueo.estado!=="ACTIVO" || bloqueo.colaborador_id!==empleado.id) continue;
    const inicioBloqueo=String(bloqueo.fecha_inicio||"").slice(0,16);
    const finBloqueo=String(bloqueo.fecha_fin||"").slice(0,16);
    const instanteLocal=`${local.fecha} ${local.hora}`;
    if (inicioBloqueo&&finBloqueo&&instanteLocal>=inicioBloqueo&&instanteLocal<finBloqueo) return {error:"El empleado tiene un bloqueo de disponibilidad en ese horario."};
  }
  return {validada:true,motivo:""};
}

Deno.serve(async (req) => {
  if (req.method!=="POST") return json({error:"Método no permitido."},405);
  try {
    const base44=createClientFromRequest(req);
    const user=await base44.auth.me().catch(e=>e.status===401?null:Promise.reject(e));
    if (!user) return json({error:"Autenticación requerida."},401);
    const db=base44.asServiceRole.entities;
    let memberships=filas(await db.UsuarioTenant.filter({user_id:user.id},undefined,100));
    if (!memberships.length && user.email) memberships=filas(await db.UsuarioTenant.filter({email:String(user.email).trim().toLowerCase()},undefined,100));
    const active=memberships.filter(m=>m.activo!==false);
    if (active.length!==1) return json({error:"Se requiere una única membresía activa.",code:"MEMBERSHIP_AMBIGUOUS"},409);
    const membership=active[0];
    const permisos=membership.rol==="superadmin"?["*"]:await permisosDeUsuario(base44,user);
    if (!permisos.includes(PERMISO)&&!permisos.includes("*")) return json({error:"No tienes el permiso marketing:mensajeria.",code:"MESSAGING_PERMISSION_REQUIRED"},403);
    const body=await req.json().catch(()=>({}));
    const action=String(body.action||"");
    const tenantId=membership.tenant_id;
    const empresaId=membership.empresa_id||"";
    const sedeId=membership.sede_id||"";
    const scope={tenant_id:tenantId,empresa_id:empresaId,sede_id:sedeId};
    const zona=String(body.zona_horaria||"America/Bogota");
    const ahora=ahoraISO();

    if (action==="equipo.list") {
      const miembros=filas(await db.UsuarioTenant.filter({tenant_id:tenantId,activo:true}, "nombre", 500))
        .filter(m=>m.empresa_id===empresaId&&(!sedeId||!m.sede_id||m.sede_id===sedeId))
        .map(m=>({user_id:m.user_id||"",nombre:m.nombre||m.email||"Miembro",email:m.email||"",sede_id:m.sede_id||""}))
        .filter(m=>m.user_id);
      return json({miembros});
    }

    if (action==="crear") {
      const conversationId=texto(body.conversationId,200);
      const nota=texto(body.nota,2000);
      const vencimiento=new Date(body.vencimiento_at);
      if (!conversationId||!nota||!Number.isFinite(vencimiento.getTime())) return json({error:"Conversación, nota y vencimiento válido son obligatorios."},400);
      if (vencimiento<=new Date()) return json({error:"El vencimiento debe ser futuro."},400);
      const conversacion=filas(await db.ZernioConversacion.filter({tenant_id:tenantId,conversacion_id:conversationId},undefined,5))
        .find(c=>!c.empresa_id||c.empresa_id===empresaId);
      if (!conversacion) return json({error:"La conversación no está indexada en el tenant. Actualiza la bandeja e intenta nuevamente."},404);
      const responsableId=texto(body.responsable_user_id||conversacion.asignado_user_id||user.id,100);
      const miembros=filas(await db.UsuarioTenant.filter({tenant_id:tenantId,user_id:responsableId,activo:true},undefined,10));
      const responsable=miembros.find(m=>m.empresa_id===empresaId&&(!m.sede_id||!sedeId||m.sede_id===sedeId));
      if (!responsable) return json({error:"El responsable debe ser miembro activo del mismo ámbito."},400);
      const empleados=filas(await db.Empleado.filter({tenant_id:tenantId,user_id:responsableId},undefined,10))
        .filter(e=>(!e.empresa_id||e.empresa_id===empresaId)&&(!e.sede_id||!sedeId||e.sede_id===sedeId));
      if (empleados.length>1) return json({error:"El usuario está vinculado a más de un empleado en este ámbito. Corrige la relación antes de crear el seguimiento."},409);
      const empleado=empleados[0]||null;
      const horarios=filas(await db.HorarioAtencion.filter({...scope,activo:true},undefined,50));
      const sedeHorario=horarios.find(h=>h.sede_id===sedeId)||null;
      const bloqueos=empleado?filas(await db.BloqueoDisponibilidad.filter({...scope,colaborador_id:empleado.id,estado:"ACTIVO"},undefined,200)):[];
      const validacion=validarDisponibilidad({sedeHorario,empleado,bloqueos,vencimiento,zona});
      if (validacion.error) return json({error:validacion.error},409);
      const registro=await db.ZernioSeguimiento.create({
        ...scope,conversacion_id:conversationId,zernio_conversacion_id:conversationId,
        profile_id:conversacion.profile_id||"",cuenta_id:conversacion.cuenta_id||"",canal:conversacion.canal||"",
        contacto_nombre:conversacion.contacto_nombre||"Contacto",titulo:texto(body.titulo,160)||"Seguimiento comercial",
        nota,estado:"PENDIENTE",responsable_user_id:responsableId,responsable_empleado_id:empleado?.id||"",
        responsable_nombre:responsable.nombre||responsable.email||"Responsable",creado_por_user_id:user.id,
        vencimiento_at:vencimiento.toISOString(),zona_horaria_origen:zona,
        disponibilidad_validada:Boolean(validacion.validada),motivo_no_validacion:validacion.motivo||"",
        estado_procesamiento:"PENDIENTE",processing_attempts:0
      });
      await db.ZernioSeguimientoHistorial.create({...scope,seguimiento_id:registro.id,evento:"CREADO",valor_nuevo:vencimiento.toISOString(),actor_user_id:user.id,ocurrido_at:ahora});
      return json({seguimiento:registro,advertencia:validacion.validada?null:"No se pudo validar la jornada; fecha y hora registradas manualmente."},201);
    }

    if (action==="listar") {
      const conversationId=texto(body.conversationId,200);
      const filter={tenant_id:tenantId,empresa_id:empresaId};
      if (sedeId) filter.sede_id=sedeId;
      if (conversationId) filter.conversacion_id=conversationId;
      const registros=filas(await db.ZernioSeguimiento.filter(filter,"vencimiento_at",200));
      return json({seguimientos:registros});
    }

    if (action==="reprogramar"||action==="estado") {
      const id=texto(body.seguimiento_id,100);
      const encontrados=filas(await db.ZernioSeguimiento.filter({id,tenant_id:tenantId},undefined,1));
      const registro=encontrados[0];
      if (!registro||!scopeValido(membership,registro)) return json({error:"Seguimiento no encontrado o fuera de tu ámbito."},404);
      if (action==="reprogramar") {
        if (!["PENDIENTE","EN_GESTION"].includes(registro.estado)) return json({error:"Solo se pueden reprogramar seguimientos pendientes o en gestión."},409);
        const nuevo=new Date(body.vencimiento_at);
        if (!Number.isFinite(nuevo.getTime())||nuevo<=new Date()) return json({error:"Nuevo vencimiento inválido; debe ser futuro."},400);
        const empleados=filas(await db.Empleado.filter({tenant_id:tenantId,user_id:registro.responsable_user_id},undefined,10))
          .filter(e=>(!e.empresa_id||e.empresa_id===registro.empresa_id)&&(!e.sede_id||!registro.sede_id||e.sede_id===registro.sede_id));
        if (empleados.length>1) return json({error:"El usuario está vinculado a más de un empleado en este ámbito. Corrige la relación antes de reprogramar."},409);
        const empleado=empleados[0]||null;
        const horarios=filas(await db.HorarioAtencion.filter({tenant_id:tenantId,empresa_id:registro.empresa_id,sede_id:registro.sede_id,activo:true},undefined,20));
        const bloqueos=empleado?filas(await db.BloqueoDisponibilidad.filter({tenant_id:tenantId,empresa_id:registro.empresa_id,sede_id:registro.sede_id,colaborador_id:empleado.id,estado:"ACTIVO"},undefined,200)):[];
        const validacion=validarDisponibilidad({sedeHorario:horarios.find(h=>h.sede_id===registro.sede_id)||null,empleado,bloqueos,vencimiento:nuevo,zona:registro.zona_horaria_origen||zona});
        if(validacion.error) return json({error:validacion.error},409);
        const actualizado=await db.ZernioSeguimiento.update(id,{vencimiento_at:nuevo.toISOString(),disponibilidad_validada:Boolean(validacion.validada),motivo_no_validacion:validacion.motivo||"",estado_procesamiento:"PENDIENTE",processor_token:"",processing_started_at:"",last_error:""});
        await db.ZernioSeguimientoHistorial.create({...scope,seguimiento_id:id,evento:"REPROGRAMADO",valor_anterior:registro.vencimiento_at,valor_nuevo:nuevo.toISOString(),motivo:texto(body.motivo,500),actor_user_id:user.id,ocurrido_at:ahora});
        return json({seguimiento:actualizado});
      }
      const estado=String(body.estado||"");
      if (!ESTADOS.includes(estado)) return json({error:"Estado inválido."},400);
      const permitido=(registro.estado==="PENDIENTE"&&["EN_GESTION","COMPLETADO","CANCELADO"].includes(estado))||(registro.estado==="EN_GESTION"&&["COMPLETADO","CANCELADO","PENDIENTE"].includes(estado));
      if (!permitido) return json({error:"Transición de estado no permitida."},409);
      const actualizado=await db.ZernioSeguimiento.update(id,{estado, ...(estado==="COMPLETADO"?{completado_at:ahora}:{}),...(estado==="CANCELADO"?{cancelado_at:ahora}:{}),...(estado==="PENDIENTE"?{estado_procesamiento:"PENDIENTE",processor_token:""}:{})});
      await db.ZernioSeguimientoHistorial.create({...scope,seguimiento_id:id,evento:"CAMBIO_ESTADO",valor_anterior:registro.estado,valor_nuevo:estado,actor_user_id:user.id,ocurrido_at:ahora});
      return json({seguimiento:actualizado});
    }

    if (action==="notificaciones") {
      const filter={tenant_id:tenantId,empresa_id:empresaId,destinatario_user_id:user.id};
      if (sedeId) filter.sede_id=sedeId;
      const items=filas(await db.NotificacionInterna.filter(filter,"-creada_at",100));
      return json({notificaciones:items,pendientes:items.filter(n=>!n.leida).length});
    }
    if (action==="notificacion.leida") {
      const id=texto(body.notificacion_id,100);
      const items=filas(await db.NotificacionInterna.filter({id,tenant_id:tenantId,destinatario_user_id:user.id},undefined,1));
      if (!items[0]||!scopeValido(membership,items[0])) return json({error:"Notificación no encontrada."},404);
      const updated=await db.NotificacionInterna.update(id,{leida:true,leida_at:ahora});
      return json({notificacion:updated});
    }
    if (action==="procesar_vencidos") {
      const filter={tenant_id:tenantId,empresa_id:empresaId,estado:"PENDIENTE",vencimiento_at:{$lte:ahora},estado_procesamiento:{$ne:"NOTIFICADO"}};
      if (sedeId) filter.sede_id=sedeId;
      const pendientes=filas(await db.ZernioSeguimiento.filter(filter,"vencimiento_at",100));
      let creadas=0, omitidas=0;
      for (const item of pendientes) {
        const token=crypto.randomUUID();
        await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"RECLAMADO",processor_token:token,processing_started_at:ahora,processing_attempts:Number(item.processing_attempts||0)+1});
        const vigente=filas(await db.ZernioSeguimiento.filter({id:item.id,tenant_id:tenantId},undefined,1))[0];
        if (!vigente||vigente.processor_token!==token||vigente.estado!=="PENDIENTE") { omitidas++; continue; }
        const key=`seguimiento-vencido:${item.id}:${item.vencimiento_at}`;
        const existe=filas(await db.NotificacionInterna.filter({tenant_id:tenantId,idempotency_key:key},undefined,1))[0];
        if (existe) { await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"NOTIFICADO"}); omitidas++; continue; }
        await db.NotificacionInterna.create({...scope,destinatario_user_id:item.responsable_user_id,tipo:"SEGUIMIENTO_VENCIDO",titulo:"Seguimiento comercial pendiente",resumen:item.nota,seguimiento_id:item.id,conversacion_id:item.conversacion_id,creada_at:ahora,leida:false,idempotency_key:key});
        await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"NOTIFICADO",last_error:""});
        creadas++;
      }
      return json({procesadas:pendientes.length,creadas,omitidas});
    }
    return json({error:"Acción no reconocida."},400);
  } catch (error) {
    console.error("gestionarSeguimientosComerciales:",error);
    return json({error:error?.message||"Error interno."},500);
  }
});
