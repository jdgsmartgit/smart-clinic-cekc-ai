import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  UserRound, Phone, Mail, CalendarDays, ClipboardList, Ruler, HeartPulse,
  Stethoscope, StickyNote, Wallet, Loader2, AlertTriangle, Activity, FileText
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription
} from "@/components/ui/sheet";

const TABS = [
  { id: "general", label: "General", icon: UserRound },
  { id: "medical", label: "Historia clínica", icon: HeartPulse },
  { id: "assessment", label: "Valoración", icon: ClipboardList },
  { id: "measurements", label: "Medidas", icon: Ruler },
  { id: "treatments", label: "Tratamientos", icon: Stethoscope },
  { id: "agenda", label: "Agenda", icon: CalendarDays },
  { id: "notes", label: "Notas", icon: StickyNote },
  { id: "account", label: "Cuenta", icon: Wallet },
];

function Field({ label, value, alert = false }) {
  if (value === undefined || value === null || value === "") return null;
  const display = Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value);
  if (!display) return null;
  return (
    <div className={`min-w-0 rounded-lg border p-3 ${alert ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-white"}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 whitespace-pre-wrap break-words text-sm ${alert ? "font-medium text-amber-800" : "text-slate-800"}`}>{display}</p>
    </div>
  );
}

function SectionCard({ title, icon: Icon, children, count }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
      <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
        <Icon className="h-4 w-4 text-teal-700" />
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {count !== undefined && <span className="ml-auto rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">{count}</span>}
      </div>
      <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function EmptyState({ children = "No hay información registrada en esta sección." }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">{children}</div>;
}

function dateLabel(value) {
  if (!value) return "Sin fecha";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" });
}

export default function PatientQuickViewSheet({ open, onOpenChange, patientId, patientName, invoice }) {
  const [activeTab, setActiveTab] = useState("general");
  const { config: regionalConfig } = useRegional();
  const money = (value) => fmtMonto(value || 0, regionalConfig);

  const { data: patient, isLoading: loadingPatient, error: patientError } = useQuery({
    queryKey: ["patient_quick_view", patientId],
    queryFn: () => base44.entities.Patient.get(patientId),
    enabled: open && !!patientId,
    staleTime: 30_000,
  });
  const { data: medicalHistory } = useQuery({
    queryKey: ["patient_quick_view_medical", patientId],
    queryFn: () => base44.entities.MedicalHistory.filter({ patient_id: patientId }).then(rows => rows?.[0] || null),
    enabled: open && !!patientId,
    staleTime: 30_000,
  });
  const { data: assessment } = useQuery({
    queryKey: ["patient_quick_view_assessment", patientId],
    queryFn: () => base44.entities.InitialAssessment.filter({ patient_id: patientId }).then(rows => rows?.[0] || null),
    enabled: open && !!patientId,
    staleTime: 30_000,
  });
  const { data: measurements = [] } = useQuery({
    queryKey: ["patient_quick_view_measurements", patientId],
    queryFn: () => base44.entities.BodyMeasurement.filter({ patient_id: patientId }, "-measurement_date"),
    enabled: open && !!patientId && activeTab === "measurements",
    staleTime: 30_000,
  });
  const { data: treatments = [] } = useQuery({
    queryKey: ["patient_quick_view_treatments", patientId],
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: patientId }, "-created_date")
      .then((rows) => (rows || []).filter((t) => !t.is_invasive)),
    enabled: open && !!patientId && activeTab === "treatments",
    staleTime: 30_000,
  });
  const { data: appointments = [] } = useQuery({
    queryKey: ["patient_quick_view_appointments", patientId],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patientId }, "-fecha"),
    enabled: open && !!patientId && activeTab === "agenda",
    staleTime: 30_000,
  });
  const { data: notes = [] } = useQuery({
    queryKey: ["patient_quick_view_notes", patientId],
    queryFn: () => base44.entities.ClinicalNote.filter({ patient_id: patientId }, "-note_date"),
    enabled: open && !!patientId && activeTab === "notes",
    staleTime: 30_000,
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ["patient_quick_view_invoices", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }),
    enabled: open && !!patientId && activeTab === "account",
    staleTime: 30_000,
  });

  const sortedAppointments = [...appointments].sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
  const totalBilled = invoices.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const totalBalance = invoices.reduce((sum, item) => sum + Math.max(0, Number(item.saldo ?? item.total) || 0), 0);
  const totalPaid = invoices.reduce((sum, item) => sum + Math.max(0, (Number(item.total) || 0) - (Number(item.saldo ?? item.total) || 0)), 0);
  const fullName = patient ? [patient.first_name, patient.last_name].filter(Boolean).join(" ") : patientName;
  const age = patient?.birth_date ? Math.max(0, Math.floor((Date.now() - new Date(`${patient.birth_date}T12:00:00`).getTime()) / 31557600000)) : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <SheetHeader className="shrink-0 border-b border-slate-200 bg-white px-5 pb-4 pt-6 pr-12 text-left">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-50 text-teal-700">
              {patient?.profile_photo
                ? <img src={patient.profile_photo} alt="" className="h-full w-full object-cover" />
                : <UserRound className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <SheetTitle className="truncate text-lg">{fullName || "Información del paciente"}</SheetTitle>
              <SheetDescription className="mt-1">
                {patient?.document_type && patient?.document_number ? `${patient.document_type} · ${patient.document_number}` : "Consulta rápida del paciente"}
                {patient?.status ? ` · ${patient.status}` : ""}
              </SheetDescription>
              <p className="mt-1 text-xs text-slate-400">Vista de consulta · sin edición de datos clínicos</p>
            </div>
          </div>
        </SheetHeader>

        {!patientId ? (
          <div className="p-6"><EmptyState>No hay un paciente asociado a esta factura.</EmptyState></div>
        ) : loadingPatient ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Cargando información del paciente…</div>
        ) : patientError || !patient ? (
          <div className="p-6"><EmptyState>No fue posible consultar este paciente con los permisos disponibles.</EmptyState></div>
        ) : (
          <>
            <nav className="shrink-0 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2">
              <div className="flex min-w-max gap-1">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button key={id} type="button" onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${activeTab === id ? "bg-teal-700 text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-teal-700"}`}>
                    <Icon className="h-3.5 w-3.5" />{label}
                  </button>
                ))}
              </div>
            </nav>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white p-4 sm:p-5">
              {activeTab === "general" && (
                <div className="space-y-4">
                  <SectionCard title="Datos personales" icon={UserRound}>
                    <Field label="Documento" value={[patient.document_type, patient.document_number].filter(Boolean).join(" ")} />
                    <Field label="Fecha de nacimiento" value={dateLabel(patient.birth_date)} />
                    <Field label="Edad" value={age === null ? "" : `${age} años`} />
                    <Field label="Sexo" value={patient.sex} />
                    <Field label="Teléfono" value={patient.phone} />
                    <Field label="WhatsApp" value={patient.whatsapp} />
                    <Field label="Correo electrónico" value={patient.email} />
                    <Field label="Ocupación" value={patient.occupation} />
                    <Field label="Dirección" value={patient.address} />
                    <Field label="Estado civil" value={patient.marital_status} />
                    <Field label="EPS" value={patient.eps} />
                    <Field label="IPS" value={patient.ips} />
                  </SectionCard>
                  <SectionCard title="Contacto de emergencia" icon={Phone}>
                    <Field label="Nombre" value={patient.emergency_contact_name} />
                    <Field label="Parentesco" value={patient.emergency_contact_relationship} />
                    <Field label="Teléfono" value={patient.emergency_contact_phone} />
                  </SectionCard>
                  {patient.nota && <SectionCard title="Observaciones del paciente" icon={FileText}><Field label="Nota" value={patient.nota} /></SectionCard>}
                </div>
              )}

              {activeTab === "medical" && (
                medicalHistory ? <div className="space-y-4">
                  <SectionCard title="Antecedentes y alertas" icon={HeartPulse}>
                    <Field label="Patologías" value={medicalHistory.pathologies} alert={(medicalHistory.pathologies || []).length > 0} />
                    <Field label="Notas sobre patologías" value={medicalHistory.pathologies_notes} alert />
                    <Field label="Alergias" value={medicalHistory.allergies} alert={!!medicalHistory.allergies} />
                    <Field label="Medicamentos actuales" value={medicalHistory.current_medications} />
                    <Field label="Antecedentes quirúrgicos" value={medicalHistory.surgical_history} />
                    <Field label="Embarazo / lactancia" value={medicalHistory.pregnancy_lactation} alert={["Embarazo", "Lactancia"].includes(medicalHistory.pregnancy_lactation)} />
                    <Field label="Marcapasos" value={medicalHistory.has_pacemaker ? "Sí" : "No"} alert={!!medicalHistory.has_pacemaker} />
                    <Field label="Prótesis metálica" value={medicalHistory.has_metal_prosthesis ? "Sí" : "No"} alert={!!medicalHistory.has_metal_prosthesis} />
                    <Field label="Antecedentes estéticos" value={medicalHistory.previous_aesthetic_history} />
                    <Field label="Observaciones clínicas" value={medicalHistory.clinical_observations} alert />
                  </SectionCard>
                  <p className="flex items-start gap-2 text-xs text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Revisar los antecedentes y las alertas clínicas antes de realizar un tratamiento.</p>
                </div> : <EmptyState>El paciente no tiene historia clínica registrada.</EmptyState>
              )}

              {activeTab === "assessment" && (
                assessment ? <div className="space-y-4">
                  <SectionCard title="Valoración inicial" icon={ClipboardList}>
                    <Field label="Fecha" value={dateLabel(assessment.assessment_date)} />
                    <Field label="Profesional" value={assessment.professional_name} />
                    <Field label="Motivo de consulta" value={assessment.consultation_reason} />
                    <Field label="Expectativas" value={assessment.patient_expectation} />
                    <Field label="Tipo de piel" value={assessment.skin_type} />
                    <Field label="Biotipo corporal" value={assessment.body_biotype} />
                    <Field label="Zonas a tratar" value={assessment.treatment_areas} />
                    <Field label="Diagnóstico estético" value={assessment.aesthetic_diagnosis} />
                    <Field label="Evaluación profesional" value={assessment.professional_evaluation} />
                    <Field label="Contraindicaciones" value={assessment.contraindications} alert={!!assessment.contraindications} />
                    <Field label="Recomendaciones iniciales" value={assessment.initial_recommendations} />
                  </SectionCard>
                </div> : <EmptyState>No hay valoración inicial registrada.</EmptyState>
              )}

              {activeTab === "measurements" && (
                measurements.length ? <div className="space-y-3">
                  {measurements.map((item) => <SectionCard key={item.id} title={`Medición · ${dateLabel(item.measurement_date)}`} icon={Ruler}>
                    <Field label="Peso" value={item.weight != null ? `${item.weight} kg` : ""} />
                    <Field label="Talla" value={item.height != null ? `${item.height} cm` : ""} />
                    <Field label="% grasa corporal" value={item.body_fat_percentage != null ? `${item.body_fat_percentage}%` : ""} />
                    <Field label="% masa muscular" value={item.muscle_mass_percentage != null ? `${item.muscle_mass_percentage}%` : ""} />
                    <Field label="% agua" value={item.water_percentage != null ? `${item.water_percentage}%` : ""} />
                    <Field label="Abdomen alto" value={item.abdomen_high != null ? `${item.abdomen_high} cm` : ""} />
                    <Field label="Abdomen medio" value={item.abdomen_mid != null ? `${item.abdomen_mid} cm` : ""} />
                    <Field label="Abdomen bajo" value={item.abdomen_low != null ? `${item.abdomen_low} cm` : ""} />
                    <Field label="Cadera" value={item.hip != null ? `${item.hip} cm` : ""} />
                    <Field label="Observaciones" value={item.observations} />
                  </SectionCard>)}
                </div> : <EmptyState>No hay mediciones corporales registradas.</EmptyState>
              )}

              {activeTab === "treatments" && (
                treatments.length ? <div className="space-y-3">
                  {treatments.map((item) => <SectionCard key={item.id} title={item.treatment_name || "Tratamiento"} icon={Stethoscope}>
                    <Field label="Tipo" value={item.treatment_type} />
                    <Field label="Estado" value={item.status} />
                    <Field label="Sesiones completadas" value={`${item.completed_sessions || 0} / ${item.total_sessions || 0}`} />
                    <Field label="Fecha de inicio" value={dateLabel(item.start_date)} />
                    <Field label="Fecha de finalización" value={dateLabel(item.end_date)} />
                    <Field label="Profesional responsable" value={item.responsible_professional} />
                    <Field label="Objetivo" value={item.objective} />
                    <Field label="Frecuencia" value={item.frequency} />
                    <Field label="Equipos" value={item.equipment_used} />
                    <Field label="Productos" value={item.products_used} />
                    <Field label="Recomendaciones en casa" value={item.home_recommendations} />
                  </SectionCard>)}
                </div> : <EmptyState>No hay planes de tratamiento registrados.</EmptyState>
              )}

              {activeTab === "agenda" && (
                sortedAppointments.length ? <div className="space-y-3">
                  {sortedAppointments.map((item) => <div key={item.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><p className="font-semibold text-slate-800">{item.servicio || "Cita"}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(item.fecha)} · {item.hora || "Hora no definida"}</p></div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{item.estado || "Sin estado"}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
                      {item.profesional && <p>Profesional: {item.profesional}</p>}
                      {item.duracion && <p>Duración: {item.duracion}</p>}
                      {item.numero_sesion && <p>Sesión: {item.numero_sesion}</p>}
                    </div>
                  </div>)}
                </div> : <EmptyState>No hay citas registradas para este paciente.</EmptyState>
              )}

              {activeTab === "notes" && (
                notes.length ? <div className="space-y-3">
                  {notes.map((item) => <div key={item.id} className={`rounded-xl border p-3 ${item.is_alert || item.note_type === "Alerta importante" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">{item.note_type || "Nota clínica"}</p>
                      <span className="shrink-0 text-xs text-slate-500">{dateLabel(item.note_date)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.content}</p>
                    {item.professional_name && <p className="mt-2 text-xs text-slate-500">Profesional: {item.professional_name}</p>}
                  </div>)}
                </div> : <EmptyState>No hay notas clínicas registradas.</EmptyState>
              )}

              {activeTab === "account" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-xs text-slate-500">Total facturado</p><p className="mt-1 text-base font-bold text-slate-800">{money(totalBilled)}</p></div>
                    <div className="rounded-xl border border-slate-100 bg-green-50 p-3"><p className="text-xs text-green-700">Total abonado</p><p className="mt-1 text-base font-bold text-green-800">{money(totalPaid)}</p></div>
                    <div className={`rounded-xl border p-3 ${totalBalance > 0 ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-slate-50"}`}><p className="text-xs text-slate-500">Saldo pendiente</p><p className="mt-1 text-base font-bold text-slate-800">{money(totalBalance)}</p></div>
                  </div>
                  {invoices.length ? <div className="space-y-2">
                    {invoices.slice().sort((a, b) => String(b.fecha_venta || b.fecha_creacion || "").localeCompare(String(a.fecha_venta || a.fecha_creacion || ""))).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                      <div><p className="font-semibold text-slate-800">{item.numero || "Factura"}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(item.fecha_venta || item.fecha_creacion)} · {item.estado_factura || "Sin estado"} · {item.estado_pago || "Pago pendiente"}</p></div>
                      <div className="text-right"><p className="font-semibold text-slate-800">{money(item.total)}</p><p className="text-xs text-slate-500">Saldo: {money(item.saldo ?? item.total)}</p></div>
                    </div>)}
                  </div> : <EmptyState>No hay facturas asociadas al paciente.</EmptyState>}
                </div>
              )}
            </div>
            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Factura relacionada: <span className="font-semibold text-slate-700">{invoice?.numero || "—"}</span>. Los datos se muestran en modo consulta; para editar, abre el perfil completo del paciente.</p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}