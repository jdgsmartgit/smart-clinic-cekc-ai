import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Send, Loader2, Image, X, MessageSquare, Pencil, Check, BookOpen } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import PatientInfoPanel from "./PatientInfoPanel";
import CatalogoDialog from "./CatalogoDialog";

export default function ChatAsesoraDialog({ open, onClose, acceso }) {
  const qc = useQueryClient();
  const [texto, setTexto] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingTexto, setEditingTexto] = useState("");
  const [catalogoOpen, setCatalogoOpen] = useState(false);
  const bottomRef = useRef(null);

  const { data: mensajes = [] } = useQuery({
    queryKey: ["chat_asesora", acceso?.patient_id],
    queryFn: () => base44.entities.MensajeChat.filter({ paciente_id: acceso.patient_id }),
    enabled: !!acceso?.patient_id && open,
    refetchInterval: open ? 4000 : false,
  });

  // Marcar mensajes del paciente como leídos al abrir
  useEffect(() => {
    if (!open || !acceso?.patient_id || mensajes.length === 0) return;
    const noLeidos = mensajes.filter(m => m.remitente === "Paciente" && !m.leido);
    noLeidos.forEach(m => base44.entities.MensajeChat.update(m.id, { leido: true }));
    if (noLeidos.length > 0) {
      qc.invalidateQueries({ queryKey: ["chat_noLeidos"] });
    }
  }, [mensajes, open, acceso?.patient_id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes]);

  const sendMutation = useMutation({
    mutationFn: (payload) => base44.entities.MensajeChat.create({
      paciente_id: acceso.patient_id,
      remitente: "Asesora",
      mensaje: payload.mensaje,
      imagen_url: payload.imagen_url || null,
      fecha_envio: new Date().toISOString(),
      leido: false,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat_asesora", acceso.patient_id] });
      setTexto("");
    }
  });

  const handleSend = () => {
    if (!texto.trim()) return;
    sendMutation.mutate({ mensaje: texto.trim() });
  };

  const handleImage = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingImg(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    sendMutation.mutate({ mensaje: "📎 Imagen adjunta", imagen_url: file_url });
    setUploadingImg(false);
  };

  const editMutation = useMutation({
    mutationFn: ({ id, mensaje }) => base44.entities.MensajeChat.update(id, { mensaje }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["chat_asesora", acceso.patient_id] });
      setEditingId(null);
      setEditingTexto("");
    }
  });

  const startEdit = (m) => {
    setEditingId(m.id);
    setEditingTexto(m.mensaje);
  };

  const confirmEdit = (id) => {
    if (!editingTexto.trim()) return;
    editMutation.mutate({ id, mensaje: editingTexto.trim() });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTexto("");
  };

  const ordenados = [...mensajes].sort(
    (a, b) => new Date(a.fecha_envio || a.created_date) - new Date(b.fecha_envio || b.created_date)
  );

  return (
    // onOpenChange sin acción → bloquea cierre por clic fuera / Escape
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="max-w-[900px] p-0 overflow-hidden rounded-2xl flex h-[680px] [&>button:last-of-type]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Panel chat */}
        <div className="flex flex-col flex-1 min-w-0">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 bg-white shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-teal-500" />
              <div>
                <p className="text-sm font-bold text-slate-800 leading-tight">
                  Chat con {acceso?.patient_nombre || "Paciente"}
                </p>
                <p className="text-xs text-slate-400">{acceso?.patient_email}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-slate-400 hover:text-slate-700"
              title="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mensajes */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/50">
            {ordenados.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-sm">
                Aún no hay mensajes con este paciente
              </div>
            )}
            {ordenados.map((m) => {
              const esAsesora = m.remitente === "Asesora";
              const isEditing = editingId === m.id;
              return (
                <div key={m.id} className={`flex group ${esAsesora ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 ${
                    esAsesora
                      ? "bg-teal-500 text-white rounded-br-md"
                      : "bg-white text-slate-700 rounded-bl-md shadow-sm border border-slate-100"
                  }`}>
                    {m.imagen_url && (
                      <img src={m.imagen_url} alt="" className="rounded-xl mb-1.5 max-w-full max-h-48 object-cover" />
                    )}
                    {isEditing ? (
                      <div className="flex flex-col gap-1.5">
                        <textarea
                          autoFocus
                          value={editingTexto}
                          onChange={e => setEditingTexto(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); confirmEdit(m.id); }
                            if (e.key === "Escape") cancelEdit();
                          }}
                          rows={2}
                          className="text-sm bg-teal-400 text-white placeholder-teal-200 border border-teal-300 rounded-xl px-2 py-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-white w-full min-w-[180px]"
                        />
                        <div className="flex gap-1 justify-end">
                          <button onClick={cancelEdit} className="text-[11px] text-teal-100 hover:text-white px-2 py-0.5 rounded-lg hover:bg-teal-400 transition-colors">Cancelar</button>
                          <button onClick={() => confirmEdit(m.id)} disabled={editMutation.isPending} className="flex items-center gap-1 text-[11px] bg-white text-teal-600 font-semibold px-2 py-0.5 rounded-lg hover:bg-teal-50 transition-colors">
                            {editMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Guardar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed">{m.mensaje}</p>
                    )}
                    <div className={`flex items-center gap-1 mt-1 ${esAsesora ? "justify-end" : ""}`}>
                      <span className={`text-[10px] ${esAsesora ? "text-teal-100" : "text-slate-300"}`}>
                        {m.fecha_envio ? format(new Date(m.fecha_envio), "HH:mm", { locale: es }) : ""}
                      </span>
                      {esAsesora && !isEditing && (
                        <button
                          onClick={() => startEdit(m)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity ml-1 text-teal-200 hover:text-white"
                          title="Editar mensaje"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {!esAsesora && !m.leido && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400 inline-block ml-1" title="No leído" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="px-4 py-3 bg-white border-t border-slate-100 flex gap-2 items-end shrink-0">
            <label className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors shrink-0">
              {uploadingImg
                ? <Loader2 className="w-4 h-4 text-slate-500 animate-spin" />
                : <Image className="w-4 h-4 text-slate-500" />
              }
              <input type="file" accept="image/*" className="hidden" onChange={handleImage} />
            </label>
            <button
              onClick={() => setCatalogoOpen(true)}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors shrink-0"
              title="Catálogo de productos y servicios"
            >
              <BookOpen className="w-4 h-4 text-slate-500" />
            </button>
            <textarea
              value={texto}
              onChange={e => setTexto(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder="Escribe tu respuesta..."
              rows={1}
              className="flex-1 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-teal-300 max-h-28"
            />
            <button
              onClick={handleSend}
              disabled={sendMutation.isPending || !texto.trim()}
              className="p-2.5 rounded-xl bg-teal-500 hover:bg-teal-600 disabled:opacity-40 transition-colors shrink-0"
            >
              {sendMutation.isPending
                ? <Loader2 className="w-4 h-4 text-white animate-spin" />
                : <Send className="w-4 h-4 text-white" />
              }
            </button>
          </div>
        </div>

        {/* Panel información paciente */}
        {acceso?.patient_id && (
          <PatientInfoPanel patientId={acceso.patient_id} />
        )}
        <CatalogoDialog
          open={catalogoOpen}
          onClose={() => setCatalogoOpen(false)}
          onSend={(msg) => {
            setTexto(prev => prev ? prev + "\n" + msg : msg);
            setCatalogoOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}