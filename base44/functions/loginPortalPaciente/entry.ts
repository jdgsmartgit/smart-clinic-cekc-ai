import { createClient } from 'npm:@base44/sdk@0.8.25';

const base44 = createClient({
  appId: Deno.env.get("BASE44_APP_ID"),
});

Deno.serve(async (req) => {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return Response.json({ error: 'Email y contraseña requeridos' }, { status: 400 });
    }

    // Buscar acceso por email
    const accesos = await base44.asServiceRole.entities.PortalAcceso.filter({ patient_email: email });

    if (!accesos || accesos.length === 0) {
      return Response.json({ error: 'Credenciales incorrectas' }, { status: 401 });
    }

    const acceso = accesos[0];

    // Verificar estado
    if (acceso.estado === 'Suspendido' || acceso.estado === 'Bloqueado') {
      return Response.json({ error: 'Tu acceso está suspendido. Contacta a tu asesora.' }, { status: 403 });
    }

    if (acceso.estado === 'Pendiente') {
      return Response.json({ error: 'Tu cuenta aún no ha sido activada. Usa el enlace de invitación.' }, { status: 403 });
    }

    // Verificar contraseña
    if (acceso.password !== password) {
      return Response.json({ error: 'Credenciales incorrectas' }, { status: 401 });
    }

    // Actualizar último acceso
    await base44.asServiceRole.entities.PortalAcceso.update(acceso.id, {
      ultimo_acceso: new Date().toISOString(),
    });

    return Response.json({
      success: true,
      acceso: {
        id: acceso.id,
        patient_id: acceso.patient_id,
        patient_nombre: acceso.patient_nombre,
        patient_email: acceso.patient_email,
        permisos: acceso.permisos || {},
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});