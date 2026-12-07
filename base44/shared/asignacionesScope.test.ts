import { assertEquals } from "jsr:@std/assert";
import { declararAlcanceServicio, puedeAccederSede, resolverAlcanceSedes } from "./tenantScope.ts";
import {
  crearAsignacionServicioSede,
  crearAsignacionUsuarioSede,
  validarAsignacionServicioSede,
  validarAsignacionUsuarioSede,
} from "./asignacionesScope.ts";

const TENANT = "tenant-1";
const EMPRESA = "empresa-1";
const OTRA_EMPRESA = "empresa-2";
const OTRO_TENANT = "tenant-2";
const SEDE_A = "sede-a";
const SEDE_B = "sede-b";
const SEDE_INACTIVA = "sede-inactiva";
const SEDE_OTRA_EMPRESA = "sede-x";

const servicio = {
  id: "serv-1",
  tenant_id: TENANT,
  empresa_id: EMPRESA,
  sede_id: SEDE_A,
  nombre: "Cierre corporal",
  tipo_servicio: "Corporal",
  estado_comercial: "ACTIVO",
  archivado: false,
  alcance_sedes: "SEDE_LOCAL",
};

const sedeA = { id: SEDE_A, tenant_id: TENANT, empresa_id: EMPRESA, nombre: "Sede A", estado: "Activa" };
const sedeB = { id: SEDE_B, tenant_id: TENANT, empresa_id: EMPRESA, nombre: "Sede B", estado: "Activa" };
const sedeInactiva = { id: SEDE_INACTIVA, tenant_id: TENANT, empresa_id: EMPRESA, estado: "Inactiva" };
const sedeOtraEmpresa = { id: SEDE_OTRA_EMPRESA, tenant_id: TENANT, empresa_id: OTRA_EMPRESA, estado: "Activa" };

const membresia = { id: "m-1", user_id: "u-1", tenant_id: TENANT, empresa_id: EMPRESA, rol: "operador", activo: true };
const membresiaInactiva = { ...membresia, id: "m-2", activo: false };
const membresiaSinEmpresa = { id: "m-3", user_id: "u-3", tenant_id: TENANT, empresa_id: "", rol: "operador", activo: true };

const acceso = (membership: any, platformAdmin = false) => ({ platformAdmin, membership });
const accesoAdminEmpresa = acceso({ id: "m-ae", tenant_id: TENANT, empresa_id: EMPRESA, rol: "admin_empresa", activo: true });
const accesoAdminTenant = acceso({ id: "m-at", tenant_id: TENANT, empresa_id: EMPRESA, rol: "admin_tenant", activo: true });
const accesoAdminSede = acceso({ id: "m-as", tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A, rol: "admin_sede", activo: true });
const accesoOperador = acceso(membresia);
const accesoPlataforma = acceso(null, true);

const ENTIDADES = ["Servicio", "Sede", "UsuarioTenant", "ServicioSede", "UsuarioTenantSede"];

const crearDb = (inicial: Record<string, any[]> = {}) => {
  const creados: Record<string, any[]> = {};
  const db: any = {};
  for (const entidad of ENTIDADES) {
    db[entidad] = {
      filter: async (query: Record<string, any> = {}) =>
        (inicial[entidad] || []).filter((row: any) =>
          Object.entries(query).every(([campo, valor]) => row?.[campo] === valor)),
      create: async (payload: Record<string, any>) => {
        const row = { id: `${entidad}-nuevo`, ...payload };
        (creados[entidad] ||= []).push(row);
        return row;
      },
    };
  }
  return { db, creados };
};

const codigo = (r: any): string => (r?.ok ? "OK" : String(r?.code || ""));

const entradaServicio = (extra: Record<string, any> = {}) => ({
  servicio_id: "serv-1",
  tenant_id: TENANT,
  empresa_id: EMPRESA,
  sede_id: SEDE_A,
  ...extra,
});

// --------------------------- ServicioSede ----------------------------------

Deno.test("ServicioSede: crea una asignación válida con auditoría", async () => {
  const { db, creados } = crearDb({ Servicio: [servicio], Sede: [sedeA] });
  const r = await crearAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio(), {
    actor: "admin@cekc.co",
    fecha: "2026-12-07 08:30",
  });
  assertEquals(r.ok, true);
  const fila = (creados.ServicioSede || [])[0];
  assertEquals(fila.activo, true);
  assertEquals(fila.servicio_id, "serv-1");
  assertEquals(fila.sede_id, SEDE_A);
  assertEquals(fila.tenant_id, TENANT);
  assertEquals(fila.empresa_id, EMPRESA);
  assertEquals(fila.creado_por, "admin@cekc.co");
  assertEquals(fila.fecha_creacion, "2026-12-07 08:30");
});

Deno.test("ServicioSede: rechaza un servicio de otro tenant", async () => {
  const { db } = crearDb({ Servicio: [{ ...servicio, tenant_id: OTRO_TENANT }], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminTenant, entradaServicio());
  assertEquals(codigo(r), "SERVICE_NOT_FOUND_IN_SCOPE");
});

Deno.test("ServicioSede: rechaza un servicio de otra empresa", async () => {
  const { db } = crearDb({ Servicio: [{ ...servicio, empresa_id: OTRA_EMPRESA }], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminTenant, entradaServicio());
  assertEquals(codigo(r), "SERVICE_NOT_FOUND_IN_SCOPE");
});

Deno.test("ServicioSede: rechaza una sede de otra empresa", async () => {
  const { db } = crearDb({ Servicio: [servicio], Sede: [sedeOtraEmpresa] });
  const r = await validarAsignacionServicioSede(db, accesoAdminTenant, entradaServicio({ sede_id: SEDE_OTRA_EMPRESA }));
  assertEquals(codigo(r), "SEDE_NOT_FOUND_IN_SCOPE");
});

Deno.test("ServicioSede: rechaza una sede inactiva", async () => {
  const { db } = crearDb({ Servicio: [servicio], Sede: [sedeInactiva] });
  const r = await validarAsignacionServicioSede(db, accesoAdminTenant, entradaServicio({ sede_id: SEDE_INACTIVA }));
  assertEquals(codigo(r), "SEDE_INACTIVE");
});

Deno.test("ServicioSede: rechaza un servicio archivado o inactivo", async () => {
  const { db } = crearDb({ Servicio: [{ ...servicio, estado_comercial: "INACTIVO" }], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio());
  assertEquals(codigo(r), "SERVICE_NOT_ACTIVE");
});

Deno.test("ServicioSede: rechaza la duplicidad lógica de la asignación", async () => {
  const { db } = crearDb({
    Servicio: [servicio],
    Sede: [sedeA],
    ServicioSede: [{ id: "ss-1", servicio_id: "serv-1", tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A, activo: true }],
  });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio());
  assertEquals(codigo(r), "ASSIGNMENT_DUPLICATE");
});

Deno.test("ServicioSede: informa una asignación inactiva existente en lugar de duplicarla", async () => {
  const { db } = crearDb({
    Servicio: [servicio],
    Sede: [sedeA],
    ServicioSede: [{ id: "ss-1", servicio_id: "serv-1", tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A, activo: false }],
  });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio());
  assertEquals(codigo(r), "ASSIGNMENT_INACTIVE_EXISTS");
});

Deno.test("ServicioSede: rechaza crear una asignación inactiva", async () => {
  const { db } = crearDb({ Servicio: [servicio], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio({ activo: false }));
  assertEquals(codigo(r), "ASSIGNMENT_MUST_BE_ACTIVE");
});

Deno.test("ServicioSede: rechaza el alcance de empresa completa, aún no habilitado", async () => {
  const { db } = crearDb({ Servicio: [{ ...servicio, alcance_sedes: "EMPRESA_COMPLETA" }], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio());
  assertEquals(codigo(r), "SERVICE_SCOPE_EMPRESA_COMPLETA_NOT_ENABLED");
});

Deno.test("ServicioSede: rechaza un ámbito incompleto", async () => {
  const { db } = crearDb({ Servicio: [servicio], Sede: [sedeA] });
  const r = await validarAsignacionServicioSede(db, accesoAdminEmpresa, entradaServicio({ sede_id: "" }));
  assertEquals(codigo(r), "ASSIGNMENT_SCOPE_INCOMPLETE");
});

// ----------------------- UsuarioTenantSede ---------------------------------

Deno.test("UsuarioTenantSede: crea una autorización válida de una membresía activa", async () => {
  const { db, creados } = crearDb({ UsuarioTenant: [membresia], Sede: [sedeA, sedeB] });
  const r = await crearAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-1", tenant_id: TENANT, sede_id: SEDE_B }, {
    actor: "admin@cekc.co",
    fecha: "2026-12-07 08:30",
  });
  assertEquals(r.ok, true);
  const fila = (creados.UsuarioTenantSede || [])[0];
  assertEquals(fila.usuario_tenant_id, "m-1");
  assertEquals(fila.user_id, "u-1");
  assertEquals(fila.tenant_id, TENANT);
  assertEquals(fila.empresa_id, EMPRESA);
  assertEquals(fila.sede_id, SEDE_B);
  assertEquals(fila.activo, true);
  assertEquals(fila.fecha_creacion, "2026-12-07 08:30");
});

Deno.test("UsuarioTenantSede: rechaza una membresía inactiva", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresiaInactiva], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-2", tenant_id: TENANT, sede_id: SEDE_A });
  assertEquals(codigo(r), "MEMBERSHIP_INACTIVE");
});

Deno.test("UsuarioTenantSede: rechaza una membresía inexistente", async () => {
  const { db } = crearDb({ UsuarioTenant: [], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-99", tenant_id: TENANT, sede_id: SEDE_A });
  assertEquals(codigo(r), "MEMBERSHIP_NOT_FOUND");
});

Deno.test("UsuarioTenantSede: rechaza una sede fuera de la empresa de la membresía", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresia], Sede: [sedeOtraEmpresa] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-1", tenant_id: TENANT, sede_id: SEDE_OTRA_EMPRESA });
  assertEquals(codigo(r), "SEDE_NOT_FOUND_IN_MEMBERSHIP_SCOPE");
});

Deno.test("UsuarioTenantSede: rechaza una membresía fuera del tenant indicado", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresia], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, {
    usuario_tenant_id: "m-1",
    sede_id: SEDE_A,
    tenant_id: OTRO_TENANT,
  });
  assertEquals(codigo(r), "MEMBERSHIP_NOT_FOUND");
});

Deno.test("UsuarioTenantSede: rechaza empresa discordante en la entrada", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresia], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, {
    usuario_tenant_id: "m-1",
    tenant_id: TENANT,
    sede_id: SEDE_A,
    empresa_id: OTRA_EMPRESA,
  });
  assertEquals(codigo(r), "MEMBERSHIP_SCOPE_MISMATCH");
});

Deno.test("UsuarioTenantSede: rechaza una membresía sin empresa asignada", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresiaSinEmpresa], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminTenant, { usuario_tenant_id: "m-3", tenant_id: TENANT, sede_id: SEDE_A });
  assertEquals(codigo(r), "MEMBERSHIP_EMPRESA_REQUIRED");
});

Deno.test("UsuarioTenantSede: rechaza la duplicidad lógica", async () => {
  const { db } = crearDb({
    UsuarioTenant: [membresia],
    Sede: [sedeA],
    UsuarioTenantSede: [{ id: "uts-1", usuario_tenant_id: "m-1", sede_id: SEDE_A, tenant_id: TENANT, empresa_id: EMPRESA, activo: true }],
  });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-1", tenant_id: TENANT, sede_id: SEDE_A });
  assertEquals(codigo(r), "ASSIGNMENT_DUPLICATE");
});

Deno.test("UsuarioTenantSede: exige el tenant explícito en la autorización", async () => {
  const { db } = crearDb({ UsuarioTenant: [membresia], Sede: [sedeA] });
  const r = await validarAsignacionUsuarioSede(db, accesoAdminEmpresa, { usuario_tenant_id: "m-1", sede_id: SEDE_A });
  assertEquals(codigo(r), "ASSIGNMENT_SCOPE_INCOMPLETE");
});

// ------------------------------- Scope -------------------------------------

const asignacionSede = (id: string, sedeId: string, activo = true) => ({
  id,
  usuario_tenant_id: "m-1",
  user_id: "u-1",
  tenant_id: TENANT,
  empresa_id: EMPRESA,
  sede_id: sedeId,
  activo,
});

Deno.test("Scope: usuario con una sede autorizada accede solo a esa sede", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(alcance.sedeIds, [SEDE_A]);
  assertEquals(alcance.origen, "ASIGNACION");
  assertEquals(alcance.empresaCompleta, false);
  assertEquals(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A }).ok, true);
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_B })), "SEDE_SCOPE_DENIED");
});

Deno.test("Scope: usuario con varias sedes autorizadas accede a todas ellas", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A), asignacionSede("uts-2", SEDE_B)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(alcance.sedeIds.sort(), [SEDE_A, SEDE_B].sort());
  assertEquals(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_B }).ok, true);
});

Deno.test("Scope: una asignación inactiva no autoriza la sede", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A, false)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(alcance.sedeIds, []);
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A })), "SEDE_SCOPE_EMPTY");
});

Deno.test("Scope: un alcance vacío nunca equivale a acceso global", async () => {
  const { db } = crearDb({});
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(alcance.sedeIds, []);
  assertEquals(alcance.origen, "NINGUNO");
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A })), "SEDE_SCOPE_EMPTY");
});

Deno.test("Scope: rechaza tenant discordante", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: OTRO_TENANT, empresa_id: EMPRESA, sede_id: SEDE_A })), "TENANT_SCOPE_MISMATCH");
});

Deno.test("Scope: rechaza empresa discordante", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: OTRA_EMPRESA, sede_id: SEDE_A })), "EMPRESA_SCOPE_MISMATCH");
});

Deno.test("Scope: exige el ámbito completo y no interpreta la sede vacía como global", async () => {
  const { db } = crearDb({ UsuarioTenantSede: [asignacionSede("uts-1", SEDE_A)] });
  const alcance = await resolverAlcanceSedes(db, accesoOperador);
  assertEquals(codigo(puedeAccederSede(accesoOperador, alcance, { tenant_id: TENANT, empresa_id: EMPRESA })), "SCOPE_INCOMPLETE");
});

Deno.test("Scope: admin_sede sin asignación explícita queda sin sedes (fail-closed)", async () => {
  const { db } = crearDb({});
  const alcance = await resolverAlcanceSedes(db, accesoAdminSede);
  assertEquals(alcance.sedeIds, []);
  assertEquals(alcance.origen, "NINGUNO");
  assertEquals(codigo(puedeAccederSede(accesoAdminSede, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A })), "SEDE_SCOPE_EMPTY");
});

Deno.test("Scope: la política vigente de admin_empresa se conserva por rol", async () => {
  const { db } = crearDb({});
  const alcance = await resolverAlcanceSedes(db, accesoAdminEmpresa);
  assertEquals(alcance.empresaCompleta, true);
  assertEquals(alcance.origen, "ROL");
  assertEquals(puedeAccederSede(accesoAdminEmpresa, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_B }).ok, true);
});

Deno.test("Scope: el administrador de plataforma conserva acceso, siempre con ámbito completo", async () => {
  const { db } = crearDb({});
  const alcance = await resolverAlcanceSedes(db, accesoPlataforma);
  assertEquals(alcance.origen, "PLATAFORMA");
  assertEquals(puedeAccederSede(accesoPlataforma, alcance, { tenant_id: OTRO_TENANT, empresa_id: EMPRESA, sede_id: SEDE_B }).ok, true);
  assertEquals(codigo(puedeAccederSede(accesoPlataforma, alcance, { tenant_id: OTRO_TENANT, empresa_id: EMPRESA })), "SCOPE_INCOMPLETE");
});

Deno.test("Scope: un error de membresía se propaga sin conceder acceso", async () => {
  const { db } = crearDb({});
  const accesoConError = {
    platformAdmin: false,
    membership: null,
    error: { status: 409, body: { code: "AMBIGUOUS_MEMBERSHIP", error: "Múltiples membresías activas." } },
  };
  const alcance = await resolverAlcanceSedes(db, accesoConError);
  assertEquals(alcance.sedeIds, []);
  assertEquals(codigo(puedeAccederSede(accesoConError, alcance, { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE_A })), "AMBIGUOUS_MEMBERSHIP");
});

Deno.test("Alcance del servicio: vacío es SIN_DEFINIR y EMPRESA_COMPLETA no está habilitada", () => {
  const sinCampo = declararAlcanceServicio({});
  assertEquals(sinCampo.tipo, "SIN_DEFINIR");
  assertEquals(sinCampo.requiereAsignacionesExplicitas, true);
  assertEquals(sinCampo.empresaCompletaHabilitada, false);

  const desconocido = declararAlcanceServicio({ alcance_sedes: "GLOBAL" });
  assertEquals(desconocido.tipo, "SIN_DEFINIR");

  const empresaCompleta = declararAlcanceServicio({ alcance_sedes: "EMPRESA_COMPLETA" });
  assertEquals(empresaCompleta.tipo, "EMPRESA_COMPLETA");
  assertEquals(empresaCompleta.empresaCompletaHabilitada, false);

  const seleccionadas = declararAlcanceServicio({ alcance_sedes: "SEDES_SELECCIONADAS" });
  assertEquals(seleccionadas.requiereAsignacionesExplicitas, true);
});