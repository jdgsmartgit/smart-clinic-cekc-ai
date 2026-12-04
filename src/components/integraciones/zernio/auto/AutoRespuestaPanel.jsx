import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bot, Loader2, PlayCircle, Power } from "lucide-react";
import ConfigAutoRespuestaForm from "./ConfigAutoRespuestaForm";
import PruebaAutoRespuesta from "./PruebaAutoRespuesta";
import ReglasAutoRespuesta from "./ReglasAutoRespuesta";
import HistorialAutoRespuesta from "./HistorialAutoRespuesta";
import RespuestasRapidasPanel from "./RespuestasRapidasPanel";

const mensajeError = (e) =>
  e?.response?.data?.error || e?.message || "No fue posible completar la operación.";

export default function AutoRespuestaPanel() {
  const { tenant, usuarioTenant, isSuperAdmin, loading: tenantLoading } = useTenant();
  const [tenantIdSeleccionado, setTenantIdSeleccionado] = useState("");
  const tenantId = isSuperAdmin ? tenantIdSeleccionado : (tenant?.id || usuarioTenant?.tenant_id || "");
  const { data: tenants = [], isLoading: tenantsLoading } = useQuery({
    queryKey: ["auto_respuesta_tenant_selector"],
    queryFn: () => base44.entities.Tenant.list("nombre", 200),
    enabled: isSuperAdmin,
  });
  const tenantsActivos = tenants.filter((item) => item.estado === "Activo");

  const [config, setConfig] = useState(null);
  const [configBorrador, setConfigBorrador] = useState(null);
  const [estado, setEstado] = useState({ notion_conectado: false, ia_configurada: false, ia_prueba_configurada: false, proveedor_prueba: "", modelos: [], tonos: [] });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [procesando, setProcesando] = useState(false);

  const invoke = useCallback(async (action, extra = {}) => {
    const scope = tenantId ? { tenantId } : {};
    const response = await base44.functions.invoke("automatizacionBandeja", { action, ...scope, ...extra });
    return response?.data ?? response;
  }, [tenantId]);

  const listarModelos = useCallback((proveedor) => invoke("modelos.listar", { proveedor_ia: proveedor }), [invoke]);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const result = await invoke("config.get");
      setConfig(result.config || null);
      setConfigBorrador(result.config || null);
      setEstado({
        notion_conectado: Boolean(result.notion_conectado),
        ia_configurada: Boolean(result.ia_configurada),
        ia_openrouter_configurada: Boolean(result.ia_openrouter_configurada),
        ia_prueba_configurada: Boolean(result.ia_prueba_configurada),
        proveedor_prueba: result.proveedor_prueba || "",
        modelos: result.modelos || [],
        tonos: result.tonos || [],
      });
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, [invoke]);

  useEffect(() => {
    if (tenantLoading) return;
    if (!tenantId) {
      setConfig(null);
      setCargando(false);
      return;
    }
    cargar();
  }, [cargar, tenantId, tenantLoading]);

  const guardar = async (cambios) => {
    setGuardando(true);
    try {
      const result = await invoke("config.save", { config: { ...(config || {}), ...cambios } });
      setConfig(result.config);
      toast.success("Configuración guardada.");
      return true;
    } catch (e) {
      toast.error(mensajeError(e));
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const alternar = async (valor) => {
    if (valor && !estado.ia_configurada) {
      const proveedor = config?.proveedor_ia === "OPENROUTER" ? "OpenRouter" : "OpenAI";
      const secreto = proveedor === "OpenRouter" ? "OPENROUTER_API_KEY" : "OPENAI_API_KEY";
      toast.error(`No se puede activar: falta configurar el secreto ${secreto} del proveedor ${proveedor}.`);
      return;
    }
    await guardar({ activa: valor });
  };

  const procesarAhora = async () => {
    setProcesando(true);
    try {
      const result = await invoke("procesar");
      if (result?.omitido) {
        toast.info(result.omitido);
      } else {
        toast.success(
          `Ejecución terminada: ${result.enviadas || 0} enviada(s), ${result.omitidas || 0} omitida(s).`,
        );
      }
      await cargar();
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setProcesando(false);
    }
  };

  const activa = config?.activa === true;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-800">Respuestas automáticas con IA</h3>
            <p className="text-sm text-slate-500 mt-1">
              Responde la bandeja según reglas, usando los datos de la clínica y la base de conocimiento de Notion.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              activa ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
            }`}
          >
            <Power className="w-3 h-3" /> {activa ? "Activa" : "Pausada"}
          </span>
          <Switch checked={activa} onCheckedChange={alternar} disabled={cargando || guardando} />
        </div>
      </div>

      {isSuperAdmin && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <label className="text-sm font-semibold text-slate-800">Tenant de trabajo</label>
          <Select value={tenantIdSeleccionado} onValueChange={setTenantIdSeleccionado} disabled={tenantsLoading}>
            <SelectTrigger className="bg-white">
              <SelectValue placeholder={tenantsLoading ? "Cargando tenants..." : "Selecciona el tenant que deseas administrar"} />
            </SelectTrigger>
            <SelectContent>
              {tenantsActivos.map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.nombre_clinica}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-slate-500">La selección se valida nuevamente en el backend. No concede acceso por sí sola.</p>
        </div>
      )}

      {!tenantId ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {isSuperAdmin
            ? "Selecciona un tenant activo para consultar y configurar el agente conversacional."
            : "No hay un tenant activo resuelto para esta sesión. No se cargarán configuraciones ni se ejecutarán acciones."}
        </div>
      ) : (
      <>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-800">Canales de respuesta automática</h4>
          <p className="text-xs text-slate-500 mt-1">Cada canal funciona de forma independiente, pero ambos dependen del interruptor general.</p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-slate-800">Modo de prueba: solo John Diaz</p><p className="text-xs text-slate-600">Restringe las respuestas de Instagram a su conversación exacta. Los demás contactos quedan bloqueados.</p></div>
            <Switch checked={config?.instagram_solo_john_diaz === true} onCheckedChange={(valor) => guardar({ instagram_solo_john_diaz: valor })} disabled={cargando || guardando || !activa} />
          </div>
          <p className="text-[11px] text-slate-500">Cuenta CEKC · Conversación autorizada: 6230521990316763 · Validación en backend por tenant, cuenta e ID de conversación.</p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm font-medium text-slate-700">Instagram</p><p className="text-xs text-slate-500">Permitir respuestas automáticas en Instagram</p></div>
          <Switch checked={config?.instagram_activo !== false} onCheckedChange={(valor) => guardar({ instagram_activo: valor })} disabled={cargando || guardando || !activa} />
        </div>
        {config?.instagram_solo_john_diaz === true && <p className="text-xs font-medium text-amber-800">Protección activa: aunque Instagram esté habilitado, solo se responderá a John Diaz.</p>}
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm font-medium text-slate-700">WhatsApp</p><p className="text-xs text-slate-500">Permitir respuestas automáticas en WhatsApp</p></div>
          <Switch checked={config?.whatsapp_activo !== false} onCheckedChange={(valor) => guardar({ whatsapp_activo: valor })} disabled={cargando || guardando || !activa} />
        </div>
        {!activa && <p className="text-xs text-amber-700">Activa primero el control general para habilitar respuestas por canal.</p>}
      </div>

      {!estado.ia_prueba_configurada && !cargando && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          No hay claves de proveedor IA disponibles. Configura OPENAI_API_KEY u OPENROUTER_API_KEY en los secretos del backend.
        </div>
      )}
      {estado.ia_prueba_configurada && !estado.ia_configurada && !cargando && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
          El proveedor seleccionado ({config?.proveedor_ia === "OPENROUTER" ? "OpenRouter" : "OpenAI"}) no tiene su secreto disponible. Configura {config?.proveedor_ia === "OPENROUTER" ? "OPENROUTER_API_KEY" : "OPENAI_API_KEY"} o selecciona un proveedor cuya clave esté configurada.
        </div>
      )}

      {config?.ultima_ejecucion && (
        <p className="text-xs text-slate-500">
          Última ejecución: {config.ultima_ejecucion}
          {config.ultimo_resultado ? ` · ${config.ultimo_resultado}` : ""}
        </p>
      )}

      {config?.activa && (
        <Button
          variant="outline"
          size="sm"
          onClick={procesarAhora}
          disabled={procesando}
          className="rounded-xl gap-2"
        >
          {procesando ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          Procesar mensajes pendientes
        </Button>
      )}

      {cargando ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
        </div>
      ) : (
        <Tabs defaultValue="configuracion" className="w-full">
          <TabsList className="w-full justify-start overflow-x-auto rounded-xl bg-slate-100 p-1">
            <TabsTrigger value="configuracion" className="text-xs">Configuración</TabsTrigger>
            <TabsTrigger value="reglas" className="text-xs">Reglas</TabsTrigger>
            <TabsTrigger value="historial" className="text-xs">Historial</TabsTrigger>
            <TabsTrigger value="respuestas" className="text-xs">Respuestas rápidas</TabsTrigger>
          </TabsList>

          <TabsContent value="configuracion" className="mt-4 space-y-5">
            <PruebaAutoRespuesta invoke={invoke} configPrueba={configBorrador || config} />
            <ConfigAutoRespuestaForm
              config={config}
              estado={estado}
              guardando={guardando}
              onGuardar={guardar}
              onVerificar={(fuentes) => invoke("notion.verificar", { fuentes })}
              onListarModelos={listarModelos}
              onDraftChange={setConfigBorrador}
            />
          </TabsContent>

          <TabsContent value="reglas" className="mt-4">
            <ReglasAutoRespuesta invoke={invoke} />
          </TabsContent>

          <TabsContent value="historial" className="mt-4">
            <HistorialAutoRespuesta invoke={invoke} activa={activa} />
          </TabsContent>
          <TabsContent value="respuestas" className="mt-4">
            <RespuestasRapidasPanel tenantId={tenantId} />
          </TabsContent>
        </Tabs>
      )}
      </>
      )}
    </section>
  );
}