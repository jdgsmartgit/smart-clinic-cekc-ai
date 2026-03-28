import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { format, differenceInYears } from "date-fns";
import { es } from "date-fns/locale";
import { FileDown, Printer, Mail, Eye, Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

function calcIMC(w, h) {
  if (!w || !h) return null;
  return parseFloat((w / Math.pow(h / 100, 2)).toFixed(1));
}

function getIMCLabel(imc) {
  if (!imc) return "";
  if (imc < 18.5) return "Bajo peso";
  if (imc < 25) return "Normal";
  if (imc < 30) return "Sobrepeso";
  if (imc < 35) return "Obesidad I";
  if (imc < 40) return "Obesidad II";
  return "Obesidad III";
}

function Row({ label, value }) {
  if (!value && value !== 0) return null;
  return (
    <div className="flex gap-2 py-1 border-b border-gray-100 text-sm">
      <span className="font-semibold text-gray-600 w-48 shrink-0">{label}:</span>
      <span className="text-gray-800">{value}</span>
    </div>
  );
}

function SectionTitle({ title, sub }) {
  return (
    <div className="mt-6 mb-3 pb-1 border-b-2 border-teal-500">
      <h2 className="text-base font-bold text-teal-700 uppercase tracking-wide">{title}</h2>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

function SubTitle({ title }) {
  return <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mt-3 mb-1">{title}</p>;
}

export default function ExportPDFSection({
  patient,
  medicalHistory,
  initialAssessment,
  measurements = [],
  treatments = [],
  consents = [],
  notes = [],
  lifestyle,
  professionalName,
}) {
  const previewRef = useRef(null);
  const [tipoPDF, setTipoPDF] = useState("COMPLETA");
  const [generating, setGenerating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const sorted = [...measurements].sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  const age = patient?.birth_date ? differenceInYears(new Date(), new Date(patient.birth_date)) : null;
  const today = format(new Date(), "d 'de' MMMM yyyy", { locale: es });

  const generatePDF = async () => {
    if (!previewRef.current) return;
    setGenerating(true);
    try {
      const canvas = await html2canvas(previewRef.current, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgW = pageW - 20;
      const imgH = (canvas.height * imgW) / canvas.width;
      let y = 10;
      let remaining = imgH;
      while (remaining > 0) {
        const sliceH = Math.min(pageH - 20, remaining);
        const srcY = imgH - remaining;
        pdf.addImage(imgData, "PNG", 10, y, imgW, imgH, undefined, "FAST");
        remaining -= sliceH;
        if (remaining > 0) { pdf.addPage(); y = 10; }
      }
      pdf.save(`Historia_Clinica_${patient.first_name}_${patient.last_name}.pdf`);
      toast.success("PDF descargado correctamente");
    } catch (e) {
      toast.error("Error al generar el PDF");
    }
    setGenerating(false);
  };

  const handlePrint = () => {
    const content = previewRef.current?.innerHTML;
    if (!content) return;
    const win = window.open("", "_blank");
    win.document.write(`<html><head><title>Historia Clínica</title>
      <style>body{font-family:sans-serif;padding:24px;font-size:13px;color:#1e293b}
      h1{color:#0f766e;font-size:18px} h2{color:#0f766e;font-size:13px;text-transform:uppercase;border-bottom:2px solid #0f766e;padding-bottom:4px;margin-top:24px}
      .row{display:flex;gap:8px;padding:4px 0;border-bottom:1px solid #f1f5f9;font-size:12px}
      .lbl{font-weight:600;color:#475569;width:180px;flex-shrink:0} @media print{.no-print{display:none}}</style>
      </head><body>${content}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
    win.close();
  };

  const handleEmail = async () => {
    if (!patient?.email) { toast.error("El paciente no tiene email registrado"); return; }
    setGenerating(true);
    try {
      await base44.integrations.Core.SendEmail({
        to: patient.email,
        subject: `Historia Clínica ${patient.first_name} ${patient.last_name}`,
        body: `Estimado/a ${patient.first_name},\n\nAdjunto encontrará su historia clínica de KC Estética.\n\nFecha: ${today}\n\nSaludos,\n${professionalName || "KC Estética"}`
      });
      toast.success(`Correo enviado a ${patient.email}`);
    } catch (e) {
      toast.error("Error al enviar el correo");
    }
    setGenerating(false);
  };

  const PreviewContent = () => (
    <div ref={previewRef} className="bg-white p-8 text-sm text-gray-800 max-w-3xl mx-auto">
      {/* Encabezado */}
      <div className="flex items-start justify-between mb-6 pb-4 border-b-2 border-teal-500">
        <div>
          <h1 className="text-xl font-bold text-teal-700">KC Estética</h1>
          <p className="text-xs text-gray-500">Historia Clínica Estética</p>
          <p className="text-xs text-gray-500 mt-1">Generado: {today}</p>
          {professionalName && <p className="text-xs text-gray-500">Profesional: {professionalName}</p>}
        </div>
        <div className="text-right text-xs text-gray-500">
          <p className="font-bold text-base text-gray-700">{patient.first_name} {patient.last_name}</p>
          <p>{patient.document_type}: {patient.document_number}</p>
          {age && <p>Edad: {age} años</p>}
          <p className="mt-1 bg-teal-50 px-2 py-0.5 rounded text-teal-700 font-semibold">{tipoPDF}</p>
        </div>
      </div>

      {/* 1. DATOS DEL PACIENTE */}
      <SectionTitle title="1. Datos del Paciente" />
      <Row label="Nombre completo" value={`${patient.first_name} ${patient.last_name}`} />
      <Row label="Documento" value={patient.document_number ? `${patient.document_type} ${patient.document_number}` : null} />
      <Row label="Fecha de nacimiento" value={patient.birth_date ? format(new Date(patient.birth_date), "dd/MM/yyyy") : null} />
      <Row label="Edad" value={age ? `${age} años` : null} />
      <Row label="Sexo" value={patient.sex} />
      <Row label="Teléfono" value={patient.phone} />
      <Row label="Email" value={patient.email} />
      <Row label="Dirección" value={patient.address} />
      <Row label="Ocupación" value={patient.occupation} />
      <Row label="Estado civil" value={patient.marital_status} />
      <Row label="Estado" value={patient.status} />
      <Row label="Fecha de registro" value={patient.created_date ? format(new Date(patient.created_date), "dd/MM/yyyy") : null} />

      {/* 2. ANTECEDENTES */}
      {medicalHistory && (
        <>
          <SectionTitle title="2. Antecedentes" />
          {medicalHistory.pathologies?.length > 0 && (
            <Row label="Patologías" value={medicalHistory.pathologies.join(", ")} />
          )}
          <Row label="Notas patológicas" value={medicalHistory.pathologies_notes} />
          <Row label="Antecedentes quirúrgicos" value={medicalHistory.surgical_history} />
          <Row label="Alergias" value={medicalHistory.allergies} />
          <Row label="Medicamentos actuales" value={medicalHistory.current_medications} />
          <Row label="Antecedentes estéticos previos" value={medicalHistory.previous_aesthetic_history} />
          <Row label="Embarazo / Lactancia" value={medicalHistory.pregnancy_lactation} />
          {medicalHistory.has_pacemaker && <Row label="Marcapasos" value="Sí" />}
          {medicalHistory.has_metal_prosthesis && <Row label="Prótesis metálicas" value="Sí" />}
          {tipoPDF === "COMPLETA" && <Row label="Observaciones clínicas" value={medicalHistory.clinical_observations} />}
        </>
      )}

      {/* 3. VALORACIÓN INICIAL */}
      {initialAssessment && (
        <>
          <SectionTitle title="3. Valoración Inicial" sub={initialAssessment.assessment_date ? format(new Date(initialAssessment.assessment_date), "dd/MM/yyyy") : ""} />
          <Row label="Motivo de consulta" value={initialAssessment.consultation_reason} />
          <Row label="Expectativa del paciente" value={initialAssessment.patient_expectation} />
          <Row label="Evaluación del profesional" value={initialAssessment.professional_evaluation} />
          <Row label="Tipo de piel" value={initialAssessment.skin_type} />
          <Row label="Biotipo corporal" value={initialAssessment.body_biotype} />
          {initialAssessment.treatment_areas?.length > 0 && (
            <Row label="Zonas a tratar" value={initialAssessment.treatment_areas.join(", ")} />
          )}
          <Row label="Diagnóstico estético" value={initialAssessment.aesthetic_diagnosis} />
          <Row label="Contraindicaciones" value={initialAssessment.contraindications} />
          <Row label="Recomendaciones iniciales" value={initialAssessment.initial_recommendations} />
          <Row label="Profesional" value={initialAssessment.professional_name} />
        </>
      )}

      {/* 4. MEDICIONES CORPORALES */}
      {(first || last) && (
        <>
          <SectionTitle title="4. Mediciones Corporales" sub={`${sorted.length} registros`} />
          <div className="grid grid-cols-2 gap-4 mt-2">
            {[
              { label: "Fecha", ini: first?.measurement_date ? format(new Date(first.measurement_date), "dd/MM/yyyy") : null, cur: last?.measurement_date ? format(new Date(last.measurement_date), "dd/MM/yyyy") : null },
              { label: "Peso (kg)", ini: first?.weight, cur: last?.weight },
              { label: "Talla (cm)", ini: first?.height, cur: last?.height },
              { label: "IMC", ini: calcIMC(first?.weight, first?.height), cur: calcIMC(last?.weight, last?.height), extra: (v) => v ? ` (${getIMCLabel(v)})` : "" },
              ...(tipoPDF === "COMPLETA" ? [
                { label: "% Grasa", ini: first?.body_fat_percentage, cur: last?.body_fat_percentage },
                { label: "% Músculo", ini: first?.muscle_mass_percentage, cur: last?.muscle_mass_percentage },
                { label: "% Agua", ini: first?.water_percentage, cur: last?.water_percentage },
              ] : []),
            ].filter(r => r.ini != null || r.cur != null).map((r, i) => (
              <div key={i} className="bg-gray-50 rounded p-2">
                <p className="text-xs font-semibold text-gray-500 mb-1">{r.label}</p>
                <div className="flex gap-3 text-sm">
                  <div><span className="text-gray-400 text-xs">Inicial:</span> <span className="font-medium">{r.ini ?? "—"}{r.extra?.(r.ini) || ""}</span></div>
                  <div><span className="text-gray-400 text-xs">Actual:</span> <span className="font-bold text-teal-700">{r.cur ?? "—"}{r.extra?.(r.cur) || ""}</span></div>
                  {r.ini != null && r.cur != null && (
                    <div><span className="text-gray-400 text-xs">Δ:</span> <span className={`font-semibold ${r.cur - r.ini < 0 ? "text-green-600" : r.cur - r.ini > 0 ? "text-red-500" : "text-gray-400"}`}>{r.cur - r.ini > 0 ? "+" : ""}{parseFloat((r.cur - r.ini).toFixed(2))}</span></div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {tipoPDF === "COMPLETA" && (
            <>
              <SubTitle title="Perímetros" />
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Cuello", ini: first?.neck, cur: last?.neck },
                  { label: "Busto", ini: first?.busto, cur: last?.busto },
                  { label: "Abd. Alto", ini: first?.abdomen_high, cur: last?.abdomen_high },
                  { label: "Abd. Medio", ini: first?.abdomen_mid, cur: last?.abdomen_mid },
                  { label: "Abd. Bajo", ini: first?.abdomen_low, cur: last?.abdomen_low },
                  { label: "Cadera", ini: first?.hip, cur: last?.hip },
                  { label: "Brazo Der.", ini: first?.arm_right, cur: last?.arm_right },
                  { label: "Brazo Izq.", ini: first?.arm_left, cur: last?.arm_left },
                  { label: "Muslo Der.", ini: first?.thigh_right, cur: last?.thigh_right },
                  { label: "Muslo Izq.", ini: first?.thigh_left, cur: last?.thigh_left },
                  { label: "Muñeca", ini: first?.perimetro_muneca, cur: last?.perimetro_muneca },
                ].filter(r => r.ini != null || r.cur != null).map((r, i) => (
                  <div key={i} className="bg-gray-50 rounded p-2 text-xs">
                    <p className="font-semibold text-gray-500 mb-0.5">{r.label} (cm)</p>
                    <div className="flex gap-2">
                      <span className="text-gray-400">Ini: <span className="font-medium text-gray-700">{r.ini ?? "—"}</span></span>
                      <span className="text-gray-400">Act: <span className="font-bold text-teal-700">{r.cur ?? "—"}</span></span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* 5. PLANES DE TRATAMIENTO */}
      {treatments.length > 0 && (
        <>
          <SectionTitle title="5. Planes de Tratamiento" sub={`${treatments.length} plan(es)`} />
          {treatments.map((t, i) => (
            <div key={i} className="mb-3 bg-gray-50 rounded p-3">
              <p className="font-semibold text-gray-700">{t.treatment_name} <span className="text-xs font-normal text-teal-600">({t.status})</span></p>
              <Row label="Tipo" value={t.treatment_type} />
              <Row label="Objetivo" value={t.objective} />
              <Row label="Sesiones" value={t.total_sessions ? `${t.completed_sessions || 0} / ${t.total_sessions}` : null} />
              <Row label="Frecuencia" value={t.frequency} />
              <Row label="Inicio" value={t.start_date ? format(new Date(t.start_date), "dd/MM/yyyy") : null} />
              <Row label="Fin" value={t.end_date ? format(new Date(t.end_date), "dd/MM/yyyy") : null} />
              {tipoPDF === "COMPLETA" && <Row label="Recomendaciones en casa" value={t.home_recommendations} />}
              {tipoPDF === "COMPLETA" && t.equipment_used?.length > 0 && <Row label="Equipos" value={t.equipment_used.join(", ")} />}
            </div>
          ))}
        </>
      )}

      {/* 6. CONSENTIMIENTO INFORMADO */}
      {consents.length > 0 && (
        <>
          <SectionTitle title="6. Consentimiento Informado" />
          {consents.map((c, i) => (
            <div key={i} className="mb-2 bg-gray-50 rounded p-3">
              <Row label="Tipo" value={c.consent_type} />
              <Row label="Fecha" value={c.consent_date ? format(new Date(c.consent_date), "dd/MM/yyyy") : null} />
              <Row label="Aceptación digital" value={c.digital_acceptance ? "Sí" : "No"} />
              <Row label="Firmado por" value={c.signature_name} />
              <Row label="Notas" value={c.notes} />
            </div>
          ))}
        </>
      )}

      {/* 7. HÁBITOS Y ESTILO DE VIDA */}
      {lifestyle && tipoPDF === "COMPLETA" && (
        <>
          <SectionTitle title="7. Hábitos y Estilo de Vida" />
          <Row label="Calidad alimentación" value={lifestyle.diet_quality} />
          <Row label="Notas alimentación" value={lifestyle.diet_notes} />
          <Row label="Hidratación diaria" value={lifestyle.daily_water_intake} />
          <Row label="Actividad física" value={lifestyle.physical_activity} />
          <Row label="Tipo de actividad" value={lifestyle.activity_type} />
          <Row label="Calidad del sueño" value={lifestyle.sleep_quality} />
          <Row label="Horas de sueño" value={lifestyle.sleep_hours} />
          <Row label="Nivel de estrés" value={lifestyle.stress_level} />
          {lifestyle.smoking && <Row label="Fuma" value="Sí" />}
          <Row label="Consumo de alcohol" value={lifestyle.alcohol_consumption} />
          <Row label="Observaciones" value={lifestyle.observations} />
        </>
      )}

      {/* 8. COMPARATIVA DE MEDICIONES */}
      {sorted.length >= 2 && (
        <>
          <SectionTitle title="8. Comparativa de Mediciones" sub={`Inicial: ${format(new Date(first.measurement_date), "dd/MM/yyyy")} → Actual: ${format(new Date(last.measurement_date), "dd/MM/yyyy")}`} />
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-teal-50">
                  <th className="text-left py-1.5 px-2 font-semibold text-teal-700">Variable</th>
                  <th className="text-right py-1.5 px-2 font-semibold text-teal-700">Inicial</th>
                  <th className="text-right py-1.5 px-2 font-semibold text-teal-700">Actual</th>
                  <th className="text-right py-1.5 px-2 font-semibold text-teal-700">Cambio</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "Peso (kg)", ini: first?.weight, cur: last?.weight },
                  { label: "IMC", ini: calcIMC(first?.weight, first?.height), cur: calcIMC(last?.weight, last?.height) },
                  { label: "% Grasa", ini: first?.body_fat_percentage, cur: last?.body_fat_percentage },
                  { label: "% Músculo", ini: first?.muscle_mass_percentage, cur: last?.muscle_mass_percentage },
                  { label: "% Agua", ini: first?.water_percentage, cur: last?.water_percentage },
                  { label: "Abd. Medio (cm)", ini: first?.abdomen_mid, cur: last?.abdomen_mid },
                  { label: "Cadera (cm)", ini: first?.hip, cur: last?.hip },
                  { label: "Brazo Der. (cm)", ini: first?.arm_right, cur: last?.arm_right },
                ].filter(r => r.ini != null || r.cur != null).map((r, i) => {
                  const diff = r.ini != null && r.cur != null ? parseFloat((r.cur - r.ini).toFixed(2)) : null;
                  return (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-1.5 px-2 text-gray-700">{r.label}</td>
                      <td className="text-right py-1.5 px-2">{r.ini ?? "—"}</td>
                      <td className="text-right py-1.5 px-2 font-semibold">{r.cur ?? "—"}</td>
                      <td className={`text-right py-1.5 px-2 font-bold ${diff < 0 ? "text-green-600" : diff > 0 ? "text-red-500" : "text-gray-400"}`}>
                        {diff !== null ? `${diff > 0 ? "+" : ""}${diff}` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {sorted.length < 2 && (
        <>
          <SectionTitle title="8. Comparativa de Mediciones" />
          <p className="text-gray-400 text-sm italic">No hay datos suficientes para mostrar comparativa.</p>
        </>
      )}

      {/* 9. OBSERVACIONES GENERALES */}
      {notes.length > 0 && (
        <>
          <SectionTitle title="9. Observaciones Generales" />
          {notes.slice(0, tipoPDF === "COMPLETA" ? notes.length : 3).map((n, i) => (
            <div key={i} className="mb-2 bg-gray-50 rounded p-3">
              <div className="flex justify-between text-xs text-gray-400 mb-1">
                <span className="font-semibold text-gray-600">{n.note_type}</span>
                <span>{n.note_date ? format(new Date(n.note_date), "dd/MM/yyyy") : ""}</span>
              </div>
              <p className="text-sm text-gray-700">{n.content}</p>
              {n.professional_name && <p className="text-xs text-gray-400 mt-1">{n.professional_name}</p>}
            </div>
          ))}
        </>
      )}

      {/* Pie de página */}
      <div className="mt-8 pt-4 border-t border-gray-200 text-xs text-gray-400 flex justify-between">
        <span>KC Estética — Historia Clínica Confidencial</span>
        <span>Generado: {today}</span>
      </div>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Panel de opciones */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center gap-3 mb-6">
          <FileText className="w-6 h-6 text-teal-600" />
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Exportar Historia Clínica en PDF</h2>
            <p className="text-sm text-slate-500">{patient?.first_name} {patient?.last_name}</p>
          </div>
        </div>

        <div className="mb-6">
          <Label className="text-sm font-medium text-slate-700 mb-3 block">Tipo de historia</Label>
          <div className="flex gap-3">
            {["COMPLETA", "RESUMEN"].map(opt => (
              <button
                key={opt}
                onClick={() => setTipoPDF(opt)}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all ${
                  tipoPDF === opt
                    ? "border-teal-500 bg-teal-50 text-teal-700"
                    : "border-slate-200 text-slate-500 hover:border-slate-300"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            {tipoPDF === "COMPLETA"
              ? "Incluye todas las secciones, mediciones completas y registros detallados."
              : "Incluye datos principales, última medición y resumen de tratamientos."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => setShowPreview(!showPreview)}
            variant="outline"
            className="rounded-xl border-slate-300"
          >
            <Eye className="w-4 h-4 mr-2" />
            {showPreview ? "Ocultar" : "Ver"} Previsualización
          </Button>
          <Button
            onClick={generatePDF}
            disabled={generating}
            className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <FileDown className="w-4 h-4 mr-2" />}
            Descargar PDF
          </Button>
          <Button onClick={handlePrint} variant="outline" className="rounded-xl border-slate-300">
            <Printer className="w-4 h-4 mr-2" />
            Imprimir
          </Button>
          <Button
            onClick={handleEmail}
            disabled={generating || !patient?.email}
            variant="outline"
            className="rounded-xl border-slate-300"
            title={!patient?.email ? "El paciente no tiene email registrado" : ""}
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Mail className="w-4 h-4 mr-2" />}
            Enviar por Email
          </Button>
        </div>
        {!patient?.email && (
          <p className="text-xs text-amber-500 mt-2">El paciente no tiene email registrado. No se puede compartir por correo.</p>
        )}
      </div>

      {/* Previsualización */}
      {showPreview && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="bg-slate-50 px-6 py-3 border-b border-slate-100">
            <p className="text-sm font-medium text-slate-600">Previsualización — {tipoPDF}</p>
          </div>
          <div className="overflow-y-auto max-h-[70vh] p-2">
            <PreviewContent />
          </div>
        </div>
      )}

      {/* Contenido oculto para captura (siempre presente) */}
      {!showPreview && (
        <div className="fixed -left-[9999px] top-0 w-[794px] pointer-events-none">
          <PreviewContent />
        </div>
      )}
    </motion.div>
  );
}