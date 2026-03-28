import React, { useState } from "react";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { FileText, Download, Printer, Mail, Eye, Loader2, CheckCircle, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

// ─── Config centro (editable) ─────────────────────────────────────────────────
const CENTRO_DEFAULT = {
  nombre: "KC Estética Integral",
  direccion: "Dirección del Centro",
  telefono: "+57 000 000 0000",
  email: "contacto@kcestética.com",
  logo: "",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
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
function val(v, unit = "") { return v != null ? `${v}${unit}` : "—"; }

// ─── Encabezado corporativo (renderizado en HTML para preview y captura) ──────
function CorporateHeader({ centro }) {
  return (
    <div id="pdf-header" style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      padding: "14px 24px", background: "white", width: "100%", boxSizing: "border-box"
    }}>
      {/* Logo izquierda */}
      <div style={{ display: "flex", alignItems: "center", minWidth: 100 }}>
        {centro.logo ? (
          <img
            src={centro.logo}
            alt="Logo"
            style={{ maxHeight: 60, maxWidth: 160, objectFit: "contain" }}
            crossOrigin="anonymous"
          />
        ) : (
          <div style={{
            width: 60, height: 60, borderRadius: 12,
            background: "linear-gradient(135deg, #99f6e4, #f9a8d4)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 22, fontWeight: 800, color: "white"
          }}>
            KC
          </div>
        )}
      </div>
      {/* Info derecha */}
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#0d9488" }}>{centro.nombre}</div>
        <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>{centro.direccion}</div>
        <div style={{ fontSize: 11, color: "#475569" }}>{centro.telefono}</div>
        <div style={{ fontSize: 11, color: "#0d9488" }}>{centro.email}</div>
      </div>
    </div>
  );
}

// Línea separadora
function HeaderSeparator() {
  return <div style={{ height: 2, background: "linear-gradient(to right, #0d9488, #f9a8d4)", margin: "0 0 16px 0" }} />;
}

// ─── Subcomponentes de contenido ──────────────────────────────────────────────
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

// ─── Info del paciente ────────────────────────────────────────────────────────
function PatientInfo({ patient, tipo, generated }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: "#1e293b", marginBottom: 8 }}>
        Historia Clínica — {tipo === "COMPLETA" ? "Historial Completo" : "Resumen"}
        <span style={{ fontSize: 11, fontWeight: 400, color: "#94a3b8", marginLeft: 12 }}>
          Generado: {fmtDate(generated)}
        </span>
      </div>
      <div style={{ padding: "10px 14px", background: "#f0fdfa", borderRadius: 8, display: "flex", flexWrap: "wrap", gap: 24 }}>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Paciente: </span><strong style={{ fontSize: 13 }}>{patient?.first_name} {patient?.last_name}</strong></div>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Doc: </span><span style={{ fontSize: 12 }}>{patient?.document_type} {patient?.document_number}</span></div>
        <div><span style={{ fontSize: 11, color: "#64748b" }}>Sexo: </span><span style={{ fontSize: 12 }}>{patient?.sex || "—"}</span></div>
        {patient?.email && <div><span style={{ fontSize: 11, color: "#64748b" }}>Email: </span><span style={{ fontSize: 12 }}>{patient.email}</span></div>}
      </div>
    </div>
  );
}

// ─── Contenidos ───────────────────────────────────────────────────────────────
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
            <div key={m.id} style={{ marginBottom: 14, padding: 10, border: "1px solid #e2e8f0", borderRadius: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#0d9488", marginBottom: 6 }}>
                Registro #{i + 1} — {fmtDate(m.measurement_date)}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>MEDICIONES</div>
                  <Table rows={[
                    ["Peso", val(m.weight, " kg")], ["Talla", val(m.height, " cm")],
                    ["IMC", imc ? `${imc}` : "—"], ["Cuello", val(m.neck, " cm")],
                    ["Busto", val(m.busto, " cm")], ["Brazo Derecho", val(m.arm_right, " cm")],
                    ["Brazo Izquierdo", val(m.arm_left, " cm")], ["Muñeca", val(m.perimetro_muneca, " cm")],
                    ["Abdomen Alto", val(m.abdomen_high, " cm")], ["Abdomen Medio", val(m.abdomen_mid, " cm")],
                    ["Abdomen Bajo", val(m.abdomen_low, " cm")], ["Cadera", val(m.hip, " cm")],
                    ["Muslo Derecho", val(m.thigh_right, " cm")], ["Muslo Izquierdo", val(m.thigh_left, " cm")],
                  ]} />
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "#64748b", marginBottom: 4 }}>INDICADORES</div>
                  <Table rows={[
                    ["% Grasa", val(m.body_fat_percentage, "%")], ["Clasif. Grasa", m.clasificacion_grasa || "—"],
                    ["% Músculo", val(m.muscle_mass_percentage, "%")], ["Clasif. Músculo", m.clasificacion_musculo || "—"],
                    ["% Agua", val(m.water_percentage, "%")], ["Clasif. Agua", m.clasificacion_agua || "—"],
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
          {[...sessions].sort((a, b) => new Date(a.session_date) - new Date(b.session_date)).map((s) => (
            <div key={s.id} style={{ marginBottom: 10, padding: 8, background: "#faf5ff", borderRadius: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#7c3aed" }}>
                Sesión #{s.session_number} — {fmtDate(s.session_date)}
              </div>
              <Table rows={[
                ["Procedimiento", s.procedure_performed || "—"],
                ["Cambios observados", s.observed_changes || "—"],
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
  );
}

// ─── Documento para preview ───────────────────────────────────────────────────
function Documento({ tipo, patient, measurements, sessions, centro }) {
  return (
    <div style={{ fontFamily: "Arial, sans-serif", background: "white", width: 794, color: "#1e293b", boxSizing: "border-box" }}>
      <CorporateHeader centro={centro} />
      <HeaderSeparator />
      <div style={{ padding: "0 24px 24px" }}>
        <PatientInfo patient={patient} tipo={tipo} generated={new Date().toISOString().split("T")[0]} />
        {tipo === "COMPLETA"
          ? <VistaCompleta measurements={measurements} sessions={sessions} />
          : <VistaResumen measurements={measurements} />
        }
        <div style={{ marginTop: 32, borderTop: "1px solid #e2e8f0", paddingTop: 8, fontSize: 10, color: "#94a3b8", textAlign: "center" }}>
          {centro.nombre} — {centro.direccion} — {centro.telefono} — {centro.email}
        </div>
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
  const [centro, setCentro] = useState(CENTRO_DEFAULT);
  const [showCentroConfig, setShowCentroConfig] = useState(false);

  const filename = `Historia_Clinica_${patient?.first_name}_${patient?.last_name}.pdf`.replace(/\s+/g, "_");

  const getPDF = async () => {
    // 1) Capturar cabecera
    const headerEl = document.getElementById("export-header-capture");
    const headerCanvas = await html2canvas(headerEl, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });

    // 2) Capturar cuerpo
    const bodyEl = document.getElementById("export-body-capture");
    const bodyCanvas = await html2canvas(bodyEl, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });

    const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: "letter" });
    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();

    // Dimensiones cabecera en PDF
    const headerRatio = pdfW / headerCanvas.width;
    const headerH = headerCanvas.height * headerRatio;
    const separatorH = 3;
    const contentOffsetY = headerH + separatorH + 8;

    // Dimensiones cuerpo
    const bodyRatio = pdfW / bodyCanvas.width;
    const bodyTotalH = bodyCanvas.height * bodyRatio;
    const usableH = pdfH - contentOffsetY - 20; // 20 for footer

    const headerImgData = headerCanvas.toDataURL("image/png");
    const bodyImgData = bodyCanvas.toDataURL("image/png");

    let bodyY = 0;
    let page = 0;
    const totalPages = Math.ceil(bodyTotalH / usableH);

    while (bodyY < bodyTotalH) {
      if (page > 0) pdf.addPage();

      // Cabecera en cada página
      pdf.addImage(headerImgData, "PNG", 0, 0, pdfW, headerH);

      // Línea separadora
      pdf.setDrawColor(13, 148, 136);
      pdf.setLineWidth(1.5);
      pdf.line(0, headerH + separatorH, pdfW, headerH + separatorH);

      // Porción del cuerpo para esta página
      pdf.addImage(bodyImgData, "PNG", 0, contentOffsetY - bodyY, pdfW, bodyTotalH);

      // Footer
      const footerY = pdfH - 14;
      pdf.setDrawColor(13, 148, 136);
      pdf.setLineWidth(0.5);
      pdf.line(20, footerY - 4, pdfW - 20, footerY - 4);
      pdf.setFontSize(8);
      pdf.setTextColor(120);
      const patientName = `${patient?.first_name || ''} ${patient?.last_name || ''}`.trim();
      const genDate = format(new Date(), 'dd/MM/yyyy');
      pdf.text(patientName, 20, footerY + 4);
      pdf.text(`Generado: ${genDate}`, pdfW / 2, footerY + 4, { align: 'center' });
      pdf.text(`Página ${page + 1} de ${totalPages}`, pdfW - 20, footerY + 4, { align: 'right' });
      pdf.setTextColor(0);

      bodyY += usableH;
      page++;
    }
    return pdf;
  };

  const handleDownload = async () => {
    setLoading(true);
    const pdf = await getPDF();
    pdf.save(filename);
    setLoading(false);
  };

  const handlePrint = () => {
    const header = document.getElementById("export-header-capture").outerHTML;
    const body = document.getElementById("export-body-capture").outerHTML;
    const w = window.open("", "_blank");
    const patName = `${patient?.first_name || ''} ${patient?.last_name || ''}`.trim();
    const genDate = format(new Date(), 'dd/MM/yyyy');
    w.document.write(`<html><head><title>Historia Clínica</title>
      <style>body{margin:0;padding:16px 16px 60px;font-family:Arial,sans-serif;}
      @media print { @page { size: letter portrait; margin: 0; } body { padding-bottom: 60px; } }
      .pdf-footer{position:fixed;bottom:0;left:0;right:0;padding:6px 20px;border-top:1px solid #0d9488;display:flex;justify-content:space-between;font-size:9px;color:#888;background:white;}
      </style></head><body>
      ${header}
      <hr style="border:none;border-top:2px solid #0d9488;margin:0 0 12px"/>
      ${body}
      <div class="pdf-footer">
        <span>${patName}</span>
        <span>Generado: ${genDate}</span>
        <span>Página 1</span>
      </div>
      </body></html>`);
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 600);
  };

  const handleEmail = async () => {
    if (!patient?.email) return alert("El paciente no tiene email registrado.");
    setLoading(true);
    try {
      const pdf = await getPDF();
      const blob = pdf.output("blob");
      const file = new File([blob], filename, { type: "application/pdf" });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      await base44.integrations.Core.SendEmail({
        to: patient.email,
        subject: `Historia Clínica ${patient.first_name} ${patient.last_name}`,
        body: `Estimado/a ${patient.first_name},\n\nAdjunto encontrará su historia clínica generada desde ${centro.nombre}.\n\nDescargue su documento aquí: ${file_url}\n\nSaludos,\n${centro.nombre}\n${centro.telefono} | ${centro.email}`,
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
            <p className="text-sm text-slate-500">Paciente: <strong>{patient?.first_name} {patient?.last_name}</strong></p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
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
          </div>
          <div>
            <Label className="mb-2 block">URL del logo del centro (opcional)</Label>
            <Input
              value={centro.logo}
              onChange={e => setCentro(p => ({ ...p, logo: e.target.value }))}
              placeholder="https://... (URL pública de la imagen)"
              className="rounded-xl"
            />
          </div>
        </div>

        <button
          onClick={() => setShowCentroConfig(!showCentroConfig)}
          className="mt-3 text-xs text-teal-600 hover:underline"
        >
          {showCentroConfig ? "▲ Ocultar datos del centro" : "▼ Editar datos del centro (nombre, dirección, teléfono, email)"}
        </button>

        {showCentroConfig && (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl">
            {[["nombre", "Nombre del centro"], ["direccion", "Dirección"], ["telefono", "Teléfono"], ["email", "Email"]].map(([field, lbl]) => (
              <div key={field}>
                <Label className="text-xs mb-1 block">{lbl}</Label>
                <Input value={centro[field]} onChange={e => setCentro(p => ({ ...p, [field]: e.target.value }))} className="rounded-lg text-sm" />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-3 mt-6">
          <Button onClick={() => setPreview(!preview)} variant="outline" className="rounded-xl">
            <Eye className="w-4 h-4 mr-2" />
            {preview ? "Ocultar preview" : "Previsualizar"}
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
          <p className="text-xs text-orange-500 mt-2">⚠ El paciente no tiene email registrado.</p>
        )}
      </div>

      {/* Preview visible */}
      {preview && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-6 py-3 border-b border-slate-100 bg-slate-50">
            <p className="text-sm font-medium text-slate-600">Previsualización del documento</p>
          </div>
          <div className="overflow-x-auto p-4 bg-slate-100">
            <div style={{ transform: "scale(0.82)", transformOrigin: "top left", width: "fit-content", boxShadow: "0 4px 24px rgba(0,0,0,0.12)" }}>
              <Documento tipo={tipo} patient={patient} measurements={measurements} sessions={sessions} centro={centro} />
            </div>
          </div>
        </div>
      )}

      {/* Elementos ocultos para captura PDF */}
      <div style={{ position: "fixed", left: -9999, top: 0, zIndex: -1, background: "white" }}>
        {/* Solo cabecera */}
        <div id="export-header-capture" style={{ fontFamily: "Arial, sans-serif", width: 794, background: "white" }}>
          <CorporateHeader centro={centro} />
        </div>
        {/* Solo cuerpo */}
        <div id="export-body-capture" style={{ fontFamily: "Arial, sans-serif", width: 794, background: "white", padding: "0 24px 24px" }}>
          <PatientInfo patient={patient} tipo={tipo} generated={new Date().toISOString().split("T")[0]} />
          {tipo === "COMPLETA"
            ? <VistaCompleta measurements={measurements} sessions={sessions} />
            : <VistaResumen measurements={measurements} />
          }
          <div style={{ marginTop: 32, borderTop: "1px solid #e2e8f0", paddingTop: 8, fontSize: 10, color: "#94a3b8", textAlign: "center" }}>
            {centro.nombre} — {centro.direccion} — {centro.telefono} — {centro.email}
          </div>
        </div>
      </div>
    </motion.div>
  );
}