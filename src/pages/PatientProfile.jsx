import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "../utils";
import { motion } from "framer-motion";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import PatientHeader from "../components/profile/PatientHeader";
import ProfileNavigation from "../components/profile/ProfileNavigation";
import GeneralDataSection from "../components/profile/sections/GeneralDataSection";
import MedicalHistorySection from "../components/profile/sections/MedicalHistorySection";
import InitialAssessmentSection from "../components/profile/sections/InitialAssessmentSection";
import MeasurementsSection from "../components/profile/sections/MeasurementsSection";
import TreatmentsSection from "../components/profile/sections/TreatmentsSection";
import SessionsSection from "../components/profile/sections/SessionsSection";
import PhotosSection from "../components/profile/sections/PhotosSection";
import ConsentsSection from "../components/profile/sections/ConsentsSection";
import LifestyleSection from "../components/profile/sections/LifestyleSection";
import NotesSection from "../components/profile/sections/NotesSection";

export default function PatientProfile() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const patientId = urlParams.get("id");

  const [activeSection, setActiveSection] = useState("general");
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
    queryFn: () => base44.entities.Patient.filter({ id: patientId }).then(res => res[0]),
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
    queryFn: () => base44.entities.TreatmentPlan.filter({ patient_id: patientId }, "-created_date"),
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

  if (!patientId) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">No se especificó un paciente</p>
        <Button onClick={() => navigate(createPageUrl("Patients"))} className="mt-4">
          Ir a Pacientes
        </Button>
      </div>
    );
  }

  if (loadingPatient) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-36 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <Skeleton className="h-[600px] rounded-2xl" />
          <div className="lg:col-span-3">
            <Skeleton className="h-[600px] rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">Paciente no encontrado</p>
        <Button onClick={() => navigate(createPageUrl("Patients"))} className="mt-4">
          Ir a Pacientes
        </Button>
      </div>
    );
  }

  const professionalName = user?.full_name || "";
  const patientFullName = `${patient.first_name} ${patient.last_name}`;

  const renderSection = () => {
    switch (activeSection) {
      case "general":
        return <GeneralDataSection patient={patient} />;
      case "medical":
        return (
          <MedicalHistorySection
            patientId={patientId}
            medicalHistory={medicalHistory}
            onUpdate={refetchMedicalHistory}
          />
        );
      case "assessment":
        return (
          <InitialAssessmentSection
            patientId={patientId}
            assessment={initialAssessment}
            onUpdate={refetchAssessment}
            professionalName={professionalName}
          />
        );
      case "measurements":
        return (
          <MeasurementsSection
            patientId={patientId}
            measurements={measurements}
            onUpdate={refetchMeasurements}
          />
        );
      case "treatments":
        return (
          <TreatmentsSection
            patientId={patientId}
            treatments={treatments}
            sessions={sessions}
            onUpdate={refetchTreatments}
            professionalName={professionalName}
          />
        );
      case "sessions":
        return (
          <SessionsSection
            patientId={patientId}
            sessions={sessions}
            treatments={treatments}
            onUpdate={refetchSessions}
            onTreatmentsUpdate={refetchTreatments}
            professionalName={professionalName}
          />
        );
      case "photos":
        return (
          <PhotosSection
            patientId={patientId}
            photos={photos}
            treatments={treatments}
            onUpdate={refetchPhotos}
          />
        );
      case "consents":
        return (
          <ConsentsSection
            patientId={patientId}
            consents={consents}
            treatments={treatments}
            patientName={patientFullName}
            onUpdate={refetchConsents}
          />
        );
      case "lifestyle":
        return (
          <LifestyleSection
            patientId={patientId}
            lifestyle={lifestyle}
            onUpdate={refetchLifestyle}
          />
        );
      case "notes":
        return (
          <NotesSection
            patientId={patientId}
            notes={notes}
            onUpdate={refetchNotes}
            professionalName={professionalName}
          />
        );
      default:
        return <GeneralDataSection patient={patient} />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
      >
        <Button
          variant="ghost"
          onClick={() => navigate(createPageUrl("Patients"))}
          className="rounded-xl mb-2"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver a Pacientes
        </Button>
      </motion.div>

      {/* Patient Header */}
      <PatientHeader
        patient={patient}
        onEdit={() => navigate(createPageUrl(`EditPatient?id=${patientId}`))}
      />

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Navigation - Hidden on mobile, shown as dropdown or tabs */}
        <div className="hidden lg:block">
          <ProfileNavigation
            activeSection={activeSection}
            onSectionChange={setActiveSection}
          />
        </div>

        {/* Mobile Navigation */}
        <div className="lg:hidden">
          <select
            value={activeSection}
            onChange={(e) => setActiveSection(e.target.value)}
            className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium"
          >
            <option value="general">Datos Generales</option>
            <option value="medical">Antecedentes</option>
            <option value="assessment">Valoración</option>
            <option value="measurements">Mediciones</option>
            <option value="treatments">Tratamientos</option>
            <option value="sessions">Sesiones</option>
            <option value="photos">Fotografías</option>
            <option value="consents">Consentimientos</option>
            <option value="lifestyle">Estilo de Vida</option>
            <option value="notes">Notas</option>
          </select>
        </div>

        {/* Section Content */}
        <div className="lg:col-span-3">
          {renderSection()}
        </div>
      </div>
    </div>
  );
}