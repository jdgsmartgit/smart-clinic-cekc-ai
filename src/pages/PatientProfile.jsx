import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "../utils";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, Receipt, TrendingUp, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { fmtMonto } from "@/utils/formatDate";
import { useRegional } from "@/lib/RegionalContext";

import PatientSidebar from "../components/profile/PatientSidebar";
import MobileSectionNav from "../components/profile/MobileSectionNav";
import GeneralDataSection from "../components/profile/sections/GeneralDataSection";
import MedicalHistorySection from "../components/profile/sections/MedicalHistorySection";
import InitialAssessmentSection from "../components/profile/sections/InitialAssessmentSection";
import MeasurementsSection from "../components/profile/sections/MeasurementsSection";
import TreatmentsSection from "../components/profile/sections/TreatmentsSection";


import ConsentsSection from "../components/profile/sections/ConsentsSection";
import LifestyleSection from "../components/profile/sections/LifestyleSection";
import NotesSection from "../components/profile/sections/NotesSection";

import WeightControlSection from "../components/profile/sections/WeightControlSection";
import BodyProgressSection from "../components/profile/sections/BodyProgressSection";
import ExportSection from "../components/profile/sections/ExportSection";
import EstadoCuentaSection from "../components/profile/sections/EstadoCuentaSection";
import CitasSection from "../components/profile/sections/CitasSection";
import FidelizacionSection from "../components/profile/sections/FidelizacionSection";

export default function PatientProfile() {
  const { config: regionalConfig } = useRegional();
  const fmt = (n) => fmtMonto(n, regionalConfig);
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const patientId = urlParams.get("id");

  const [activeSection, setActiveSection] = useState("general");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (error) {
        console.error("Error loading user:", error);
      }
    };
    loadUser();
  }, []);

  const { data: patient, isLoading: loadingPatient } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => base44.entities.Patient.get(patientId),
    enabled: !!patientId,
  });

  const { data: medicalHistory, refetch: refetchMedicalHistory } = useQuery({
    queryKey: ["medicalHistory", patientId],
    queryFn: () => base44.entities.MedicalHistory.filter({ patient_id: patientId }).then(res => res[0]),
    enabled: !!patientId,
  });

  const { data: initialAssessment, refetch: refetchAssessment } = useQuery({
    queryKey: ["initialAssessment", patientId],
    queryFn: () => base44.entities.InitialAssessment.filter({ patient_id: patientId }).then(res => res[0]),
    enabled: !!patientId,
  });

  const { data: measurements = [], refetch: refetchMeasurements } = useQuery({
    queryKey: ["measurements", patientId],
    queryFn: () => base44.entities.BodyMeasurement.filter({ patient_id: patientId }, "-measurement_date"),
    enabled: !!patientId,
  });

  const { data: treatments = [], refetch: refetchTreatments } = useQuery({
    queryKey: ["treatments", patientId],
    // Los tratamientos invasivos no se muestran en el perfil del paciente.
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: patientId }, "-created_date")
      .then((rows) => (rows || []).filter((t) => !t.is_invasive)),
    enabled: !!patientId,
  });

  const { data: sessions = [], refetch: refetchSessions } = useQuery({
    queryKey: ["sessions", patientId],
    queryFn: () => base44.entities.SessionEvolution.filter({ patient_id: patientId }, "-session_date"),
    enabled: !!patientId,
  });

  const { data: photos = [], refetch: refetchPhotos } = useQuery({
    queryKey: ["photos", patientId],
    queryFn: () => base44.entities.PhotoRecord.filter({ patient_id: patientId }, "-photo_date"),
    enabled: !!patientId,
  });

  const { data: consents = [], refetch: refetchConsents } = useQuery({
    queryKey: ["consents", patientId],
    queryFn: () => base44.entities.Consent.filter({ patient_id: patientId }, "-consent_date"),
    enabled: !!patientId,
  });

  const { data: lifestyle, refetch: refetchLifestyle } = useQuery({
    queryKey: ["lifestyle", patientId],
    queryFn: () => base44.entities.LifestyleHabits.filter({ patient_id: patientId }).then(res => res[0]),
    enabled: !!patientId,
  });

  const { data: notes = [], refetch: refetchNotes } = useQuery({
    queryKey: ["notes", patientId],
    queryFn: () => base44.entities.ClinicalNote.filter({ patient_id: patientId }, "-note_date"),
    enabled: !!patientId,
  });

  const { data: facturas = [] } = useQuery({
    queryKey: ["facturas_paciente", patientId],
    queryFn: () => base44.entities.Factura.filter({ cliente_id: patientId }),
    enabled: !!patientId,
  });

  const resumenFinanciero = useMemo(() => {
    const totalFacturado = facturas.reduce((s, f) => s + (f.total || 0), 0);
    const totalAbonado = facturas.reduce((s, f) => s + Math.max(0, (f.total || 0) - (f.saldo ?? f.total ?? 0)), 0);
    const totalPorPagar = facturas.reduce((s, f) => s + Math.max(0, f.saldo ?? 0), 0);
    return { totalFacturado, totalAbonado, totalPorPagar };
  }, [facturas]);



  // Calcular estado de cada sección
  const sectionStatus = useMemo(() => ({
    general: !!patient,
    medical: !!medicalHistory,
    assessment: !!initialAssessment,
    measurements: (measurements ?? []).length > 0,
    lifestyle: !!lifestyle,
    consents: (consents ?? []).length > 0,
    treatments: (treatments ?? []).length > 0,
    notes: (notes ?? []).length > 0,
    weight: false,
  }), [patient, medicalHistory, initialAssessment, measurements, lifestyle, consents, treatments, notes]);

  if (!patientId) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-500 mb-4">No se especificó un paciente</p>
          <Button onClick={() => navigate(createPageUrl("Patients"))}>
            Ir a Pacientes
          </Button>
        </div>
      </div>
    );
  }

  if (loadingPatient) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-teal-500" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-500 mb-4">Paciente no encontrado</p>
          <Button onClick={() => navigate(createPageUrl("Patients"))}>
            Ir a Pacientes
          </Button>
        </div>
      </div>
    );
  }

  const professionalName = user?.full_name || "";
  const patientFullName = `${patient.first_name} ${patient.last_name}`;

  const NAV_ORDER = ["general","medical","assessment","measurements","lifestyle","consents","treatments","citas","notes","weight","progress","export","cuenta","fidelizacion"];

  const handleSave = () => {
    toast.success("Datos del paciente guardados", { position: "top-right" });
    const currentIdx = NAV_ORDER.indexOf(activeSection);
    if (currentIdx >= 0 && currentIdx < NAV_ORDER.length - 1) {
      setTimeout(() => setActiveSection(NAV_ORDER[currentIdx + 1]), 900);
    }
  };

  const renderSection = () => {
    const sectionProps = {
      patientId,
      professionalName,
      onSave: handleSave,
    };

    switch (activeSection) {
      case "general":
        return <GeneralDataSection patient={patient} />;
      case "medical":
        return (
          <MedicalHistorySection
            {...sectionProps}
            medicalHistory={medicalHistory}
            onUpdate={refetchMedicalHistory}
          />
        );
      case "assessment":
        return (
          <InitialAssessmentSection
            {...sectionProps}
            assessment={initialAssessment}
            onUpdate={refetchAssessment}
          />
        );
      case "measurements":
        return (
          <MeasurementsSection
            {...sectionProps}
            measurements={measurements}
            patient={patient}
            onUpdate={refetchMeasurements}
            onSave={handleSave}
          />
        );
      case "treatments":
        return (
          <TreatmentsSection
            {...sectionProps}
            patient={patient}
            measurements={measurements}
            treatments={treatments}
            sessions={sessions}
            photos={photos}
            onUpdate={refetchTreatments}
            onSessionsUpdate={refetchSessions}
            onPhotosUpdate={refetchPhotos}
          />
        );
      case "consents":
        return (
          <ConsentsSection
            patientId={patientId}
            patientName={patientFullName}
            onUpdate={refetchConsents}
          />
        );
      case "lifestyle":
        return (
          <LifestyleSection
            {...sectionProps}
            lifestyle={lifestyle}
            onUpdate={refetchLifestyle}
            onSave={handleSave}
          />
        );

      case "notes":
        return (
          <NotesSection
            {...sectionProps}
            notes={notes}
            onUpdate={refetchNotes}
            onSave={handleSave}
          />
        );
      case "weight":
        return (
          <WeightControlSection
            {...sectionProps}
            patient={patient}
            initialAssessment={initialAssessment}
            lifestyle={lifestyle}
          />
        );
      case "progress":
        return (
          <BodyProgressSection
            measurements={measurements}
          />
        );
      case "export":
        return (
          <ExportSection
            patient={patient}
            initialAssessment={initialAssessment}
            lifestyle={lifestyle}
            measurements={measurements}
            treatments={treatments}
            sessions={sessions}
            consents={consents}
          />
        );
      case "citas":
        return <CitasSection patientId={patientId} />;
      case "cuenta":
        return <EstadoCuentaSection patientId={patientId} />;
      case "fidelizacion":
        return <FidelizacionSection patientId={patientId} />;
      default:
        return <GeneralDataSection patient={patient} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <PatientSidebar
          patient={patient}
          activeSection={activeSection}
          onSectionChange={setActiveSection}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          sectionStatus={sectionStatus}
        />
      </div>

      {/* Mobile Navigation */}
      <MobileSectionNav
        patient={patient}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        sectionStatus={sectionStatus}
      />

      {/* Main Content */}
      <main
        className={`min-h-screen transition-all duration-200 ${
          sidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[280px]"
        } pt-16 lg:pt-0`}
      >
        <div className="h-screen overflow-y-auto">
          {/* Resumen financiero del paciente */}
          {facturas.length > 0 && (
            <div className="px-4 pt-4 md:px-6 lg:px-8 md:pt-6 lg:pt-8 max-w-5xl">
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-white border border-slate-100 rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
                  <div className="p-2 bg-blue-50 rounded-lg shrink-0">
                    <Receipt className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 truncate">Total Facturado</p>
                    <p className="font-bold text-slate-800 text-sm truncate">{fmt(resumenFinanciero.totalFacturado)}</p>
                  </div>
                </div>
                <div className="bg-white border border-slate-100 rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm">
                  <div className="p-2 bg-green-50 rounded-lg shrink-0">
                    <TrendingUp className="w-4 h-4 text-green-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 truncate">Total Abonado</p>
                    <p className="font-bold text-green-700 text-sm truncate">{fmt(resumenFinanciero.totalAbonado)}</p>
                  </div>
                </div>
                <div className={`border rounded-xl px-4 py-3 flex items-center gap-3 shadow-sm ${resumenFinanciero.totalPorPagar > 0 ? "bg-orange-50 border-orange-200" : "bg-white border-slate-100"}`}>
                  <div className={`p-2 rounded-lg shrink-0 ${resumenFinanciero.totalPorPagar > 0 ? "bg-orange-100" : "bg-slate-50"}`}>
                    <AlertCircle className={`w-4 h-4 ${resumenFinanciero.totalPorPagar > 0 ? "text-orange-600" : "text-slate-400"}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 truncate">Por Pagar</p>
                    <p className={`font-bold text-sm truncate ${resumenFinanciero.totalPorPagar > 0 ? "text-orange-700" : "text-slate-800"}`}>{fmt(resumenFinanciero.totalPorPagar)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
          <div className="p-4 md:p-6 lg:p-8 max-w-5xl pt-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {renderSection()}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}