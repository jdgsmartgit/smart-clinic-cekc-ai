import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { User, Calendar, Receipt, FileText, Heart, ChevronDown, ChevronUp, ShoppingCart } from "lucide-react";
import VentaDialog from "./VentaDialog";

function Section({ icon: Icon, title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-100 last:border-0">
      <button
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <Icon className="w-3.5 h-3.5 text-teal-500 shrink-0" />
          <span className="text-xs font-semibold text-slate-700">{title}</span>
        </div>
        {open ? <ChevronUp className="w-3 h-3 text-slate-400" /> : <ChevronDown className="w-3 h-3 text-slate-400" />}
      </button>
      {open && <div className="px-4 pb-3">{children}</div>}
    </div>
  );
}

function Row({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex flex-col py-0.5">
      <span className="text-[10px] text-slate-400 uppercase tracking-wide">{label}</span>
      <span className="text-xs text-slate-700">{value}</span>
    </div>
  );
}

export default function PatientInfoPanel({ patientId }) {
  const [ventaOpen, setVentaOpen] = useState(false);
  const { data: patient } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => base44.entities.Patient.filter({ id: patientId }).then(r => r[0]),
    enabled: !!patientId,
  });

  const { data: historia } = useQuery({
    queryKey: ["medicalHistory", patientId],
    queryFn: () => base44.entities.MedicalHistory.filter({ patient_id: patientId }).then(r => r[0]),
    enabled: !!patientId,
  });

  const { data: citas = [] } = useQuery({
    queryKey: ["citas_panel", patientId],
    queryFn: () => base44.entities.Cita.filter({ paciente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: facturas = [] } = useQuery({
    queryKey: ["facturas_panel", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }),
    enabled: !!patientId,
  });

  const { data: planes = [] } = useQuery({
    queryKey: ["planes_panel", patientId],
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: patientId }),
    enabled: !!patientId,
  });

  const citasProximas = [...citas]
    .filter(c => c.estado !== "Cancelada")
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, 5);

  const facturasRecientes = [...facturas]
    .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
    .slice(0, 5);

  const totalDeuda = facturas.reduce((s, f) => s + (f.saldo || 0), 0);

  if (!patient) return (
    <div className="flex-1 flex items-center justify-center text-xs text-slate-400 p-4">
      Cargando información...
    </div>
  );

  return (
    <>
    <div className="w-72 flex flex-col border-l border-slate-100 bg-white overflow-y-auto h-full shrink-0">
      {/* Header paciente */}
      <div className="px-4 py-3 bg-gradient-to-br from-teal-50 to-rose-50 border-b border-slate-100 shrink-0">
        <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center mb-2">
          <span className="text-teal-700 font-bold text-sm">
            {patient.first_name?.[0]}{patient.last_name?.[0]}
          </span>
        </div>
        <p className="text-sm font-bold text-slate-800 leading-tight">{patient.first_name} {patient.last_name}</p>
        <p className="text-[11px] text-slate-500">{patient.email}</p>
        <span className={`mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full font-medium ${
          patient.status === "Activo" ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-600"
        }`}>{patient.status}</span>
        <button
          onClick={() => setVentaOpen(true)}
          className="mt-2 w-full flex items-center justify-center gap-1.5 bg-teal-500 hover:bg-teal-600 text-white text-xs font-semibold py-2 px-3 rounded-xl transition-colors"
        >
          <ShoppingCart className="w-3.5 h-3.5" /> Vender
        </button>
      </div>

      {/* Datos personales */}
      <Section icon={User} title="Datos Personales" defaultOpen={true}>
        <div className="space-y-1.5 mt-1">
          <Row label="Documento" value={patient.document_type && patient.document_number ? `${patient.document_type} ${patient.document_number}` : null} />
          <Row label="Teléfono" value={patient.phone} />
          <Row label="WhatsApp" value={patient.whatsapp} />
          <Row label="Dirección" value={patient.address} />
          <Row label="Ocupación" value={patient.occupation} />
          <Row label="EPS" value={patient.eps} />
          <Row label="Contacto emergencia" value={patient.emergency_contact_name ? `${patient.emergency_contact_name} (${patient.emergency_contact_phone})` : null} />
          {patient.nota && (
            <div className="mt-2 p-2 bg-amber-50 rounded-lg">
              <p className="text-[10px] text-amber-700 font-medium mb-0.5">Nota</p>
              <p className="text-[11px] text-amber-800">{patient.nota}</p>
            </div>
          )}
        </div>
      </Section>

      {/* Historia clínica */}
      <Section icon={Heart} title="Historia Clínica">
        {historia ? (
          <div className="space-y-1.5 mt-1">
            {historia.pathologies?.length > 0 && (
              <div>
                <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Patologías</p>
                <div className="flex flex-wrap gap-1">
                  {historia.pathologies.map(p => (
                    <span key={p} className="text-[10px] bg-rose-50 text-rose-600 px-1.5 py-0.5 rounded-full">{p}</span>
                  ))}
                </div>
              </div>
            )}
            <Row label="Alergias" value={historia.allergies} />
            <Row label="Medicamentos actuales" value={historia.current_medications} />
            <Row label="Cirugías previas" value={historia.surgical_history} />
            {historia.has_pacemaker && <p className="text-[11px] text-amber-600 font-medium">⚠️ Tiene marcapasos</p>}
            {historia.has_metal_prosthesis && <p className="text-[11px] text-amber-600 font-medium">⚠️ Prótesis metálicas</p>}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 mt-1">Sin historia registrada</p>
        )}
      </Section>

      {/* Tratamientos */}
      <Section icon={FileText} title={`Tratamientos (${planes.length})`}>
        {planes.length === 0 ? (
          <p className="text-[11px] text-slate-400 mt-1">Sin planes de tratamiento</p>
        ) : (
          <div className="space-y-2 mt-1">
            {planes.map(p => (
              <div key={p.id} className="p-2 bg-slate-50 rounded-lg">
                <p className="text-[11px] font-semibold text-slate-700 leading-tight">{p.treatment_name}</p>
                <p className="text-[10px] text-slate-500">{p.treatment_type}</p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-slate-400">Sesiones: {p.completed_sessions || 0}/{p.total_sessions || "—"}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                    p.status === "Activo" ? "bg-teal-100 text-teal-700" :
                    p.status === "Completado" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"
                  }`}>{p.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Citas */}
      <Section icon={Calendar} title={`Citas (${citas.length})`}>
        {citasProximas.length === 0 ? (
          <p className="text-[11px] text-slate-400 mt-1">Sin citas registradas</p>
        ) : (
          <div className="space-y-2 mt-1">
            {citasProximas.map(c => (
              <div key={c.id} className="p-2 bg-slate-50 rounded-lg">
                <p className="text-[11px] font-medium text-slate-700">{c.servicio || "Cita"}</p>
                <p className="text-[10px] text-slate-500">
                  {c.fecha ? format(new Date(c.fecha + "T12:00:00"), "d MMM yyyy", { locale: es }) : "—"} · {c.hora}
                </p>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                  c.estado === "Completada" ? "bg-green-100 text-green-700" :
                  c.estado === "Confirmada" ? "bg-teal-100 text-teal-700" :
                  c.estado === "Cancelada" ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"
                }`}>{c.estado}</span>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Ventas / Facturas */}
      <Section icon={Receipt} title={`Ventas (${facturas.length})`}>
        {totalDeuda > 0 && (
          <div className="mb-2 p-2 bg-rose-50 rounded-lg">
            <p className="text-[10px] text-rose-500 font-medium">Saldo pendiente</p>
            <p className="text-sm font-bold text-rose-700">${totalDeuda.toLocaleString("es-CO")}</p>
          </div>
        )}
        {facturasRecientes.length === 0 ? (
          <p className="text-[11px] text-slate-400 mt-1">Sin facturas registradas</p>
        ) : (
          <div className="space-y-1.5 mt-1">
            {facturasRecientes.map(f => (
              <div key={f.id} className="flex items-center justify-between p-1.5 bg-slate-50 rounded-lg">
                <div>
                  <p className="text-[11px] font-medium text-slate-700">#{f.numero}</p>
                  <p className="text-[10px] text-slate-400">{f.fecha_venta || "—"}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-semibold text-slate-700">${(f.total || 0).toLocaleString("es-CO")}</p>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                    f.estado_pago === "Pagada Total" ? "bg-green-100 text-green-700" :
                    f.estado_pago === "Pagada Parcial" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-600"
                  }`}>{f.estado_pago}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>

    <VentaDialog
      open={ventaOpen}
      onClose={() => setVentaOpen(false)}
      patient={patient}
    />
    </>
  );
}