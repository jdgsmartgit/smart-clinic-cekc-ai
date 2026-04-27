import { createClient } from 'npm:@base44/sdk@0.8.25';

const base44 = createClient({ appId: Deno.env.get("BASE44_APP_ID") });

Deno.serve(async (req) => {
  try {
    const { accesoId, token, password } = await req.json();

    if (!accesoId || !token || !password) {
      return Response.json({ error: 'Faltan datos requeridos' }, { status: 400 });
    }

    // Re-validar el token por seguridad
    const acceso = await base44.asServiceRole.entities.PortalAcceso.get(accesoId);
    if (!acceso || acceso.token_invitacion !== token) {
      return Response.json({ error: 'Token inválido' }, { status: 403 });
    }
    if (acceso.token_expiracion && new Date() > new Date(acceso.token_expiracion)) {
      return Response.json({ error: 'El enlace ha expirado' }, { status: 410 });
    }

    // Guardar contraseña, activar acceso e invalidar el token
    await base44.asServiceRole.entities.PortalAcceso.update(accesoId, {
      password,
      estado: 'Activo',
      token_invitacion: null,
      token_expiracion: null,
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});