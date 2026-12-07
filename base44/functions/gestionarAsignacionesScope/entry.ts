import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { filas, resolverAcceso } from "../../shared/tenantScope.ts";
import {
  crearAsignacionServicioSede,
  crearAsignacionUsuarioSede,
  validarAsignacionServicioSede,
  validarAsignacionUsuarioSede,
} from "../../shared/asignacionesScope.ts";

const fail = (status: number, error: string, code: string) => Response.json({ error, code }, { status });

function fechaHoraRegionalLocal(zona: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date()).replace(" ", "T").slice(0, 16);
}

async function zonaDelTenant(db: any, tenantId: string): Promise<string> {
  if (!tenantId) return "America/Bogota";
  const rows = filas(await db.ConfiguracionRegional.filter({ tenant_id: tenantId }, undefined, 1));
  const zona = String(rows[0]?.zona_horaria || "America/Bogota");
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona }).format(new Date());
    return zona;
  } catch {
    return "America/Bogota";
  }
}

// Endpoint estructural del Lote 1B: valida y crea asignaciones explícitas
// servicio↔sede y membresía↔sede. No otorga acceso por sí mismo y ningún
// consumidor (agenda, catálogo, CRM, POS) lo utiliza todavía.
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return fail(405, "Método no permitido.", "METHOD_NOT_ALLOWED");
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return fail(401, "Autenticación requerida.", "AUTH_REQUIRED");

    const db = base44.asServiceRole.entities;
    const acceso = await resolverAcceso(db, user);
    if (acceso.error) return Response.json(acceso.error.body, { status: acceso.error.status });

    const body = await req.json().catch(() => ({}));
    const accion = String(body?.accion || "").trim();
    const entrada = body?.asignacion && typeof body.asignacion === "object" ? body.asignacion : {};

    if (accion === "servicioSede.validar") {
      const r = await validarAsignacionServicioSede(db, acceso, entrada);
      if (!r.ok) return fail(r.status, r.error, r.code);
      return Response.json({
        success: true,
        valido: true,
        servicio_id: r.value.servicio.id,
        sede_id: r.value.sede_id,
        alcance_servicio: r.value.alcance,
      });
    }

    if (accion === "usuarioTenantSede.validar") {
      const r = await validarAsignacionUsuarioSede(db, acceso, entrada);
      if (!r.ok) return fail(r.status, r.error, r.code);
      return Response.json({
        success: true,
        valido: true,
        usuario_tenant_id: r.value.membership.id,
        sede_id: r.value.sede_id,
      });
    }

    const tenantId = String(acceso.membership?.tenant_id || "");
    const auditoria = {
      actor: String(user.email || user.id),
      fecha: fechaHoraRegionalLocal(await zonaDelTenant(db, tenantId)),
    };

    if (accion === "servicioSede.crear") {
      const r = await crearAsignacionServicioSede(db, acceso, entrada, auditoria);
      if (!r.ok) return fail(r.status, r.error, r.code);
      return Response.json({ success: true, asignacion: r.value });
    }

    if (accion === "usuarioTenantSede.crear") {
      const r = await crearAsignacionUsuarioSede(db, acceso, entrada, auditoria);
      if (!r.ok) return fail(r.status, r.error, r.code);
      return Response.json({ success: true, asignacion: r.value });
    }

    return fail(400, "Acción no admitida.", "ACTION_UNSUPPORTED");
  } catch (error: any) {
    console.error("[gestionarAsignacionesScope]", error);
    return fail(500, "No fue posible procesar la asignación.", "ASSIGNMENT_FAILED");
  }
}