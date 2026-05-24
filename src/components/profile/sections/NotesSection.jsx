import React, { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { StickyNote, Save, Loader2, Plus, AlertTriangle, MessageSquare, Bell, ClipboardList, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";

const noteTypeIcons = {
  "Observación general": MessageSquare,
  "Alerta importante": AlertTriangle,
  "Recomendación": ClipboardList,
  "Seguimiento": Bell
};

const noteTypeColors = {
  "Observación general": "bg-slate-100 text-slate-700",
  "Alerta importante": "bg-red-100 text-red-700",
  "Recomendación": "bg-blue-100 text-blue-700",
  "Seguimiento": "bg-purple-100 text-purple-700"
};

export default function NotesSection({ patientId, notes = [], onUpdate, professionalName, onSave }) {
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [formData, setFormData] = useState({
    note_date: formatBogota(new Date(), "yyyy-MM-dd"),
    note_type: "",
    content: "",
    is_alert: false,
    professional_name: professionalName || ""
  });

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data, patient_id: patientId, ...(editingId ? {} : tenantScope) };
      return editingId
        ? base44.entities.ClinicalNote.update(editingId, payload)
        : base44.entities.ClinicalNote.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes", patientId] });
      setIsOpen(false);
      setEditingId(null);
      resetForm();
      onUpdate?.();
      onSave?.();
    },
    onError: () => toast.error("Error al guardar")
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ClinicalNote.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes", patientId] });
      toast.success("Nota eliminada");
      setDeleteId(null);
      onUpdate?.();
    },
    onError: () => toast.error("Error al eliminar")
  });

  const openEdit = (note) => {
    setEditingId(note.id);
    setFormData({ note_date: note.note_date || formatBogota(new Date(), "yyyy-MM-dd"), note_type: note.note_type || "", content: note.content || "", is_alert: note.is_alert || false, professional_name: note.professional_name || "" });
    setIsOpen(true);
  };

  const resetForm = () => {
    setFormData({
      note_date: formatBogota(new Date(), "yyyy-MM-dd"),
      note_type: "",
      content: "",
      is_alert: false,
      professional_name: professionalName || ""
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.content || !formData.note_type) {
      toast.error("Completa los campos obligatorios");
      return;
    }
    saveMutation.mutate(formData);
  };

  const sortedNotes = [...notes].sort((a, b) => 
    new Date(b.note_date) - new Date(a.note_date)
  );

  const alerts = notes.filter(n => n.is_alert);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Active Alerts */}
      {alerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h4 className="font-semibold text-red-800">Alertas Activas</h4>
          </div>
          <div className="space-y-2">
            {alerts.map((alert) => (
              <div key={alert.id} className="bg-white/80 rounded-lg p-3">
                <p className="text-sm text-red-700">{alert.content}</p>
                <p className="text-xs text-red-500 mt-1">
                  {formatBogota(alert.note_date, "dd/MM/yyyy")} - {alert.professional_name || "Sin asignar"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-teal-600" />
            Notas y Observaciones
          </h3>
          <Dialog open={isOpen} onOpenChange={(o) => { if (!o) { setIsOpen(false); setEditingId(null); resetForm(); } }}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Nueva Nota
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{editingId ? "Editar Nota" : "Agregar Nota"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Fecha</Label>
                    <input
                      type="date"
                      value={formData.note_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, note_date: e.target.value }))}
                      className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm mt-1"
                    />
                  </div>
                  <div>
                    <Label>Tipo de nota *</Label>
                    <Select
                      value={formData.note_type}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, note_type: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Observación general">Observación general</SelectItem>
                        <SelectItem value="Alerta importante">Alerta importante</SelectItem>
                        <SelectItem value="Recomendación">Recomendación</SelectItem>
                        <SelectItem value="Seguimiento">Seguimiento</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>Contenido *</Label>
                  <Textarea
                    value={formData.content}
                    onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                    placeholder="Escribe la nota..."
                    className="mt-1 rounded-xl"
                    rows={4}
                  />
                </div>

                <div>
                  <Label>Profesional</Label>
                  <input
                    type="text"
                    value={formData.professional_name}
                    onChange={(e) => setFormData(prev => ({ ...prev, professional_name: e.target.value }))}
                    placeholder="Nombre del profesional"
                    className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm mt-1"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-red-50 rounded-xl">
                  <div>
                    <Label className="text-red-700">Marcar como alerta</Label>
                    <p className="text-xs text-red-600">Se mostrará destacada en el perfil</p>
                  </div>
                  <Switch
                    checked={formData.is_alert}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_alert: checked }))}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    {editingId ? "Actualizar" : "Guardar"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {sortedNotes.length === 0 ? (
          <div className="text-center py-12">
            <StickyNote className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay notas registradas</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedNotes.map((note) => {
              const Icon = noteTypeIcons[note.note_type] || MessageSquare;
              return (
                <div
                  key={note.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    note.is_alert 
                      ? 'border-red-200 bg-red-50' 
                      : 'border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      note.is_alert ? 'bg-red-100' : 'bg-slate-100'
                    }`}>
                      <Icon className={`w-5 h-5 ${note.is_alert ? 'text-red-600' : 'text-slate-500'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                        <Badge className={noteTypeColors[note.note_type] || 'bg-slate-100'}>
                          {note.note_type}
                        </Badge>
                          {note.is_alert && (
                            <Badge className="bg-red-100 text-red-700">Alerta</Badge>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => openEdit(note)} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-teal-600 transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setDeleteId(note.id)} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-600 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                      <p className="text-slate-700 mb-2">{note.content}</p>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>{formatBogota(note.note_date, "d 'de' MMMM 'de' yyyy", { locale: es })}</span>
                        {note.professional_name && (
                          <>
                            <span>•</span>
                            <span>{note.professional_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar nota?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deleteId)} className="bg-red-500 hover:bg-red-600">
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}