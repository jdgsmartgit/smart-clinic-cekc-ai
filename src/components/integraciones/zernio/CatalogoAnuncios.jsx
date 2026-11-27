import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Megaphone, Plus, RefreshCw, Save, X } from "lucide-react";

const FORM_VACIO = {
  id: "",
  nombre: "",
  anuncio_id_externo: "",
  plataforma: "instagram",
  campana_nombre: "",
  conjunto_nombre: "",
  publicacion_id: "",
  contenido_url: "",
  notas: "",
  servicios_ids: [],
  promociones_texto: ""
};

export default function CatalogoAnuncios({ invoke }) {
  const [datos, setDatos] = useState({ anuncios: [], relaciones: [], servicios: [] });
  const [form, setForm] = useState(FORM_VACIO);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const result = await invoke("ads.catalog.list");
      setDatos({
        anuncios: result.anuncios || [],
        relaciones: result.relaciones || [],
        servicios: result.servicios || []
      });
    } catch (error) {
      toast.error(error?.message || "No fue posible cargar el catálogo.");
    } finally {
      setLoading(false);
    }
  }, [invoke]);

  useEffect(() => {cargar();}, [cargar]);

  const relacionesPorAnuncio = useMemo(() => {
    const mapa = new Map();
    for (const relacion of datos.relaciones) {
      if (!mapa.has(relacion.anuncio_id)) mapa.set(relacion.anuncio_id, []);
      mapa.get(relacion.anuncio_id).push(relacion);
    }
    return mapa;
  }, [datos.relaciones]);

  const gruposAnuncios = useMemo(() => {
    const grupos = new Map();
    for (const anuncio of datos.anuncios) {
      const clave = anuncio.anuncio_id_externo || `SIN_ID:${anuncio.id}`;
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push(anuncio);
    }
    return [...grupos.entries()].map(([externalId, items]) => ({
      externalId,
      canonicalId: [...items].sort((a, b) => {
        const prioridad = (x) => x.estado_asociacion === "CONFIRMADA" ? 0 : x.estado_asociacion === "PENDIENTE" ? 1 : 2;
        return prioridad(a) - prioridad(b) ||
          String(a.fecha_creacion || a.created_date || "").localeCompare(String(b.fecha_creacion || b.created_date || "")) ||
          String(a.id).localeCompare(String(b.id));
      }).find((x) => x.estado_asociacion !== "DESCARTADA")?.id || null,
      items: [...items].sort((a, b) => {
        const prioridad = (x) => x.estado_asociacion === "CONFIRMADA" ? 0 : x.estado_asociacion === "PENDIENTE" ? 1 : 2;
        return prioridad(a) - prioridad(b) ||
          String(a.fecha_creacion || a.created_date || "").localeCompare(String(b.fecha_creacion || b.created_date || "")) ||
          String(a.id).localeCompare(String(b.id));
      })
    })).sort((a, b) => String(a.items[0]?.nombre || "").localeCompare(String(b.items[0]?.nombre || "")));
  }, [datos.anuncios]);

  const gruposVisibles = gruposAnuncios.map((grupo) => ({
    ...grupo,
    items: grupo.items.filter((a) =>
      [a.nombre, a.anuncio_id_externo, a.campana_nombre].some((v) =>
        String(v || "").toLowerCase().includes(busqueda.toLowerCase())
      )
    )
  })).filter((grupo) => grupo.items.length);

  const editar = (anuncio) => {
    const relaciones = relacionesPorAnuncio.get(anuncio.id) || [];
    setForm({
      id: anuncio.id,
      nombre: anuncio.nombre || "",
      anuncio_id_externo: anuncio.anuncio_id_externo || "",
      plataforma: anuncio.plataforma || "instagram",
      campana_nombre: anuncio.campana_nombre || "",
      conjunto_nombre: anuncio.conjunto_nombre || "",
      publicacion_id: anuncio.publicacion_id || "",
      contenido_url: anuncio.contenido_url || "",
      notas: anuncio.notas || "",
      servicios_ids: relaciones.filter((r) => r.destino_tipo === "SERVICIO").map((r) => r.servicio_id),
      promociones_texto: relaciones.filter((r) => r.destino_tipo === "PROMOCION").map((r) => r.promocion_nombre).join("\n")
    });
  };

  const guardar = async (e) => {
    e.preventDefault();
    if (!form.nombre.trim() || !form.anuncio_id_externo.trim()) {
      toast.error("El nombre y el ID externo del anuncio son obligatorios.");
      return;
    }
    setSaving(true);
    try {
      await invoke("ads.catalog.save", {
        ...form,
        promociones: form.promociones_texto.split("\n").map((x) => x.trim()).filter(Boolean)
      });
      toast.success("Anuncio y asociaciones guardados.");
      setForm(FORM_VACIO);
      await cargar();
    } catch (error) {
      toast.error(error?.message || "No fue posible guardar el anuncio.");
    } finally {
      setSaving(false);
    }
  };

  const toggleServicio = (id, checked) => {
    setForm((prev) => ({
      ...prev,
      servicios_ids: checked ?
      [...new Set([...prev.servicios_ids, id])] :
      prev.servicios_ids.filter((x) => x !== id)
    }));
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          
          
        </div>
        <Button variant="outline" size="sm" onClick={cargar} disabled={loading} className="rounded-lg gap-2">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Actualizar
        </Button>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)] gap-4">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-3 border-b border-slate-100">
            <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por anuncio, ID o campaña..." className="rounded-lg" />
          </div>
          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {loading && <p className="p-5 text-sm text-slate-400">Cargando anuncios...</p>}
            {!loading && gruposVisibles.length === 0 && <p className="p-5 text-sm text-slate-400">No hay anuncios registrados. Los anuncios atribuidos que lleguen al Inbox se incorporarán automáticamente.</p>}
            {gruposVisibles.map((grupo) => (
              <div key={grupo.externalId} className="border-b border-slate-100">
                <div className="px-3 py-2 bg-slate-50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">ID externo</p>
                    <p className="text-[11px] text-slate-700 break-all">{grupo.externalId.startsWith("SIN_ID:") ? "Sin ID externo" : grupo.externalId}</p>
                  </div>
                  {grupo.items.length > 1 && <span className="shrink-0 rounded-full bg-amber-100 text-amber-800 px-2 py-1 text-[10px] font-medium">{grupo.items.length} registros duplicados</span>}
                </div>
                {grupo.items.map((anuncio, index) => {
                  const relaciones = relacionesPorAnuncio.get(anuncio.id) || [];
                  const descartado = anuncio.estado_asociacion === "DESCARTADA";
                  const noCanonico = anuncio.id !== grupo.canonicalId;
                  const protegido = descartado || noCanonico;
                  return (
                    <button key={anuncio.id} disabled={protegido} onClick={() => editar(anuncio)} className={`w-full text-left p-3 space-y-1 ${protegido ? "cursor-not-allowed opacity-60" : "hover:bg-slate-50"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-800">{anuncio.nombre}</span>
                        <span className={`text-[10px] rounded-full px-2 py-1 ${
                          anuncio.estado_asociacion === "CONFIRMADA" ? "bg-emerald-50 text-emerald-700" : descartado ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"
                        }`}>{anuncio.estado_asociacion === "CONFIRMADA" ? "Asociado" : descartado ? "Descartado" : "Pendiente"}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{anuncio.plataforma} · {anuncio.origen_registro || "Sin origen"} · {anuncio.id}</p>
                      <p className="text-xs text-slate-600">{relaciones.map((r) => r.destino_tipo === "SERVICIO" ? r.servicio_nombre : `Promoción: ${r.promocion_nombre}`).join(" · ") || "Sin servicio o promoción asociado"}</p>
                      {descartado && <p className="text-[10px] text-slate-400">Registro descartado protegido; no editable</p>}
                      {!descartado && noCanonico && <p className="text-[10px] text-slate-400">Duplicado no canónico; edite el primer registro del grupo</p>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={guardar} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm text-slate-800">{form.id ? "Editar anuncio" : "Registrar anuncio"}</h4>
            {form.id && <Button type="button" variant="ghost" size="sm" onClick={() => setForm(FORM_VACIO)}><X className="w-4 h-4" /> Nuevo</Button>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-600 space-y-1">Plataforma
              <select value={form.plataforma} onChange={(e) => setForm({ ...form, plataforma: e.target.value })} className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
                <option value="instagram">Instagram</option><option value="facebook">Facebook</option>
              </select>
            </label>
            <label className="text-xs text-slate-600 space-y-1">ID externo
              <Input value={form.anuncio_id_externo} onChange={(e) => setForm({ ...form, anuncio_id_externo: e.target.value })} placeholder="ID del anuncio" className="h-9" />
            </label>
          </div>
          <label className="block text-xs text-slate-600 space-y-1">Nombre del anuncio
            <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre identificable" className="h-9" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-600 space-y-1">Campaña
              <Input value={form.campana_nombre} onChange={(e) => setForm({ ...form, campana_nombre: e.target.value })} className="h-9" />
            </label>
            <label className="text-xs text-slate-600 space-y-1">Conjunto
              <Input value={form.conjunto_nombre} onChange={(e) => setForm({ ...form, conjunto_nombre: e.target.value })} className="h-9" />
            </label>
          </div>
          <label className="block text-xs text-slate-600 space-y-1">ID de publicación
            <Input value={form.publicacion_id} onChange={(e) => setForm({ ...form, publicacion_id: e.target.value })} className="h-9" />
          </label>
          <label className="block text-xs text-slate-600 space-y-1">URL de contenido
            <Input value={form.contenido_url} onChange={(e) => setForm({ ...form, contenido_url: e.target.value })} placeholder="https://" className="h-9" />
          </label>
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-xs font-semibold text-slate-700">Servicios asociados</p>
            <div className="max-h-36 overflow-y-auto space-y-2">
              {datos.servicios.map((servicio) =>
              <label key={servicio.id} className="flex items-center gap-2 text-xs text-slate-600">
                  <Checkbox checked={form.servicios_ids.includes(servicio.id)} onCheckedChange={(checked) => toggleServicio(servicio.id, checked)} />
                  {servicio.nombre}
                </label>
              )}
              {datos.servicios.length === 0 && <p className="text-xs text-slate-400">No hay servicios activos disponibles.</p>}
            </div>
          </div>
          <label className="block text-xs text-slate-600 space-y-1">Promociones (una por línea)
            <textarea value={form.promociones_texto} onChange={(e) => setForm({ ...form, promociones_texto: e.target.value })} rows={2} className="w-full rounded-md border border-slate-200 p-2 text-sm" placeholder="Nombre de promoción" />
          </label>
          <label className="block text-xs text-slate-600 space-y-1">Notas
            <textarea value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} rows={2} className="w-full rounded-md border border-slate-200 p-2 text-sm" />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving} className="flex-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white gap-2">
              <Save className="w-4 h-4" /> {saving ? "Guardando..." : "Guardar y confirmar asociación"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setForm(FORM_VACIO)}><Plus className="w-4 h-4" /></Button>
          </div>
          <p className="text-[10px] text-slate-400">La asociación queda confirmada por el usuario que guarda. El agente solo podrá utilizar asociaciones confirmadas.</p>
        </form>
      </div>
    </section>);

}