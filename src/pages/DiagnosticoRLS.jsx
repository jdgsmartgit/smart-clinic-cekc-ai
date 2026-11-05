import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Play, ShieldCheck } from "lucide-react";
import InfoSesion from "@/components/diagnostico/InfoSesion";
import ResultadoConsulta from "@/components/diagnostico/ResultadoConsulta";

const TENANT_PROPIETARIO = "6aea4f969003b1cb1a35a758";
const REFERENCIA_PAGO = "QA Test Tenant Scope";
const ID_GASTO = "6aea92b2986c8626261126f5";
const ENTIDADES_P0 = ["Cotizacion", "LineaCotizacion", "LineaOrden", "CierreCaja", "TransaccionInventario", "TransaccionFinanciada", "BalanceDiario", "GastoRecurrente"];

const esDenegacion = (e) => {
  const status = e?.status ?? e?.response?.status ?? null;
  const mensaje = String(e?.message || "");
  // Base44 puede responder 404 "not found" cuando RLS oculta un registro ajeno.
  // Se clasifica como INACCESIBLE; otros errores HTTP siguen siendo ERROR.
  return status === 403 || status === 404 || /permission|denied|forbidden|not authorized|no autorizado|not found|no encontrado/i.test(mensaje);
};

const ejecutarConsulta = async (fn) => {
  try {
    const data = await fn();
    const registros = Array.isArray(data) ? data : data?.items || (data ? [data] : []);
    return {
      tipo: registros.length ? "ACCESIBLE" : "INACCESIBLE",
      detalle: registros.length
        ? `La consulta se ejecutó y devolvió ${registros.length} registro(s).`
        : "La consulta se ejecutó sin error y devolvió 0 registros.",
      registros,
    };
  } catch (e) {
    const denegado = esDenegacion(e);
    return {
      tipo: denegado ? "INACCESIBLE" : "ERROR",
      detalle: `${denegado ? "Acceso denegado por RLS" : "Error al consultar"}: ${e?.message || "sin detalle"}`,
      registros: [],
    };
  }
};

export default function DiagnosticoRLS() {
  const [user, setUser] = useState(null);
  const [userError, setUserError] = useState(null);
  const [idPago, setIdPago] = useState("");
  const [idInsumoConsumo, setIdInsumoConsumo] = useState("");
  const [idsP0, setIdsP0] = useState("");
  const [resultados, setResultados] = useState(null);
  const [ejecutando, setEjecutando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        setUser(await base44.auth.me());
      } catch (e) {
        setUserError(e?.message || "No fue posible leer la sesión autenticada.");
      }
    })();
  }, []);

  const esTenantPropietario = user?.tenant_id === TENANT_PROPIETARIO;
  const esAdmin = user?.role === "admin";

  const ejecutar = async () => {
    setEjecutando(true);
    setErrorGeneral(null);
    try {
      const pagoConsulta = await ejecutarConsulta(() =>
        base44.entities.TransaccionPago.filter(
          { referencia: { $regex: REFERENCIA_PAGO, $options: "i" } },
          { limit: 5 }
        )
      );
      const idParaBuscar = idPago.trim() || pagoConsulta.registros[0]?.id || "";
      const pagoPorId = idParaBuscar
        ? await ejecutarConsulta(() => base44.entities.TransaccionPago.get(idParaBuscar))
        : {
            tipo: "NO_EJECUTADA",
            detalle: "Indica el ID del registro para probar la consulta directa (el usuario propietario lo obtiene de la consulta por referencia).",
            registros: [],
          };
      const gastoConsulta = await ejecutarConsulta(() => base44.entities.Gasto.filter({ id: ID_GASTO }, { limit: 5 }));
      const gastoPorId = await ejecutarConsulta(() => base44.entities.Gasto.get(ID_GASTO));
      const insumosTenant = await ejecutarConsulta(() => base44.entities.InsumoConsumo.filter({ tenant_id: TENANT_PROPIETARIO }, { limit: 100 }));
      const insumoObjetivo = insumosTenant.registros.find((r) => r.orden_insumo === "OINS-00001") || null;
      const insumoConsulta = { ...insumosTenant, registros: insumoObjetivo ? [insumoObjetivo] : [], tipo: insumoObjetivo ? "ACCESIBLE" : insumosTenant.tipo === "ERROR" ? "ERROR" : "INACCESIBLE", detalle: insumoObjetivo ? "Se encontró OINS-00001 dentro de los registros visibles del tenant." : `No se encontró OINS-00001 entre ${insumosTenant.registros.length} registros visibles del tenant.` };
      const insumosVisibles = insumosTenant.registros.map(({ id, orden_insumo, producto_nombre, fecha }) => ({ id, orden_insumo, producto_nombre, fecha }));
      const idInsumo = idInsumoConsumo.trim() || (esTenantPropietario && !esAdmin ? insumoObjetivo?.id || "" : "");
      const insumoPorId = idInsumo
        ? await ejecutarConsulta(() => base44.entities.InsumoConsumo.get(idInsumo))
        : { tipo: "NO_EJECUTADA", detalle: "Ejecuta primero con el usuario propietario para obtener el ID; luego pégalo aquí al probar otro tenant.", registros: [] };
      let idsReferencia = {};
      try { idsReferencia = idsP0.trim() ? JSON.parse(idsP0) : {}; } catch { throw new Error("El JSON de IDs P0 no es válido."); }
      const pruebasP0 = {};
      for (const entidad of ENTIDADES_P0) {
        const consulta = await ejecutarConsulta(() => base44.entities[entidad].filter({ tenant_id: TENANT_PROPIETARIO }, { limit: 1 }));
        const id = idsReferencia[entidad] || (esTenantPropietario && !esAdmin ? consulta.registros[0]?.id : "") || "";
        const porId = id ? await ejecutarConsulta(() => base44.entities[entidad].get(id)) : { tipo: "NO_EJECUTADA", detalle: "Falta ID de muestra del tenant propietario.", registros: [] };
        pruebasP0[entidad] = { consulta, porId, id };
      }
      setResultados({ pagoConsulta, pagoPorId, gastoConsulta, gastoPorId, insumoConsulta, insumoPorId, idInsumo, insumosVisibles, pruebasP0 });
    } catch (e) {
      setErrorGeneral(e?.message || "Error inesperado al ejecutar el diagnóstico.");
    } finally {
      setEjecutando(false);
    }
  };

  const veredicto = (consulta, porId) => {
    if (esAdmin) return { tono: "pendiente", texto: "No concluyente · admin" };
    const partes = [consulta, porId].filter((r) => r && r.tipo !== "NO_EJECUTADA");
    if (!partes.length) return { tono: "pendiente", texto: "Sin ejecutar" };
    if (partes.some((r) => r.tipo === "ERROR")) return { tono: "revisar", texto: "Revisar error" };
    const accesible = partes.some((r) => r.tipo === "ACCESIBLE");
    if (esTenantPropietario) {
      return accesible ? { tono: "ok", texto: "PASS · accesible" } : { tono: "fallo", texto: "FALLO · no accesible" };
    }
    return accesible
      ? { tono: "fallo", texto: "FALLO · visible a otro tenant" }
      : { tono: "ok", texto: "PASS · bloqueado" };
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-teal-600" />
          <h1 className="font-semibold text-slate-800">Diagnóstico P0-SEC · Aislamiento multi-Tenant</h1>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Herramienta interna temporal, exclusivamente de lectura. Consulta el SDK del cliente con la sesión autenticada real
          del usuario y respeta las políticas RLS. No usa service role, impersonación, funciones privilegiadas ni consultas
          administrativas, y no modifica datos, usuarios, esquemas ni políticas.
        </p>
      </div>

      <InfoSesion user={user} userError={userError} esTenantPropietario={esTenantPropietario} esAdmin={esAdmin} />

      <Card className="border-slate-200">
        <CardContent className="pt-6 space-y-3">
          <div>
            <Label htmlFor="id-pago" className="text-xs">
              ID del TransaccionPago de referencia (opcional)
            </Label>
            <Input
              id="id-pago"
              value={idPago}
              onChange={(e) => setIdPago(e.target.value)}
              placeholder="Se toma automáticamente si la consulta por referencia devuelve el registro"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="id-insumo-consumo" className="text-xs">ID de InsumoConsumo (pegar al probar con otro tenant)</Label>
            <Input id="id-insumo-consumo" value={idInsumoConsumo} onChange={(e) => setIdInsumoConsumo(e.target.value)} placeholder="Se obtiene automáticamente con el usuario propietario" className="mt-1" />
          </div>
          <div>
            <Label htmlFor="ids-p0" className="text-xs">IDs de muestra P0 (JSON; pegar desde la sesión propietaria al probar otro tenant)</Label>
            <Input id="ids-p0" value={idsP0} onChange={(e) => setIdsP0(e.target.value)} placeholder='{"Cotizacion":"id", "LineaOrden":"id"}' className="mt-1" />
          </div>
          <p className="text-xs text-slate-500">
            Tenant propietario de la prueba: <span className="font-mono">{TENANT_PROPIETARIO}</span> · Referencia del pago:{" "}
            <span className="font-mono">{REFERENCIA_PAGO}</span> · Gasto: <span className="font-mono">{ID_GASTO}</span> (DEV-830468).
            Ejecuta la herramienta dentro del entorno (Test) donde existen esos registros.
          </p>
          <Button onClick={ejecutar} disabled={ejecutando || !user} className="w-full sm:w-auto">
            {ejecutando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
            Ejecutar diagnóstico
          </Button>
          {errorGeneral && <p className="text-sm text-red-600">{errorGeneral}</p>}
        </CardContent>
      </Card>

      {resultados && (
        <div className="space-y-3">
          <ResultadoConsulta
            titulo="TransaccionPago"
            descripcion={`Referencia: ${REFERENCIA_PAGO}`}
            veredicto={veredicto(resultados.pagoConsulta, resultados.pagoPorId)}
            consulta={resultados.pagoConsulta}
            porId={resultados.pagoPorId}
          />
          <ResultadoConsulta
            titulo="Gasto"
            descripcion={`ID: ${ID_GASTO} · DEV-830468`}
            veredicto={veredicto(resultados.gastoConsulta, resultados.gastoPorId)}
            consulta={resultados.gastoConsulta}
            porId={resultados.gastoPorId}
          />
          <ResultadoConsulta
            titulo="InsumoConsumo"
            descripcion={`Orden: OINS-00001 · ID de muestra: ${resultados.idInsumo || "pendiente"}`}
            veredicto={veredicto(resultados.insumoConsulta, resultados.insumoPorId)}
            consulta={resultados.insumoConsulta}
            porId={resultados.insumoPorId}
          />
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <p className="font-medium text-slate-700">Insumos visibles para esta sesión ({resultados.insumosVisibles?.length || 0})</p>
            {(resultados.insumosVisibles || []).map((item) => <div key={item.id} className="grid grid-cols-1 sm:grid-cols-3 gap-1 border-b py-2">
              <span className="font-mono break-all">{item.id}</span><span>{item.orden_insumo || "Sin orden"} · {item.producto_nombre || "Sin producto"}</span><span>{item.fecha || ""}</span>
            </div>)}
            {!resultados.insumosVisibles?.length && <p className="mt-1 text-slate-500">No se encontraron registros visibles con el filtro del tenant.</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-medium text-slate-700">Entidades adicionales P0</p>
            {ENTIDADES_P0.map((entidad) => {
              const prueba = resultados.pruebasP0?.[entidad];
              return <div key={entidad} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 py-1">
                <span className="font-mono">{entidad}</span>
                <span>Filtro: {prueba?.consulta?.tipo || "—"} · get ID: {prueba?.porId?.tipo || "—"}</span>
              </div>;
            })}
            {esTenantPropietario && !esAdmin && <pre className="overflow-x-auto rounded bg-white p-2 mt-2">{JSON.stringify(Object.fromEntries(ENTIDADES_P0.filter(e => resultados.pruebasP0?.[e]?.id).map(e => [e, resultados.pruebasP0[e].id])), null, 2)}</pre>}
            <p className="font-medium text-slate-700 mt-3">Cómo leer el resultado</p>
            <p className="mt-1">
              Esta cuenta pertenece al tenant propietario y sirve para comprobar lectura propia. Para validar el bloqueo cruzado se necesita una sesión normal de un tenant diferente; con esta misma cuenta no se puede certificar ese segundo escenario.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}