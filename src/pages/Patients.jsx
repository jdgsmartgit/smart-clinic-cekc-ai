import React, { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { Link } from "react-router-dom";
import { createPageUrl } from "../utils";
import { motion } from "framer-motion";
import { UserPlus, Users, Filter, ChevronLeft, ChevronRight, ShieldAlert } from "lucide-react";
import ImportExportButtons from "../components/ImportExportButtons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger } from
"@/components/ui/dropdown-menu";
import SearchBar from "../components/patients/SearchBar";
import PatientCard from "../components/patients/PatientCard";

const PAGE_SIZE = 20;

export default function Patients() {
  const { filtroSede, scopeData } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Debounce search input by 300ms
  useEffect(() => {
    const t = setTimeout(() => {setDebouncedSearch(searchQuery);setPage(1);}, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Reset page on filter change
  useEffect(() => {setPage(1);}, [statusFilter]);

  // Load all patients for client-side filtering
  const filtro = filtroSede();
  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients", filtro],
    queryFn: () => Object.keys(filtro).length ?
    base44.entities.Patient.filter(filtro, "-created_date", 10000) :
    base44.entities.Patient.list("-created_date", 10000),
    staleTime: 60000
  });

  const totalRegistered = patients.length;

  const filteredPatients = useMemo(() => {
    return patients.filter((patient) => {
      const searchLower = debouncedSearch.toLowerCase();
      // Build multiple name combinations to support partial queries like "Juan García" or "Juan Carlos García"
      const firstName = (patient.first_name || "").toLowerCase().trim();
      const lastName = (patient.last_name || "").toLowerCase().trim();
      const firstNames = firstName.split(/\s+/); // ["juan", "carlos"]
      const lastNames = lastName.split(/\s+/); // ["garcia", "lopez"]
      const queryWords = searchLower.trim().split(/\s+/);

      // Check if every query word is found somewhere in first or last name parts
      const allWordsMatch = queryWords.every((word) =>
      [...firstNames, ...lastNames].some((part) => part.startsWith(word))
      );

      const matchesSearch =
      !debouncedSearch ||
      allWordsMatch ||
      patient.document_number?.toLowerCase().includes(searchLower) ||
      patient.phone?.includes(debouncedSearch) ||
      patient.email?.toLowerCase().includes(searchLower);

      const matchesStatus =
      statusFilter === "all" ? patient.status !== "Archivado" :
      statusFilter === "active" ? patient.status === "Activo" || !patient.status :
      statusFilter === "inactive" ? patient.status === "Inactivo" :
      statusFilter === "archived" ? patient.status === "Archivado" : true;

      return matchesSearch && matchesStatus;
    });
  }, [patients, debouncedSearch, statusFilter]);

  const totalPages = Math.ceil(filteredPatients.length / PAGE_SIZE);
  const paginatedPatients = filteredPatients.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden gap-3 lg:gap-4">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 max-lg:gap-2 max-lg:justify-end shrink-0">
        
        <div className="max-lg:hidden">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800">
            Pacientes
          </h1>
          <p className="text-slate-500 mt-1">
            {debouncedSearch || statusFilter !== "all" ?
            `${filteredPatients.length} resultados · ${totalRegistered} registrados en total` :
            `${totalRegistered} pacientes registrados`}
          </p>
        </div>
        <div className="hidden lg:flex items-center gap-2">
          <Link to="/ConsolidacionPacientes">
            <Button type="button" variant="outline" className="rounded-xl h-11">
              <ShieldAlert className="w-4 h-4 mr-2" /> Integridad de pacientes
            </Button>
          </Link>
          <ImportExportButtons
            entityName="pacientes"
            iconOnlyOnMobile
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
            { key: "status", label: "Estado" }]
            }
            data={patients}
            onImport={async (rows) => {
              for (const row of rows) {
                if (row.first_name && row.last_name) {
                  await base44.entities.Patient.create({ ...row, ...scopeData() });
                }
              }
            }} />
          
          <Link to={createPageUrl("NewPatient")}>
            <Button aria-label="Nuevo paciente" title="Nuevo paciente" className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white shadow-lg shadow-teal-200 rounded-xl h-11 px-5 max-lg:h-9 max-lg:w-9 max-lg:px-0">
              <UserPlus className="w-5 h-5 mr-2 max-lg:mr-0" />
              <span className="max-lg:hidden">Nuevo Paciente</span>
            </Button>
          </Link>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex flex-row gap-2 max-lg:gap-2 shrink-0">
        
        <div className="flex-1">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por nombre, documento, teléfono o correo..." />
          
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Filtrar pacientes por estado"
              title="Filtrar por estado"
              className="h-10 w-10 shrink-0 rounded-xl bg-white my-1 [&_svg]:size-4">
              
              <Filter className="w-4 h-4 text-slate-500" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem onSelect={() => setStatusFilter("all")}>Todos</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setStatusFilter("active")}>Activos</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setStatusFilter("inactive")}>Inactivos</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setStatusFilter("archived")}>Archivados</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <Link to="/ConsolidacionPacientes">
            <Button type="button" variant="outline" size="icon" aria-label="Integridad de pacientes" title="Integridad de pacientes" className="rounded-xl h-9 w-9">
              <ShieldAlert className="w-4 h-4" />
            </Button>
          </Link>
          <ImportExportButtons
            entityName="pacientes"
            iconOnlyOnMobile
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
            { key: "status", label: "Estado" }]
            }
            data={patients}
            onImport={async (rows) => {
              for (const row of rows) {
                if (row.first_name && row.last_name) {
                  await base44.entities.Patient.create({ ...row, ...scopeData() });
                }
              }
            }} />
          
          <Link to={createPageUrl("NewPatient")}>
            <Button aria-label="Nuevo paciente" title="Nuevo paciente" className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white shadow-lg shadow-teal-200 rounded-xl h-9 w-9 px-0">
              <UserPlus className="w-5 h-5" />
            </Button>
          </Link>
        </div>
      </motion.div>

      {/* Área desplazable del listado: encabezado, búsqueda y paginación permanecen visibles */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
        {isLoading ? (
          <div className="grid gap-4">
            {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
          </div>
        ) : filteredPatients.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl p-12 text-center shadow-sm border border-slate-100">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-800 mb-2">
              {searchQuery || statusFilter !== "all" ? "No se encontraron pacientes" : "Aún no tienes pacientes"}
            </h3>
            <p className="text-slate-500 mb-6 max-w-sm mx-auto">
              {searchQuery || statusFilter !== "all"
                ? "Intenta con otros términos de búsqueda o filtros"
                : "Comienza registrando tu primer paciente para crear su historia clínica"}
            </p>
            {!searchQuery && statusFilter === "all" && (
              <Link to={createPageUrl("NewPatient")}>
                <Button className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                  <UserPlus className="w-4 h-4 mr-2" />Registrar Paciente
                </Button>
              </Link>
            )}
          </motion.div>
        ) : (
          <div className="grid gap-4 pb-2">
            {paginatedPatients.map((patient, index) => (
              <PatientCard key={patient.id} patient={patient} index={(page - 1) * PAGE_SIZE + index} />
            ))}
          </div>
        )}
      </div>

      {/* Pie fijo: indicador y controles siempre visibles */}
      {!isLoading && filteredPatients.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-white/95 py-2">
          <p className="text-xs sm:text-sm text-slate-500">
            Página {page} de {Math.max(totalPages, 1)} · mostrando {paginatedPatients.length} de {filteredPatients.length}
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} aria-label="Página anterior">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const start = Math.max(1, Math.min(page - 2, totalPages - 4));
                const p = start + i;
                return (
                  <Button key={p} size="sm" variant={p === page ? "default" : "outline"} className="rounded-xl w-8 sm:w-9" onClick={() => setPage(p)}>
                    {p}
                  </Button>
                );
              })}
              <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} aria-label="Página siguiente">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>);

}