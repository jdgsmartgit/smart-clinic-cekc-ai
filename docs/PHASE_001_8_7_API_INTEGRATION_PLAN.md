# FASE 001.8.7 — Backend API e integración de agenda

## Estado de la fase
**En curso — contrato y adaptador RPC inicial preparados.** La UI todavía opera mediante Base44. No se habilitó tráfico de producción hacia Supabase.

## Evidencia de arquitectura revisada
- React 18 + Vite; el frontend conserva `@base44/sdk` y el plugin Vite de Base44.
- `AuthContext` obtiene identidad mediante `base44.auth.me()`; no existe aún una sesión Supabase Auth.
- `TenantContext` obtiene membresía y contexto mediante las funciones Base44 `resolverContextoTenant` y `gestionarInvitacionesTenant`.
- `NuevaCitaForm`, `EditCitaForm`, `Agenda.jsx` y `BloqueosDisponibilidad.jsx` consultan y mutan entidades Base44 directamente.
- `guardarCitaAgenda` aplica validaciones legacy de membresía, scope, elegibilidad comercial, horarios y bloqueos. La transición debe conservar estas reglas relevantes, trasladando las invariantes críticas al motor Supabase.
- El proyecto Supabase aún no contiene usuarios Auth, tenants, membresías, sedes, pacientes, servicios, profesionales ni citas reales. No es posible una prueba E2E autenticada con datos reales.

## Artefacto creado
- `src/api/supabaseAgendaClient.js`: adaptador HTTP para las RPC de disponibilidad y ciclo de vida.
- Utiliza exclusivamente `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y un access token de Supabase Auth suministrado por el llamador.
- Nunca incorpora ni utiliza `service_role`.
- Expone `consultarDisponibilidadProfesionales`, `gestionarCitaTransaccional` y `crearClaveIdempotenciaAgenda`.
- La clave idempotente debe conservarse al reintentar una misma intención; no debe regenerarse en cada retry.

## Contratos RPC

### Consultar disponibilidad
`public.consultar_disponibilidad_profesionales(p_tenant_id,p_empresa_id,p_sede_id,p_fecha,p_duracion_minutos,p_paso_minutos,p_profesional_id)`

- Requiere JWT de Supabase Auth.
- El motor valida `appointment.read` y el alcance operativo.
- Devuelve estado, zona horaria y slots con profesionales disponibles.
- Es una consulta de solo lectura; no reserva ni confirma el slot.

### Gestionar ciclo de vida
`public.gestionar_cita_transaccional(p_accion,p_tenant_id,p_empresa_id,p_sede_id,p_cita_id,p_datos,p_idempotency_key)`

- Acciones: `CREAR`, `EDITAR`, `CANCELAR`, `REPROGRAMAR`.
- Requiere JWT, `appointment.write`, scope válido, idempotency key y disponibilidad vigente cuando hay cambio de agenda.
- La base registra eventos inmutables y bloquea borrado físico.
- La RPC es SECURITY DEFINER por diseño; su ejecución se limita a `authenticated` y valida explícitamente identidad, alcance y RBAC.

## Bloqueadores antes de conectar los formularios

1. **Puente de identidad:** implementar Supabase Auth como identidad de la nueva aplicación. No se debe convertir el token Base44 en JWT Supabase ni reenviarlo como Bearer.
2. **Resolución de membresía:** crear un contexto Supabase que resuelva `usuario_tenant` y `usuario_tenant_sede` desde `auth.uid()`. No confiar en tenant/empresa/sede enviados por el navegador; la RPC debe validar cada UUID contra la membresía.
3. **Correspondencias:** importar y reconciliar UUID de `tenants`, `empresas`, `sedes`, `patients`, `servicios`, `treatment_plans` y `profesionales_agenda` con IDs legacy. No usar nombre de profesional como clave de seguridad.
4. **Permisos:** asignar `appointment.read` y `appointment.write` a roles CEKC mediante `usuario_tenant_rol` y `rol_permiso`; los códigos existentes no conceden acceso por sí solos.
5. **Contrato de datos:** la UI actual maneja IDs Base44 y campos legacy como `treatment_plan_id`, `numero_sesion`, `paciente_id`, `servicio` y nombre de profesional. El payload normalizado debe resolverlos a UUID Supabase antes de invocar la RPC.
6. **Bloqueos de profesional:** la tabla nueva requiere `profesional_agenda_id`; no se debe seguir escribiendo directamente a `BloqueoDisponibilidad` desde la UI una vez migrado ese módulo.

## Brechas detectadas en la RPC actual que deben cerrarse antes de habilitar la UI
- En la rama `CREAR`, el INSERT actual no persiste `treatment_plan_id` ni `numero_sesion`, aunque la interfaz los utiliza para vincular sesiones de tratamientos.
- En la rama `EDITAR`, el UPDATE permite cambiar `numero_sesion`, paciente_nombre, notas y agenda, pero no implementa el cambio de servicio o treatment_plan_id. La UI heredada sí ofrece selector de tratamiento.
- El contrato de disponibilidad devuelve `profesional_id` normalizado; la interfaz antigua filtra y arrastra citas por nombre. El adaptador visual deberá mapear UUID a presentación sin usar el nombre como identidad.
- La vista de agenda, edición, drag/drop y resize deben pasar por la misma operación transaccional. No se debe dejar una ruta de escritura legacy paralela activa cuando se haga el corte.

Estas brechas deben resolverse con una nueva migración versionada y pruebas transaccionales antes de conectar los formularios.

## Secuencia de ejecución
1. Implementar Supabase Auth y sesión de usuario.
2. Implementar TenantContext Supabase con resolución de membresía/sede.
3. Completar la migración de correspondencias y permisos CEKC.
4. Corregir y probar el contrato de lifecycle RPC para tratamiento y número de sesión.
5. Conectar primero consulta de disponibilidad y creación en un entorno de prueba.
6. Conectar edición, reprogramación, cancelación, drag/drop y resize.
7. Migrar bloqueos de disponibilidad y agenda de profesionales.
8. Ejecutar build, lint, typecheck, pruebas RBAC, idempotencia, concurrencia y aislamiento multitenant.
9. Activar por feature flag y mantener rollback a Base44 hasta superar aceptación funcional.

## Criterio de salida
No se declara integrada la agenda hasta que un usuario Supabase Auth con membresía real pueda consultar disponibilidad, crear, editar, reprogramar y cancelar una cita, y se demuestre aislamiento tenant/sede e idempotencia bajo concurrencia. Base44 permanece como ruta operativa hasta entonces.
