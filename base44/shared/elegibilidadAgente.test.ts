import { assertEquals } from "jsr:@std/assert";
import { evaluarElegibilidadAgente, evaluarScopeServicio, filtrarServiciosElegiblesAgente } from "./elegibilidadServicio.ts";
import { seleccionarServicioAgenda } from "./agenteAgenda.ts";

const TENANT = "tenant-1";
const EMPRESA = "empresa-1";
const SEDE = "sede-1";

const base = {
  id: "serv-1",
  tenant_id: TENANT,
  empresa_id: EMPRESA,
  sede_id: SEDE,
  nombre: "Cierre de costillas",
  tipo_servicio: "Corporal",
  estado_comercial: "ACTIVO",
  tipo_precio: "FIJO",
  precio: 150000,
  duracion_minutos: 60,
  is_invasive: false,
  archivado: false,
  tipo_servicio_especial: "NINGUNO",
};

const config = { disponibilidad_comercial_activa: true, mostrar_invasivos: false };
const scope = { tenant_id: TENANT, empresa_id: EMPRESA, sede_id: SEDE };

Deno.test("acepta un servicio válido asignado a la sede exacta", () => {
  const elegibilidad = evaluarElegibilidadAgente(base, config);
  const alcance = evaluarScopeServicio(base, scope);
  assertEquals(elegibilidad.elegible, true);
  assertEquals(elegibilidad.motivos, []);
  assertEquals(alcance.en_scope, true);
  assertEquals(filtrarServiciosElegiblesAgente([base], config).length, 1);
});

Deno.test("rechaza un servicio invasivo aunque el tenant los muestre en back office", () => {
  const invasivo = { ...base, is_invasive: true };
  const conBackOffice = { ...config, mostrar_invasivos: true };
  const elegibilidad = evaluarElegibilidadAgente(invasivo, conBackOffice);
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("SERVICIO_INVASIVO_NO_DISPONIBLE_EN_CANAL"), true);
  assertEquals(filtrarServiciosElegiblesAgente([invasivo], conBackOffice).length, 0);
});

Deno.test("rechaza un servicio archivado", () => {
  const archivado = { ...base, archivado: true };
  const elegibilidad = evaluarElegibilidadAgente(archivado, config);
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("SERVICIO_ARCHIVADO"), true);
});

Deno.test("rechaza un servicio inactivo", () => {
  const inactivo = { ...base, estado_comercial: "INACTIVO" };
  const elegibilidad = evaluarElegibilidadAgente(inactivo, config);
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("ESTADO_COMERCIAL_INACTIVO"), true);
});

Deno.test("rechaza un servicio sin estado comercial explícito", () => {
  const sinEstado = { ...base, estado_comercial: "" };
  const elegibilidad = evaluarElegibilidadAgente(sinEstado, config);
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("ESTADO_COMERCIAL_NO_CONFIGURADO"), true);
});

Deno.test("rechaza el comodín de agenda", () => {
  const comodin = { ...base, tipo_servicio_especial: "COMODIN_AGENDA" };
  const elegibilidad = evaluarElegibilidadAgente(comodin, config);
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("SERVICIO_ESPECIAL_NO_COMERCIAL"), true);
});

Deno.test("rechaza el servicio cuando la disponibilidad comercial está desactivada", () => {
  const elegibilidad = evaluarElegibilidadAgente(base, { disponibilidad_comercial_activa: false });
  assertEquals(elegibilidad.elegible, false);
  assertEquals(elegibilidad.motivos.includes("DISPONIBILIDAD_COMERCIAL_GLOBAL_DESACTIVADA"), true);
});

Deno.test("mantiene elegible para agenda un servicio sin tarifa cotizable", () => {
  const porDefinir = { ...base, tipo_precio: "POR_DEFINIR", precio: 0 };
  assertEquals(evaluarElegibilidadAgente(porDefinir, config).elegible, true);
});

Deno.test("rechaza un servicio asignado a otra sede", () => {
  const otraSede = { ...base, sede_id: "sede-2" };
  const alcance = evaluarScopeServicio(otraSede, scope);
  assertEquals(alcance.en_scope, false);
  assertEquals(alcance.motivos.includes("SERVICIO_FUERA_DE_SEDE"), true);
});

Deno.test("rechaza un servicio con sede vacía: no es compartido por defecto", () => {
  const sinSede = { ...base, sede_id: "" };
  assertEquals(evaluarScopeServicio(sinSede, scope).en_scope, false);
  assertEquals(evaluarScopeServicio(sinSede, scope).motivos.includes("SERVICIO_FUERA_DE_SEDE"), true);
  assertEquals(evaluarScopeServicio({ ...base, sede_id: null }, scope).en_scope, false);
});

Deno.test("rechaza tenant y empresa distintos", () => {
  const otroTenant = { ...base, tenant_id: "tenant-2" };
  const otraEmpresa = { ...base, empresa_id: "empresa-2" };
  assertEquals(evaluarScopeServicio(otroTenant, scope).motivos.includes("SERVICIO_FUERA_DE_TENANT"), true);
  assertEquals(evaluarScopeServicio(otraEmpresa, scope).motivos.includes("SERVICIO_FUERA_DE_EMPRESA"), true);
  assertEquals(evaluarScopeServicio(base, {}).en_scope, false);
});

Deno.test("selecciona el servicio válido de la sede y no nombra invasivos", () => {
  const invasivo = { ...base, id: "serv-2", nombre: "Cierre de costillas invasivo", is_invasive: true };
  const { coincidentes, nombres_no_elegibles } = seleccionarServicioAgenda({
    servicios: [base, invasivo],
    configServicios: { ...config, mostrar_invasivos: true },
    mensaje: "quiero cierre de costillas",
    scope,
  });
  assertEquals(coincidentes.map((s: any) => s.id), ["serv-1"]);
  assertEquals(nombres_no_elegibles, []);
});

Deno.test("no ofrece disponibilidad cuando la única coincidencia es de otra sede", () => {
  const otraSede = { ...base, sede_id: "sede-2" };
  const { coincidentes } = seleccionarServicioAgenda({
    servicios: [otraSede],
    configServicios: config,
    mensaje: "quiero cierre de costillas",
    scope,
  });
  assertEquals(coincidentes.length, 0);
});

Deno.test("informa el servicio no elegible sin exponer su nombre si es invasivo", () => {
  const invasivo = { ...base, nombre: "Cierre de costillas", is_invasive: true };
  const { coincidentes, nombres_no_elegibles } = seleccionarServicioAgenda({
    servicios: [invasivo],
    configServicios: { ...config, mostrar_invasivos: true },
    mensaje: "quiero cierre de costillas",
    scope,
  });
  assertEquals(coincidentes.length, 0);
  assertEquals(nombres_no_elegibles.length, 0);
});