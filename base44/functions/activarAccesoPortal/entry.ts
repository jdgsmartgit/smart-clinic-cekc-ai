import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { accesoId, token, password } = await req.json();

    if (!accesoId || !token) {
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

    // Activar acceso e invalidar el token
    const updateData = {
      estado: 'Activo',
      token_invitacion: null,
      token_expiracion: null,
    };
    if (password) updateData.password = password;

    await base44.asServiceRole.entities.PortalAcceso.update(accesoId, updateData);

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});