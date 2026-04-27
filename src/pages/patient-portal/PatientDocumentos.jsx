import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Shield, FileText, ExternalLink, CheckCircle } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const POLITICAS = [
  { titulo: "Términos y Condiciones", emoji: "📜", descripcion: "Condiciones generales de uso del servicio." },
  { titulo: "Política de Privacidad", emoji: "🔒", descripcion: "Cómo protegemos y usamos tu información." },
  { titulo: "Política de Tratamiento de Datos", emoji: "📋", descripcion: "Manejo de datos personales conforme a la ley." },
];

export default function PatientDocumentos() {
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);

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

  return (
    <div className="px-4 py-5 space-y-5 max-w-lg mx-auto">
      <h2 className="text-lg font-bold text-amber-900">Documentos Legales 📄</h2>

      {/* Políticas */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
        <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Políticas vigentes</p>
        <div className="space-y-2">
          {POLITICAS.map(p => (
            <div key={p.titulo} className="flex items-center gap-3 p-3 bg-amber-50 rounded-xl">
              <span className="text-xl">{p.emoji}</span>
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-700">{p.titulo}</p>
                <p className="text-xs text-slate-400">{p.descripcion}</p>
              </div>
              <button className="text-slate-300 hover:text-amber-500">
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Consentimientos firmados */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-100">
        <p className="text-xs font-semibold text-slate-500 uppercase mb-3">Consentimientos firmados</p>
        {consentimientos.length === 0 ? (
          <div className="text-center py-6">
            <FileText className="w-7 h-7 text-amber-200 mx-auto mb-2" />
            <p className="text-xs text-slate-400">No hay consentimientos firmados</p>
          </div>
        ) : (
          <div className="space-y-2">
            {consentimientos.filter(c => c.digital_acceptance).map(c => (
              <div key={c.id} className="flex items-center gap-3 p-3 bg-green-50 rounded-xl border border-green-100">
                <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-700">{c.consent_type}</p>
                  <p className="text-xs text-slate-400">
                    {c.consent_date ? format(new Date(c.consent_date), "d MMM yyyy", { locale: es }) : "—"}
                    {c.signature_name ? ` · ${c.signature_name}` : ""}
                  </p>
                </div>
                {c.document_url && (
                  <a href={c.document_url} target="_blank" rel="noreferrer" className="text-slate-300 hover:text-teal-500">
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100">
        <p className="text-xs text-amber-700 font-medium flex items-center gap-2">
          <Shield className="w-3.5 h-3.5" /> Tu información está protegida
        </p>
        <p className="text-xs text-amber-600 mt-1">Todos tus datos son tratados con confidencialidad según la normativa vigente.</p>
      </div>
    </div>
  );
}