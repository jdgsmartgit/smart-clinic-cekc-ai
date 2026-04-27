import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { FileText, CheckCircle, ClipboardList } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Link } from "react-router-dom";

export default function PatientHistoria() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [tab, setTab] = useState("consentimientos");

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });
  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: consentimientos = [] } = useQuery({
    queryKey: ["portal_consentimientos", patient?.id],
    queryFn: () => base44.entities.Consent.filter({ patient_id: patient?.id }),
    enabled: !!patient?.id,
  });

  const { data: formularios = [] } = useQuery({
    queryKey: ["portal_formularios_rta", patient?.id],
    queryFn: () => base44.entities.FormularioRespuesta.filter({ patient_id: patient?.id }),
    enabled: !!patient?.id,
  });

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Historia Clínica 📋</h2>

      {/* Tabs */}
      <div className="flex gap-1 bg-amber-100/60 rounded-2xl p-1">
        {[["consentimientos", "Consentimientos"], ["formularios", "Formularios"]].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${tab === key ? "bg-white text-amber-800 shadow-sm" : "text-amber-600"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "consentimientos" && (
        <div className="space-y-3">
          {consentimientos.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-amber-100">
              <FileText className="w-8 h-8 text-amber-200 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No hay consentimientos registrados</p>
            </div>
          ) : (
            consentimientos.map(c => (
              <div key={c.id} className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${c.digital_acceptance ? "bg-green-100 text-green-600" : "bg-slate-100 text-slate-400"}`}>
                    {c.digital_acceptance ? <CheckCircle className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-700">{c.consent_type}</p>
                    <p className="text-xs text-slate-400">
                      {c.consent_date ? format(new Date(c.consent_date), "d 'de' MMMM yyyy", { locale: es }) : "—"}
                    </p>
                    {c.signature_name && <p className="text-xs text-teal-600 mt-0.5">Firmado por: {c.signature_name}</p>}
                    {c.document_url && (
                      <a href={c.document_url} target="_blank" rel="noreferrer"
                        className="text-xs text-rose-500 underline mt-1 block">Ver documento</a>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "formularios" && (
        <div className="space-y-3">
          {formularios.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-amber-100">
              <ClipboardList className="w-8 h-8 text-amber-200 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No hay formularios registrados</p>
            </div>
          ) : (
            formularios.map(f => (
              <div key={f.id} className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
                <p className="text-sm font-semibold text-slate-700">{f.nombre || "Formulario"}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {f.created_date ? format(new Date(f.created_date), "d MMM yyyy", { locale: es }) : "—"}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}