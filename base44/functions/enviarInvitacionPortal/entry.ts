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
  <h2 style="color: #2d3748;">¡Bienvenida, ${patientNombre || 'Paciente'}! 🌸</h2>
  <p style="color: #4a5568; line-height: 1.6;">
    Te invitamos a activar tu acceso al <strong>Portal de Pacientes de Smart Clinic</strong>, 
    donde podrás ver tus citas, evolución, recomendaciones y mucho más.
  </p>

  <p style="color: #2d3748; font-weight: bold; margin-bottom: 8px;">Para acceder, sigue estos sencillos pasos:</p>

  <div style="background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 16px; margin-bottom: 12px;">
    <p style="margin: 0; color: #92400e;"><strong>Paso 1 —</strong> Haz clic en el botón de abajo para activar tu invitación:</p>
  </div>

  <div style="text-align: center; margin: 16px 0 24px 0;">
    <a href="${linkAcceso}" 
       style="background: #f59e0b; color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-size: 16px; font-weight: bold; display: inline-block;">
      1️⃣ Activar mi invitación
    </a>
    <p style="color: #9ca3af; font-size: 12px; margin-top: 8px;">⏳ Este enlace expira en 7 días</p>
  </div>

  <div style="background: #e0f2f1; border: 1px solid #99f6e4; border-radius: 8px; padding: 16px; margin-bottom: 12px;">
    <p style="margin: 0; color: #134e4a;"><strong>Paso 2 —</strong> Recibirás otro correo de Smart Clinic para <strong>crear tu contraseña</strong>. Revisa también tu carpeta de spam.</p>
  </div>

  <div style="background: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
    <p style="margin: 0; color: #14532d;"><strong>Paso 3 —</strong> Una vez creada tu contraseña, ingresa al portal con tu correo <strong>${patientEmail}</strong> y la clave que tú misma configuraste.</p>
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