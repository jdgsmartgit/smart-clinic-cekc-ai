import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { motion } from "framer-motion";
import { Camera, Save, Loader2, Plus, X, Upload, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { toast } from "sonner";
import { es } from "date-fns/locale";
import { formatBogota } from "../../../utils/timezone";

const photoTypeColors = {
  "Antes": "bg-amber-100 text-amber-700",
  "Durante": "bg-blue-100 text-blue-700",
  "Después": "bg-green-100 text-green-700"
};

export default function PhotosSection({ patientId, photos = [], treatments = [], onUpdate }) {
  const queryClient = useQueryClient();
  const { scopeData } = useTenant();
  const [isOpen, setIsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [formData, setFormData] = useState({
    photo_url: "",
    photo_type: "",
    photo_date: formatBogota(new Date(), "yyyy-MM-dd"),
    body_area: "",
    treatment_plan_id: "",
    notes: "",
    image_consent: false
  });

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (!patientId) throw new Error("No se identificó el paciente.");
      const scope = scopeData();
      if (!scope.tenant_id || !scope.empresa_id || !scope.sede_id) {
        throw new Error("No se pudo resolver el ámbito de tenant, empresa y sede. No se guardó la fotografía.");
      }
      return base44.entities.PhotoRecord.create({
        ...data,
        patient_id: patientId,
        ...scope,
        treatment_plan_id: data.treatment_plan_id || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["photos", patientId] });
      toast.success("Foto guardada");
      setIsOpen(false);
      resetForm();
      onUpdate?.();
    },
    onError: (error) => {
      console.error("[PhotoRecord] Error al crear fotografía:", error);
      toast.error(error?.message || error?.response?.data?.message || error?.response?.data?.error || "No se pudo guardar la fotografía.");
    }
  });

  const resetForm = () => {
    setFormData({
      photo_url: "",
      photo_type: "",
      photo_date: formatBogota(new Date(), "yyyy-MM-dd"),
      body_area: "",
      treatment_plan_id: "",
      notes: "",
      image_consent: false
    });
    setPreviewUrl(null);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const uploadResult = await base44.integrations.Core.UploadFile({ file });
      const file_url = uploadResult?.file_url;
      if (!file_url || typeof file_url !== "string") throw new Error("La carga no devolvió una URL válida.");
      setFormData(prev => ({ ...prev, photo_url: file_url }));
      setPreviewUrl(file_url);
      toast.success("Imagen subida");
    } catch (error) {
      console.error("[PhotoRecord] Error al subir imagen:", error);
      toast.error(error?.message || "No se pudo subir la imagen.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (uploading || saveMutation.isPending) return;
    if (!formData.photo_url || !formData.photo_type) {
      toast.error("Sube una foto y selecciona el tipo");
      return;
    }
    saveMutation.mutate(formData);
  };

  const getTreatmentName = (treatmentId) => {
    const treatment = treatments.find(t => t.id === treatmentId);
    return treatment?.treatment_name || "";
  };

  const groupedPhotos = photos.reduce((acc, photo) => {
    const key = photo.body_area || "General";
    if (!acc[key]) acc[key] = [];
    acc[key].push(photo);
    return acc;
  }, {});

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Camera className="w-5 h-5 text-teal-600" />
            Registro Fotográfico
          </h3>
          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Agregar Foto
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Agregar Fotografía</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-4">
                <div>
                  <Label>Imagen</Label>
                  <div className="mt-2">
                    {previewUrl ? (
                      <div className="relative">
                        <img src={previewUrl} alt="Preview" className="w-full h-48 object-cover rounded-xl" />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute top-2 right-2 h-8 w-8"
                          onClick={() => {
                            setPreviewUrl(null);
                            setFormData(prev => ({ ...prev, photo_url: "" }));
                          }}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                        {uploading ? (
                          <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
                        ) : (
                          <>
                            <Upload className="w-8 h-8 text-slate-400 mb-2" />
                            <span className="text-sm text-slate-500">Haz clic para subir una imagen</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                          disabled={uploading}
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Tipo de foto *</Label>
                    <Select
                      value={formData.photo_type}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, photo_type: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Antes">Antes</SelectItem>
                        <SelectItem value="Durante">Durante</SelectItem>
                        <SelectItem value="Después">Después</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Fecha</Label>
                    <Input
                      type="date"
                      value={formData.photo_date}
                      onChange={(e) => setFormData(prev => ({ ...prev, photo_date: e.target.value }))}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <Label>Área del cuerpo</Label>
                  <Input
                    value={formData.body_area}
                    onChange={(e) => setFormData(prev => ({ ...prev, body_area: e.target.value }))}
                    placeholder="Ej: Rostro, Abdomen, Brazos..."
                    className="mt-1 rounded-xl"
                  />
                </div>

                {treatments.length > 0 && (
                  <div>
                    <Label>Tratamiento asociado</Label>
                    <Select
                      value={formData.treatment_plan_id}
                      onValueChange={(value) => setFormData(prev => ({ ...prev, treatment_plan_id: value }))}
                    >
                      <SelectTrigger className="mt-1 rounded-xl">
                        <SelectValue placeholder="Seleccionar (opcional)" />
                      </SelectTrigger>
                      <SelectContent>
                        {treatments.map((t) => (
                          <SelectItem key={t.id} value={t.id}>{t.treatment_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div>
                  <Label>Notas</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Observaciones sobre la foto..."
                    className="mt-1 rounded-xl"
                    rows={2}
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                  <Label className="text-slate-700">Autorización de uso de imagen</Label>
                  <Switch
                    checked={formData.image_consent}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, image_consent: checked }))}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)} className="rounded-xl">
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={uploading || saveMutation.isPending || !formData.photo_url || !formData.photo_type} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Guardar
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {photos.length === 0 ? (
          <div className="text-center py-12">
            <Camera className="w-12 h-12 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400">No hay fotografías registradas</p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(groupedPhotos).map(([area, areaPhotos]) => (
              <div key={area}>
                <h4 className="font-medium text-slate-700 mb-3">{area}</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {areaPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative group cursor-pointer"
                      onClick={() => setSelectedPhoto(photo)}
                    >
                      <img
                        src={photo.photo_url}
                        alt={`${photo.photo_type} - ${photo.body_area}`}
                        className="w-full h-40 object-cover rounded-xl"
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center">
                        <Eye className="w-6 h-6 text-white" />
                      </div>
                      <Badge className={`absolute top-2 left-2 ${photoTypeColors[photo.photo_type]}`}>
                        {photo.photo_type}
                      </Badge>
                      <div className="absolute bottom-2 left-2 right-2">
                        <p className="text-xs text-white bg-black/50 px-2 py-1 rounded">
                          {formatBogota(photo.photo_date, "dd/MM/yyyy")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Photo Preview Modal */}
      <Dialog open={!!selectedPhoto} onOpenChange={() => setSelectedPhoto(null)}>
        <DialogContent className="max-w-3xl">
          {selectedPhoto && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Badge className={photoTypeColors[selectedPhoto.photo_type]}>
                    {selectedPhoto.photo_type}
                  </Badge>
                  {selectedPhoto.body_area && <span>- {selectedPhoto.body_area}</span>}
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                <img
                  src={selectedPhoto.photo_url}
                  alt="Photo"
                  className="w-full max-h-[60vh] object-contain rounded-xl"
                />
                <div className="mt-4 text-sm text-slate-600">
                  <p><strong>Fecha:</strong> {formatBogota(selectedPhoto.photo_date, "d 'de' MMMM 'de' yyyy", { locale: es })}</p>
                  {selectedPhoto.treatment_plan_id && (
                    <p><strong>Tratamiento:</strong> {getTreatmentName(selectedPhoto.treatment_plan_id)}</p>
                  )}
                  {selectedPhoto.notes && <p><strong>Notas:</strong> {selectedPhoto.notes}</p>}
                  <p><strong>Autorización de imagen:</strong> {selectedPhoto.image_consent ? "Sí" : "No"}</p>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}