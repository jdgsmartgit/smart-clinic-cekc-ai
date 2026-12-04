import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Power, Save, X } from "lucide-react";

const CANALES = ["whatsapp", "instagram", "facebook"];
const VACIO = { nombre: "", texto: "", categoria: "General", canales_aplicables: [], variables: [], activo: true, orden: 0, uso_agente_ia: false };

export default function RespuestasRapidasPanel({ tenantId }) {
  const [items, setItems] = useState([]);
  const [puedeAdministrar, setPuedeAdministrar] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [borrador, setBorrador] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const formularioRef = useRef(null);

  useEffect(() => {
    if (borrador) formularioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [borrador]);

  const cargar = useCallback(async () => {
    if (!tenantId) return;
    setCargando(true);
    try {
      const response = await base44.functions.invoke("gestionarRespuestasRapidasInbox", { action: "listar", tenantId });
      const data = response?.data ?? response;
      setItems(data.respuestas || []);
      setPuedeAdministrar(Boolean(data.puedeAdministrar));
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || "No fue posible cargar las respuestas rápidas.");
    } finally {
      setCargando(false);
    }
  }, [tenantId]);

  useEffect(() => { cargar(); }, [cargar]);

  const guardar = async () => {
    if (!borrador) return;
    setGuardando(true);
    try {
      const response = await base44.functions.invoke("gestionarRespuestasRapidasInbox", {
        action: "guardar", tenantId, id: borrador.id || undefined, data: borrador
      });
      const data = response?.data ?? response;
      if (!data.ok) throw new Error(data.error || "No fue posible guardar.");
      toast.success("Respuesta rápida guardada.");
      setBorrador(null);
      await cargar();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || "No fue posible guardar.");
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (item) => {
    const activar = item.activo === false;
    try {
      const response = await base44.functions.invoke("gestionarRespuestasRapidasInbox", {
        action: activar ? "activar" : "desactivar", tenantId, id: item.id
      });
      const data = response?.data ?? response;
      if (!data?.ok) throw new Error(data?.error || "No fue posible actualizar el estado.");
      toast.success(activar ? "Respuesta rápida activada." : "Respuesta rápida desactivada.");
      await cargar();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || "No fue posible actualizar el estado.");
    }
  };

  const visibles = items.filter((item) => [item.nombre, item.texto, item.categoria].join(" ").toLowerCase().includes(busqueda.toLowerCase()));
  const cambiar = (key, value) => setBorrador((prev) => ({ ...prev, [key]: value }));

  if (!tenantId) return <p className="text-sm text-slate-500">Selecciona un tenant para consultar el catálogo.</p>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-semibold text-slate-800">Respuestas rápidas</h3><p className="text-xs text-slate-500">Plantillas reutilizables para el equipo del Inbox.</p></div>
        {puedeAdministrar && <Button size="sm" onClick={() => setBorrador({ ...VACIO })}><Plus className="mr-1 h-4 w-4" /> Nueva respuesta</Button>}
      </div>
      <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre, categoría o contenido..." />
      {borrador && <div ref={formularioRef} className="scroll-mt-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
        <div className="flex items-center justify-between"><p className="font-semibold text-sm">{borrador.id ? "Editar respuesta" : "Nueva respuesta"}</p><Button size="icon" variant="ghost" onClick={() => setBorrador(null)}><X className="h-4 w-4" /></Button></div>
        <Input value={borrador.nombre} onChange={(e) => cambiar("nombre", e.target.value)} placeholder="Nombre de la respuesta" maxLength={100} />
        <Input value={borrador.categoria || ""} onChange={(e) => cambiar("categoria", e.target.value)} placeholder="Categoría" maxLength={60} />
        <Textarea value={borrador.texto} onChange={(e) => cambiar("texto", e.target.value)} placeholder="Contenido que se insertará en el compositor..." rows={5} maxLength={4000} />
        <div className="flex flex-wrap gap-4 text-xs">{CANALES.map((canal) => <label key={canal} className="flex items-center gap-2"><input type="checkbox" checked={(borrador.canales_aplicables || []).includes(canal)} onChange={(e) => cambiar("canales_aplicables", e.target.checked ? [...(borrador.canales_aplicables || []), canal] : (borrador.canales_aplicables || []).filter((x) => x !== canal))} />{canal}</label>)}</div>
        <div className="flex flex-wrap gap-4 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={borrador.uso_agente_ia === true} onChange={(e) => cambiar("uso_agente_ia", e.target.checked)} />Autorizar como recurso del agente IA</label><label className="flex items-center gap-2"><input type="checkbox" checked={borrador.activo !== false} onChange={(e) => cambiar("activo", e.target.checked)} />Activa</label></div>
        <div className="flex justify-end"><Button onClick={guardar} disabled={guardando || !borrador.nombre?.trim() || !borrador.texto?.trim()}>{guardando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Guardar</Button></div>
      </div>}
      {cargando ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div> :
        <div className="space-y-2">
          {visibles.map((item) => <div key={item.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="font-medium text-sm text-slate-800">{item.nombre}</p><p className="text-xs text-slate-500">{item.categoria || "General"} · {(item.canales_aplicables || []).length ? item.canales_aplicables.join(", ") : "Todos los canales"}</p></div>
              {puedeAdministrar && <div className="flex shrink-0 gap-1"><div className="group relative"><Button size="icon" variant="ghost" onClick={() => setBorrador({ ...item })} aria-label={`Editar ${item.nombre}`}><Pencil className="h-4 w-4" /></Button><span role="tooltip" className="pointer-events-none absolute right-0 top-full z-50 mt-1 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">Editar respuesta</span></div><div className="group relative"><Button size="icon" variant="ghost" onClick={() => cambiarEstado(item)} aria-label={item.activo === false ? `Activar ${item.nombre}` : `Desactivar ${item.nombre}`}><Power className={`h-4 w-4 ${item.activo === false ? "text-emerald-600" : "text-slate-500"}`} /></Button><span role="tooltip" className="pointer-events-none absolute right-0 top-full z-50 mt-1 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">{item.activo === false ? "Activar respuesta" : "Desactivar respuesta"}</span></div></div>}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.texto}</p>
            <p className="mt-2 text-[11px] text-slate-400">{item.activo === false ? "Inactiva" : "Activa"}{item.uso_agente_ia ? " · Disponible para IA" : ""}</p>
          </div>)}
          {!visibles.length && <p className="py-6 text-center text-sm text-slate-400">No hay respuestas rápidas para mostrar.</p>}
        </div>}

    </section>
  );
}
