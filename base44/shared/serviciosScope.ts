// Lote 1C: alcance autorizado del módulo Servicios.
//
// El tenant y la empresa se derivan de la membresía (Tenant Engine). La sede se
// resuelve con los contratos del Lote 1B: empresa completa por rol, o sedes
// explícitas vía UsuarioTenantSede. Ninguna operación confía en el alcance
// enviado por el frontend: los identificadores recibidos solo se aceptan si
// coinciden con el alcance autorizado. Fail-closed: ámbito incompleto, ambiguo
// o discordante deniega la operación.

import {
  filas,
  puedeAccederSede,
  resolverAlcanceSedes,
  resolverTenantObjetivo,
  type Acceso,
  type AlcanceSedes,
} from "./tenantScope.ts";

export type Resultado<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; error: string };

const texto = (v: unknown): string => String(v ?? "").trim();
const tiene = (o: any, k: string) => Object.prototype.hasOwnProperty.call(o, k);

const fallo = <T>(status: number, code: string, error: string): Resultado<T> => ({
  ok: false,
  status,
  code,
  error,
});

export type ContextoServicios = {
  tenantId: string;
  empresaId: string;
  empresaCompleta: boolean;
  sedeIds: string[];
  platformAdmin: boolean;
  membership: any | null;
  acceso: Acceso;
  alcance: AlcanceSedes;
};

// Resuelve el contexto autorizado. Para un administrador de plataforma sin
// membresía, el tenant debe indicarse explícitamente y se valida como tenant
// real y activo (contrato de resolverTenantObjetivo); para el resto, el tenant
// solicitado debe coincidir con su membresía.
export async function resolverContextoServicios(
  db: any,
  user: any,
  tenantSolicitado = "",
): Promise<Resultado<ContextoServicios>> {
  const resuelto = await resolverTenantObjetivo(db, user, tenantSolicitado);
  if (resuelto.error) {
    const body = resuelto.error.body || {};
    return fallo(
      resuelto.error.status,
      String(body.code ?? "TENANT_SCOPE_ERROR"),
      String(body.error ?? "No fue posible resolver el tenant autorizado."),
    );
  }

  const acceso: Acceso = { platformAdmin: resuelto.platformAdmin, membership: resuelto.membership };
  const alcance = await resolverAlcanceSedes(db, acceso);
  const tenantId = texto(resuelto.tenantId || alcance.tenantId);

  if (!tenantId) {
    return fallo(403, "TENANT_SCOPE_REQUIRED", "No se pudo resolver un tenant autorizado.");
  }
  if (!resuelto.platformAdmin) {
    if (!alcance.empresaId) {
      return fallo(403, "EMPRESA_SCOPE_REQUIRED", "La membresía no tiene empresa asignada.");
    }
    if (!alcance.empresaCompleta && alcance.sedeIds.length === 0) {
      return fallo(403, "SEDE_SCOPE_EMPTY", "No hay sedes autorizadas explícitamente para esta membresía.");
    }
  }

  return {
    ok: true,
    value: {
      tenantId,
      empresaId: alcance.empresaId,
      empresaCompleta: alcance.empresaCompleta,
      sedeIds: alcance.sedeIds,
      platformAdmin: resuelto.platformAdmin,
      membership: resuelto.membership,
      acceso,
      alcance,
    },
  };
}

// Filtro de lectura: siempre por tenant y, cuando la membresía tiene empresa,
// por empresa. Con alcance de sede limitado, se restringe a las sedes autorizadas.
export function queryListaServicios(contexto: ContextoServicios): Record<string, any> {
  const query: Record<string, any> = { tenant_id: contexto.tenantId };
  if (contexto.empresaId) query.empresa_id = contexto.empresaId;
  if (!contexto.empresaCompleta && contexto.sedeIds.length > 0) {
    query.sede_id = { $in: contexto.sedeIds };
  }
  return query;
}

// Valida un registro existente contra el alcance autorizado.
export function validarServicioEnScope(contexto: ContextoServicios, record: any): Resultado<any> {
  if (!record) {
    return fallo(404, "SERVICE_NOT_FOUND", "El servicio no existe en el ámbito autorizado.");
  }
  const scope = {
    tenant_id: texto(record.tenant_id),
    empresa_id: texto(record.empresa_id),
    sede_id: texto(record.sede_id),
  };
  if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
    return fallo(400, "SCOPE_INCOMPLETE", "El servicio no tiene tenant, empresa y sede completos.");
  }
  if (scope.tenant_id !== contexto.tenantId) {
    return fallo(403, "TENANT_SCOPE_MISMATCH", "El servicio pertenece a otro tenant.");
  }
  const permiso = puedeAccederSede(contexto.acceso, contexto.alcance, scope);
  if (!permiso.ok) return fallo(permiso.status, permiso.code, permiso.error);
  return { ok: true, value: record };
}

const ID_VALIDO = /^[A-Za-z0-9_-]{8,64}$/;

// Resuelve un servicio por ID dentro del alcance autorizado.
export async function buscarServicio(
  db: any,
  contexto: ContextoServicios,
  servicioId: unknown,
): Promise<Resultado<any>> {
  const id = texto(servicioId);
  if (!ID_VALIDO.test(id)) {
    return fallo(404, "SERVICE_NOT_FOUND", "El servicio no existe en el ámbito autorizado.");
  }
  const query: Record<string, any> = { id, tenant_id: contexto.tenantId };
  if (contexto.empresaId) query.empresa_id = contexto.empresaId;
  const rows = filas(await db.Servicio.filter(query, undefined, 1));
  return validarServicioEnScope(contexto, rows[0] || null);
}

// Ámbito de escritura: tenant y empresa derivados; la sede debe existir, estar
// activa y pertenecer al alcance autorizado. No se acepta sede vacía.
export async function validarAmbitoEscritura(
  db: any,
  contexto: ContextoServicios,
  sedeSolicitada: unknown,
  empresaSolicitada: unknown = "",
): Promise<Resultado<{ tenant_id: string; empresa_id: string; sede_id: string }>> {
  const empresaId = texto(contexto.empresaId || empresaSolicitada);
  const sedeId = texto(sedeSolicitada);
  if (!empresaId) {
    return fallo(400, "SCOPE_INCOMPLETE", "Se requiere la empresa del servicio.");
  }
  if (!sedeId) {
    return fallo(400, "SCOPE_INCOMPLETE", "Se requiere la sede del servicio.");
  }
  if (!ID_VALIDO.test(empresaId) || !ID_VALIDO.test(sedeId)) {
    return fallo(400, "SCOPE_INVALID", "La empresa o la sede indicadas no son válidas.");
  }

  const empresas = filas(await db.Empresa.filter({ id: empresaId, tenant_id: contexto.tenantId }, undefined, 1));
  const empresa = empresas[0];
  if (!empresa || texto(empresa.estado) !== "Activa") {
    return fallo(403, "EMPRESA_SCOPE_DENIED", "La empresa no existe o no está activa en el tenant autorizado.");
  }

  const sedes = filas(await db.Sede.filter(
    { id: sedeId, tenant_id: contexto.tenantId, empresa_id: empresaId },
    undefined,
    1,
  ));
  const sede = sedes[0];
  if (!sede || texto(sede.estado) !== "Activa") {
    return fallo(403, "SEDE_SCOPE_DENIED", "La sede no existe o no está activa en la empresa autorizada.");
  }

  const scope = { tenant_id: contexto.tenantId, empresa_id: empresaId, sede_id: sedeId };
  const permiso = puedeAccederSede(contexto.acceso, contexto.alcance, scope);
  if (!permiso.ok) return fallo(permiso.status, permiso.code, permiso.error);

  return { ok: true, value: scope };
}

// Campos editables del servicio. El alcance organizacional (tenant, empresa,
// sede), el archivado y los campos de costeo calculado no se aceptan por esta vía.
export const CAMPOS_SERVICIO = [
  "nombre",
  "descripcion",
  "tipo_servicio",
  "precio",
  "tipo_precio",
  "duracion_minutos",
  "numero_sesiones",
  "sesiones_regalo",
  "total_costo_servicio_m",
  "is_invasive",
  "disponible_online",
  "estado_comercial",
  "tipo_servicio_especial",
] as const;

// Columnas admitidas en importación (las mismas que exporta el módulo).
export const CAMPOS_IMPORTACION = [
  "nombre",
  "tipo_servicio",
  "precio",
  "duracion_minutos",
  "numero_sesiones",
  "descripcion",
] as const;

const TIPOS_PRECIO = ["FIJO", "GRATUITO", "POR_DEFINIR"];
const ESTADOS_COMERCIALES = ["ACTIVO", "INACTIVO", "DESCONTINUADO"];

function numero(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

// Normaliza y valida los campos del servicio. Devuelve solo los campos presentes
// y permitidos, con el tipo correcto. No asigna alcance ni auditoría.
export function normalizarServicio(
  entrada: any,
  opciones: { creacion?: boolean; actual?: any } = {},
): Resultado<Record<string, any>> {
  const input = entrada && typeof entrada === "object" && !Array.isArray(entrada) ? entrada : {};
  const creacion = opciones.creacion === true;
  const actual = opciones.actual || null;
  const permitidos: string[] = creacion
    ? [...CAMPOS_SERVICIO]
    : CAMPOS_SERVICIO.filter((campo) => campo !== "tipo_servicio_especial");

  const noPermitidos = Object.keys(input).filter((k) => !permitidos.includes(k));
  if (noPermitidos.length > 0) {
    return fallo(400, "FIELD_NOT_ALLOWED", `Campos no permitidos: ${noPermitidos.join(", ")}.`);
  }

  const valor: Record<string, any> = {};

  if (creacion || tiene(input, "nombre")) {
    const nombre = texto(input.nombre);
    if (!nombre) return fallo(400, "NOMBRE_REQUIRED", "El nombre del servicio es obligatorio.");
    if (nombre.length > 200) return fallo(400, "NOMBRE_INVALIDO", "El nombre admite hasta 200 caracteres.");
    valor.nombre = nombre;
  }

  if (creacion || tiene(input, "tipo_servicio")) {
    const tipo = texto(input.tipo_servicio);
    if (!tipo) return fallo(400, "TIPO_SERVICIO_REQUIRED", "El tipo de servicio es obligatorio.");
    if (tipo.length > 80) return fallo(400, "TIPO_SERVICIO_INVALIDO", "El tipo de servicio admite hasta 80 caracteres.");
    valor.tipo_servicio = tipo;
  }

  if (tiene(input, "descripcion")) {
    const descripcion = texto(input.descripcion);
    if (descripcion.length > 2000) {
      return fallo(400, "DESCRIPCION_INVALIDA", "La descripción admite hasta 2000 caracteres.");
    }
    valor.descripcion = descripcion;
  }

  if (creacion || tiene(input, "tipo_precio")) {
    const tipoPrecio = texto(input.tipo_precio || "POR_DEFINIR").toUpperCase();
    if (!TIPOS_PRECIO.includes(tipoPrecio)) {
      return fallo(400, "TIPO_PRECIO_INVALIDO", "El tipo de precio no es válido.");
    }
    valor.tipo_precio = tipoPrecio;
  }

  if (tiene(input, "precio")) {
    const precio = numero(input.precio);
    if (Number.isNaN(precio)) return fallo(400, "PRECIO_INVALIDO", "El precio debe ser numérico.");
    if (precio !== null && precio < 0) return fallo(400, "PRECIO_INVALIDO", "El precio no puede ser negativo.");
    valor.precio = precio;
  }

  const tipoPrecioEfectivo = valor.tipo_precio
    ?? texto(actual?.tipo_precio || "POR_DEFINIR");
  const precioEfectivo = valor.precio !== undefined ? valor.precio : (actual?.precio ?? null);
  if (tipoPrecioEfectivo === "GRATUITO") {
    if (valor.precio !== undefined && valor.precio !== null && Number(valor.precio) !== 0) {
      return fallo(400, "PRECIO_INCONSISTENTE", "Un servicio gratuito debe tener precio cero.");
    }
    valor.precio = 0;
  } else if (tipoPrecioEfectivo === "FIJO") {
    if (!(Number(precioEfectivo) > 0)) {
      return fallo(400, "PRECIO_FIJO_INVALIDO", "Un precio fijo debe ser mayor que cero.");
    }
  }

  for (const campo of ["duracion_minutos", "numero_sesiones", "sesiones_regalo"]) {
    if (!tiene(input, campo)) continue;
    const n = numero(input[campo]);
    if (Number.isNaN(n)) return fallo(400, "NUMERO_INVALIDO", `El campo ${campo} debe ser numérico.`);
    if (n !== null && (n < 0 || !Number.isInteger(n))) {
      return fallo(400, "NUMERO_INVALIDO", `El campo ${campo} debe ser un entero no negativo.`);
    }
    valor[campo] = n;
  }

  if (tiene(input, "total_costo_servicio_m")) {
    const costo = numero(input.total_costo_servicio_m);
    if (Number.isNaN(costo)) return fallo(400, "COSTO_INVALIDO", "El costo manual debe ser numérico.");
    if (costo !== null && costo < 0) return fallo(400, "COSTO_INVALIDO", "El costo manual no puede ser negativo.");
    valor.total_costo_servicio_m = costo;
  }

  for (const campo of ["is_invasive", "disponible_online"]) {
    if (!tiene(input, campo)) continue;
    if (typeof input[campo] !== "boolean") {
      return fallo(400, "BOOLEANO_INVALIDO", `El campo ${campo} debe ser booleano.`);
    }
    valor[campo] = input[campo];
  }

  if (tiene(input, "estado_comercial")) {
    const estado = texto(input.estado_comercial).toUpperCase();
    if (!ESTADOS_COMERCIALES.includes(estado)) {
      return fallo(400, "ESTADO_INVALIDO", "El estado comercial no es válido.");
    }
    valor.estado_comercial = estado;
  }

  if (tiene(input, "tipo_servicio_especial")) {
    const especial = texto(input.tipo_servicio_especial).toUpperCase();
    if (especial !== "NINGUNO") {
      return fallo(400, "TIPO_ESPECIAL_NO_PERMITIDO", "El tipo de servicio especial no se modifica en este lote.");
    }
    valor.tipo_servicio_especial = especial;
  }

  return { ok: true, value: valor };
}

// Costo estándar calculado a partir de los componentes de las sesiones y de los
// productos del servicio (sesión virtual "prod_<id>"). Misma semántica que el
// cálculo actual del módulo: la suma siempre es numérica y prevalece sobre el
// costo manual, que solo se conserva como respaldo.
export function calcularCostoEstandar({
  componentes = [],
  productos = [],
}: {
  componentes?: any[];
  productos?: any[];
}): Record<string, number | string> {
  const suma = (items: any[]) => items.reduce((acc, item) => {
    const n = Number(item?.costo_total);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
  const calculado = suma(componentes) + suma(productos);
  return {
    total_costo_servicio: calculado,
    costo_directo_venta: calculado,
    tipo_costeo: "CALCULADO",
    version_costeo: 1,
  };
}