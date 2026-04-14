import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, FileText, Search, Loader2, LayoutDashboard, List, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

import FormularioDashboard from "../components/formularios/FormularioDashboard";
import FormularioCard from "../components/formularios/FormularioCard";
import FormularioEditor from "../components/formularios/FormularioEditor";
import FormularioPreview from "../components/formularios/FormularioPreview";

const TIPOS = [
  "Todos",
  "Consentimiento informado","Encuesta de satisfacción","Formulario clínico",
  "Prueba cutánea","Prueba de alergias","Evaluación técnica",
  "Examen teórico","Evaluación práctica","Checklist clínico",
  "Formulario administrativo","Formulario personalizado"
];

export default function Formularios() {
  const queryClient = useQueryClient();
  const [view, setView] = useState("list"); // "list" | "editor" | "dashboard"
  const [editingFormulario, setEditingFormulario] = useState(null);
  const [previewFormulario, setPreviewFormulario] = useState(null);
  const [search, setSearch] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("Todos");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [filtroAplica, setFiltroAplica] = useState("Todos");

  const { data: formularios = [], isLoading } = useQuery({
    queryKey: ["formularios"],
    queryFn: () => base44.entities.Formulario.list("-created_date")
  });

  const { data: respuestas = [] } = useQuery({
    queryKey: ["formulario_respuestas"],
    queryFn: () => base44.entities.FormularioRespuesta.list("-created_date", 200)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Formulario.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["formularios"] }); toast.success("Formulario eliminado"); }
  });

  const duplicateMutation = useMutation({
    mutationFn: (f) => base44.entities.Formulario.create({
      ...f,
      id: undefined, created_date: undefined, updated_date: undefined,
      nombre_formulario: `${f.nombre_formulario} (copia)`,
      estado: "Borrador",
      version: "1.0"
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["formularios"] }); toast.success("Formulario duplicado"); }
  });

  const filtered = formularios.filter(f => {
    const matchSearch = !search || (f.nombre_formulario || "").toLowerCase().includes(search.toLowerCase()) || (f.descripcion || "").toLowerCase().includes(search.toLowerCase());
    const matchTipo = filtroTipo === "Todos" || f.tipo_formulario === filtroTipo;
    const matchEstado = filtroEstado === "Todos" || f.estado === filtroEstado;
    const matchAplica = filtroAplica === "Todos" || (f.aplica_a || []).includes(filtroAplica);
    return matchSearch && matchTipo && matchEstado && matchAplica;
  });

  if (view === "editor") {
    return (
      <div className="p-6 lg:p-8 max-w-5xl mx-auto">
        <FormularioEditor
          formularioExistente={editingFormulario}
          onBack={() => { setView("list"); setEditingFormulario(null); }}
        />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Formularios</h1>
          <p className="text-slate-500 text-sm mt-1">Gestión de formularios, consentimientos y evaluaciones</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
            <button onClick={() => setView("dashboard")}
              className={`p-2 rounded-lg transition-all ${view === "dashboard" ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"}`}>
              <LayoutDashboard className="w-4 h-4" />
            </button>
            <button onClick={() => setView("list")}
              className={`p-2 rounded-lg transition-all ${view === "list" ? "bg-white shadow text-slate-800" : "text-slate-500 hover:text-slate-700"}`}>
              <List className="w-4 h-4" />
            </button>
          </div>
          <Button onClick={() => { setEditingFormulario(null); setView("editor"); }}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
            <Plus className="w-4 h-4 mr-2" /> Nuevo Formulario
          </Button>
        </div>
      </div>

      {view === "dashboard" && (
        <FormularioDashboard formularios={formularios} respuestas={respuestas} />
      )}

      {view === "list" && (
        <>
          {/* Filtros */}
          <div className="flex gap-3 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar formularios..." className="pl-9 rounded-xl" />
            </div>
            <Select value={filtroTipo} onValueChange={setFiltroTipo}>
              <SelectTrigger className="w-48 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIPOS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filtroEstado} onValueChange={setFiltroEstado}>
              <SelectTrigger className="w-36 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Todos">Todos los estados</SelectItem>
                <SelectItem value="Activo">Activo</SelectItem>
                <SelectItem value="Borrador">Borrador</SelectItem>
                <SelectItem value="Inactivo">Inactivo</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filtroAplica} onValueChange={setFiltroAplica}>
              <SelectTrigger className="w-40 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Todos">Todos</SelectItem>
                <SelectItem value="Paciente">Paciente</SelectItem>
                <SelectItem value="Colaborador">Colaborador</SelectItem>
                <SelectItem value="Proveedor">Proveedor</SelectItem>
                <SelectItem value="Otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-teal-500" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-slate-400">
              <FileText className="w-14 h-14 mx-auto mb-3 text-slate-200" />
              <p className="font-medium">{formularios.length === 0 ? "No hay formularios" : "Sin resultados"}</p>
              <p className="text-sm mt-1">{formularios.length === 0 ? "Crea el primer formulario con el botón de arriba" : "Intenta con otros filtros"}</p>
              {formularios.length === 0 && (
                <Button onClick={() => { setEditingFormulario(null); setView("editor"); }} className="mt-4 bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                  <Plus className="w-4 h-4 mr-2" /> Crear formulario
                </Button>
              )}
            </div>
          ) : (
            <motion.div layout className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              <AnimatePresence>
                {filtered.map(f => (
                  <motion.div key={f.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
                    <FormularioCard
                      formulario={f}
                      onEdit={() => { setEditingFormulario(f); setView("editor"); }}
                      onDelete={() => deleteMutation.mutate(f.id)}
                      onDuplicate={() => duplicateMutation.mutate(f)}
                      onView={() => setPreviewFormulario(f)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </>
      )}

      {/* Preview Dialog */}
      <Dialog open={!!previewFormulario} onOpenChange={o => !o && setPreviewFormulario(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Vista previa — {previewFormulario?.nombre_formulario}</DialogTitle>
          </DialogHeader>
          {previewFormulario && <FormularioPreview formulario={previewFormulario} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}