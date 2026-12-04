import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { json } from "../../shared/zernioApi.ts";

const filas = value => Array.isArray(value) ? value : (value?.items || []);
export default async function(req:Request):Promise<Response>{
  if(req.method!=="POST") return json({error:"Método no permitido."},405);
  try{
    const base44=createClientFromRequest(req);
    const user=await base44.auth.me().catch((e:any)=>e?.status===401?null:Promise.reject(e));
    if(!user||user.role!=="admin") return json({error:"Acceso reservado al workflow interno."},403);
    const db=base44.asServiceRole.entities;
    const ahora=new Date().toISOString();
    const pendientes=filas(await db.ZernioSeguimiento.filter({
      estado:"PENDIENTE",
      vencimiento_at:{$lte:ahora},
      estado_procesamiento:{$ne:"NOTIFICADO"}
    },"vencimiento_at",100));
    const resultado={consultados:pendientes.length,notificaciones_creadas:0,omitidos:0,errores:0};
    for(const item of pendientes){
      try{
        const token=crypto.randomUUID();
        await db.ZernioSeguimiento.update(item.id,{
          estado_procesamiento:"RECLAMADO",processor_token:token,
          processing_started_at:ahora,processing_attempts:Number(item.processing_attempts||0)+1
        });
        const vigente=filas(await db.ZernioSeguimiento.filter({id:item.id,tenant_id:item.tenant_id},undefined,1))[0];
        if(!vigente||vigente.processor_token!==token||vigente.estado!=="PENDIENTE"||new Date(vigente.vencimiento_at).getTime()>Date.now()){
          resultado.omitidos++;continue;
        }
        const key=`seguimiento-vencido:${item.id}:${item.vencimiento_at}`;
        const existente=filas(await db.NotificacionInterna.filter({tenant_id:item.tenant_id,idempotency_key:key},undefined,1))[0];
        if(existente){
          await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"NOTIFICADO"});
          resultado.omitidos++;continue;
        }
        await db.NotificacionInterna.create({
          tenant_id:item.tenant_id,empresa_id:item.empresa_id,sede_id:item.sede_id,
          destinatario_user_id:item.responsable_user_id,tipo:"SEGUIMIENTO_VENCIDO",
          titulo:"Seguimiento comercial pendiente",resumen:item.nota||item.titulo||"Retomar conversación",
          seguimiento_id:item.id,conversacion_id:item.conversacion_id,creada_at:ahora,
          leida:false,idempotency_key:key
        });
        await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"NOTIFICADO",last_error:""});
        resultado.notificaciones_creadas++;
      }catch(error){
        resultado.errores++;
        await db.ZernioSeguimiento.update(item.id,{estado_procesamiento:"ERROR",last_error:String(error?.message||error).slice(0,500)}).catch(()=>{});
      }
    }
    return json({success:true,...resultado});
  }catch(error){
    console.error("procesarSeguimientosVencidos:",error?.message||error);
    return json({error:"No fue posible procesar los seguimientos vencidos."},500);
  }
}