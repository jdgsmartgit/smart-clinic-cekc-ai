import React, { useState } from "react";
import { useTenant } from "@/lib/TenantContext";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "../utils";
import { motion } from "framer-motion";
import { ArrowLeft, Save, User, Phone, Mail, MapPin, Heart, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export default function NewPatient() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tenant, empresa, sede } = useTenant();
  const tenantScope = { tenant_id: tenant?.id || null, empresa_id: empresa?.id || null, sede_id: sede?.id || null };
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicatePatient, setDuplicatePatient] = useState(null);
  
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    document_type: "",
    document_number: "",
    birth_date: "",
    sex: "",
    phone: "",
    whatsapp: "",
    email: "",
    perfil_social: "",
    address: "",
    occupation: "",
    marital_status: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    status: "Activo",
    estado_relacion: "PACIENTE"
  });

  const createPatientMutation = useMutation({
    mutationFn: (data) => base44.entities.Patient.create(data),
    onSuccess: (newPatient) => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      toast.success("Paciente registrado exitosamente");
      navigate(createPageUrl(`PatientProfile?id=${newPatient.id}`));
    },
    onError: (error) => {
      toast.error("Error al registrar el paciente");
      console.error(error);
    }
  });

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.first_name || !formData.last_name || !formData.document_type || !formData.document_number) {
      toast.error("Por favor completa los campos obligatorios");
      return;
    }
    setCheckingDuplicate(true);
    const byDoc = await base44.entities.Patient.filter({ document_number: formData.document_number });
    if (byDoc.length > 0) { setDuplicatePatient(byDoc[0]); setCheckingDuplicate(false); return; }
    if (formData.phone) {
      const byPhone = await base44.entities.Patient.filter({ phone: formData.phone });
      if (byPhone.length > 0) { setDuplicatePatient(byPhone[0]); setCheckingDuplicate(false); return; }
    }
    setCheckingDuplicate(false);
    createPatientMutation.mutate({ ...formData, full_name: `${formData.first_name} ${formData.last_name}`.trim(), ...tenantScope });
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-4 mb-6"
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          className="rounded-xl"
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800">
            Nuevo Paciente
          </h1>
          <p className="text-slate-500">Registra los datos del paciente</p>
        </div>
      </motion.div>

      {/* Duplicate alert */}
      <AlertDialog open={!!duplicatePatient} onOpenChange={() => setDuplicatePatient(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>⚠️ Paciente ya existe en el sistema</AlertDialogTitle>
            <AlertDialogDescription>
              Ya existe un paciente con ese documento o número de celular:<br />
              <strong>{duplicatePatient?.first_name} {duplicatePatient?.last_name}</strong><br />
              Doc: {duplicatePatient?.document_number} — Tel: {duplicatePatient?.phone}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDuplicatePatient(null)}>Cancelar creación</AlertDialogCancel>
            <AlertDialogAction onClick={() => navigate(createPageUrl(`PatientProfile?id=${duplicatePatient?.id}`))} className="bg-teal-500 hover:bg-teal-600">
              Abrir paciente existente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <form onSubmit={handleSubmit}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden"
        >
          {/* Personal Info Section */}
          <div className="p-6 border-b border-slate-100">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center">
                <User className="w-5 h-5 text-blue-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800">Información Personal</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="first_name" className="text-slate-700">
                  Nombres <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="first_name"
                  value={formData.first_name}
                  onChange={(e) => handleChange("first_name", e.target.value)}
                  placeholder="Ej: María José"
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="last_name" className="text-slate-700">
                  Apellidos <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="last_name"
                  value={formData.last_name}
                  onChange={(e) => handleChange("last_name", e.target.value)}
                  placeholder="Ej: García López"
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="document_type" className="text-slate-700">
                  Tipo de Documento <span className="text-red-500">*</span>
                </Label>
                <Select
                  value={formData.document_type}
                  onValueChange={(value) => handleChange("document_type", value)}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CC">Cédula de Ciudadanía</SelectItem>
                    <SelectItem value="CE">Cédula de Extranjería</SelectItem>
                    <SelectItem value="TI">Tarjeta de Identidad</SelectItem>
                    <SelectItem value="PA">Pasaporte</SelectItem>
                    <SelectItem value="RC">Registro Civil</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="document_number" className="text-slate-700">
                  Número de Documento <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="document_number"
                  value={formData.document_number}
                  onChange={(e) => handleChange("document_number", e.target.value)}
                  placeholder="Ej: 1234567890"
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="birth_date" className="text-slate-700">Fecha de Nacimiento</Label>
                <Input
                  id="birth_date"
                  type="date"
                  value={formData.birth_date}
                  onChange={(e) => handleChange("birth_date", e.target.value)}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sex" className="text-slate-700">Sexo</Label>
                <Select
                  value={formData.sex}
                  onValueChange={(value) => handleChange("sex", value)}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Femenino">Femenino</SelectItem>
                    <SelectItem value="Masculino">Masculino</SelectItem>
                    <SelectItem value="Otro">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="marital_status" className="text-slate-700">Estado Civil</Label>
                <Select
                  value={formData.marital_status}
                  onValueChange={(value) => handleChange("marital_status", value)}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Soltero/a">Soltero/a</SelectItem>
                    <SelectItem value="Casado/a">Casado/a</SelectItem>
                    <SelectItem value="Unión libre">Unión libre</SelectItem>
                    <SelectItem value="Divorciado/a">Divorciado/a</SelectItem>
                    <SelectItem value="Viudo/a">Viudo/a</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="occupation" className="text-slate-700">Ocupación</Label>
                <Input
                  id="occupation"
                  value={formData.occupation}
                  onChange={(e) => handleChange("occupation", e.target.value)}
                  placeholder="Ej: Profesora"
                  className="rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Contact Section */}
          <div className="p-6 border-b border-slate-100">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-100 to-green-200 flex items-center justify-center">
                <Phone className="w-5 h-5 text-green-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800">Información de Contacto</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-slate-700">Teléfono</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleChange("phone", e.target.value)}
                  placeholder="Ej: 3001234567"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="whatsapp" className="text-slate-700">WhatsApp</Label>
                <Input
                  id="whatsapp"
                  type="tel"
                  value={formData.whatsapp}
                  onChange={(e) => handleChange("whatsapp", e.target.value)}
                  placeholder="Ej: 3001234567"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="email" className="text-slate-700">Correo Electrónico</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  placeholder="Ej: paciente@email.com"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="perfil_social" className="text-slate-700">Perfil Social</Label>
                <Input
                  id="perfil_social"
                  value={formData.perfil_social}
                  onChange={(e) => handleChange("perfil_social", e.target.value)}
                  placeholder="Ej: @usuario_instagram"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address" className="text-slate-700">Dirección</Label>
                <Textarea
                  id="address"
                  value={formData.address}
                  onChange={(e) => handleChange("address", e.target.value)}
                  placeholder="Ej: Calle 123 #45-67, Barrio Centro"
                  className="rounded-xl"
                  rows={2}
                />
              </div>
            </div>
          </div>

          {/* Emergency Contact Section */}
          <div className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-100 to-red-200 flex items-center justify-center">
                <Heart className="w-5 h-5 text-red-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800">Contacto de Emergencia</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="emergency_contact_name" className="text-slate-700">Nombre</Label>
                <Input
                  id="emergency_contact_name"
                  value={formData.emergency_contact_name}
                  onChange={(e) => handleChange("emergency_contact_name", e.target.value)}
                  placeholder="Ej: Juan García"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="emergency_contact_phone" className="text-slate-700">Teléfono</Label>
                <Input
                  id="emergency_contact_phone"
                  type="tel"
                  value={formData.emergency_contact_phone}
                  onChange={(e) => handleChange("emergency_contact_phone", e.target.value)}
                  placeholder="Ej: 3009876543"
                  className="rounded-xl"
                />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Submit Button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-6 flex justify-end gap-3"
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="rounded-xl h-11 px-6"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={createPatientMutation.isPending || checkingDuplicate}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl h-11 px-6 shadow-lg shadow-teal-200"
          >
            {createPatientMutation.isPending ? (
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
            ) : (
              <Save className="w-5 h-5 mr-2" />
            )}
            Guardar Paciente
          </Button>
        </motion.div>
      </form>
    </div>
  );
}