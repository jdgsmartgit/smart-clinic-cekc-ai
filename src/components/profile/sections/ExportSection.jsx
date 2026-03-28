import React, { useState, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { Star, FileDown, Printer, Mail, ChevronRight, ChevronLeft, Check, Loader2 } from "lucide-react";
import { differenceInYears } from "date-fns";
import { formatBogota } from "../../../utils/timezone";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// ── Variable definitions ──────────────────────────────────────────────────────
const ALL_VARS = [
  { key: "weight",               label: "Peso (kg)",          field: "weight" },
  { key: "imc",                  label: "IMC",                field: "_imc" },
  { key: "body_fat_percentage",  label: "% Grasa",            field: "body_fat_percentage" },
  { key: "water_percentage",     label: "% Agua",             field: "water_percentage" },
  { key: "muscle_mass_percentage",label: "% Músculo",         field: "muscle_mass_percentage" },
  { key: "abdomen_high",         label: "Abdomen Alto (cm)",  field: "abdomen_high" },
  { key: "abdomen_mid",          label: "Abdomen Medio (cm)", field: "abdomen_mid" },
  { key: "abdomen_low",          label: "Abdomen Bajo (cm)",  field: "abdomen_low" },
  { key: "arm_right",            label: "Brazo Derecho (cm)", field: "arm_right" },
  { key: "arm_left",             label: "Brazo Izquierdo (cm)",field: "arm_left" },
  { key: "thigh_right",          label: "Muslo Derecho (cm)", field: "thigh_right" },
  { key: "thigh_left",           label: "Muslo Izquierdo (cm)",field: "thigh_left" },
  { key: "hip",                  label: "Cadera (cm)",        field: "hip" },
  { key: "neck",                 label: "Cuello (cm)",        field: "neck" },
  { key: "perimetro_muneca",     label: "Muñeca (cm)",        field: "perimetro_muneca" },
  { key: "busto",                label: "Busto (cm)",         field: "busto" },
];

const LINE_COLORS = ["#14b8a6","#f97316","#a855f7","#3b82f6","#f59e0b","#10b981","#ef4444","#8b5cf6"];

function calcIMC(w, h) {
  if (!w || !h) return null;
  return parseFloat((w / Math.pow(h / 100, 2)).toFixed(1));
}

function enrichMeasurement(m) {
  return { ...m, _imc: calcIMC(m.weight, m.height) };
}

// ── PDF Document Content Component ───────────────────────────────────────────
function PDFContent({
  type, patient, initialAssessment, lifestyle, measurements,
  treatments, sessions, consents,
  selectedTreatmentIds, selectedVars, includeConsent
}) {
  const age = patient?.birth_date ? differenceInYears(new Date(), new Date(patient.birth_date)) : null;
  const patientName = `${patient?.first_name || ""} ${patient?.last_name || ""}`.trim();

  // All measurements sorted by date
  const sortedM = useMemo(() =>
    [...measurements].sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date)).map(enrichMeasurement),
    [measurements]
  );

  const initialM = sortedM[0];
  const currentM = sortedM[sortedM.length - 1];

  // Selected variable definitions
  const varDefs = ALL_VARS.filter(v => selectedVars.includes(v.key));

  // Treatments to show
  const chosenTreatments = treatments.filter(t => selectedTreatmentIds.includes(t.id));

  // Chart data for progress section
  const progressChartData = sortedM.map(m => {
    const row = { date: formatBogota(m.measurement_date, "dd/MM/yy") };
    varDefs.forEach(v => { row[v.label] = m[v.field] ?? null; });
    return row;
  });

  const headerStyle = "bg-teal-600 text-white text-sm font-bold px-3 py-2 rounded-t-lg";
  const sectionCard = "bg-white border border-slate-200 rounded-lg mb-4 overflow-hidden";

  // ── RESUMEN ────────────────────────────────────────────────────────────────
  if (type === "Resumen") {
    const firstTreatment = chosenTreatments[0] || treatments[0];
    return (
      <div style={{ fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#1e293b", padding: "24px", maxWidth: "750px" }}>
        {/* Header */}
        <div style={{ background: "linear-gradient(135deg,#0d9488,#0f766e)", color: "white", padding: "14px 18px", borderRadius: "10px", marginBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "16px", fontWeight: "bold" }}>Historia Clínica — Resumen</div>
            <div style={{ fontSize: "11px", opacity: 0.85 }}>KC Estética • Generado: {formatBogota(new Date(), "dd/MM/yyyy HH:mm")}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "14px", fontWeight: "bold" }}>{patientName}</div>
            <div style={{ fontSize: "11px", opacity: 0.85 }}>{age ? `${age} años` : ""} {patient?.sex ? `• ${patient.sex}` : ""}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
          {/* Datos del paciente */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>Datos del Paciente</div>
            <DataRow label="Tel." value={patient?.phone} />
            <DataRow label="Registro" value={patient?.created_date ? formatBogota(patient.created_date, "dd/MM/yyyy") : "—"} />
            <DataRow label="Doc." value={`${patient?.document_type || ""} ${patient?.document_number || ""}`.trim()} />
          </div>

          {/* Valoración inicial */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>Valoración Inicial</div>
            <DataRow label="Motivo" value={initialAssessment?.consultation_reason} />
            <DataRow label="Objetivo" value={initialAssessment?.patient_expectation} />
            <DataRow label="Diagnóstico" value={initialAssessment?.aesthetic_diagnosis} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
          {/* Hábitos */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>Hábitos de Vida</div>
            <DataRow label="Actividad física" value={lifestyle?.physical_activity} />
            <DataRow label="Hidratación" value={lifestyle?.daily_water_intake} />
            <DataRow label="Sueño" value={lifestyle?.sleep_hours} />
          </div>

          {/* Mediciones iniciales */}
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>Medición Inicial</div>
            {initialM ? <>
              <DataRow label="Peso" value={initialM.weight ? `${initialM.weight} kg` : "—"} />
              <DataRow label="Talla" value={initialM.height ? `${initialM.height} cm` : "—"} />
              <DataRow label="IMC" value={initialM._imc ?? "—"} />
              <DataRow label="% Grasa" value={initialM.body_fat_percentage ? `${initialM.body_fat_percentage}%` : "—"} />
            </> : <span style={{ color: "#94a3b8", fontSize: "10px" }}>Sin medición inicial</span>}
          </div>
        </div>

        {/* Tratamiento */}
        {firstTreatment && (
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px", marginBottom: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>Tratamiento</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
              <DataRow label="Nombre" value={firstTreatment.treatment_name} />
              <DataRow label="Inicio" value={firstTreatment.start_date ? formatBogota(firstTreatment.start_date, "dd/MM/yyyy") : "—"} />
              <DataRow label="Sesiones" value={firstTreatment.total_sessions} />
            </div>
          </div>
        )}

        {/* Comparativa */}
        {varDefs.length > 0 && initialM && currentM && initialM.id !== currentM.id && (
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "8px" }}>Comparativa y Progreso</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(varDefs.length, 4)}, 1fr)`, gap: "6px" }}>
              {varDefs.map(v => {
                const ini = initialM[v.field];
                const cur = currentM[v.field];
                const diff = ini != null && cur != null ? parseFloat((cur - ini).toFixed(1)) : null;
                return (
                  <div key={v.key} style={{ textAlign: "center", background: "white", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "6px" }}>
                    <div style={{ fontSize: "9px", color: "#64748b", marginBottom: "2px" }}>{v.label}</div>
                    <div style={{ fontSize: "12px", fontWeight: "bold", color: "#0f172a" }}>{cur ?? "—"}</div>
                    {diff !== null && (
                      <div style={{ fontSize: "10px", color: diff < 0 ? "#16a34a" : diff > 0 ? "#dc2626" : "#d97706", fontWeight: "600" }}>
                        {diff > 0 ? "+" : ""}{diff}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── COMPLETA ───────────────────────────────────────────────────────────────
  return (
    <div style={{ fontFamily: "Arial, sans-serif", fontSize: "11px", color: "#1e293b", padding: "24px", maxWidth: "750px" }}>
      {/* Header */}
      <div style={{ background: "linear-gradient(135deg,#0d9488,#0f766e)", color: "white", padding: "16px 20px", borderRadius: "10px", marginBottom: "20px" }}>
        <div style={{ fontSize: "18px", fontWeight: "bold", marginBottom: "4px" }}>Historia Clínica Completa</div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: "12px", opacity: 0.9 }}>{patientName} • {age ? `${age} años` : ""} {patient?.sex ? `• ${patient.sex}` : ""}</span>
          <span style={{ fontSize: "11px", opacity: 0.8 }}>KC Estética • {formatBogota(new Date(), "dd/MM/yyyy HH:mm")}</span>
        </div>
      </div>

      {/* SECCIÓN 1 — Datos Generales */}
      <SectionTitle>SECCIÓN 1 — Datos Generales</SectionTitle>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
        <Block title="Datos del Paciente">
          <DataRow label="Nombre" value={patientName} />
          <DataRow label="Edad" value={age ? `${age} años` : "—"} />
          <DataRow label="Sexo" value={patient?.sex} />
          <DataRow label="Teléfono" value={patient?.phone} />
          <DataRow label="Documento" value={`${patient?.document_type || ""} ${patient?.document_number || ""}`.trim()} />
          <DataRow label="Correo" value={patient?.email} />
          <DataRow label="Ocupación" value={patient?.occupation} />
        </Block>
        <Block title="Valoración Inicial">
          <DataRow label="Motivo de consulta" value={initialAssessment?.consultation_reason} />
          <DataRow label="Expectativa" value={initialAssessment?.patient_expectation} />
          <DataRow label="Evaluación profesional" value={initialAssessment?.professional_evaluation} />
          <DataRow label="Tipo de piel" value={initialAssessment?.skin_type} />
          <DataRow label="Biotipo" value={initialAssessment?.body_biotype} />
          <DataRow label="Diagnóstico" value={initialAssessment?.aesthetic_diagnosis} />
        </Block>
        <Block title="Hábitos y Estilo de Vida">
          <DataRow label="Alimentación" value={lifestyle?.diet_quality} />
          <DataRow label="Hidratación" value={lifestyle?.daily_water_intake} />
          <DataRow label="Actividad física" value={lifestyle?.physical_activity} />
          <DataRow label="Tipo de actividad" value={lifestyle?.activity_type} />
          <DataRow label="Calidad de sueño" value={lifestyle?.sleep_quality} />
          <DataRow label="Horas de sueño" value={lifestyle?.sleep_hours} />
          <DataRow label="Estrés" value={lifestyle?.stress_level} />
        </Block>
        {initialM && (
          <Block title="Medición Corporal Inicial">
            <DataRow label="Fecha" value={formatBogota(initialM.measurement_date, "dd/MM/yyyy")} />
            <DataRow label="Peso" value={initialM.weight ? `${initialM.weight} kg` : "—"} />
            <DataRow label="Talla" value={initialM.height ? `${initialM.height} cm` : "—"} />
            <DataRow label="IMC" value={initialM._imc ?? "—"} />
            <DataRow label="% Grasa" value={initialM.body_fat_percentage ? `${initialM.body_fat_percentage}%` : "—"} />
            <DataRow label="% Músculo" value={initialM.muscle_mass_percentage ? `${initialM.muscle_mass_percentage}%` : "—"} />
            <DataRow label="% Agua" value={initialM.water_percentage ? `${initialM.water_percentage}%` : "—"} />
            <DataRow label="Abd. Medio" value={initialM.abdomen_mid ? `${initialM.abdomen_mid} cm` : "—"} />
            <DataRow label="Cadera" value={initialM.hip ? `${initialM.hip} cm` : "—"} />
          </Block>
        )}
      </div>

      {/* SECCIÓN 2 — Tratamientos */}
      {chosenTreatments.length > 0 && <>
        <SectionTitle>SECCIÓN 2 — Detalle de Tratamientos</SectionTitle>
        {chosenTreatments.map(treatment => {
          const tSessions = sessions.filter(s => s.treatment_plan_id === treatment.id);
          const tMeasurements = [...measurements]
            .filter(m => m.treatment_plan_id === treatment.id)
            .sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date))
            .map(enrichMeasurement);

          const weightChartData = tMeasurements.map(m => ({ date: formatBogota(m.measurement_date, "dd/MM"), Peso: m.weight ?? null, IMC: m._imc })).filter(d => d.Peso !== null);
          const compChartData = tMeasurements.map(m => ({ date: formatBogota(m.measurement_date, "dd/MM"), "% Grasa": m.body_fat_percentage ?? null, "% Músculo": m.muscle_mass_percentage ?? null, "% Agua": m.water_percentage ?? null }));

          return (
            <div key={treatment.id} style={{ marginBottom: "24px", pageBreakInside: "avoid" }}>
              <div style={{ background: "#0d9488", color: "white", padding: "10px 14px", borderRadius: "8px 8px 0 0", fontWeight: "bold", fontSize: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{treatment.treatment_name}</span>
                {treatment.is_invasive && <span style={{ background: "rgba(255,255,255,0.2)", padding: "2px 8px", borderRadius: "12px", fontSize: "10px" }}>★ Invasivo</span>}
              </div>
              <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderBottom: "none", padding: "10px 14px", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "8px" }}>
                <DataRow label="Tipo" value={treatment.treatment_type} />
                <DataRow label="Inicio" value={treatment.start_date ? formatBogota(treatment.start_date, "dd/MM/yyyy") : "—"} />
                <DataRow label="Sesiones" value={`${tSessions.length}${treatment.total_sessions ? `/${treatment.total_sessions}` : ""}`} />
                <DataRow label="Estado" value={treatment.status} />
              </div>

              {tMeasurements.length > 0 && (
                <div style={{ border: "1px solid #e2e8f0", padding: "10px 14px" }}>
                  <div style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", marginBottom: "6px" }}>Historial de Mediciones</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px" }}>
                    <thead>
                      <tr style={{ background: "#f1f5f9" }}>
                        {["Fecha","Peso","IMC","% Grasa","% Músculo","% Agua","Abd. Medio","Cadera"].map(h => (
                          <th key={h} style={{ padding: "4px 6px", textAlign: "left", color: "#475569", fontWeight: "600", borderBottom: "1px solid #e2e8f0" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tMeasurements.map(m => (
                        <tr key={m.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "3px 6px" }}>{formatBogota(m.measurement_date, "dd/MM/yy")}</td>
                          <td style={{ padding: "3px 6px" }}>{m.weight ?? "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m._imc ?? "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m.body_fat_percentage ? `${m.body_fat_percentage}%` : "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m.muscle_mass_percentage ? `${m.muscle_mass_percentage}%` : "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m.water_percentage ? `${m.water_percentage}%` : "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m.abdomen_mid ?? "—"}</td>
                          <td style={{ padding: "3px 6px" }}>{m.hip ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {weightChartData.length > 1 && (
                <div style={{ border: "1px solid #e2e8f0", padding: "10px 14px" }}>
                  <div style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", marginBottom: "6px" }}>Evolución de Peso e IMC</div>
                  <ResponsiveContainer width="100%" height={150}>
                    <LineChart data={weightChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 9 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 9 }} />
                      <Line type="monotone" dataKey="Peso" stroke="#14b8a6" strokeWidth={2} dot={{ r: 2 }} />
                      <Line type="monotone" dataKey="IMC" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {compChartData.filter(d => d["% Grasa"] !== null).length > 1 && (
                <div style={{ border: "1px solid #e2e8f0", borderTop: "none", padding: "10px 14px", borderRadius: "0 0 8px 8px" }}>
                  <div style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", marginBottom: "6px" }}>Evolución Composición Corporal</div>
                  <ResponsiveContainer width="100%" height={150}>
                    <LineChart data={compChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 9 }} unit="%" />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 9 }} />
                      <Line type="monotone" dataKey="% Grasa" stroke="#f97316" strokeWidth={2} dot={{ r: 2 }} connectNulls />
                      <Line type="monotone" dataKey="% Músculo" stroke="#a855f7" strokeWidth={2} dot={{ r: 2 }} connectNulls />
                      <Line type="monotone" dataKey="% Agua" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          );
        })}
      </>}

      {/* SECCIÓN 3 — Comparativa y Progreso */}
      {varDefs.length > 0 && sortedM.length > 1 && <>
        <SectionTitle>SECCIÓN 3 — Comparativa y Progreso</SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(varDefs.length, 4)}, 1fr)`, gap: "8px", marginBottom: "12px" }}>
          {varDefs.map(v => {
            const ini = initialM?.[v.field];
            const cur = currentM?.[v.field];
            const diff = ini != null && cur != null ? parseFloat((cur - ini).toFixed(1)) : null;
            return (
              <div key={v.key} style={{ textAlign: "center", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px 6px" }}>
                <div style={{ fontSize: "9px", color: "#64748b", marginBottom: "3px" }}>{v.label}</div>
                <div style={{ fontSize: "9px", color: "#94a3b8" }}>Inicial: <strong>{ini ?? "—"}</strong></div>
                <div style={{ fontSize: "14px", fontWeight: "bold", color: "#0f172a" }}>{cur ?? "—"}</div>
                {diff !== null && (
                  <div style={{ fontSize: "11px", fontWeight: "bold", color: diff < 0 ? "#16a34a" : diff > 0 ? "#dc2626" : "#d97706" }}>
                    {diff > 0 ? "+" : ""}{diff}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "10px", marginBottom: "12px" }}>
          <thead>
            <tr style={{ background: "#0d9488", color: "white" }}>
              {["Variable","Valor Inicial","Valor Actual","Cambio"].map(h => (
                <th key={h} style={{ padding: "6px 10px", textAlign: "left", fontWeight: "600" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {varDefs.map((v, i) => {
              const ini = initialM?.[v.field];
              const cur = currentM?.[v.field];
              const diff = ini != null && cur != null ? parseFloat((cur - ini).toFixed(1)) : null;
              return (
                <tr key={v.key} style={{ background: i % 2 === 0 ? "#f8fafc" : "white", borderBottom: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "5px 10px", fontWeight: "500" }}>{v.label}</td>
                  <td style={{ padding: "5px 10px" }}>{ini ?? "—"}</td>
                  <td style={{ padding: "5px 10px" }}>{cur ?? "—"}</td>
                  <td style={{ padding: "5px 10px", fontWeight: "bold", color: diff === null ? "#94a3b8" : diff < 0 ? "#16a34a" : diff > 0 ? "#dc2626" : "#d97706" }}>
                    {diff !== null ? `${diff > 0 ? "+" : ""}${diff}` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {progressChartData.length > 1 && (
          <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px" }}>
            <div style={{ fontSize: "10px", fontWeight: "bold", color: "#64748b", textTransform: "uppercase", marginBottom: "8px" }}>Gráfica de Evolución General</div>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={progressChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 9 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 9 }} />
                {varDefs.map((v, i) => (
                  <Line key={v.key} type="monotone" dataKey={v.label} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={{ r: 2 }} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </>}

      {/* SECCIÓN 4 — Consentimientos */}
      {includeConsent && consents.length > 0 && <>
        <SectionTitle>SECCIÓN 4 — Consentimientos Informados</SectionTitle>
        {consents.map(c => (
          <div key={c.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px", marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
              <strong style={{ color: "#0d9488" }}>{c.consent_type}</strong>
              <span style={{ color: "#64748b", fontSize: "10px" }}>{c.consent_date ? formatBogota(c.consent_date, "dd/MM/yyyy") : "—"}</span>
            </div>
            <DataRow label="Firmado por" value={c.signature_name} />
            <DataRow label="Aceptación digital" value={c.digital_acceptance ? "Sí" : "No"} />
            {c.notes && <DataRow label="Notas" value={c.notes} />}
            <div style={{ marginTop: "16px", borderTop: "1px dashed #cbd5e1", paddingTop: "10px", display: "flex", justifyContent: "space-between" }}>
              <div style={{ fontSize: "10px", color: "#64748b" }}>Firma del paciente: ___________________________</div>
              <div style={{ fontSize: "10px", color: "#64748b" }}>Fecha: _______________</div>
            </div>
          </div>
        ))}
      </>}
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: "12px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: "2px solid #0d9488", paddingBottom: "4px", marginBottom: "12px", marginTop: "20px" }}>
      {children}
    </div>
  );
}

function Block({ title, children }) {
  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px" }}>
      <div style={{ fontSize: "9px", fontWeight: "bold", color: "#0d9488", textTransform: "uppercase", marginBottom: "6px" }}>{title}</div>
      {children}
    </div>
  );
}

function DataRow({ label, value }) {
  if (!value && value !== 0) return null;
  return (
    <div style={{ display: "flex", gap: "4px", marginBottom: "3px", fontSize: "10px" }}>
      <span style={{ color: "#64748b", minWidth: "80px", flexShrink: 0 }}>{label}:</span>
      <span style={{ color: "#1e293b", fontWeight: "500", wordBreak: "break-word" }}>{value}</span>
    </div>
  );
}

// ── Wizard Step Components ────────────────────────────────────────────────────
function StepIndicator({ current, total }) {
  return (
    <div className="flex items-center gap-2 mb-6">
      {Array.from({ length: total }, (_, i) => (
        <React.Fragment key={i}>
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${i < current ? "bg-teal-500 text-white" : i === current ? "bg-teal-600 text-white ring-2 ring-teal-300" : "bg-slate-200 text-slate-500"}`}>
            {i < current ? <Check className="w-4 h-4" /> : i + 1}
          </div>
          {i < total - 1 && <div className={`flex-1 h-1 rounded ${i < current ? "bg-teal-400" : "bg-slate-200"}`} />}
        </React.Fragment>
      ))}
    </div>
  );
}

// ── Main ExportSection ────────────────────────────────────────────────────────
export default function ExportSection({
  patient, initialAssessment, lifestyle, measurements = [],
  treatments = [], sessions = [], consents = [], measurements: allMeasurements
}) {
  const [step, setStep] = useState(0);
  const [exportType, setExportType] = useState("Resumen");
  const [includeInvasive, setIncludeInvasive] = useState("Si");
  const [selectedTreatmentIds, setSelectedTreatmentIds] = useState([]);
  const [selectedVars, setSelectedVars] = useState(["weight", "imc", "body_fat_percentage"]);
  const [includeConsent, setIncludeConsent] = useState("Si");
  const [exporting, setExporting] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const previewRef = useRef(null);

  const TOTAL_STEPS = 5;

  // Filter treatments by invasive setting
  const availableTreatments = treatments.filter(t =>
    includeInvasive === "Si" ? true : !t.is_invasive
  );

  const toggleTreatment = (id) => {
    setSelectedTreatmentIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleVar = (key) => {
    setSelectedVars(prev =>
      prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]
    );
  };

  const selectAllTreatments = () => setSelectedTreatmentIds(availableTreatments.map(t => t.id));
  const deselectAllTreatments = () => setSelectedTreatmentIds([]);

  const canProceed = () => {
    if (step === 1 && exportType === "Completa" && selectedTreatmentIds.length === 0) return false;
    return true;
  };

  const handleDownloadPDF = async () => {
    if (!previewRef.current) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(previewRef.current, { scale: 1.5, useCORS: true, backgroundColor: "#ffffff" });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "letter" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgW = pageW - 20;
      const imgH = (canvas.height * imgW) / canvas.width;
      let y = 10;
      let heightLeft = imgH;
      pdf.addImage(imgData, "PNG", 10, y, imgW, imgH);
      heightLeft -= (pageH - 20);
      while (heightLeft > 0) {
        y = heightLeft - imgH + 10;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 10, y, imgW, imgH);
        heightLeft -= (pageH - 20);
      }
      const fname = `Historia_${patient?.last_name || "Paciente"}_${formatBogota(new Date(), "yyyyMMdd")}.pdf`;
      pdf.save(fname);
      toast.success("PDF descargado");
    } catch {
      toast.error("Error al generar el PDF");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const content = previewRef.current?.innerHTML;
    if (!content) return;
    const win = window.open("", "_blank");
    win.document.write(`<html><head><title>Historia Clínica</title><style>body{margin:0;font-family:Arial,sans-serif;}</style></head><body>${content}</body></html>`);
    win.document.close();
    win.print();
  };

  const handleEmail = async () => {
    if (!patient?.email) { toast.error("El paciente no tiene correo registrado"); return; }
    setEmailLoading(true);
    try {
      await base44.integrations.Core.SendEmail({
        to: patient.email,
        subject: `Historia Clínica — ${patient.first_name} ${patient.last_name}`,
        body: `Estimado/a ${patient.first_name},\n\nAdjuntamos su historia clínica generada el ${formatBogota(new Date(), "dd/MM/yyyy")} desde KC Estética.\n\nSaludos cordiales.`
      });
      toast.success(`Correo enviado a ${patient.email}`);
    } catch {
      toast.error("Error al enviar el correo");
    } finally {
      setEmailLoading(false);
    }
  };

  const StepContent = () => {
    switch (step) {
      case 0:
        return (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Tipo de exportación</label>
              <div className="grid grid-cols-2 gap-3">
                {["Resumen", "Completa"].map(opt => (
                  <button key={opt} onClick={() => setExportType(opt)}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${exportType === opt ? "border-teal-500 bg-teal-50" : "border-slate-200 hover:border-teal-200"}`}>
                    <div className="font-semibold text-slate-800">{opt}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {opt === "Resumen" ? "Una hoja con lo esencial del paciente y su progreso" : "Historia completa con tratamientos, sesiones y gráficas"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">¿Incluir tratamientos con procedimientos invasivos?</label>
              <div className="grid grid-cols-2 gap-3">
                {["Si", "No"].map(opt => (
                  <button key={opt} onClick={() => setIncludeInvasive(opt)}
                    className={`p-3 rounded-xl border-2 text-center transition-all ${includeInvasive === opt ? "border-teal-500 bg-teal-50 text-teal-700 font-semibold" : "border-slate-200 hover:border-teal-200 text-slate-700"}`}>
                    {opt}
                  </button>
                ))}
              </div>
              {includeInvasive === "No" && (
                <p className="text-xs text-orange-600 mt-2 bg-orange-50 p-2 rounded-lg">Se excluirán automáticamente los tratamientos marcados como invasivos ★</p>
              )}
            </div>
          </div>
        );

      case 1:
        if (exportType === "Resumen") {
          return (
            <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 text-teal-800 text-sm">
              <p className="font-medium">Exportación tipo Resumen</p>
              <p className="text-xs mt-1">Este paso no aplica para el tipo Resumen. Se incluirá el primer tratamiento disponible automáticamente.</p>
            </div>
          );
        }
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-slate-600">{availableTreatments.length} tratamiento(s) disponibles</p>
              <div className="flex gap-2">
                <button onClick={selectAllTreatments} className="text-xs text-teal-600 hover:underline">Seleccionar todos</button>
                <span className="text-slate-300">|</span>
                <button onClick={deselectAllTreatments} className="text-xs text-slate-500 hover:underline">Deseleccionar</button>
              </div>
            </div>
            {availableTreatments.length === 0 ? (
              <p className="text-slate-500 text-sm py-4 text-center">No hay tratamientos disponibles</p>
            ) : (
              availableTreatments.map(t => (
                <label key={t.id} className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${selectedTreatmentIds.includes(t.id) ? "border-teal-500 bg-teal-50" : "border-slate-200 hover:border-teal-200"}`}>
                  <input type="checkbox" checked={selectedTreatmentIds.includes(t.id)} onChange={() => toggleTreatment(t.id)} className="w-4 h-4 accent-teal-500" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800 text-sm">{t.treatment_name}</span>
                      {t.is_invasive && <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />}
                    </div>
                    <div className="flex gap-3 text-xs text-slate-500 mt-0.5">
                      {t.start_date && <span>Inicio: {formatBogota(t.start_date, "dd/MM/yyyy")}</span>}
                      <span>{t.treatment_type}</span>
                      <Badge className={`text-xs ${t.status === "Activo" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{t.status}</Badge>
                    </div>
                  </div>
                </label>
              ))
            )}
          </div>
        );

      case 2:
        return (
          <div className="space-y-2">
            <p className="text-sm text-slate-600 mb-3">Selecciona las variables que deseas incluir en la comparativa de progreso:</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {ALL_VARS.map(v => (
                <label key={v.key} className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all text-sm ${selectedVars.includes(v.key) ? "border-teal-500 bg-teal-50 text-teal-700" : "border-slate-200 hover:border-teal-200 text-slate-700"}`}>
                  <input type="checkbox" checked={selectedVars.includes(v.key)} onChange={() => toggleVar(v.key)} className="w-3.5 h-3.5 accent-teal-500" />
                  {v.label}
                </label>
              ))}
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">¿Deseas incluir los consentimientos informados en la exportación?</p>
            <div className="grid grid-cols-2 gap-3">
              {["Si", "No"].map(opt => (
                <button key={opt} onClick={() => setIncludeConsent(opt)}
                  className={`p-4 rounded-xl border-2 text-center transition-all ${includeConsent === opt ? "border-teal-500 bg-teal-50 text-teal-700 font-semibold" : "border-slate-200 hover:border-teal-200 text-slate-700"}`}>
                  {opt}
                  {opt === "Si" && <div className="text-xs mt-1 font-normal text-slate-500">{consents.length} consentimiento(s) registrado(s)</div>}
                </button>
              ))}
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-4">
            {/* Action buttons */}
            <div className="flex flex-wrap gap-3 mb-4">
              <Button onClick={handleDownloadPDF} disabled={exporting} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                {exporting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <FileDown className="w-4 h-4 mr-2" />}
                Descargar PDF
              </Button>
              <Button onClick={handlePrint} variant="outline" className="rounded-xl">
                <Printer className="w-4 h-4 mr-2" /> Imprimir
              </Button>
              <Button onClick={handleEmail} disabled={emailLoading} variant="outline" className="rounded-xl">
                {emailLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Mail className="w-4 h-4 mr-2" />}
                Enviar por Email
              </Button>
            </div>

            {/* Preview */}
            <div className="border-2 border-slate-200 rounded-xl overflow-auto bg-white" style={{ maxHeight: "60vh" }}>
              <div ref={previewRef}>
                <PDFContent
                  type={exportType}
                  patient={patient}
                  initialAssessment={initialAssessment}
                  lifestyle={lifestyle}
                  measurements={measurements}
                  treatments={treatments}
                  sessions={sessions}
                  consents={consents}
                  selectedTreatmentIds={exportType === "Completa" ? selectedTreatmentIds : treatments.filter(t => includeInvasive === "Si" ? true : !t.is_invasive).map(t => t.id)}
                  selectedVars={selectedVars}
                  includeConsent={includeConsent === "Si"}
                />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const stepLabels = ["Tipo", "Tratamientos", "Variables", "Consentimiento", "Previsualización"];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
            <FileDown className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Exportar Historia Clínica</h3>
            <p className="text-sm text-slate-500">Asistente de exportación — Paso {step + 1} de {TOTAL_STEPS}: <strong>{stepLabels[step]}</strong></p>
          </div>
        </div>

        <StepIndicator current={step} total={TOTAL_STEPS} />

        <div className="min-h-[200px]">
          <StepContent />
        </div>

        {/* Navigation */}
        <div className="flex justify-between mt-6 pt-4 border-t border-slate-100">
          <Button variant="outline" onClick={() => setStep(s => s - 1)} disabled={step === 0} className="rounded-xl">
            <ChevronLeft className="w-4 h-4 mr-1" /> Anterior
          </Button>
          {step < TOTAL_STEPS - 1 ? (
            <Button onClick={() => setStep(s => s + 1)} disabled={!canProceed()} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              Siguiente <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button onClick={() => setStep(0)} variant="outline" className="rounded-xl">
              Reiniciar
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}