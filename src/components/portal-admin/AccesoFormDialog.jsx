import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import PermisosEditor from "./PermisosEditor";
import { Loader2, Save, Eye, EyeOff, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";

const DEFAULT_PERMISOS = {
  ver_citas: true, ver_evolucion: true, ver_historia: true,
  ver_cuenta: true, usar_chat: true, ver_recomendaciones: true,
  ver_documentos: true, ver_ciclo: true, ver_fidelizacion: true
};

export default function AccesoFormDialog({ open, onClose, acceso }) {
  const { scopeData } = useTenant();
  const queryClient = useQueryClient();
  const isEditing = !!acceso;

  const { data: patients = [] } = useQuery({
    queryKey: ["patients"],
    queryFn: () => base44.entities.Patient.list("-created_date", 500),
    enabled: open
  });

  const [form, setForm] = useState({
    patient_id: "", patient_email: "", patient_nombre: "",
    estado: "Pendiente", notas_admin: "", permisos: { ...DEFAULT_PERMISOS }, password: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [patientSearch, setPatientSearch] = useState("");
  const [patientDropOpen, setPatientDropOpen] = useState(false);
  const patientRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (patientRef.current && !patientRef.current.contains(e.target)) {
        setPatientDropOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (acceso) {
      setForm({
        patient_id: acceso.patient_id || "",
        patient_email: acceso.patient_email || "",
        patient_nombre: acceso.patient_nombre || "",
        estado: acceso.estado || "Pendiente",
        notas_admin: acceso.notas_admin || "",
        permisos: { ...DEFAULT_PERMISOS, ...(acceso.permisos || {}) },
        // La contraseña nunca se vuelve a leer desde el registro; solo se permite reemplazarla.
        password: ""
      });
      setPatientSearch(acceso.patient_nombre || "");
    } else {
      setForm({
        patient_id: "", patient_email: "", patient_nombre: "",
        estado: "Pendiente", notas_admin: "", permisos: { ...DEFAULT_PERMISOS }, password: ""
      });
      setPatientSearch("");
    }
  }, [acceso, open]);

  const handlePatientChange = (patientId) => {
    const p = patients.find(x => x.id === patientId);
    setForm(f => ({
      ...f,
      patient_id: patientId,
      patient_nombre: p ? `${p.first_name} ${p.last_name}` : "",
      patient_email: p?.email || ""
    }));
  };

  const saveMutation = useMutation({
    mutationFn: (data) => {
      const payload = { ...data };
      if (isEditing) {
        // Un campo vacío significa conservar la contraseña existente.
        if (!payload.password) delete payload.password;
        return base44.entities.PortalAcceso.update(acceso.id, payload);
      }
      return base44.entities.PortalAcceso.create({ ...payload, ...scopeData() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal_accesos"] });
      toast.success(isEditing ? "Acceso actualizado" : "Acceso creado");
      onClose();
    }
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(form);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Editar Acceso" : "Nuevo Acceso al Portal"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5 mt-2">
          {/* Paciente */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div ref={patientRef}>
              <Label>Paciente *</Label>
              <div className="relative mt-1">
                <Input
                  value={patientSearch}
                  onChange={e => { setPatientSearch(e.target.value); setPatientDropOpen(true); }}
                  onFocus={() => !isEditing && setPatientDropOpen(true)}
                  placeholder="Buscar paciente..."
                  className="rounded-xl pr-8"
                  disabled={isEditing}
                />
                {patientSearch && !isEditing ? (
                  <button type="button" onClick={() => { setPatientSearch(""); setForm(f => ({ ...f, patient_id: "", patient_nombre: "", patient_email: "" })); setPatientDropOpen(false); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                ) : !isEditing && (
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                )}
                {patientDropOpen && !isEditing && (
                  <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                    {patients
                      .filter(p => `${p.first_name} ${p.last_name}`.toLowerCase().includes(patientSearch.toLowerCase()))
                      .map(p => (
                        <button key={p.id} type="button"
                          className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 hover:text-teal-700 transition-colors"
                          onMouseDown={e => { e.preventDefault(); handlePatientChange(p.id); setPatientSearch(`${p.first_name} ${p.last_name}`); setPatientDropOpen(false); }}>
                          {p.first_name} {p.last_name}
                          {p.email && <span className="text-xs text-slate-400 ml-2">{p.email}</span>}
                        </button>
                      ))}
                    {patients.filter(p => `${p.first_name} ${p.last_name}`.toLowerCase().includes(patientSearch.toLowerCase())).length === 0 && (
                      <p className="px-3 py-2 text-sm text-slate-400">Sin resultados</p>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div>
              <Label>Email de acceso *</Label>
              <Input
                required
                type="email"
                value={form.patient_email}
                onChange={e => setForm(f => ({ ...f, patient_email: e.target.value }))}
                className="mt-1 rounded-xl"
                placeholder="correo@ejemplo.com"
              />
            </div>
          </div>

          <div>
            <Label>Estado</Label>
            <Select value={form.estado} onValueChange={v => setForm(f => ({ ...f, estado: v }))}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Activo">Activo</SelectItem>
                <SelectItem value="Pendiente">Pendiente</SelectItem>
                <SelectItem value="Suspendido">Suspendido</SelectItem>
                <SelectItem value="Bloqueado">Bloqueado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Permisos */}
          <div>
            <Label className="text-sm font-semibold text-slate-700 mb-2 block">Permisos de acceso</Label>
            <PermisosEditor
              permisos={form.permisos}
              onChange={p => setForm(f => ({ ...f, permisos: p }))}
            />
          </div>

          {/* Contraseña */}
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <Label className="text-amber-800 font-semibold">Contraseña de acceso al portal</Label>
            <p className="text-xs text-amber-600">{isEditing ? "Deja este campo vacío para conservar la contraseña actual. Solo se guardará si ingresas una nueva." : "Establece la contraseña inicial que el paciente usará para ingresar al portal."}</p>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                className="mt-1 rounded-xl pr-10"
                placeholder={isEditing ? "Nueva contraseña (opcional)" : "Ingresa una contraseña..."}
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <Label>Notas internas</Label>
            <Textarea
              value={form.notas_admin}
              onChange={e => setForm(f => ({ ...f, notas_admin: e.target.value }))}
              className="mt-1 rounded-xl"
              rows={2}
              placeholder="Notas visibles solo para administradores..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl">Cancelar</Button>
            <Button type="submit" disabled={saveMutation.isPending || !form.patient_id || !form.patient_email}
              className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
              {saveMutation.isPending
                ? <Loader2 className="w-4 h-4 animate-spin mr-2" />
                : <Save className="w-4 h-4 mr-2" />}
              {isEditing ? "Actualizar" : "Crear Acceso"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}