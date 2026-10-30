import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, ImagePlus, Loader2, Plus, RefreshCw, Send, Trash2, X } from "lucide-react";

const ESTADOS = {
  draft: { label: "Borrador", clase: "bg-slate-100 text-slate-600" },
  pending_approval: { label: "En revisión", clase: "bg-indigo-100 text-indigo-700" },
  scheduled: { label: "Programada", clase: "bg-blue-100 text-blue-700" },
  publishing: { label: "Publicando", clase: "bg-amber-100 text-amber-700" },
  published: { label: "Publicada", clase: "bg-emerald-100 text-emerald-700" },
  partial: { label: "Parcial", clase: "bg-amber-100 text-amber-700" },
  failed: { label: "Fallida", clase: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelada", clase: "bg-slate-100 text-slate-500" },
};

const MODOS = [
  { id: "schedule", label: "Programar" },
  { id: "now", label: "Publicar ahora" },
  { id: "draft", label: "Borrador" },
];

const BORRABLES = ["draft", "scheduled", "failed", "cancelled", "pending_approval"];

const mensajeError = (error) =>
  error?.response?.data?.error || error?.message || "No fue posible completar la operación.";

export default function ZernioPublicaciones({ invoke, accounts = [] }) {
  const { config } = useRegional();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [contenido, setContenido] = useState("");
  const [modo, setModo] = useState("schedule");
  const [cuando, setCuando] = useState("");
  const [seleccion, setSeleccion] = useState([]);
  const [imagen, setImagen] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const result = await invoke("posts.list", { limit: 20 });
      setPosts(result.posts || []);
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setLoading(false);
    }
  }, [invoke]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const fmt = (valor) => {
    if (!valor) return "—";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return "—";
    return new Intl.DateTimeFormat(config?.idioma || "es-CO", {
      timeZone: config?.zona_horaria || "America/Bogota",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: config?.formato_hora !== "24h",
    }).format(fecha);
  };

  const alternarCuenta = (id) => {
    setSeleccion((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const subirImagen = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      setImagen(file_url);
    } catch (error) {
      toast.error("No se pudo cargar la imagen.");
    } finally {
      setSubiendo(false);
      event.target.value = "";
    }
  };

  const limpiar = () => {
    setContenido("");
    setCuando("");
    setSeleccion([]);
    setImagen("");
    setModo("schedule");
    setAbierto(false);
  };

  const publicar = async () => {
    if (!seleccion.length) return toast.error("Selecciona al menos una cuenta.");
    if (!contenido.trim() && !imagen) return toast.error("Escribe el contenido o adjunta una imagen.");
    if (modo === "schedule" && !cuando) return toast.error("Indica la fecha y hora de publicación.");

    setEnviando(true);
    try {
      await invoke("posts.create", {
        content: contenido,
        platforms: seleccion.map((accountId) => ({ accountId })),
        mediaItems: imagen ? [{ url: imagen, type: "image" }] : [],
        publishNow: modo === "now",
        isDraft: modo === "draft",
        scheduledFor: modo === "schedule" ? `${cuando}:00` : undefined,
        idempotencyKey: crypto.randomUUID(),
      });
      toast.success(
        modo === "now" ? "Publicación enviada." : modo === "draft" ? "Borrador guardado." : "Publicación programada.",
      );
      limpiar();
      cargar();
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setEnviando(false);
    }
  };

  const eliminar = async (post) => {
    try {
      await invoke("posts.delete", { postId: post._id });
      toast.success("Publicación eliminada.");
      cargar();
    } catch (error) {
      toast.error(mensajeError(error));
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-800">Publicaciones</h3>
          <p className="text-sm text-slate-500">Programa contenido en las cuentas conectadas.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={cargar} disabled={loading} className="rounded-lg">
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </Button>
          <Button
            size="sm"
            onClick={() => setAbierto((v) => !v)}
            className="rounded-lg bg-teal-600 hover:bg-teal-700 text-white gap-1"
          >
            {abierto ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />} Nueva
          </Button>
        </div>
      </div>

      {abierto && (
        <div className="rounded-xl border border-teal-100 bg-teal-50/30 p-4 space-y-3">
          <Textarea
            value={contenido}
            onChange={(e) => setContenido(e.target.value)}
            placeholder="Escribe el contenido de la publicación..."
            className="rounded-xl min-h-[110px] bg-white"
          />

          <div>
            <p className="text-xs font-medium text-slate-600 mb-2">Cuentas destino</p>
            <div className="flex flex-wrap gap-2">
              {accounts.map((cuenta) => {
                const activa = seleccion.includes(cuenta.id);
                return (
                  <button
                    key={cuenta.id}
                    type="button"
                    onClick={() => alternarCuenta(cuenta.id)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      activa
                        ? "bg-teal-600 border-teal-600 text-white"
                        : "bg-white border-slate-200 text-slate-600 hover:border-teal-300"
                    }`}
                  >
                    {activa && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                    {cuenta.nombre || cuenta.platform}
                    <span className="opacity-60"> · {cuenta.platform}</span>
                  </button>
                );
              })}
              {accounts.length === 0 && (
                <p className="text-xs text-slate-400">Conecta una cuenta social para poder publicar.</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {MODOS.map((opcion) => (
              <button
                key={opcion.id}
                type="button"
                onClick={() => setModo(opcion.id)}
                className={`text-xs px-3 py-1.5 rounded-lg border ${
                  modo === opcion.id
                    ? "bg-slate-800 border-slate-800 text-white"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {opcion.label}
              </button>
            ))}
            {modo === "schedule" && (
              <Input
                type="datetime-local"
                value={cuando}
                onChange={(e) => setCuando(e.target.value)}
                className="rounded-lg w-auto bg-white"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {imagen ? (
              <div className="relative">
                <img src={imagen} alt="Adjunto" className="h-16 w-16 object-cover rounded-lg border border-slate-200" />
                <button
                  type="button"
                  onClick={() => setImagen("")}
                  className="absolute -top-1.5 -right-1.5 bg-white border border-slate-200 rounded-full p-0.5"
                >
                  <X className="w-3 h-3 text-slate-500" />
                </button>
              </div>
            ) : (
              <label className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 cursor-pointer">
                {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                Adjuntar imagen
                <input type="file" accept="image/*" onChange={subirImagen} className="hidden" />
              </label>
            )}
            <Button
              onClick={publicar}
              disabled={enviando || subiendo}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white gap-2"
            >
              {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : modo === "draft" ? <CalendarClock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              {modo === "now" ? "Publicar" : modo === "draft" ? "Guardar borrador" : "Programar"}
            </Button>
          </div>
          {imagen && (
            <p className="text-[11px] text-slate-400">La imagen se almacena públicamente (cualquiera con el enlace puede verla).</p>
          )}
        </div>
      )}

      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
        {loading && posts.length === 0 && (
          <div className="p-6 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
          </div>
        )}
        {!loading && posts.length === 0 && (
          <p className="p-4 text-sm text-slate-400">Todavía no hay publicaciones en este perfil.</p>
        )}
        {posts.map((post) => {
          const estado = ESTADOS[post.status] || { label: post.status || "—", clase: "bg-slate-100 text-slate-600" };
          const destino = (post.platforms || []).map((p) => p.platform).filter(Boolean);
          return (
            <div key={post._id} className="p-3 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-800 line-clamp-2">{post.content || "Sin texto (solo multimedia)"}</p>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${estado.clase}`}>{estado.label}</span>
                  <span className="text-[11px] text-slate-400">{fmt(post.scheduledFor || post.createdAt)}</span>
                  {destino.length > 0 && (
                    <span className="text-[11px] text-slate-500 truncate">{destino.join(", ")}</span>
                  )}
                </div>
              </div>
              {BORRABLES.includes(post.status) && (
                <button
                  onClick={() => eliminar(post)}
                  className="p-1.5 hover:bg-red-50 rounded-lg"
                  title="Eliminar publicación"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}