import { assertEquals } from "jsr:@std/assert";
import { resolverDuracionOferta } from "./duracionOferta.ts";

Deno.test("usa duración general del servicio cuando no hay sesión solicitada", () => {
  assertEquals(resolverDuracionOferta({ servicio: { id: "s1", duracion_minutos: 45 } }), {
    ok: true, code: "OK", duracion_minutos: 45, fuente: "SERVICIO",
  });
});

Deno.test("prioriza duración de sesión y no hereda duración general", () => {
  assertEquals(resolverDuracionOferta({
    servicio: { id: "s1", duracion_minutos: 60 },
    sesion: { id: "ss1", numero_sesion: 2, duracion_minutos: 30 },
    sesionSolicitada: 2,
  }), {
    ok: true, code: "OK", duracion_minutos: 30, fuente: "SESION_SERVICIO", sesion_id: "ss1",
  });
  assertEquals(resolverDuracionOferta({
    servicio: { id: "s1", duracion_minutos: 60 },
    sesion: { id: "ss1", numero_sesion: 2, duracion_minutos: 0 },
    sesionSolicitada: 2,
  }).code, "DURACION_SESION_NO_CONFIGURADA");
});

Deno.test("bloquea oferta si no hay servicio identificado", () => {
  assertEquals(resolverDuracionOferta({ servicio: null }).code, "SERVICIO_NO_IDENTIFICADO");
});

Deno.test("valoración genérica exige una duración común", () => {
  const servicios = [
    { duracion_minutos: 30 },
    { duracion_minutos: 30 },
    { duracion_minutos: 45 },
  ];
  assertEquals(resolverDuracionOferta({
    servicio: { id: "v1", tipo_servicio: "Valoracion" },
    serviciosValoracion: servicios,
  }).code, "DURACION_VALORACION_AMBIGUA");
  assertEquals(resolverDuracionOferta({
    servicio: { id: "v1", tipo_servicio: "Valoracion" },
    serviciosValoracion: [{ duracion_minutos: 30 }, { duracion_minutos: 30 }],
  }).duracion_minutos, 30);
});
