import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ClipboardList, FileSearch, ShieldAlert, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { usePermisos } from "@/lib/PermisosContext";

const RELATIONS = [
  ["Cita", "paciente_id", "Citas"],
  ["ZernioConversacion", "patient_id", "Conversaciones CRM"],
  ["Factura", "cliente_id", "Facturas"],
  ["Consent", "patient_id", "Consentimientos"],
  ["TreatmentPlan", "patient_id", "Planes de tratamiento"],
  ["SessionEvolution", "patient_id", "Evoluciones"],
  ["ClinicalNote", "patient_id", "Notas clínicas"],
  ["MedicalHistory", "patient_id", "Historias médicas"],
  ["InitialAssessment", "patient_id", "Valoraciones iniciales"],
  ["BodyMeasurement", "patient_id", "Mediciones corporales"],
  ["PhotoRecord", "patient_id", "Fotografías"],
  ["InsumoConsumo", "paciente_id", "Consumos de insumos"],
  ["SolicitudReagendamiento", "paciente_id", "Solicitudes de reagendamiento"],
  ["RecomendacionPaciente", "paciente_id", "Recomendaciones"],
  ["NotificacionPaciente", "paciente_id", "Notificaciones"],
  ["MensajeChat", "paciente_id", "Mensajes de chat"],
  ["WeightControlPlan", "patient_id", "Planes de control de peso"],
  ["WeightControlTracking", "patient_id", "Seguimientos de peso"],
];

const valueOrDash = (value) => value === null || value === undefined || value === "" ? "—" : String(value);

function PatientComparison({ patient, counts }) {
  const fields = [
    ["Nombre", patient.full_name || [patient.first_name, patient.last_name].filter(Boolean).join(" ")],
    ["Tipo de documento", patient.document_type],
    ["Número de documento", patient.document_number],
    ["Fecha de nacimiento", patient.birth_date],
    ["Sexo", patient.sex],
    ["Teléfono", patient.phone],
    ["WhatsApp", patient.whatsapp],
    ["Correo", patient.email],
    ["Estado", patient.status],
    ["Relación", patient.estado_relacion],
    ["ID de registro", patient.id],
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 min-w-0">
      <div>
        <h3 className="font-semibold text-slate-900 break-words">{patient.full_name || `${patient.first_name || ""} ${patient.last_name || ""}`}</h3>
        <p className="text-xs text-slate-500 break-all">{patient.id}</p>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-sm font-medium text-slate-800 break-words">{valueOrDash(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="border-t pt-3">
        <p className="text-sm font-semibold text-slate-800 mb-2">Relaciones detectadas</p>
        {counts === undefined ? (
          <p className="text-xs text-slate-500">Calculando referencias…</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {RELATIONS.map(([entity, , label]) => (
              <div key={entity} className="rounded-lg bg-slate-50 px-2 py-2">
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="text-sm font-semibold text-slate-800">{counts[entity] ?? "—"}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function ConsolidacionPacientes() {
  const { tenant, empresa, sede } = useTenant();
  const { hasPermiso, isAdmin, loading: permissionsLoading } = usePermisos();
  const canAccess = isAdmin || hasPermiso("paciente:editar");
  const [selectedAlertId, setSelectedAlertId] = useState("");

  const { data: alerts = [], isLoading, error } = useQuery({
    queryKey: ["patient-integrity-alerts", tenant?.id, empresa?.id, sede?.id],
    enabled: Boolean(tenant?.id && !permissionsLoading && canAccess),
    queryFn: () => base44.entities.AlertaIntegridadPaciente.filter({
      tenant_id: tenant.id,
      estado: { $in: ["ABIERTA", "EN_REVISION"] },
    }, "-last_detected_at", 100),
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const selectedAlert = useMemo(
    () => alerts.find((item) => item.id === selectedAlertId) || alerts[0] || null,
    [alerts, selectedAlertId]
  );

  const patientIds = selectedAlert?.patient_ids || [];
  const { data: patients = [], isLoading: loadingPatients } = useQuery({
    queryKey: ["patient-integrity-candidates", tenant?.id, selectedAlert?.id, patientIds.join("|")],
    enabled: Boolean(tenant?.id && selectedAlert && patientIds.length),
    queryFn: async () => {
      const rows = await Promise.all(patientIds.map(async (id) => {
        const result = await base44.entities.Patient.filter({ id, tenant_id: tenant.id }, "-created_date", 1);
        return Array.isArray(result) ? result[0] || null : result?.items?.[0] || null;
      }));
      return rows.filter(Boolean);
    },
    staleTime: 30000,
  });

  const { data: relationCounts = {}, isLoading: loadingCounts } = useQuery({
    queryKey: ["patient-integrity-relations", tenant?.id, selectedAlert?.id, patientIds.join("|")],
    enabled: Boolean(tenant?.id && selectedAlert && patientIds.length),
    queryFn: async () => {
      const output = {};
      await Promise.all(patientIds.map(async (patientId) => {
        const perEntity = await Promise.all(RELATIONS.map(async ([entity, field]) => {
          try {
            const count = await base44.entities[entity].count({ tenant_id: tenant.id, [field]: patientId });
            return [entity, Number(count || 0)];
          } catch (err) {
            console.warn("No se pudo contar la relación de paciente", entity, err);
            return [entity, null];
          }
        }));
        output[patientId] = Object.fromEntries(perEntity);
      }));
      return output;
    },
    staleTime: 30000,
  });

  if (permissionsLoading) return <div className="p-8 text-sm text-slate-500">Validando permisos…</div>;
  if (!canAccess) return <div className="max-w-2xl mx-auto mt-10 rounded-2xl border border-red-200 bg-red-50 p-6"><h1 className="font-semibold text-red-900">Acceso restringido</h1><p className="text-sm text-red-800 mt-2">Necesitas el permiso de edición de pacientes para revisar y gestionar alertas de integridad.</p></div>;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link to="/Patients" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 mb-3">
            <ArrowLeft className="w-4 h-4" /> Volver a pacientes
          </Link>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Integridad y consolidación de pacientes</h1>
          <p className="text-sm text-slate-500 mt-1">Revisión de identidades ambiguas y trazabilidad de registros relacionados.</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold"><ShieldAlert className="w-4 h-4" /> Consolidación protegida</div>
          <p className="mt-1 text-xs">Esta vista no fusiona ni elimina registros.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5">
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 h-fit">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardList className="w-5 h-5 text-slate-600" />
            <h2 className="font-semibold text-slate-900">Alertas pendientes</h2>
            <span className="ml-auto rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-xs font-semibold">{alerts.length}</span>
          </div>
          {isLoading ? <p className="text-sm text-slate-500 py-4">Cargando alertas…</p> : null}
          {error ? <p className="text-sm text-red-600 py-3">No fue posible cargar las alertas. Verifica permisos y conexión.</p> : null}
          {!isLoading && !error && alerts.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">Sin alertas pendientes</p>
              <p className="text-xs text-slate-500 mt-1">Las nuevas incidencias de identidad aparecerán aquí.</p>
            </div>
          ) : null}
          <div className="space-y-2">
            {alerts.map((alert) => (
              <button key={alert.id} type="button" onClick={() => setSelectedAlertId(alert.id)}
                className={`w-full text-left rounded-xl border p-3 transition-colors ${(selectedAlert?.id === alert.id) ? "border-amber-400 bg-amber-50" : "border-slate-200 hover:bg-slate-50"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-800">{alert.prioridad || "MEDIA"}</span>
                  <span className="text-[11px] text-slate-500">{alert.estado}</span>
                </div>
                <p className="text-sm font-semibold text-slate-800 mt-1">{alert.registros_detectados || alert.patient_ids?.length || 0} registros relacionados</p>
                <p className="text-xs text-slate-500 mt-1">{alert.canal || "Canal no identificado"} · {alert.tipo || "Identidad ambigua"}</p>
                <p className="text-[11px] text-slate-400 mt-1 break-all">{alert.conversacion_id}</p>
              </button>
            ))}
          </div>
        </aside>

        <main className="min-w-0 space-y-4">
          {!selectedAlert ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <FileSearch className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="font-semibold text-slate-700">Selecciona una alerta para revisar los registros</p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="font-semibold text-amber-950">La identidad requiere validación humana</h2>
                    <p className="text-sm text-amber-900 mt-1">{selectedAlert.detalle || "Se detectaron varios registros relacionados con el mismo contacto."}</p>
                    <p className="text-xs text-amber-800 mt-2">Detectada: {selectedAlert.first_detected_at ? new Date(selectedAlert.first_detected_at).toLocaleString() : "—"} · Ocurrencias: {selectedAlert.occurrences || 1}</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-900">Comparación de registros</h2>
                <span className="text-xs text-slate-500">{patients.length} de {patientIds.length} cargados</span>
              </div>
              {loadingPatients ? <p className="text-sm text-slate-500">Cargando registros candidatos…</p> : null}
              {patients.length === 0 && !loadingPatients ? <p className="text-sm text-red-600">No se pudieron recuperar los pacientes asociados. No realices cambios hasta resolver el acceso a los datos.</p> : null}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {patients.map((patient) => (
                  <PatientComparison key={patient.id} patient={patient} counts={loadingCounts ? undefined : relationCounts[patient.id]} />
                ))}
              </div>
              {patients.length > 1 ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 space-y-2">
                  <h3 className="font-semibold text-red-900">No ejecutar una fusión todavía</h3>
                  <p className="text-sm text-red-800">Los registros presentan diferencias en datos de identidad, incluidos los documentos. La coincidencia de teléfono o correo no demuestra por sí sola que pertenezcan a la misma persona.</p>
                  <p className="text-sm text-red-800">Antes de consolidar, el equipo debe verificar el documento original y decidir cuál registro conserva la identidad legal. La fusión debe migrar todas las relaciones y dejar una bitácora reversible.</p>
                </div>
              ) : null}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="font-semibold text-slate-900 mb-2">Cobertura del análisis</h3>
                <p className="text-sm text-slate-600">Se muestran conteos de referencias conocidas en citas, conversaciones, facturación, consentimientos e historia clínica. Un valor “—” indica que la entidad no pudo consultarse; no equivale a cero. La auditoría de relaciones debe ampliarse antes de habilitar una fusión productiva.</p>
                <p className="text-xs text-slate-500 mt-2">Fuente de la alerta: {selectedAlert.source_event_id || "—"} · Tenant: {selectedAlert.tenant_id}</p>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
