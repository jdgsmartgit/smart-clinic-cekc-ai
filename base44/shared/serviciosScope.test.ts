import { assertEquals } from "jsr:@std/assert";
import {
  calcularCostoEstandar,
  normalizarServicio,
  queryListaServicios,
  resolverContextoServicios,
  validarAmbitoEscritura,
  validarServicioEnScope,
} from "./serviciosScope.ts";

const TENANT = "tenant-1";
const OTRO_TENANT = "tenant-2";
const EMPRESA = "empresa-1";
const OTRA_EMPRESA = "empresa-2";
const SEDE_A = "sede-aaaa";
const SEDE_B = "sede-bbbb";
const SEDE_X = "sede-xxxx";
const SERVICIO_A = "serv-aaaa";
const SERVICIO_B = "serv-bbbb";

const tenant = { id: TENANT, estado: "Activo" };
const empresa = { id: EMPRESA, tenant_id: TENANT, estado: "Activa" };
const otraEmpresa = { id: OTRA_EMPRESA, tenant_id: TENANT, estado: "Activa" };
const sedeA = { id: SEDE_A, tenant_id: TENANT, empresa_id: EMPRESA, estado: "Activa" };
const sedeB = { id: SEDE_B, tenant_id: TENANT, empresa_id: EMPRESA, estado: "Activa" };
const sedeOtraEmpresa = { id: SEDE_X, tenant_id: TENANT, empresa_id: OTRA_EMPRESA, estado: "Activa" };

const membresiaAdminTenant = {
  id: "m-admin", user_id: "u-admin", email: "admin@cekc.com",
  tenant_id: TENANT, empresa_id: EMPRESA, rol: "admin_tenant", activo: true,
};
const membresiaOperador = {
  id: "m-oper", user_id: "u-oper", email: "oper@cekc.com",
  tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A, rol: "operador", activo: true,
};

const asignacionSedeA = {
  id: "uts-1", usuario_tenant_id: "m-oper", user_id: "u-oper",
  tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A, activo: true,
};

const usuarioAdminTenant = { id: "u-admin", email: "admin@cekc.com", role: "user" };
const usuarioOperador = { id: "u-oper", email: "oper@cekc.com", role: "user" };
const usuarioSinMembresia = { id: "u-none", email: "nadie@cekc.com", role: "user" };
const usuarioSuperAdmin = { id: "u-root", email: "root@cekc.com", role: "admin" };

type Rows = Record<string, any[]>;

function match(row: any, query: any): boolean {
  return Object.entries(query || {}).every(([key, value]: [string, any]) => {
    if (value && typeof value === "object" && Array.isArray(value.$in)) {
      return value.$in.map(String).includes(String(row[key] ?? ""));
    }
    if (value === null) return row[key] === null || row[key] === undefined;
    return String(row[key] ?? "") === String(value);
  });
}

function makeDb(rows: Rows) {
  const db: any = {};
  for (const name of ["UsuarioTenant", "UsuarioTenantSede", "Tenant", "Empresa", "Sede", "Servicio"]) {
    db[name] = {
      filter: async (query: any, _sort?: any, limit = 100) =>
        (rows[name] || []).filter((row) => match(row, query)).slice(0, limit),
    };
  }
  return db;
}

function dbBase(overrides: Rows = {}) {
  return makeDb({
    UsuarioTenant: [membresiaAdminTenant, membresiaOperador],
    UsuarioTenantSede: [asignacionSedeA],
    Tenant: [tenant],
    Empresa: [empresa, otraEmpresa],
    Sede: [sedeA, sedeB, sedeOtraEmpresa],
    Servicio: [
      { id: SERVICIO_A, tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A },
      { id: SERVICIO_B, tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_B },
      { id: "serv-otro", tenant_id: OTRO_TENANT, empresa_id: EMPRESA, sede_id: SEDE_A },
    ],
    ...overrides,
  });
}

// ── Contexto autorizado ───────────────────────────────────────────────────────

Deno.test("admin_tenant resuelve empresa completa", async () => {
  const r = await resolverContextoServicios(dbBase(), usuarioAdminTenant, "");
  assertEquals(r.ok, true);
  if (!r.ok) return;
  assertEquals(r.value.tenantId, TENANT);
  assertEquals(r.value.empresaId, EMPRESA);
  assertEquals(r.value.empresaCompleta, true);
});

Deno.test("operador con asignación explícita queda limitado a su sede", async () => {
  const r = await resolverContextoServicios(dbBase(), usuarioOperador, "");
  assertEquals(r.ok, true);
  if (!r.ok) return;
  assertEquals(r.value.empresaCompleta, false);
  assertEquals(r.value.sedeIds, [SEDE_A]);
  assertEquals(queryListaServicios(r.value), {
    tenant_id: TENANT,
    empresa_id: EMPRESA,
    sede_id: { $in: [SEDE_A] },
  });
});

Deno.test("operador sin asignación de sede es denegado (fail-closed)", async () => {
  const db = dbBase({ UsuarioTenantSede: [] });
  const r = await resolverContextoServicios(db, usuarioOperador, "");
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "SEDE_SCOPE_EMPTY");
});

Deno.test("usuario sin membresía no obtiene contexto", async () => {
  const r = await resolverContextoServicios(dbBase(), usuarioSinMembresia, "");
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "MEMBERSHIP_REQUIRED");
});

Deno.test("tenant solicitado discordante es rechazado", async () => {
  const r = await resolverContextoServicios(dbBase(), usuarioAdminTenant, OTRO_TENANT);
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "TENANT_ACCESS_DENIED");
});

Deno.test("superadmin de plataforma debe indicar el tenant objetivo", async () => {
  const sinTenant = await resolverContextoServicios(dbBase(), usuarioSuperAdmin, "");
  assertEquals(sinTenant.ok, false);
  if (!sinTenant.ok) assertEquals(sinTenant.code, "TENANT_SELECTION_REQUIRED");

  const conTenant = await resolverContextoServicios(dbBase(), usuarioSuperAdmin, TENANT);
  assertEquals(conTenant.ok, true);
  if (!conTenant.ok) return;
  assertEquals(conTenant.value.platformAdmin, true);
  assertEquals(conTenant.value.tenantId, TENANT);
});

// ── Validación de registros ───────────────────────────────────────────────────

Deno.test("servicio en la sede autorizada es accesible", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioOperador, "");
  assertEquals(contexto.ok, true);
  if (!contexto.ok) return;
  const registro = { id: SERVICIO_A, tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A };
  assertEquals(validarServicioEnScope(contexto.value, registro).ok, true);
});

Deno.test("servicio de otra sede del mismo tenant es denegado", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioOperador, "");
  if (!contexto.ok) throw new Error("contexto esperado");
  const registro = { id: SERVICIO_B, tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_B };
  const r = validarServicioEnScope(contexto.value, registro);
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "SEDE_SCOPE_DENIED");
});

Deno.test("servicio de otro tenant es denegado", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioAdminTenant, "");
  if (!contexto.ok) throw new Error("contexto esperado");
  const registro = { id: "serv-otro", tenant_id: OTRO_TENANT, empresa_id: EMPRESA, sede_id: SEDE_A };
  const r = validarServicioEnScope(contexto.value, registro);
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "TENANT_SCOPE_MISMATCH");
});

Deno.test("servicio sin sede completa es rechazado por ámbito incompleto", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioAdminTenant, "");
  if (!contexto.ok) throw new Error("contexto esperado");
  const r = validarServicioEnScope(contexto.value, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: "" });
  assertEquals(r.ok, false);
  if (r.ok) return;
  assertEquals(r.code, "SCOPE_INCOMPLETE");
});

// ── Ámbito de escritura ───────────────────────────────────────────────────────

Deno.test("escritura exige sede y valida pertenencia a la empresa", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioAdminTenant, "");
  if (!contexto.ok) throw new Error("contexto esperado");

  const sinSede = await validarAmbitoEscritura(dbBase(), contexto.value, "", "");
  assertEquals(sinSede.ok, false);
  if (!sinSede.ok) assertEquals(sinSede.code, "SCOPE_INCOMPLETE");

  const sedeAjena = await validarAmbitoEscritura(dbBase(), contexto.value, SEDE_X, "");
  assertEquals(sedeAjena.ok, false);
  if (!sedeAjena.ok) assertEquals(sedeAjena.code, "SEDE_SCOPE_DENIED");

  const valida = await validarAmbitoEscritura(dbBase(), contexto.value, SEDE_A, "");
  assertEquals(valida.ok, true);
  if (valida.ok) {
    assertEquals(valida.value, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A });
  }
});

Deno.test("operador no puede escribir en una sede sin autorización", async () => {
  const contexto = await resolverContextoServicios(dbBase(), usuarioOperador, "");
  if (!contexto.ok) throw new Error("contexto esperado");
  const r = await validarAmbitoEscritura(dbBase(), contexto.value, SEDE_B, "");
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.code, "SEDE_SCOPE_DENIED");
});

// ── Normalización de campos ───────────────────────────────────────────────────

Deno.test("creación válida normaliza tipos", () => {
  const r = normalizarServicio({
    nombre: "  Cierre corporal ",
    tipo_servicio: "Corporal",
    precio: "150000",
    tipo_precio: "FIJO",
    duracion_minutos: "60",
    is_invasive: false,
  }, { creacion: true });
  assertEquals(r.ok, true);
  if (!r.ok) return;
  assertEquals(r.value.nombre, "Cierre corporal");
  assertEquals(r.value.precio, 150000);
  assertEquals(r.value.duracion_minutos, 60);
});

Deno.test("campos no permitidos son rechazados", () => {
  const r = normalizarServicio({
    nombre: "Servicio",
    tipo_servicio: "Corporal",
    tenant_id: OTRO_TENANT,
    total_costo_servicio: 999,
  }, { creacion: true });
  assertEquals(r.ok, false);
  if (!r.ok) assertEquals(r.code, "FIELD_NOT_ALLOWED");
});

Deno.test("reglas de precio: fijo exige valor y gratuito fuerza cero", () => {
  const fijo = normalizarServicio({ nombre: "S", tipo_servicio: "T", tipo_precio: "FIJO" }, { creacion: true });
  assertEquals(fijo.ok, false);
  if (!fijo.ok) assertEquals(fijo.code, "PRECIO_FIJO_INVALIDO");

  const gratuitoConPrecio = normalizarServicio(
    { nombre: "S", tipo_servicio: "T", tipo_precio: "GRATUITO", precio: 5000 },
    { creacion: true },
  );
  assertEquals(gratuitoConPrecio.ok, false);
  if (!gratuitoConPrecio.ok) assertEquals(gratuitoConPrecio.code, "PRECIO_INCONSISTENTE");

  const gratuito = normalizarServicio(
    { nombre: "S", tipo_servicio: "T", tipo_precio: "GRATUITO" },
    { creacion: true },
  );
  assertEquals(gratuito.ok, true);
  if (gratuito.ok) assertEquals(gratuito.value.precio, 0);
});

Deno.test("nombre, estado y tipo especial se validan", () => {
  const sinNombre = normalizarServicio({ nombre: " ", tipo_servicio: "T" }, { creacion: true });
  assertEquals(sinNombre.ok, false);
  if (!sinNombre.ok) assertEquals(sinNombre.code, "NOMBRE_REQUIRED");

  const estadoInvalido = normalizarServicio(
    { nombre: "S", tipo_servicio: "T", estado_comercial: "BORRADO" },
    { creacion: true },
  );
  assertEquals(estadoInvalido.ok, false);
  if (!estadoInvalido.ok) assertEquals(estadoInvalido.code, "ESTADO_INVALIDO");

  const especial = normalizarServicio(
    { nombre: "S", tipo_servicio: "T", tipo_servicio_especial: "COMODIN_AGENDA" },
    { creacion: true },
  );
  assertEquals(especial.ok, false);
  if (!especial.ok) assertEquals(especial.code, "TIPO_ESPECIAL_NO_PERMITIDO");
});

Deno.test("actualización parcial solo devuelve los campos enviados", () => {
  const r = normalizarServicio(
    { nombre: "Nuevo nombre" },
    { creacion: false, actual: { tipo_precio: "POR_DEFINIR", precio: null } },
  );
  assertEquals(r.ok, true);
  if (!r.ok) return;
  assertEquals(Object.keys(r.value), ["nombre"]);
});

// ── Costo estándar ────────────────────────────────────────────────────────────

Deno.test("costo estándar suma sesiones y productos", () => {
  const valores = calcularCostoEstandar({
    componentes: [{ costo_total: 1000 }, { costo_total: 2500.5 }],
    productos: [{ costo_total: 500 }],
  });
  assertEquals(valores.total_costo_servicio, 4000.5);
  assertEquals(valores.costo_directo_venta, 4000.5);
  assertEquals(valores.tipo_costeo, "CALCULADO");
  assertEquals(valores.version_costeo, 1);
});

Deno.test("costo estándar sin componentes es cero y calculado", () => {
  const valores = calcularCostoEstandar({ componentes: [], productos: [] });
  assertEquals(valores.total_costo_servicio, 0);
  assertEquals(valores.tipo_costo, undefined);
  assertEquals(valores.tipo_costeo, "CALCULADO");
});