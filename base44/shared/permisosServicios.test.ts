import { assertEquals } from "jsr:@std/assert";
import { permisosIncluyen } from "./permisosServicios.ts";

Deno.test("permiso exacto habilita la operación", () => {
  assertEquals(permisosIncluyen(new Set(["servicios:ver"]), ["servicios:ver"]), true);
});

Deno.test("permiso distinto no habilita la operación", () => {
  assertEquals(permisosIncluyen(new Set(["servicios:editar"]), ["servicios:eliminar"]), false);
});

Deno.test("permisos requeridos múltiples deben estar todos presentes", () => {
  assertEquals(permisosIncluyen(new Set(["servicios:editar"]), ["servicios:editar", "servicios:costos:editar"]), false);
});

Deno.test("lista vacía de permisos requeridos deniega por defecto", () => {
  assertEquals(permisosIncluyen(new Set(["servicios:ver"]), []), false);
});
