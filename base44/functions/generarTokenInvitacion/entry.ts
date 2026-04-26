import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { accesoId } = await req.json();
    if (!accesoId) {
      return Response.json({ error: 'Falta accesoId' }, { status: 400 });
    }

    // Generar token único (32 bytes en hex)
    const tokenBytes = new Uint8Array(32);
    crypto.getRandomValues(tokenBytes);
    const token = Array.from(tokenBytes).map(b => b.toString(16).padStart(2, '0')).join('');

    // Expiración: 7 días
    const expiracion = new Date();
    expiracion.setDate(expiracion.getDate() + 7);

    await base44.asServiceRole.entities.PortalAcceso.update(accesoId, {
      token_invitacion: token,
      token_expiracion: expiracion.toISOString(),
    });

    return Response.json({ token, expiracion: expiracion.toISOString() });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});