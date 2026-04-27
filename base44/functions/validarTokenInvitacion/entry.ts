import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { token } = await req.json();

    if (!token) {
      return Response.json({ error: 'Token requerido' }, { status: 400 });
    }

    // Buscar acceso con este token usando service role (no requiere usuario autenticado)
    const accesos = await base44.asServiceRole.entities.PortalAcceso.filter({ token_invitacion: token });

    if (!accesos || accesos.length === 0) {
      return Response.json({ error: 'Token inválido o no encontrado' }, { status: 404 });
    }

    const acceso = accesos[0];

    if (acceso.token_expiracion && new Date() > new Date(acceso.token_expiracion)) {
      return Response.json({ error: 'El enlace de invitación ha expirado' }, { status: 410 });
    }

    return Response.json({
      valid: true,
      accesoId: acceso.id,
      patient_nombre: acceso.patient_nombre,
      patient_email: acceso.patient_email,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});