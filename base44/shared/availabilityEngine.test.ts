import { assert, assertEquals } from "jsr:@std/assert";
import { calcularDisponibilidadProfesionales, intervaloLocalEnMinutos, intervalosSeSolapan } from "./availabilityEngine.ts";

const horario = {
  horario_semanal: {
    jueves: { activo: true, apertura: "09:00", cierre: "12:00", pausa_inicio: "", pausa_fin: "" },
  },
  excepciones: [],
};
const profesionales = [{
  id: "p1", nombre: "Paola", apellido: "Correa", estado: "Activo",
  horario_semanal: {
    jueves: { activo: true, apertura: "09:00", cierre: "12:00" },
  },
}];

Deno.test("no ofrece horas pasadas ni la hora actual en la fecha de hoy", () => {
  const resultado = calcularDisponibilidadProfesionales({
    horario, citas: [], bloqueos: [], profesionales,
    fecha: "2026-12-03", duracion: 30, zonaHoraria: "America/Bogota",
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.map((item) => item.hora), ["10:30", "11:00", "11:30"]);
});

Deno.test("conserva todos los horarios futuros al consultar otra fecha", () => {
  const resultado = calcularDisponibilidadProfesionales({
    horario, citas: [], bloqueos: [], profesionales,
    fecha: "2026-12-10", duracion: 30, zonaHoraria: "America/Bogota",
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios[0]?.hora, "09:00");
});

Deno.test("detecta solapamiento y permite horarios contiguos", () => {
  const inicioA = intervaloLocalEnMinutos("2026-12-03 10:00");
  const finA = intervaloLocalEnMinutos("2026-12-03 10:45");
  const inicioB = intervaloLocalEnMinutos("2026-12-03 10:30");
  const finB = intervaloLocalEnMinutos("2026-12-03 11:00");
  assert(intervalosSeSolapan(inicioA, finA, inicioB, finB));
  assertEquals(intervalosSeSolapan(inicioA, inicioB, inicioB, finB), false);
});

Deno.test("no ofrece disponibilidad si el profesional no tiene jornada individual configurada", () => {
  const resultado = calcularDisponibilidadProfesionales({
    horario, citas: [], bloqueos: [],
    profesionales: [{ id: "p2", nombre: "Karo", apellido: "Cruz", estado: "Activo" }],
    fecha: "2026-12-10", duracion: 30,
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.length, 0);
});

Deno.test("respeta las pausas individuales del profesional", () => {
  const profesionalConPausa = [{
    ...profesionales[0],
    pausas_agenda: [{ dia: "jueves", inicio: "10:00", fin: "10:30" }],
  }];
  const resultado = calcularDisponibilidadProfesionales({
    horario, citas: [], bloqueos: [], profesionales: profesionalConPausa,
    fecha: "2026-12-10", duracion: 30,
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.map((item) => item.hora), ["09:00", "09:30", "10:30", "11:00", "11:30"]);
});
