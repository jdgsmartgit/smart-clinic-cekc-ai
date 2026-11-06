import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Genera un slug URL-friendly a partir de un texto
function generarSlug(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quitar tildes
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

Deno.serve(async (req) => {
  try {
    // Función pública de registro: se usa asServiceRole para crear entidades sin usuario autenticado
    const base44 = createClientFromRequest(req);

    if (req.method !== "POST") {
      return Response.json({ error: "Método no permitido" }, { status: 405 });
    }

    const body = await req.json();
    const { nombre_completo, email, whatsapp, nombre_negocio } = body;

    // Validación mínima
    if (!nombre_completo || !email || !nombre_negocio) {
      return Response.json({ error: "Campos requeridos: nombre_completo, email, nombre_negocio" }, { status: 400 });
    }

    // Zona horaria Colombia — formato ISO yyyy-MM-dd HH:mm
    const now = new Date();
    const bogotaOffset = -5 * 60; // UTC-5
    const localMs = now.getTime() + bogotaOffset * 60 * 1000;
    const localDate = new Date(localMs);
    const pad = (n) => String(n).padStart(2, "0");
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
      const existing = await base44.asServiceRole.entities.Tenant.filter({ slug });
      if (!existing || existing.length === 0) break;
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
    const tenant = await base44.asServiceRole.entities.Tenant.create({
      nombre_clinica: nombre_negocio,
      slug,
      email_contacto: email,
      telefono: whatsapp || "",
      whatsapp: whatsapp || "",
      plan: "Trial",
      estado: "Activo",
      trial_inicio: trialInicio,
      trial_fin: trialFin,
      onboarding_completado: false,
      fecha_creacion: ahora,
      ...auditoria,
    });

    // --- 2. Crear Empresa ---
    const empresa = await base44.asServiceRole.entities.Empresa.create({
      tenant_id: tenant.id,
      nombre: nombre_negocio,
      email,
      telefono: whatsapp || "",
      estado: "Activa",
      ...auditoria,
    });

    // --- 3. Crear Sede Principal ---
    const sede = await base44.asServiceRole.entities.Sede.create({
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      nombre: "Sede Principal",
      estado: "Activa",
      es_principal: true,
      ...auditoria,
    });

    // --- 4. Invitar usuario y crear UsuarioTenant ---
    // Invitar al usuario en la plataforma Base44
    await base44.users.inviteUser(email, "user");

    // Crear el registro UsuarioTenant con rol tenant_admin
    // (user_id se actualiza luego en el primer login vía TenantContext)
    await base44.asServiceRole.entities.UsuarioTenant.create({
      email,
      nombre: nombre_completo,
      whatsapp: whatsapp || "",
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      sede_id: sede.id,
      rol: "admin_tenant",
      activo: true,
      ...auditoria,
    });

    return Response.json({
      success: true,
      message: "Tenant creado exitosamente. Revisa tu correo para activar tu cuenta.",
      tenant_id: tenant.id,
      empresa_id: empresa.id,
      sede_id: sede.id,
      slug,
      trial_fin: trialFin,
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});