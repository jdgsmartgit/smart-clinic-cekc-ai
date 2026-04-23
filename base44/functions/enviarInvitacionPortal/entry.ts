import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { accesoId, patientEmail, patientNombre, portalUrl } = await req.json();

    if (!accesoId || !patientEmail) {
      return Response.json({ error: 'Faltan datos requeridos' }, { status: 400 });
    }

    await base44.asServiceRole.integrations.Core.SendEmail({
      to: patientEmail,
      subject: "Acceso a tu Portal de Paciente - Smart Clinic",
      body: `Hola ${patientNombre || 'paciente'},\n\nTe damos la bienvenida al Portal de Pacientes de Smart Clinic.\n\nPuedes acceder a tu portal en el siguiente enlace:\n${portalUrl}/portal\n\nEn el portal podrás:\n- Consultar tus citas agendadas\n- Ver tu evolución y medidas corporales\n- Revisar tus recomendaciones personalizadas\n- Comunicarte con tu asesora\n- Y mucho más\n\nSi tienes alguna pregunta, no dudes en contactarnos.\n\nSaludos,\nEquipo Smart Clinic`
    });

    await base44.asServiceRole.entities.PortalAcceso.update(accesoId, {
      invitacion_enviada: true,
      fecha_invitacion: new Date().toISOString(),
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});