import React, { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { createPageUrl } from "../utils";
import { motion } from "framer-motion";
import { UserPlus, Users, Filter } from "lucide-react";
import ImportExportButtons from "../components/ImportExportButtons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import SearchBar from "../components/patients/SearchBar";
import PatientCard from "../components/patients/PatientCard";

export default function Patients() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Debounce search input by 300ms to avoid filtering on every keystroke
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Load all patients only when searching, otherwise load first 200
  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients", !!debouncedSearch],
    queryFn: () => base44.entities.Patient.list("-created_date", debouncedSearch ? 5000 : 200),
  });

  const filteredPatients = useMemo(() => {
    return patients.filter((patient) => {
      const searchLower = debouncedSearch.toLowerCase();
      const matchesSearch =
        !debouncedSearch ||
        patient.first_name?.toLowerCase().includes(searchLower) ||
        patient.last_name?.toLowerCase().includes(searchLower) ||
        patient.document_number?.toLowerCase().includes(searchLower) ||
        patient.phone?.includes(debouncedSearch) ||
        patient.email?.toLowerCase().includes(searchLower);

      const matchesStatus =
        statusFilter === "all" ? patient.status !== "Archivado" :
        statusFilter === "active" ? (patient.status === "Activo" || !patient.status) :
        statusFilter === "inactive" ? patient.status === "Inactivo" :
        statusFilter === "archived" ? patient.status === "Archivado" : true;

      return matchesSearch && matchesStatus;
    });
  }, [patients, debouncedSearch, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800">
            Pacientes
          </h1>
          <p className="text-slate-500 mt-1">
            {filteredPatients.length !== patients.length
              ? `${filteredPatients.length} de ${patients.length} pacientes`
              : `${patients.length} pacientes registrados`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImportExportButtons
            entityName="pacientes"
            columns={[
              { key: "first_name", label: "Nombres" },
              { key: "last_name", label: "Apellidos" },
              { key: "document_type", label: "Tipo Documento" },
              { key: "document_number", label: "N° Documento" },
              { key: "birth_date", label: "Fecha Nacimiento" },
              { key: "sex", label: "Sexo" },
              { key: "phone", label: "Teléfono" },
              { key: "email", label: "Email" },
              { key: "address", label: "Dirección" },
              { key: "status", label: "Estado" },
            ]}
            data={patients}
            onImport={async (rows) => {
              for (const row of rows) {
                if (row.first_name && row.last_name) {
                  await base44.entities.Patient.create(row);
                }
              }
            }}
          />
          <Link to={createPageUrl("NewPatient")}>
            <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white shadow-lg shadow-teal-200 rounded-xl h-11 px-5">
              <UserPlus className="w-5 h-5 mr-2" />
              Nuevo Paciente
            </Button>
          </Link>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex flex-col sm:flex-row gap-4"
      >
        <div className="flex-1">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por nombre, documento, teléfono o correo..."
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44 h-12 rounded-xl bg-white">
            <Filter className="w-4 h-4 mr-2 text-slate-400" />
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos (activos)</SelectItem>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="inactive">Inactivos</SelectItem>
            <SelectItem value="archived">Archivados</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      {/* Patient List */}
      {isLoading ? (
        <div className="grid gap-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : filteredPatients.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl p-12 text-center shadow-sm border border-slate-100"
        >
          <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-800 mb-2">
            {searchQuery || statusFilter !== "all"
              ? "No se encontraron pacientes"
              : "Aún no tienes pacientes"}
          </h3>
          <p className="text-slate-500 mb-6 max-w-sm mx-auto">
            {searchQuery || statusFilter !== "all"
              ? "Intenta con otros términos de búsqueda o filtros"
              : "Comienza registrando tu primer paciente para crear su historia clínica"}
          </p>
          {!searchQuery && statusFilter === "all" && (
            <Link to={createPageUrl("NewPatient")}>
              <Button className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                <UserPlus className="w-4 h-4 mr-2" />
                Registrar Paciente
              </Button>
            </Link>
          )}
        </motion.div>
      ) : (
        <div className="grid gap-4">
          {filteredPatients.map((patient, index) => (
            <PatientCard key={patient.id} patient={patient} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}