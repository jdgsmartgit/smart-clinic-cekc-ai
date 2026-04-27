import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { accesoId, patientEmail, patientNombre, portalUrl, invitationUrl } = await req.json();
    const linkAcceso = invitationUrl || (portalUrl ? `${portalUrl}/portal` : '/portal');

    if (!accesoId || !patientEmail) {
      return Response.json({ error: 'Faltan datos requeridos' }, { status: 400 });
    }

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

    const emailBody = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #f8e8ee, #e0f2f1); padding: 30px; border-radius: 12px; text-align: center; margin-bottom: 24px;">
    <h1 style="color: #2d3748; margin: 0; font-size: 24px;">Smart Clinic</h1>
    <p style="color: #4a5568; margin: 8px 0 0 0;">Portal de Pacientes</p>
  </div>
  <h2 style="color: #2d3748;">¡Bienvenido/a, ${patientNombre || 'Paciente'}!</h2>
  <p style="color: #4a5568; line-height: 1.6;">
    Te damos la bienvenida al <strong>Portal de Pacientes de Smart Clinic</strong>. 
    A partir de ahora puedes acceder a toda tu información de salud y estética en un solo lugar.
  </p>
  <div style="background: #f7fafc; border-radius: 8px; padding: 20px; margin: 24px 0;">
    <p style="color: #4a5568; margin: 0 0 12px 0; font-weight: bold;">En el portal encontrarás:</p>
    <ul style="color: #4a5568; line-height: 2; margin: 0; padding-left: 20px;">
      <li>📅 Tus citas agendadas</li>
      <li>📊 Tu evolución y medidas corporales</li>
      <li>💬 Chat con tu asesora</li>
      <li>📋 Recomendaciones personalizadas</li>
      <li>🧾 Estado de cuenta</li>
    </ul>
  </div>
  <div style="text-align: center; margin: 32px 0;">
    <a href="${linkAcceso}" 
       style="background: #38b2ac; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-size: 16px; font-weight: bold; display: inline-block;">
      Activar mi acceso al Portal
    </a>
  </div>
  <p style="color: #718096; font-size: 12px; text-align: center; margin-top: 8px;">
    ⏳ Este enlace expira en 7 días
  </p>
  </div>
  <p style="color: #718096; font-size: 13px; text-align: center;">
    Si tienes alguna pregunta, no dudes en contactarnos.<br/>
    <strong>Equipo Smart Clinic</strong>
  </p>
</div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "Smart Clinic <onboarding@resend.dev>",
        to: [patientEmail],
        subject: "¡Acceso a tu Portal de Paciente - Smart Clinic!",
        html: emailBody
      })
    });

    if (!resendRes.ok) {
      const err = await resendRes.json();
      throw new Error(err.message || "Error enviando email con Resend");
    }

    await base44.asServiceRole.entities.PortalAcceso.update(accesoId, {
      invitacion_enviada: true,
      fecha_invitacion: new Date().toISOString(),
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});