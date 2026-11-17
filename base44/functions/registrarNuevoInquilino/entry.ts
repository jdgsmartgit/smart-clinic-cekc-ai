import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Función pública de autoregistro. Usa asServiceRole porque no hay usuario autenticado,
// por lo que debe defenderse sola: valida entradas, limita la tasa de registros, nunca crea
// una segunda membresía para un correo existente y no expone detalles internos.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITES = { nombre_completo: 120, email: 254, whatsapp: 30, nombre_negocio: 120 };
const VENTANA_MS = 10 * 60 * 1000;
const MAX_REGISTROS_VENTANA = 20;
const MENSAJE_OK = "Si los datos son válidos, recibirás un correo para activar tu cuenta.";

const filas = (r: any): any[] => (Array.isArray(r) ? r : (r?.items ?? []));

// Genera un slug URL-friendly a partir de un texto
function generarSlug(texto: string) {
  const slug = texto
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quitar tildes
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return slug || "clinica";
}

Deno.serve(async (req: Request) => {
  const creados: Array<[string, string]> = [];
  let db: any = null;
  try {
    const base44 = createClientFromRequest(req);

    if (req.method !== "POST") {
      return Response.json({ error: "Método no permitido" }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));
    const nombre_completo = String(body?.nombre_completo ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const whatsapp = String(body?.whatsapp ?? "").trim();
    const nombre_negocio = String(body?.nombre_negocio ?? "").trim();

    // Validación de entradas
    if (!nombre_completo || !email || !nombre_negocio) {
      return Response.json({ error: "Campos requeridos: nombre_completo, email, nombre_negocio" }, { status: 400 });
    }
    if (!EMAIL_RE.test(email)) {
      return Response.json({ error: "Ingresa un correo electrónico válido." }, { status: 400 });
    }
    if (
      nombre_completo.length > LIMITES.nombre_completo || email.length > LIMITES.email ||
      whatsapp.length > LIMITES.whatsapp || nombre_negocio.length > LIMITES.nombre_negocio
    ) {
      return Response.json({ error: "Alguno de los campos supera la longitud permitida." }, { status: 400 });
    }

    db = base44.asServiceRole.entities;

    // Límite global de tasa: frena el registro masivo automatizado.
    const recientes = filas(await db.Tenant.list("-created_date", MAX_REGISTROS_VENTANA + 1));
    const desde = Date.now() - VENTANA_MS;
    const enVentana = recientes.filter((t: any) => new Date(t.created_date).getTime() >= desde).length;
    if (enVentana >= MAX_REGISTROS_VENTANA) {
      return Response.json({ error: "Hay demasiados registros en este momento. Intenta de nuevo en unos minutos." }, { status: 429 });
    }

    // Un correo con membresía existente (activa o no) nunca recibe un segundo tenant:
    // evitaría bloquear a un usuario real (acceso bloqueado con varias membresías activas)
    // y se responde igual que un registro exitoso para no revelar qué correos existen.
    const existentes = filas(await db.UsuarioTenant.filter({ email }, undefined, 1));
    if (existentes.length > 0) {
      return Response.json({ success: true, message: MENSAJE_OK });
    }

    // Zona horaria Colombia — formato ISO yyyy-MM-dd HH:mm
    const now = new Date();
    const bogotaOffset = -5 * 60; // UTC-5
    const localMs = now.getTime() + bogotaOffset * 60 * 1000;
    const localDate = new Date(localMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    const ahora = `${localDate.getUTCFullYear()}-${pad(localDate.getUTCMonth() + 1)}-${pad(localDate.getUTCDate())} ${pad(localDate.getUTCHours())}:${pad(localDate.getUTCMinutes())}`;

    // Calcular fechas del trial (30 días) en formato ISO date
    const fechaFin = new Date(localMs);
    fechaFin.setUTCDate(fechaFin.getUTCDate() + 30);
    const trialInicio = `${localDate.getUTCFullYear()}-${pad(localDate.getUTCMonth() + 1)}-${pad(localDate.getUTCDate())}`;
    const trialFin = `${fechaFin.getUTCFullYear()}-${pad(fechaFin.getUTCMonth() + 1)}-${pad(fechaFin.getUTCDate())}`;

    // --- Generar slug único ---
    const slugBase = generarSlug(nombre_negocio);
    let slug = slugBase;
    let intentos = 0;
    while (intentos < 20) {
      const existing = filas(await db.Tenant.filter({ slug }));
      if (existing.length === 0) break;
      intentos++;
      slug = `${slugBase}-${intentos}`;
    }

    const auditoria = {
      creado_por: email,
      fecha_creacion: ahora,
      modificado_por: email,
      fecha_modificacion: ahora,
    };

    // --- 1. Crear Tenant ---
    const tenant = await db.Tenant.create({
      nombre_clinica: nombre_negocio,
      slug,
      email_contacto: email,
      telefono: whatsapp,
      whatsapp,
      plan: "Trial",
      estado: "Activo",
      trial_inicio: trialInicio,
      trial_fin: trialFin,
      onboarding_completado: false,
      fecha_creacion: ahora,
      ...auditoria,
    });
    creados.push(["Tenant", tenant.id]);

    // --- 2. Crear Empresa ---
    const empresa = await db.Empresa.create({
      tenant_id: tenant.id,
      nombre: nombre_negocio,
      email,
      telefono: whatsapp,
      estado: "Activa",
      ...auditoria,
    });
    creados.push(["Empresa", empresa.id]);

    // --- 3. Crear Sede Principal ---
    const sede = await db.Sede.create({
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      nombre: "Sede Principal",
      estado: "Activa",
      es_principal: true,
      ...auditoria,
    });
    creados.push(["Sede", sede.id]);

    // --- 4. Crear UsuarioTenant (admin_tenant) ---
    // (user_id se actualiza luego en el primer login vía resolverContextoTenant)
    const membresia = await db.UsuarioTenant.create({
      email,
      nombre: nombre_completo,
      telefono: whatsapp,
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      sede_id: sede.id,
      rol: "admin_tenant",
      activo: true,
      ...auditoria,
    });
    creados.push(["UsuarioTenant", membresia.id]);

    // Carrera entre solicitudes simultáneas con el mismo correo: si apareció otra membresía,
    // se revierte esta para no dejar al usuario con dos membresías activas.
    // Se conserva la membresía más antigua (desempate por id) para que una de las solicitudes sí quede registrada.
    const mismas = filas(await db.UsuarioTenant.filter({ email }, undefined, 5));
    const clave = (m: any) => `${new Date(m.created_date).getTime() || 0}:${m.id}`;
    const soyLaPrimera = mismas.every((m: any) => m.id === membresia.id || clave(m) > clave(membresia));
    if (mismas.length > 1 && !soyLaPrimera) {
      await revertir(db, creados);
      return Response.json({ success: true, message: MENSAJE_OK });
    }

    // --- 5. Invitar al usuario en la plataforma Base44 ---
    // Si el usuario ya tiene cuenta, la invitación puede fallar; la membresía ya resuelve su acceso por email.
    try {
      await base44.users.inviteUser(email, "user");
    } catch (inviteError) {
      console.warn("registrarNuevoInquilino: invitación no enviada:", (inviteError as Error)?.message);
    }

    return Response.json({ success: true, message: MENSAJE_OK, trial_fin: trialFin });

  } catch (error) {
    console.error("registrarNuevoInquilino:", error);
    if (db && creados.length) await revertir(db, creados);
    return Response.json({ error: "No fue posible completar el registro. Intenta de nuevo." }, { status: 500 });
  }
});

// Limpieza de mejor esfuerzo, en orden inverso de creación.
async function revertir(db: any, creados: Array<[string, string]>) {
  for (const [entidad, id] of [...creados].reverse()) {
    try {
      await db[entidad].delete(id);
    } catch (e) {
      console.warn(`registrarNuevoInquilino: no se pudo revertir ${entidad} ${id}:`, (e as Error)?.message);
    }
  }
  creados.length = 0;
}
