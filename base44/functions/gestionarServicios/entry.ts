import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { filas } from "../../shared/tenantScope.ts";
import { permisosIncluyen } from "../../shared/permisosServicios.ts";
import {
  CAMPOS_IMPORTACION,
  buscarServicio,
  calcularCostoEstandar,
  normalizarServicio,
  queryListaServicios,
  resolverContextoServicios,
  validarAmbitoEscritura,
} from "../../shared/serviciosScope.ts";

const LIMITE_LISTA = 500;
const LIMITE_IMPORTACION = 500;

const texto = (v: unknown): string => String(v ?? "").trim();

const fail = (status: number, error: string, code: string) =>
  Response.json({ success: false, error, code }, { status });

function fechaHoraRegional(zona: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date()).slice(0, 16);
}

async function zonaDelTenant(db: any, tenantId: string): Promise<string> {
  if (!tenantId) return "America/Bogota";
  const rows = filas(await db.ConfiguracionRegional.filter({ tenant_id: tenantId }, undefined, 1));
  const zona = texto(rows[0]?.zona_horaria || "America/Bogota");
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona }).format(new Date());
    return zona;
  } catch {
    return "America/Bogota";
  }
}

function auditoria(actor: string, fecha: string, creacion: boolean) {
  return creacion
    ? { creado_por: actor, fecha_creacion: fecha, modificado_por: actor, fecha_modificacion: fecha }
    : { modificado_por: actor, fecha_modificacion: fecha };
}

// Resuelve permisos desde los roles asignados al usuario autenticado.
// Solo considera roles activos globales o compatibles con el scope actual.
async function resolverPermisosServicios(db: any, user: any, contexto: any): Promise<Set<string>> {
  const ids = [...new Set(
    (Array.isArray(user?.assigned_roles) ? user.assigned_roles : [])
      .filter((id: unknown) => typeof id === "string" && id.trim())
      .map((id: string) => id.trim()),
  )];
  if (ids.length === 0) return new Set<string>();

  const roles = filas(await db.Role.filter({ id: { $in: ids } }, undefined, 100));
  const aplicables = roles.filter((role: any) => {
    if (role?.activo === false) return false;
    if (role?.tenant_id && role.tenant_id !== contexto.tenantId) return false;
    if (role?.empresa_id && role.empresa_id !== contexto.empresaId) return false;
    if (role?.sede_id && !contexto.empresaCompleta && !contexto.sedeIds.includes(role.sede_id)) return false;
    return true;
  });
  return new Set(aplicables.flatMap((role: any) =>
    Array.isArray(role?.permissions) ? role.permissions.filter((p: unknown) => typeof p === "string") : [],
  ));
}

function permisoDenegado(
  permisos: Set<string>,
  contexto: any,
  requeridos: string[],
): Response | null {
  if (contexto.platformAdmin) return null;
  return permisosIncluyen(permisos, requeridos)
    ? null
    : fail(403, "No tienes permiso para realizar esta operación sobre Servicios.", "PERMISSION_DENIED");
}

// Endpoint del módulo Servicios. Solo acciones explícitas: no acepta nombres de
// entidades, campos ni acciones arbitrarias. Todo el alcance se deriva del
// usuario autenticado y de los contratos de Tenant Engine y Lote 1B.
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");

    const db = base44.asServiceRole.entities;
    const body = await req.json().catch(() => ({}));
    const accion = texto(body?.action || body?.accion);
    const data = body?.data && typeof body.data === "object" ? body.data : {};

    const contextoRes = await resolverContextoServicios(db, user, texto(body?.tenant_id));
    if (!contextoRes.ok) return fail(contextoRes.status, contextoRes.error, contextoRes.code);
    const contexto = contextoRes.value;
    const permisos = await resolverPermisosServicios(db, user, contexto);

    const actor = texto(user.email || user.id);
    const fecha = fechaHoraRegional(await zonaDelTenant(db, contexto.tenantId));

    if (accion === "listar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:ver"]);
      if (denegado) return denegado;
      const rows = filas(await db.Servicio.filter(queryListaServicios(contexto), "-created_date", LIMITE_LISTA));
      return Response.json({ success: true, servicios: rows, total: rows.length, limite: LIMITE_LISTA, permisos: Array.from(permisos) });
    }

    if (accion === "crear") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:crear"]);
      if (denegado) return denegado;
      const ambito = await validarAmbitoEscritura(db, contexto, body?.sede_id, body?.empresa_id);
      if (!ambito.ok) return fail(ambito.status, ambito.error, ambito.code);
      if (Object.prototype.hasOwnProperty.call(data, "precio") && !contexto.platformAdmin && !permisos.has("servicios:precios:crear")) {
        return fail(403, "No tienes permiso para asignar precios a servicios.", "PERMISSION_DENIED");
      }
      if (Object.prototype.hasOwnProperty.call(data, "total_costo_servicio_m") && !contexto.platformAdmin && !permisos.has("servicios:costos:crear")) {
        return fail(403, "No tienes permiso para asignar costos a servicios.", "PERMISSION_DENIED");
      }
      if (["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((campo) => Object.prototype.hasOwnProperty.call(data, campo)) && !contexto.platformAdmin && !permisos.has("servicios:cantidades:crear")) {
        return fail(403, "No tienes permiso para configurar cantidades o duración del servicio.", "PERMISSION_DENIED");
      }
      const normalizado = normalizarServicio(data, { creacion: true });
      if (!normalizado.ok) return fail(normalizado.status, normalizado.error, normalizado.code);

      const creado = await db.Servicio.create({
        ...normalizado.value,
        tenant_id: ambito.value.tenant_id,
        empresa_id: ambito.value.empresa_id,
        sede_id: ambito.value.sede_id,
        tipo_precio: normalizado.value.tipo_precio ?? "POR_DEFINIR",
        sesiones_regalo: normalizado.value.sesiones_regalo ?? 0,
        estado_comercial: normalizado.value.estado_comercial ?? "ACTIVO",
        is_invasive: normalizado.value.is_invasive ?? false,
        disponible_online: normalizado.value.disponible_online ?? false,
        tipo_servicio_especial: "NINGUNO",
        archivado: false,
        alcance_sedes: "SIN_DEFINIR",
        ...auditoria(actor, fecha, true),
      });
      return Response.json({ success: true, servicio: creado });
    }

    if (accion === "actualizar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:editar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      if (Object.prototype.hasOwnProperty.call(data, "precio") && !contexto.platformAdmin && !permisos.has("servicios:precios:editar")) {
        return fail(403, "No tienes permiso para modificar precios de servicios.", "PERMISSION_DENIED");
      }
      if (Object.prototype.hasOwnProperty.call(data, "total_costo_servicio_m") && !contexto.platformAdmin && !permisos.has("servicios:costos:editar")) {
        return fail(403, "No tienes permiso para modificar costos de servicios.", "PERMISSION_DENIED");
      }
      if (["duracion_minutos", "numero_sesiones", "sesiones_regalo"].some((campo) => Object.prototype.hasOwnProperty.call(data, campo)) && !contexto.platformAdmin && !permisos.has("servicios:cantidades:editar")) {
        return fail(403, "No tienes permiso para modificar cantidades o duración del servicio.", "PERMISSION_DENIED");
      }
      const normalizado = normalizarServicio(data, { creacion: false, actual: encontrado.value });
      if (!normalizado.ok) return fail(normalizado.status, normalizado.error, normalizado.code);
      if (Object.keys(normalizado.value).length === 0) {
        return fail(400, "SIN_CAMBIOS", "No se recibieron campos para actualizar.");
      }
      const actualizado = await db.Servicio.update(encontrado.value.id, {
        ...normalizado.value,
        ...auditoria(actor, fecha, false),
      });
      return Response.json({ success: true, servicio: actualizado });
    }

    if (accion === "cambiar_estado") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:editar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      const estado = texto(body?.estado_comercial).toUpperCase();
      if (!["ACTIVO", "INACTIVO", "DESCONTINUADO"].includes(estado)) {
        return fail(400, "ESTADO_INVALIDO", "El estado comercial no es válido.");
      }
      const actualizado = await db.Servicio.update(encontrado.value.id, {
        estado_comercial: estado,
        ...auditoria(actor, fecha, false),
      });
      return Response.json({ success: true, servicio: actualizado });
    }

    if (accion === "archivar" || accion === "restaurar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:editar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      const archivar = accion === "archivar";
      const actualizado = await db.Servicio.update(encontrado.value.id, {
        archivado: archivar,
        fecha_archivado: archivar ? fecha : null,
        ...auditoria(actor, fecha, false),
      });
      return Response.json({ success: true, servicio: actualizado });
    }

    if (accion === "eliminar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:eliminar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      await db.Servicio.delete(encontrado.value.id);
      return Response.json({ success: true, eliminado: true, servicio_id: encontrado.value.id });
    }

    if (accion === "actualizar_costo_manual") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:costos:editar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      const normalizado = normalizarServicio(
        { total_costo_servicio_m: body?.total_costo_servicio_m },
        { creacion: false, actual: encontrado.value },
      );
      if (!normalizado.ok) return fail(normalizado.status, normalizado.error, normalizado.code);
      const actualizado = await db.Servicio.update(encontrado.value.id, {
        total_costo_servicio_m: normalizado.value.total_costo_servicio_m,
        ...auditoria(actor, fecha, false),
      });
      return Response.json({ success: true, servicio: actualizado });
    }

    if (accion === "recalcular_costo_estandar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:costos:editar"]);
      if (denegado) return denegado;
      const encontrado = await buscarServicio(db, contexto, body?.id);
      if (!encontrado.ok) return fail(encontrado.status, encontrado.error, encontrado.code);
      const servicio = encontrado.value;

      const sesiones = filas(await db.SesionServicio.filter(
        { servicio_id: servicio.id, tenant_id: contexto.tenantId },
        undefined,
        500,
      ));
      const componentes: any[] = [];
      for (const sesion of sesiones) {
        componentes.push(...filas(await db.ComponenteSesion.filter({ sesion_id: sesion.id }, undefined, 500)));
      }
      const productos = filas(await db.ComponenteSesion.filter(
        { sesion_id: `prod_${servicio.id}` },
        undefined,
        500,
      ));

      const valores = calcularCostoEstandar({ componentes, productos });
      const igual = (a: any, b: any) => (a ?? null) === (b ?? null);
      const sinCambios = ["total_costo_servicio", "costo_directo_venta", "tipo_costeo", "version_costeo"]
        .every((campo) => igual(servicio[campo], valores[campo]));
      if (sinCambios) {
        return Response.json({ success: true, actualizado: false, servicio });
      }

      const actualizado = await db.Servicio.update(servicio.id, {
        ...valores,
        ...auditoria(actor, fecha, false),
      });
      return Response.json({ success: true, actualizado: true, servicio: actualizado });
    }

    if (accion === "importar") {
      const denegado = permisoDenegado(permisos, contexto, ["servicios:crear"]);
      if (denegado) return denegado;
      const filasImportacion = Array.isArray(body?.filas) ? body.filas : [];
      if (!contexto.platformAdmin && filasImportacion.some((fila: any) => Object.prototype.hasOwnProperty.call(fila || {}, "precio")) && !permisos.has("servicios:precios:crear")) {
        return fail(403, "No tienes permiso para importar precios de servicios.", "PERMISSION_DENIED");
      }
      if (!contexto.platformAdmin && filasImportacion.some((fila: any) => ["duracion_minutos", "numero_sesiones"].some((campo) => Object.prototype.hasOwnProperty.call(fila || {}, campo))) && !permisos.has("servicios:cantidades:crear")) {
        return fail(403, "No tienes permiso para importar cantidades o duración de servicios.", "PERMISSION_DENIED");
      }
      if (filasImportacion.length === 0) return fail(400, "IMPORT_EMPTY", "El archivo no contiene filas.");
      if (filasImportacion.length > LIMITE_IMPORTACION) {
        return fail(400, "IMPORT_TOO_LARGE", `La importación admite hasta ${LIMITE_IMPORTACION} filas por lote.`);
      }

      const ambito = await validarAmbitoEscritura(db, contexto, body?.sede_id, body?.empresa_id);
      if (!ambito.ok) return fail(ambito.status, ambito.error, ambito.code);

      const resultados: any[] = [];
      const validos: Record<string, any>[] = [];
      for (let i = 0; i < filasImportacion.length; i++) {
        const fila = filasImportacion[i] && typeof filasImportacion[i] === "object" ? filasImportacion[i] : {};
        const noPermitidos = Object.keys(fila).filter((k) => !(CAMPOS_IMPORTACION as readonly string[]).includes(k));
        if (noPermitidos.length > 0) {
          resultados.push({
            fila: i + 1,
            ok: false,
            code: "FIELD_NOT_ALLOWED",
            error: `Campos no permitidos: ${noPermitidos.join(", ")}.`,
          });
          continue;
        }
        const normalizado = normalizarServicio(fila, { creacion: true });
        if (!normalizado.ok) {
          resultados.push({ fila: i + 1, ok: false, code: normalizado.code, error: normalizado.error });
          continue;
        }
        validos.push(normalizado.value);
        resultados.push({ fila: i + 1, ok: true, nombre: normalizado.value.nombre });
      }

      const invalidos = resultados.filter((r) => r.ok !== true).length;
      const dryRun = body?.dry_run === true;

      // Sin escrituras parciales: si alguna fila es inválida, no se crea ninguna.
      if (dryRun || invalidos > 0) {
        return Response.json({
          success: true,
          dry_run: dryRun,
          resultados,
          validos: validos.length,
          invalidos,
          creados: 0,
        });
      }

      const creados = await db.Servicio.bulkCreate(validos.map((fila) => ({
        ...fila,
        tenant_id: ambito.value.tenant_id,
        empresa_id: ambito.value.empresa_id,
        sede_id: ambito.value.sede_id,
        tipo_precio: fila.tipo_precio ?? "POR_DEFINIR",
        sesiones_regalo: fila.sesiones_regalo ?? 0,
        estado_comercial: fila.estado_comercial ?? "ACTIVO",
        is_invasive: fila.is_invasive ?? false,
        disponible_online: fila.disponible_online ?? false,
        tipo_servicio_especial: "NINGUNO",
        archivado: false,
        alcance_sedes: "SIN_DEFINIR",
        ...auditoria(actor, fecha, true),
      })));

      return Response.json({
        success: true,
        dry_run: false,
        resultados,
        validos: validos.length,
        invalidos: 0,
        creados: Array.isArray(creados) ? creados.length : validos.length,
      });
    }

    return fail(400, "Acción no admitida.", "ACTION_UNSUPPORTED");
  } catch (error: any) {
    console.error("[gestionarServicios]", error);
    return fail(500, "No fue posible procesar la operación de servicios.", "SERVICES_INTERNAL_ERROR");
  }
}