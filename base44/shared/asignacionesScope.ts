// Lote 1B: validación de las relaciones organizacionales explícitas
// (ServicioSede y UsuarioTenantSede).
//
// Base44 no admite claves foráneas ni restricciones UNIQUE en el esquema, y sus
// entidades no ofrecen transacciones. Por eso la consistencia referencial y la
// unicidad lógica se validan aquí, de forma explícita y fail-closed, antes de
// crear el registro. No hay garantía transaccional: dos creaciones simultáneas
// pueden competir y una de ellas debe resolverse como duplicado al releer.

import {
  declararAlcanceServicio,
  filas,
  puedeAcceder,
  type Acceso,
  type AlcanceServicioDeclarado,
} from "./tenantScope.ts";

export type ResultadoValidacion<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; error: string };

const texto = (v: unknown): string => String(v ?? "").trim();

const fallo = <T>(status: number, code: string, error: string): ResultadoValidacion<T> => ({
  ok: false,
  status,
  code,
  error,
});

const falloAcceso = <T>(acceso: Acceso): ResultadoValidacion<T> => {
  const error = acceso?.error;
  return fallo(
    error?.status ?? 403,
    String(error?.body?.code ?? "MEMBERSHIP_REQUIRED"),
    String(error?.body?.error ?? "Se requiere una membresía activa."),
  );
};

// Resuelve un registro dentro de un ámbito exacto. Base44 puede rechazar filtros
// directos por `id`, así que se consulta por tenant/empresa y se resuelve el ID en
// memoria. El límite documenta el techo de 5000 registros por consulta.
async function buscarEnScope(
  db: any,
  entidad: string,
  scope: Record<string, string>,
  id: string,
  limite = 5000,
): Promise<any | null> {
  if (!id) return null;
  const rows = filas(await db[entidad].filter(scope, undefined, limite));
  return rows.find((row: any) => texto(row?.id) === id) || null;
}

export type EntradaServicioSede = {
  servicio_id?: string;
  tenant_id?: string;
  empresa_id?: string;
  sede_id?: string;
  activo?: boolean;
  notas?: string;
};

export type AsignacionServicioSedeValidada = {
  servicio: any;
  sede: any;
  alcance: AlcanceServicioDeclarado;
  tenant_id: string;
  empresa_id: string;
  sede_id: string;
};

// Valida que el servicio y la sede existan, coincidan en tenant/empresa, estén
// activos y no tengan ya una asignación para esa sede.
export async function validarAsignacionServicioSede(
  db: any,
  acceso: Acceso,
  entrada: EntradaServicioSede,
): Promise<ResultadoValidacion<AsignacionServicioSedeValidada>> {
  if (!acceso || acceso.error) return falloAcceso<AsignacionServicioSedeValidada>(acceso);

  const servicioId = texto(entrada?.servicio_id);
  const tenantId = texto(entrada?.tenant_id);
  const empresaId = texto(entrada?.empresa_id);
  const sedeId = texto(entrada?.sede_id);
  if (!servicioId || !tenantId || !empresaId || !sedeId) {
    return fallo(400, "ASSIGNMENT_SCOPE_INCOMPLETE", "La asignación debe indicar servicio, tenant, empresa y sede.");
  }
  if (entrada?.activo === false) {
    return fallo(409, "ASSIGNMENT_MUST_BE_ACTIVE", "No se crean asignaciones inactivas; desactiva la asignación existente.");
  }
  if (!puedeAcceder(acceso, { tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId })) {
    return fallo(403, "SCOPE_DENIED", "No tienes acceso a la empresa y sede indicadas.");
  }

  const servicio = await buscarEnScope(db, "Servicio", { tenant_id: tenantId, empresa_id: empresaId }, servicioId);
  if (!servicio) {
    return fallo(404, "SERVICE_NOT_FOUND_IN_SCOPE", "El servicio no existe en el tenant y empresa indicados.");
  }
  if (servicio.archivado === true || texto(servicio.estado_comercial) !== "ACTIVO") {
    return fallo(409, "SERVICE_NOT_ACTIVE", "Solo se asignan servicios activos y no archivados.");
  }

  const alcance = declararAlcanceServicio(servicio);
  if (alcance.tipo === "EMPRESA_COMPLETA") {
    return fallo(409, "SERVICE_SCOPE_EMPRESA_COMPLETA_NOT_ENABLED", "El alcance de empresa completa no está habilitado en este lote.");
  }

  const sede = await buscarEnScope(db, "Sede", { tenant_id: tenantId, empresa_id: empresaId }, sedeId);
  if (!sede) {
    return fallo(404, "SEDE_NOT_FOUND_IN_SCOPE", "La sede no existe en el tenant y empresa indicados.");
  }
  if (texto(sede.estado) !== "Activa") {
    return fallo(409, "SEDE_INACTIVE", "Solo se asignan sedes activas.");
  }

  const existentes = filas(await db.ServicioSede.filter(
    { servicio_id: servicioId, tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId },
    undefined,
    5,
  ));
  const existente = existentes.find((row: any) => texto(row?.servicio_id) === servicioId
    && texto(row?.tenant_id) === tenantId
    && texto(row?.empresa_id) === empresaId
    && texto(row?.sede_id) === sedeId);
  if (existente) {
    return existente.activo === false
      ? fallo(409, "ASSIGNMENT_INACTIVE_EXISTS", "Existe una asignación inactiva para este servicio y sede; reactívala en lugar de duplicarla.")
      : fallo(409, "ASSIGNMENT_DUPLICATE", "El servicio ya está asignado a esa sede.");
  }

  return {
    ok: true,
    value: { servicio, sede, alcance, tenant_id: tenantId, empresa_id: empresaId, sede_id: sedeId },
  };
}

export async function crearAsignacionServicioSede(
  db: any,
  acceso: Acceso,
  entrada: EntradaServicioSede,
  auditoria: { actor: string; fecha: string },
): Promise<ResultadoValidacion<any>> {
  const validacion = await validarAsignacionServicioSede(db, acceso, entrada);
  if (!validacion.ok) return validacion;
  const valor = validacion.value;
  const creado = await db.ServicioSede.create({
    servicio_id: valor.servicio.id,
    tenant_id: valor.tenant_id,
    empresa_id: valor.empresa_id,
    sede_id: valor.sede_id,
    activo: true,
    notas: texto(entrada?.notas),
    creado_por: auditoria.actor,
    fecha_creacion: auditoria.fecha,
    modificado_por: auditoria.actor,
    fecha_modificacion: auditoria.fecha,
  });
  return { ok: true, value: creado };
}

export type EntradaUsuarioTenantSede = {
  usuario_tenant_id?: string;
  sede_id?: string;
  tenant_id?: string;
  empresa_id?: string;
  activo?: boolean;
  notas?: string;
};

export type AsignacionUsuarioSedeValidada = {
  membership: any;
  sede: any;
  tenant_id: string;
  empresa_id: string;
  sede_id: string;
  user_id: string;
};

// Valida la autorización de sede de una membresía. El tenant y la empresa se toman
// de la membresía (no del solicitante); si se envían, deben coincidir exactamente.
export async function validarAsignacionUsuarioSede(
  db: any,
  acceso: Acceso,
  entrada: EntradaUsuarioTenantSede,
): Promise<ResultadoValidacion<AsignacionUsuarioSedeValidada>> {
  if (!acceso || acceso.error) return falloAcceso<AsignacionUsuarioSedeValidada>(acceso);

  const membershipId = texto(entrada?.usuario_tenant_id);
  const sedeId = texto(entrada?.sede_id);
  if (!membershipId || !sedeId) {
    return fallo(400, "ASSIGNMENT_SCOPE_INCOMPLETE", "La autorización debe indicar la membresía y la sede.");
  }
  if (entrada?.activo === false) {
    return fallo(409, "ASSIGNMENT_MUST_BE_ACTIVE", "No se crean autorizaciones inactivas; desactiva la autorización existente.");
  }

  const membresias = filas(await db.UsuarioTenant.filter({ id: membershipId }, undefined, 1));
  const membership = membresias.find((row: any) => texto(row?.id) === membershipId) || null;
  if (!membership) {
    return fallo(404, "MEMBERSHIP_NOT_FOUND", "La membresía indicada no existe.");
  }
  if (membership.activo === false) {
    return fallo(409, "MEMBERSHIP_INACTIVE", "La membresía está inactiva.");
  }

  const tenantId = texto(membership.tenant_id);
  const empresaId = texto(membership.empresa_id);
  if (!tenantId) {
    return fallo(409, "MEMBERSHIP_SCOPE_INCOMPLETE", "La membresía no tiene tenant asignado.");
  }
  if (!empresaId) {
    return fallo(409, "MEMBERSHIP_EMPRESA_REQUIRED", "La membresía no tiene empresa asignada; no se pueden autorizar sedes.");
  }
  if (texto(entrada?.tenant_id) && texto(entrada.tenant_id) !== tenantId) {
    return fallo(409, "MEMBERSHIP_SCOPE_MISMATCH", "El tenant indicado no coincide con el de la membresía.");
  }
  if (texto(entrada?.empresa_id) && texto(entrada.empresa_id) !== empresaId) {
    return fallo(409, "MEMBERSHIP_SCOPE_MISMATCH", "La empresa indicada no coincide con la de la membresía.");
  }
  if (!puedeAcceder(acceso, { tenant_id: tenantId, empresa_id: empresaId })) {
    return fallo(403, "SCOPE_DENIED", "No tienes acceso a la empresa de esta membresía.");
  }

  const sede = await buscarEnScope(db, "Sede", { tenant_id: tenantId, empresa_id: empresaId }, sedeId);
  if (!sede) {
    return fallo(404, "SEDE_NOT_FOUND_IN_MEMBERSHIP_SCOPE", "La sede no pertenece a la empresa de la membresía.");
  }
  if (texto(sede.estado) !== "Activa") {
    return fallo(409, "SEDE_INACTIVE", "Solo se autorizan sedes activas.");
  }

  const existentes = filas(await db.UsuarioTenantSede.filter(
    { usuario_tenant_id: membershipId, sede_id: sedeId },
    undefined,
    5,
  ));
  const existente = existentes.find((row: any) => texto(row?.usuario_tenant_id) === membershipId
    && texto(row?.sede_id) === sedeId);
  if (existente) {
    return existente.activo === false
      ? fallo(409, "ASSIGNMENT_INACTIVE_EXISTS", "Existe una autorización inactiva para esta membresía y sede; reactívala en lugar de duplicarla.")
      : fallo(409, "ASSIGNMENT_DUPLICATE", "La membresía ya tiene autorizada esa sede.");
  }

  return {
    ok: true,
    value: {
      membership,
      sede,
      tenant_id: tenantId,
      empresa_id: empresaId,
      sede_id: sedeId,
      user_id: texto(membership.user_id),
    },
  };
}

export async function crearAsignacionUsuarioSede(
  db: any,
  acceso: Acceso,
  entrada: EntradaUsuarioTenantSede,
  auditoria: { actor: string; fecha: string },
): Promise<ResultadoValidacion<any>> {
  const validacion = await validarAsignacionUsuarioSede(db, acceso, entrada);
  if (!validacion.ok) return validacion;
  const valor = validacion.value;
  const creado = await db.UsuarioTenantSede.create({
    usuario_tenant_id: valor.membership.id,
    user_id: valor.user_id,
    tenant_id: valor.tenant_id,
    empresa_id: valor.empresa_id,
    sede_id: valor.sede_id,
    activo: true,
    notas: texto(entrada?.notas),
    creado_por: auditoria.actor,
    fecha_creacion: auditoria.fecha,
    modificado_por: auditoria.actor,
    fecha_modificacion: auditoria.fecha,
  });
  return { ok: true, value: creado };
}