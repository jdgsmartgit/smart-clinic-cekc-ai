import { assertEquals } from "jsr:@std/assert";
import {
  claveIntencionComercial,
  normalizarPreguntaComercial,
  preguntaPorInclusiones,
  respuestaDeterministaIncluye,
  detectarRespuestaFranjaValoracion,
} from "./agenteConversacion.ts";

Deno.test("reconoce los payloads interactivos de selección de franja", () => {
  assertEquals(detectarRespuestaFranjaValoracion([], "FRANJA_MANANA", true), "mañana");
  assertEquals(detectarRespuestaFranjaValoracion([], "FRANJA_TARDE", true), "tarde");
  assertEquals(detectarRespuestaFranjaValoracion([], "FRANJA_NOCHE", true), "noche");
  assertEquals(detectarRespuestaFranjaValoracion([], "Mañana", true), "mañana");
});

Deno.test("reconoce preguntas breves reales sobre inclusiones", () => {
  for (
    const mensaje of [
      "Q incluye",
      "Q incluye?",
      "Que incluye",
      "qué incluye?",
      "y que incluye",
      "que trae",
      "q trae",
      "que trae el silver",
    ]
  ) {
    assertEquals(preguntaPorInclusiones(mensaje), true, mensaje);
  }
});

Deno.test("normaliza abreviaturas y errores comunes sin exigir signos", () => {
  assertEquals(normalizarPreguntaComercial("Q INKLuye"), "que incluye");
  assertEquals(preguntaPorInclusiones("q inkluye"), true);
  assertEquals(preguntaPorInclusiones("que inklulle"), true);
});

Deno.test("separa inclusiones generales de preguntas específicas", () => {
  assertEquals(claveIntencionComercial("Q incluye"), "INCLUSIONES");
  assertEquals(claveIntencionComercial("que productos usan"), "PRODUCTOS");
  assertEquals(
    claveIntencionComercial("que aparatologia utilizan"),
    "APARATOLOGIA",
  );
  assertEquals(claveIntencionComercial("que tecnicas aplican"), "TECNICAS");
  assertEquals(
    claveIntencionComercial("incluye kit de bioseguridad"),
    "BIOSEGURIDAD",
  );
});

Deno.test("no inventa componentes cuando falta la ficha Notion", () => {
  const respuesta = respuestaDeterministaIncluye(
    { estado: "ERROR", incluye: "" },
    "Q incluye",
    { nombre: "Cierre Silver" },
  );
  assertEquals(respuesta?.responder, true);
  assertEquals(
    respuesta?.respuesta.includes("confirmarte las inclusiones exactas"),
    true,
  );
});

Deno.test("responde desde la propiedad Incluye de Notion cuando está verificada", () => {
  const respuesta = respuestaDeterministaIncluye(
    {
      estado: "ENCONTRADO",
      nombre: "Cierre Silver",
      incluye: "Aparatología\nTécnicas\nProductos\nKit de bioseguridad",
    },
    "Q incluye",
    { nombre: "Cierre Silver" },
  );
  assertEquals(respuesta?.tipo_respuesta, "INCLUYE_SERVICIO");
  assertEquals(respuesta?.respuesta.includes("Aparatología"), true);
  assertEquals(respuesta?.respuesta.includes("Kit de bioseguridad"), true);
});
