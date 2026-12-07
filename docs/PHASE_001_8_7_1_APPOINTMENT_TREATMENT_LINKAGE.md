# FASE 001.8.7.1 — Cierre de brechas del ciclo de vida de citas

## Estado
**Migración 022 aplicada y verificada en Supabase.** No se ejecutaron operaciones clínicas reales: el proyecto todavía no tiene usuarios Auth, membresías ni datos de pacientes/planes/profesionales.

## Cambio implementado
La RPC `public.gestionar_cita_transaccional` ahora conserva la relación entre una cita y su plan de tratamiento:

- `CREAR`: acepta `treatment_plan_id` y `numero_sesion` y los persiste en `citas`.
- `EDITAR`: permite asignar, cambiar o limpiar `treatment_plan_id`; también permite actualizar o limpiar `numero_sesion`.
- Si se suministra un plan, exige que exista en el mismo tenant, corresponda al mismo paciente y sea compatible con empresa y sede de la operación.
- Exige paciente asociado cuando se asigna un plan.
- Valida que `numero_sesion` sea mayor que cero y no supere `total_sessions` cuando el plan define ese límite.
- Si se cambia de plan sin enviar `numero_sesion`, conserva el número actual y valida que siga dentro del nuevo plan.
- La misma validación se aplica a un plan ya asociado durante una edición ordinaria, evitando conservar vínculos fuera de alcance.

## Controles preservados
- JWT Supabase Auth obligatorio.
- `appointment.write` y `can_access_operational_scope`.
- Consulta de disponibilidad y validación del profesional.
- Serialización/idempotencia por tenant y clave.
- Concurrencia y validación `expected_updated_at`.
- Eventos inmutables `appointment_events`.
- Sin borrado físico de citas.
- Permisos de ejecución: `anon=false`, `authenticated=true`, `service_role=false`.

## Migración
- Supabase version: `20261207222657`
- Nombre: `022_appointment_treatment_plan_linkage`
- Archivo espejo: `supabase/migrations/20261207222657_022_appointment_treatment_plan_linkage.sql`

## Validación ejecutada
- Migración aparece en `list_migrations` con la versión exacta.
- La definición desplegada contiene persistencia de `treatment_plan_id` y `numero_sesion` tanto en INSERT como UPDATE.
- Se verificó la validación por tenant/paciente/empresa/sede en la definición SQL.
- Se verificó el privilegio de ejecución de la RPC.
- El linter conserva una única advertencia conocida e intencional: la RPC `SECURITY DEFINER` está expuesta a `authenticated`; el diseño requiere esa modalidad porque las escrituras directas están revocadas y la función valida identidad, scope y RBAC.

## Pruebas pendientes
La validación funcional positiva y negativa con fixtures reales queda pendiente hasta crear un tenant de pruebas, usuarios Auth/membresías, paciente, plan y profesional. Deben probarse:
1. Crear cita con plan y número de sesión.
2. Editar número de sesión y cambiar de plan del mismo paciente.
3. Rechazar plan de otro paciente.
4. Rechazar plan de otro tenant/empresa/sede.
5. Rechazar número cero, negativo o superior al total de sesiones.
6. Limpiar plan y número de sesión explícitamente.
7. Confirmar idempotencia y rollback si falla la validación.

## Siguiente fase
Implementar Supabase Auth y resolución server-side de membresía/sede. No conectar aún los formularios de agenda ni retirar Base44 hasta disponer de usuarios y fixtures de prueba y completar pruebas de integración.
