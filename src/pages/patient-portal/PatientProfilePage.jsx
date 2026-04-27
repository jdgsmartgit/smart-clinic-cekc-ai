import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { User, Phone, Mail, MapPin, Shield, AlertTriangle, Save, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { usePortalPatient } from "@/lib/PortalPatientContext";
import { portalFilter, portalUpdate } from "@/lib/portalApi";

export default function PatientProfilePage() {
  const qc = useQueryClient();
  const { session } = usePortalPatient();
  const patientId = session?.patientId;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["portal_patient_by_id", patientId],
    queryFn: () => portalFilter("Patient", { id: patientId }, session),
    enabled: !!patientId,
  });

  const patient = patients[0] || null;

  const { data: historial = [] } = useQuery({
    queryKey: ["portal_historial", patientId],
    queryFn: () => portalFilter("MedicalHistory", { patient_id: patientId }, session),
    enabled: !!patientId,
  });

  useEffect(() => {
    if (patient) setForm({ phone: patient.phone, whatsapp: patient.whatsapp, address: patient.address, occupation: patient.occupation });
  }, [patient]);

  const updateMutation = useMutation({
    mutationFn: () => portalUpdate("Patient", patientId, form, session),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portal_patient_by_id"] });
      setEditing(false);
      toast.success("Datos actualizados correctamente");
    }
  });

  const historia = historial[0];

  if (isLoading || !patient) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
    </div>
  );

  return (
    <div className="px-4 py-5 space-y-4 max-w-lg mx-auto">
      <div className="bg-gradient-to-br from-rose-100 to-amber-100 rounded-3xl p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-white/70 flex items-center justify-center shadow-sm">
          {patient.profile_photo
            ? <img src={patient.profile_photo} alt="" className="w-16 h-16 rounded-full object-cover" />
            : <User className="w-8 h-8 text-rose-400" />}
        </div>
        <div>
          <h2 className="text-lg font-bold text-amber-900">{patient.first_name} {patient.last_name}</h2>
          <p className="text-sm text-amber-700">{patient.document_type}: {patient.document_number}</p>
          <p className="text-xs text-amber-600">{patient.birth_date} · {patient.sex}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <User className="w-4 h-4 text-rose-400" /> Datos Personales
          </span>
          <button onClick={() => setEditing(!editing)} className="text-xs text-rose-500 hover:text-rose-700">
            {editing ? "Cancelar" : "Editar"}
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <InfoField label="Teléfono" icon={<Phone className="w-3.5 h-3.5 text-slate-400" />}
            value={form.phone} editing={editing} onChange={v => setForm(f => ({ ...f, phone: v }))} />
          <InfoField label="WhatsApp" icon={<Phone className="w-3.5 h-3.5 text-slate-400" />}
            value={form.whatsapp} editing={editing} onChange={v => setForm(f => ({ ...f, whatsapp: v }))} />
          <InfoField label="Email" icon={<Mail className="w-3.5 h-3.5 text-slate-400" />}
            value={patient.email} editing={false} />
          <InfoField label="Dirección" icon={<MapPin className="w-3.5 h-3.5 text-slate-400" />}
            value={form.address} editing={editing} onChange={v => setForm(f => ({ ...f, address: v }))} />
          <InfoField label="Ocupación" icon={<Shield className="w-3.5 h-3.5 text-slate-400" />}
            value={form.occupation} editing={editing} onChange={v => setForm(f => ({ ...f, occupation: v }))} />
        </div>

        {editing && (
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={updateMutation.isPending}
            className="w-full mt-4 bg-rose-500 hover:bg-rose-600 text-white rounded-xl gap-2"
          >
            {updateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar cambios
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
        <span className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3">
          <AlertTriangle className="w-4 h-4 text-orange-400" /> Contacto de Emergencia
        </span>
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 w-24 text-xs">Nombre</span>
            <span className="text-slate-700">{patient.emergency_contact_name || "No registrado"}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400 w-24 text-xs">Teléfono</span>
            <span className="text-slate-700">{patient.emergency_contact_phone || "—"}</span>
          </div>
        </div>
      </div>

      {historia && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
          <span className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-teal-500" /> Antecedentes Médicos
          </span>
          <div className="space-y-2 text-sm">
            {historia.allergies && <MedRow label="Alergias" value={historia.allergies} />}
            {historia.current_medications && <MedRow label="Medicamentos" value={historia.current_medications} />}
            {historia.surgical_history && <MedRow label="Cirugías" value={historia.surgical_history} />}
            {historia.pathologies?.length > 0 && <MedRow label="Patologías" value={historia.pathologies.join(", ")} />}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoField({ label, icon, value, editing, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-5 h-5 flex items-center justify-center shrink-0">{icon}</div>
      <div className="flex-1">
        <p className="text-xs text-slate-400">{label}</p>
        {editing && onChange ? (
          <input value={value || ""} onChange={e => onChange(e.target.value)}
            className="border border-amber-200 rounded-lg px-2 py-1 text-sm w-full mt-0.5 focus:outline-none focus:ring-1 focus:ring-amber-300" />
        ) : (
          <p className="text-slate-700">{value || "—"}</p>
        )}
      </div>
    </div>
  );
}

function MedRow({ label, value }) {
  return (
    <div className="bg-amber-50 rounded-xl p-2.5">
      <p className="text-xs text-amber-600 font-medium mb-0.5">{label}</p>
      <p className="text-xs text-slate-700">{value}</p>
    </div>
  );
}