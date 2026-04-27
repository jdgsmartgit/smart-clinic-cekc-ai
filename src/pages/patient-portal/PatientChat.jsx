import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Send, Image, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function PatientChat() {
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [patient, setPatient] = useState(null);
  const [texto, setTexto] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => { base44.auth.me().then(setUser); }, []);

  const { data: patients = [] } = useQuery({
    queryKey: ["portal_patient_by_email", user?.email],
    queryFn: () => base44.entities.Patient.filter({ email: user?.email }),
    enabled: !!user?.email,
  });

  useEffect(() => { if (patients[0]) setPatient(patients[0]); }, [patients]);

  const { data: mensajes = [] } = useQuery({
    queryKey: ["portal_chat", patient?.id],
    queryFn: () => base44.entities.MensajeChat.filter({ paciente_id: patient?.id }),
    enabled: !!patient?.id,
    refetchInterval: 5000,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes]);

  const sendMutation = useMutation({
    mutationFn: (payload) => base44.entities.MensajeChat.create({
      paciente_id: patient.id,
      remitente: "Paciente",
      mensaje: payload.mensaje,
      imagen_url: payload.imagen_url || null,
      fecha_envio: new Date().toISOString(),
      leido: false,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["portal_chat", patient?.id] });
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

  const ordenados = [...mensajes].sort((a, b) => new Date(a.fecha_envio || a.created_date) - new Date(b.fecha_envio || b.created_date));

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] max-w-lg mx-auto">
      {/* Header */}
      <div className="px-4 py-3 border-b border-amber-100 bg-white">
        <p className="text-sm font-bold text-amber-900">Chat con tu Asesora 💬</p>
        <p className="text-xs text-slate-400">Estamos aquí para ayudarte</p>
      </div>

      {/* Mensajes */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-amber-50/30">
        {ordenados.length === 0 && (
          <div className="text-center py-10">
            <p className="text-sm text-slate-400">Inicia una conversación con tu asesora</p>
            <p className="text-xs text-slate-300 mt-1">Te responderemos lo antes posible 💖</p>
          </div>
        )}
        {ordenados.map((m) => {
          const esPaciente = m.remitente === "Paciente";
          return (
            <div key={m.id} className={`flex ${esPaciente ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 ${esPaciente ? "bg-rose-400 text-white rounded-br-md" : "bg-white text-slate-700 rounded-bl-md shadow-sm border border-amber-100"}`}>
                {m.imagen_url && (
                  <img src={m.imagen_url} alt="" className="rounded-xl mb-1.5 max-w-full max-h-48 object-cover" />
                )}
                <p className="text-sm leading-relaxed">{m.mensaje}</p>
                <p className={`text-[10px] mt-1 ${esPaciente ? "text-rose-100" : "text-slate-300"}`}>
                  {m.fecha_envio ? format(new Date(m.fecha_envio), "HH:mm", { locale: es }) : ""}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-4 py-3 bg-white border-t border-amber-100 flex gap-2 items-end">
        <label className="p-2 rounded-xl bg-amber-100 hover:bg-amber-200 cursor-pointer transition-colors shrink-0">
          {uploadingImg ? <Loader2 className="w-4 h-4 text-amber-600 animate-spin" /> : <Image className="w-4 h-4 text-amber-600" />}
          <input type="file" accept="image/*" className="hidden" onChange={handleImage} />
        </label>
        <textarea
          value={texto}
          onChange={e => setTexto(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Escribe un mensaje..."
          rows={1}
          className="flex-1 border border-amber-200 rounded-2xl px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-amber-300 max-h-28"
        />
        <button
          onClick={handleSend}
          disabled={sendMutation.isPending || !texto.trim()}
          className="p-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-40 transition-colors shrink-0"
        >
          {sendMutation.isPending ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
        </button>
      </div>
    </div>
  );
}