import { createClient } from 'npm:@base44/sdk@0.8.25';

const base44 = createClient({ appId: Deno.env.get("BASE44_APP_ID") });

// Entidades permitidas para el portal (solo lectura de datos del paciente)
const ALLOWED_ENTITIES = [
  'Patient', 'Cita', 'Factura', 'NotificacionPaciente', 'RecomendacionPaciente',
  'BodyMeasurement', 'TreatmentPlan', 'SessionEvolution', 'MedicalHistory',
  'InitialAssessment', 'Consent', 'PhotoRecord', 'LifestyleHabits', 'ClinicalNote',
  'MensajeChat', 'CicloMenstrual', 'RegistroDiarioCiclo', 'WeightControlTracking',
  'WeightControlPlan', 'WeightControlAssessment', 'ObesityPhenotypeQuickTest',
  'Membresia', 'PortalAcceso', 'FormularioRespuesta', 'SolicitudReagendamiento'
];

Deno.serve(async (req) => {
  try {
    const { entity, operation, filter, id, data, patientId, accesoId } = await req.json();

    if (!entity || !ALLOWED_ENTITIES.includes(entity)) {
      return Response.json({ error: 'Entidad no permitida' }, { status: 403 });
    }

    // Verificar que el accesoId corresponde a un acceso activo
    if (!accesoId) {
      return Response.json({ error: 'No autenticado' }, { status: 401 });
    }

    const accesos = await base44.asServiceRole.entities.PortalAcceso.filter({ id: accesoId });
    if (!accesos || accesos.length === 0 || accesos[0].estado !== 'Activo') {
      return Response.json({ error: 'Sesión inválida' }, { status: 401 });
    }

    const entityRef = base44.asServiceRole.entities[entity];
    let result;

    if (operation === 'filter') {
      result = await entityRef.filter(filter || {});
    } else if (operation === 'get' && id) {
      result = await entityRef.get(id);
    } else if (operation === 'list') {
      result = await entityRef.list();
    } else if (operation === 'create' && data) {
      result = await entityRef.create(data);
    } else if (operation === 'update' && id && data) {
      result = await entityRef.update(id, data);
    } else {
      return Response.json({ error: 'Operación no válida' }, { status: 400 });
    }

    return Response.json({ result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});