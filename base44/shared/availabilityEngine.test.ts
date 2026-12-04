import { assert, assertEquals } from "jsr:@std/assert";
import { calcularDisponibilidadProfesionales, intervaloLocalEnMinutos, intervalosSeSolapan, consultarJornadaSede } from "./availabilityEngine.ts";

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

Deno.test("no ofrece horarios que se cruzan con citas existentes", () => {
  const resultado = calcularDisponibilidadProfesionales({
    horario,
    citas: [{ profesional: "Paola Correa", fecha: "2026-12-10", hora: "09:30", duracion: 60, estado: "Confirmada" }],
    bloqueos: [],
    profesionales,
    fecha: "2026-12-10",
    duracion: 30,
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.map((item) => item.hora), ["09:00", "10:30", "11:00", "11:30"]);
});

Deno.test("no ofrece horarios que se cruzan con bloqueos activos del profesional", () => {
  const resultado = calcularDisponibilidadProfesionales({
    horario,
    citas: [],
    bloqueos: [{
      estado: "ACTIVO",
      colaborador_nombre: "Paola Correa",
      fecha_inicio: "2026-12-10 10:00",
      fecha_fin: "2026-12-10 11:00",
    }],
    profesionales,
    fecha: "2026-12-10",
    duracion: 30,
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.map((item) => item.hora), ["09:00", "09:30", "11:00", "11:30"]);
});

Deno.test("respeta la pausa configurada para la sede", () => {
  const horarioConPausa = {
    ...horario,
    horario_semanal: {
      jueves: { activo: true, apertura: "09:00", cierre: "12:00", pausa_inicio: "10:00", pausa_fin: "10:30" },
    },
  };
  const resultado = calcularDisponibilidadProfesionales({
    horario: horarioConPausa, citas: [], bloqueos: [], profesionales,
    fecha: "2026-12-10", duracion: 30,
    ahora: new Date("2026-12-03T15:15:00Z"),
  });
  assertEquals(resultado.horarios.map((item) => item.hora), ["09:00", "09:30", "10:30", "11:00", "11:30"]);
});

Deno.test("reconoce excepciones de cierre de la sede", () => {
  const resultado = consultarJornadaSede({
    horario: { ...horario, excepciones: [{ fecha: "2026-12-10", tipo: "CERRADO", motivo: "Festivo" }] },
    fecha: "2026-12-10",
  });
  assertEquals(resultado.estado, "CERRADO");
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
