import React, { useState, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { FileText, Download, Printer, Mail, Eye, Loader2, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const CENTRO = {
  nombre: "KC Estética Integral",
  direccion: "Dirección del Centro",
  telefono: "Tel: +57 000 000 0000",
};

function calcIMC(w, h) {
  if (!w || !h) return null;
  return parseFloat((w / Math.pow(h / 100, 2)).toFixed(1));
}
function calcICC(abd, hip) {
  if (!abd || !hip) return null;
  return parseFloat((abd / hip).toFixed(2));
}
function fmtDate(d) {
  if (!d) return "—";
  try { return format(new Date(d), "dd/MM/yyyy"); } catch { return d; }
}
function val(v, unit = "") {
  return v != null ? `${v}${unit}` : "—";
}

// ─── Cabecera del documento ───────────────────────────────────────────────────
function DocHeader({ patient, tipo, generated }) {
  return (
    <div style={{ borderBottom: "2px solid #0d9488", paddingBottom: 12, marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#0d9488" }}>{CENTRO.nombre}</div>
          <div style={{ fontSize: 11, color: "#64748b" }}>{CENTRO.direccion}</div>
          <div style={{ fontSize: 11, color: "#64748b" }}>{CENTRO.telefono}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
            Historia Clínica — {tipo === "COMPLETA" ? "Historial Completo" : "Resumen"}
          </div>
          <div style={{ fontSize: 11, color: "#64748b" }}>Generado: {fmtDate(generated)}</div>
        </div>
      </div>
      <div style={{ marginTop: 14, padding: "10px 14px", background: "#f0fdfa", borderRadius: 8, display: "flex", gap: 40 }}>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Paciente: </span><strong style={{ fontSize: 13 }}>{patient?.first_name} {patient?.last_name}</strong></div>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Documento: </span><span style={{ fontSize: 12 }}>{patient?.document_type} {patient?.document_number}</span></div>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Sexo: </span><span style={{ fontSize: 12 }}>{patient?.sex || "—"}</span></div>
        {patient?.email && <div><span style={{ fontSize: 11, color: "#64748b" }}>Email: </span><span style={{ fontSize: 12 }}>{patient.email}</span></div>}
      </div>
    </div>
  );
}

// ─── Tabla simple ─────────────────────────────────────────────────────────────
function Table({ rows }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginBottom: 8 }}>
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={i} style={{ background: i % 2 === 0 ? "#f8fafc" : "white" }}>
            <td style={{ padding: "4px 8px", color: "#64748b", width: "45%" }}>{label}</td>
            <td style={{ padding: "4px 8px", fontWeight: 500, color: "#1e293b" }}>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ─── Sección con título ───────────────────────────────────────────────────────
function Section({ title, color = "#0d9488", children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "white", background: color, padding: "4px 10px", borderRadius: 4, marginBottom: 8 }}>
        {title}
      </div>
      {children}
    </div>
  );
}

// ─── Vista COMPLETA ───────────────────────────────────────────────────────────
function VistaCompleta({ measurements, sessions }) {
  const sorted = [...measurements].sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date));
  return (
    <div>
      <Section title="Historial de Mediciones Corporales">
        {sorted.length === 0 && <p style={{ fontSize: 11, color: "#94a3b8" }}>Sin registros.</p>}
        {sorted.map((m, i) => {
          const imc = calcIMC(m.weight, m.height);
          const icc = calcICC(m.abdomen_mid, m.hip);
          return (
            <div key={m.id} style={{ marginBottom: 14, padding: 10, border: "1px solid #e2e8f0", borderRadius: 8, pageBreakInside: "avoid" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#0d9488", marginBottom: 6 }}>
                Registro #{i + 1} — {fmtDate(m.measurement_date)}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>MEDICIONES</div>
                  <Table rows={[
                    ["Peso", val(m.weight, " kg")],
                    ["Talla", val(m.height, " cm")],
                    ["IMC", imc ? `${imc}` : "—"],
                    ["Cuello", val(m.neck, " cm")],
                    ["Busto", val(m.busto, " cm")],
                    ["Brazo Derecho", val(m.arm_right, " cm")],
                    ["Brazo Izquierdo", val(m.arm_left, " cm")],
                    ["Muñeca", val(m.perimetro_muneca, " cm")],
                    ["Abdomen Alto", val(m.abdomen_high, " cm")],
                    ["Abdomen Medio", val(m.abdomen_mid, " cm")],
                    ["Abdomen Bajo", val(m.abdomen_low, " cm")],
                    ["Cadera", val(m.hip, " cm")],
                    ["Muslo Derecho", val(m.thigh_right, " cm")],
                    ["Muslo Izquierdo", val(m.thigh_left, " cm")],
                  ]} />
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>INDICADORES</div>
                  <Table rows={[
                    ["% Grasa", val(m.body_fat_percentage, "%")],
                    ["Clasif. Grasa", m.clasificacion_grasa || "—"],
                    ["% Músculo", val(m.muscle_mass_percentage, "%")],
                    ["Clasif. Músculo", m.clasificacion_musculo || "—"],
                    ["% Agua", val(m.water_percentage, "%")],
                    ["Clasif. Agua", m.clasificacion_agua || "—"],
                    ["Índice Cintura-Cadera", icc ? `${icc}` : "—"],
                  ]} />
                  {m.observations && (
                    <div style={{ marginTop: 6, fontSize: 10, color: "#475569" }}>
                      <strong>Observaciones:</strong> {m.observations}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </Section>

      {sessions.length > 0 && (
        <Section title="Historial de Sesiones" color="#7c3aed">
          {[...sessions]
            .sort((a, b) => new Date(a.session_date) - new Date(b.session_date))
            .map((s, i) => (
              <div key={s.id} style={{ marginBottom: 10, padding: 8, background: "#faf5ff", borderRadius: 6, pageBreakInside: "avoid" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#7c3aed" }}>
                  Sesión #{s.session_number} — {fmtDate(s.session_date)}
                </div>
                <Table rows={[
                  ["Procedimiento", s.procedure_performed || "—"],
                  ["Observaciones clínicas", s.observed_changes || "—"],
                  ["Recomendaciones post", s.post_session_recommendations || "—"],
                  ["Profesional", s.professional_name || "—"],
                ]} />
              </div>
            ))}
        </Section>
      )}
    </div>
  );
}

// ─── Vista RESUMEN ────────────────────────────────────────────────────────────
function VistaResumen({ measurements }) {
  const sorted = [...measurements].sort((a, b) => new Date(a.measurement_date) - new Date(b.measurement_date));
  const ini = sorted[0];
  const cur = sorted[sorted.length - 1];

  const VARS = [
    { label: "Peso (kg)", key: "weight" },
    { label: "IMC", calc: m => calcIMC(m.weight, m.height) },
    { label: "% Grasa", key: "body_fat_percentage" },
    { label: "% Músculo", key: "muscle_mass_percentage" },
    { label: "% Agua", key: "water_percentage" },
    { label: "Abdomen Medio (cm)", key: "abdomen_mid" },
    { label: "Cadera (cm)", key: "hip" },
  ];

  const get = (m, v) => m ? (v.calc ? v.calc(m) : m[v.key]) : null;

  return (
    <div>
      <Section title="Comparativa Inicial vs Actual">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <thead>
            <tr style={{ background: "#0d9488", color: "white" }}>
              <th style={{ padding: "6px 10px", textAlign: "left" }}>Variable</th>
              <th style={{ padding: "6px 10px", textAlign: "right" }}>Inicial ({fmtDate(ini?.measurement_date)})</th>
              <th style={{ padding: "6px 10px", textAlign: "right" }}>Actual ({fmtDate(cur?.measurement_date)})</th>
              <th style={{ padding: "6px 10px", textAlign: "right" }}>Cambio</th>
            </tr>
          </thead>
          <tbody>
            {VARS.map((v, i) => {
              const iniVal = get(ini, v);
              const curVal = get(cur, v);
              const diff = iniVal != null && curVal != null ? parseFloat((curVal - iniVal).toFixed(2)) : null;
              return (
                <tr key={i} style={{ background: i % 2 === 0 ? "#f0fdfa" : "white" }}>
                  <td style={{ padding: "5px 10px", fontWeight: 500 }}>{v.label}</td>
                  <td style={{ padding: "5px 10px", textAlign: "right" }}>{iniVal ?? "—"}</td>
                  <td style={{ padding: "5px 10px", textAlign: "right", fontWeight: 600 }}>{curVal ?? "—"}</td>
                  <td style={{ padding: "5px 10px", textAlign: "right", fontWeight: 700, color: diff === null ? "#94a3b8" : diff < 0 ? "#16a34a" : diff > 0 ? "#dc2626" : "#64748b" }}>
                    {diff !== null ? (diff > 0 ? `+${diff}` : `${diff}`) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>
    </div>
  );
}

// ─── Documento completo ───────────────────────────────────────────────────────
function Documento({ tipo, patient, measurements, sessions }) {
  const generated = new Date().toISOString().split("T")[0];
  return (
    <div id="pdf-content" style={{ fontFamily: "Arial, sans-serif", padding: 32, background: "white", width: 794, minHeight: 1123, color: "#1e293b", boxSizing: "border-box" }}>
      <DocHeader patient={patient} tipo={tipo} generated={generated} />
      {tipo === "COMPLETA"
        ? <VistaCompleta measurements={measurements} sessions={sessions} />
        : <VistaResumen measurements={measurements} />
      }
      <div style={{ marginTop: 40, borderTop: "1px solid #e2e8f0", paddingTop: 10, fontSize: 10, color: "#94a3b8", textAlign: "center" }}>
        {CENTRO.nombre} — {CENTRO.direccion} — {CENTRO.telefono}
      </div>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function ExportPDFSection({ patient, measurements = [], sessions = [] }) {
  const [tipo, setTipo] = useState("RESUMEN");
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const contentRef = useRef();

  const filename = `Historia_Clinica_${patient?.first_name}_${patient?.last_name}.pdf`.replace(/\s+/g, "_");

  const getPDFBlob = async () => {
    const el = document.getElementById("pdf-content");
    const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: "letter" });
    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();
    const ratio = pdfW / canvas.width;
    let y = 0;
    const imgHeight = canvas.height * ratio;
    let page = 0;
    while (y < imgHeight) {
      if (page > 0) pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, -y, pdfW, imgHeight);
      // Page number
      pdf.setFontSize(9);
      pdf.setTextColor(150);
      pdf.text(`Pág. ${page + 1}`, pdfW - 30, pdfH - 10);
      y += pdfH;
      page++;
    }
    return pdf;
  };

  const handleDownload = async () => {
    setLoading(true);
    const pdf = await getPDFBlob();
    pdf.save(filename);
    setLoading(false);
  };

  const handlePrint = () => {
    const el = document.getElementById("pdf-content");
    const w = window.open("", "_blank");
    w.document.write(`<html><head><title>Historia Clínica</title><style>body{margin:0;padding:0;}</style></head><body>`);
    w.document.write(el.outerHTML);
    w.document.write("</body></html>");
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); }, 500);
  };

  const handleEmail = async () => {
    if (!patient?.email) return alert("El paciente no tiene email registrado.");
    setLoading(true);
    try {
      const pdf = await getPDFBlob();
      const blob = pdf.output("blob");
      const file = new File([blob], filename, { type: "application/pdf" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      await base44.integrations.Core.SendEmail({
        to: patient.email,
        subject: `Historia Clínica ${patient.first_name} ${patient.last_name}`,
        body: `Estimado/a ${patient.first_name},\n\nAdjunto encontrará su historia clínica generada desde ${CENTRO.nombre}.\n\nDescargue su documento aquí: ${file_url}\n\nSaludos,\n${CENTRO.nombre}`,
      });
      setEmailSent(true);
      setTimeout(() => setEmailSent(false), 3000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Configuración */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center">
            <FileText className="w-5 h-5 text-teal-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Exportar PDF</h2>
            <p className="text-sm text-slate-500">Genera el documento clínico del paciente</p>
          </div>
        </div>

        <div className="max-w-xs">
          <Label className="mb-2 block">Tipo de documento</Label>
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger className="rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="RESUMEN">Resumen (inicial vs actual)</SelectItem>
              <SelectItem value="COMPLETA">Historial Completo</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-slate-400 mt-2">
            {tipo === "RESUMEN"
              ? "Muestra comparativa entre el primer y último registro con los cambios."
              : "Incluye todos los registros históricos de mediciones y sesiones."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 mt-6">
          <Button onClick={() => setPreview(!preview)} variant="outline" className="rounded-xl">
            <Eye className="w-4 h-4 mr-2" />
            {preview ? "Ocultar previsualización" : "Previsualizar"}
          </Button>
          <Button onClick={handleDownload} disabled={loading} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Download className="w-4 h-4 mr-2" />}
            Descargar PDF
          </Button>
          <Button onClick={handlePrint} variant="outline" className="rounded-xl">
            <Printer className="w-4 h-4 mr-2" />
            Imprimir
          </Button>
          <Button onClick={handleEmail} disabled={loading || emailSent} variant="outline" className="rounded-xl">
            {emailSent
              ? <><CheckCircle className="w-4 h-4 mr-2 text-green-500" />Enviado</>
              : <><Mail className="w-4 h-4 mr-2" />Compartir por Email</>
            }
          </Button>
        </div>

        {!patient?.email && (
          <p className="text-xs text-orange-500 mt-2">⚠ El paciente no tiene email registrado. No se podrá compartir por email.</p>
        )}
      </div>

      {/* Preview */}
      {preview && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-6 py-3 border-b border-slate-100 bg-slate-50">
            <p className="text-sm font-medium text-slate-600">Previsualización del documento</p>
          </div>
          <div className="overflow-x-auto p-4">
            <div style={{ transform: "scale(0.85)", transformOrigin: "top left", width: "fit-content" }}>
              <Documento tipo={tipo} patient={patient} measurements={measurements} sessions={sessions} />
            </div>
          </div>
        </div>
      )}

      {/* Elemento oculto para exportar (siempre renderizado) */}
      <div style={{ position: "absolute", left: -9999, top: 0, zIndex: -1 }}>
        <Documento tipo={tipo} patient={patient} measurements={measurements} sessions={sessions} />
      </div>
    </motion.div>
  );
}