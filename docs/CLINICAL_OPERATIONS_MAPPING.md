# FASE 001.8.4–001.8.6 — Clinical operations and scheduling

## Applied database migrations
- 20261207181941_007_clinical_operations_scheduling.sql
- 20261207182041_008_fix_consent_measurement_scope_guards.sql
- 20261207182140_009_clinical_operations_fk_indexes.sql
- 20261207182206_010_harden_operational_scope_and_booking.sql
- 20261207182544_011_strict_operational_site_scope.sql
- 20261207182639_012_hashed_agenda_lock_release.sql
- 20261207182807_013_service_cost_components.sql
- 20261207182830_014_componentes_sesion_fk_indexes.sql
- 20261207183041_015_site_business_hours.sql
- 20261207183102_016_horarios_atencion_fk_indexes.sql
- 20261207211704_017_provider_availability_engine.sql
- 20261207212456_018_transactional_appointment_lifecycle.sql
- 20261207212519_019_appointment_lifecycle_hardening.sql
- 20261207212557_020_reschedule_self_overlap_guard.sql
- 20261207212659_021_appointment_rpc_least_privilege.sql

## Base44 source entities reviewed
- Servicio
- SesionServicio
- ComponenteServicio
- ComponenteSesion
- TreatmentPlan
- Cita
- SessionEvolution
- Consent
- BodyMeasurement
- BloqueoAgenda
- HorarioAtencion
- Empleado (provider schedule and breaks)
- BloqueoDisponibilidad

The exact source JSONC definitions are in base44/entities in the original repository. The new schema uses tenant-scoped UUID keys and retains the source record ID in legacy_id.

## Supabase tables
- servicios
- sesiones_servicio
- componentes_servicio
- componentes_sesion
- treatment_plans
- citas
- session_evolutions
- consents
- body_measurements
- bloqueos_agenda
- horarios_atencion
- profesionales_agenda
- bloqueos_disponibilidad
- appointment_events

## Important mappings and business rules
- Service catalog fields, commercial state, price mode, duration, session count, gifts, online availability, invasive flag, site scope declaration, cost totals, direct sale cost and costing version are retained.
- Service session blueprint and ComponenteServicio components reference their service and session under the same tenant.
- ComponenteSesion preserves sesion_id_legacy because the cost engine uses both SesionServicio record IDs and virtual product buckets named prod_<legacy Servicio ID>. When the session relationship is resolved, sesion_servicio_id and servicio_id are tenant-scoped UUID references. Fixed-asset identifiers and their name/code/cost snapshots are retained; activo_fijo_id remains a legacy reference until fixed assets are migrated.
- cogs is an optional manual fallback field; it is kept separate from costo_total and from the calculated cost-per-minute snapshot.
- TreatmentPlan retains patient, treatment type, invasive flag, objectives, session counts, frequency, equipment/products, home recommendations, dates, professional, status, origin, invoice and order-line identifiers.
- Treatment plans generated from sales have a tenant-scoped unique index on linea_orden_id for idempotency.
- Cita retains the Spanish source fields and adds normalized service, Auth professional, duration minutes, captured IANA timezone, UTC instants and an idempotency key.
- Active appointments require duration_minutos. start_at and end_at are derived from fecha + hora + tenant timezone.
- Transaction-scoped advisory locks prevent overlapping active bookings for the same professional (Auth UUID where available, normalized legacy professional name otherwise) and patient across sites in the tenant.
- SessionEvolution links to its patient, treatment plan and appointment. Cita may link back to the evolution; cita_realizada can only be true for a completed appointment with a linked evolution.
- Consent and BodyMeasurement are patient-scoped and validate that optional treatment/session references belong to that same patient and tenant.
- BloqueoAgenda stores a 64-character SHA-256 token_hash only; the raw reservation token is not persisted. private.claim_agenda_lock atomically claims a free/expired lock and private.release_agenda_lock releases only when the matching hash is presented. Both are executable only by service_role.
- RLS is enabled on all eleven tables. Authenticated clients receive SELECT only on business tables; agenda locks remain backend-only. Read policies require operational scope and normalized RBAC permission. Writes are backend-only. Null sede_id is not a wildcard: a site-scoped membership cannot read rows with no site assignment; company/tenant-wide memberships must be explicitly scoped.
- HorarioAtencion maps to horarios_atencion. horario_semanal and excepciones remain lossless JSONB, are validated, and the site may have only one active schedule. zona_horaria must be a valid IANA timezone.
- Role grants are intentionally not seeded. Permission codes are inserted, but tenant role-to-permission assignment is a separate controlled step.

## Deliberately deferred
- Provider schedules are embedded in Empleado.horario_semanal and pausas_agenda; they are normalized in profesionales_agenda. BloqueoDisponibilidad is normalized in bloqueos_disponibilidad and linked to the provider using the source collaborator_id as legacy_id.
- public.consultar_disponibilidad_profesionales is a read-only RPC. It applies site hours/exceptions, provider working hours and breaks, active appointments, provider blocks, service duration, time step and IANA timezone. It does not reserve or confirm appointments; booking must continue through a transaction-safe write path and existing overlap guards.
- Provider profiles and blocks are currently empty. No legacy employees or absence records have been imported. RBAC permission schedule.availability.read was registered, but tenant role grants remain a separate controlled step.
- Automatic resolution of every legacy ComponenteSesion.sesion_id to a normalized session UUID remains part of the data-migration mapping; the original string is preserved for reconciliation.

## Verification
- Transactional smoke tests created service, service session, ComponenteServicio, ComponenteSesion (including a virtual prod_ product bucket), HorarioAtencion with weekly hours/exceptions, patient, treatment plan, appointment, session evolution, consent, body measurement and agenda locks; then rolled back.
- Verified tenant timezone conversion for America/Bogota.
- Verified overlapping active appointments for the same provider are rejected.
- Verified overlapping active appointments for the same patient are rejected.
- Verified active appointments without duration are rejected.
- Verified appointment/evolution linkage and completion invariant.
- Verified agenda lock double-claim is rejected.
- Verified SHA-256 agenda token validation and safe release only with the matching hash.
- Verified weekly schedule JSONB, pauses, closed-day exceptions, special-hours exceptions, invalid timezone rejection and one active schedule per site.
- All smoke-test data rolled back. No production users, appointments, clinical records or service catalog data were migrated.
- No frontend/API integration or production-data migration was performed. Availability RPC runtime behavior still requires authenticated, scoped test fixtures and integration tests before client adoption.


## FASE 001.8.6 — Transactional appointment lifecycle

### Database components
- `public.gestionar_cita_transaccional` is the authenticated write entry point for `CREAR`, `EDITAR`, `CANCELAR` and `REPROGRAMAR`.
- Every operation requires a valid Supabase Auth identity, operational tenant/company/site scope and `appointment.write`. Availability validation also requires the caller to have `appointment.read`, because it reuses the scoped availability RPC.
- Creation and schedule changes require an active normalized provider profile, a mapped `professional_user_id`, and a slot returned by `consultar_disponibilidad_profesionales`. The caller cannot supply a trusted Auth professional identity directly.
- The PostgreSQL appointment trigger serializes writes with transaction-scoped advisory locks and rejects overlapping active appointments for the professional and patient tenant-wide, including cross-site professional conflicts.
- Idempotency is serialized by a tenant/key advisory transaction lock. The appointment's unique `(tenant_id,idempotency_key)` index and `idempotency_payload_hash` prevent duplicate creation and key reuse with a different payload.
- `appointment_events` stores before/after snapshots for creation, edits, cancellation and rescheduling. A database trigger prevents event updates and deletes.
- Cancellation is a status transition to `Cancelada`; appointments are never hard-deleted through this lifecycle RPC. Clinical completed appointments or appointments linked to an evolution cannot be cancelled.
- Rescheduling temporarily marks the current row `Reprogramada` inside the same transaction so its former interval is not treated as a conflict during availability calculation. The final update restores `Confirmada`; the booking trigger rechecks conflicts before commit. Any failure rolls the whole transaction back.
- Optimistic concurrency is supported with optional `expected_updated_at` on edit/reschedule.
- The lifecycle RPC is `SECURITY DEFINER` by design because direct authenticated table writes remain revoked. It performs explicit `auth.uid()`, tenant/scope and RBAC checks before every operation. Supabase's database linter reports the expected warning for an authenticated-executable SECURITY DEFINER RPC; this is a reviewed trade-off, not an unprotected function.
- Permission grants to tenant roles are not seeded automatically. A role must receive `appointment.write` and `appointment.read` for booking and availability validation.

### RPC payload contract
- Signature: `gestionar_cita_transaccional(p_accion,p_tenant_id,p_empresa_id,p_sede_id,p_cita_id,p_datos,p_idempotency_key)`.
- `CREAR`: `p_cita_id=null`; `p_datos` includes `fecha`, `hora`, `profesional_id` (UUID from `profesionales_agenda`), `paciente_nombre` or `paciente_id`, and `duracion_minutos` or `servicio_id`; optional `servicio`, `notas`, `conversacion_id`, `estado` (`Pendiente` or `Confirmada`).
- `EDITAR`: requires `p_cita_id`; accepts non-protected fields such as `paciente_nombre`, `notas`, `numero_sesion`, `conversacion_id`. If date/time/duration/provider changes, the new slot is revalidated.
- `REPROGRAMAR`: requires a different `fecha` or `hora`; optionally accepts a new `profesional_id`; final state is `Confirmada`.
- `CANCELAR`: requires `p_cita_id`; optional `motivo`; final state is `Cancelada`.
- Reuse the same idempotency key only for an exact retry of the same operation and payload. A different payload with the same key is rejected.

### Verification and deferred work
- Applied and verified migrations 018, 019, 020 and 021 in Supabase.
- Verified the lifecycle function exists with a fixed search_path, is SECURITY DEFINER, and enforces authentication before doing work.
- Verified anonymous and service_role execution are denied; authenticated execution is granted.
- Verified a simulated authenticated identity without an active membership is rejected with AUTHORIZATION_DENIED, and a request without an Auth identity is rejected with AUTHENTICATION_REQUIRED.
- Verified `appointment_events` has RLS enabled and no authenticated table grants; its rows remain empty.
- Verified all new operational tables remain empty; no users, patients, appointments, provider profiles or blocks were imported.
- Supabase linter reports one intentional warning: authenticated callers can execute the SECURITY DEFINER lifecycle RPC. The function is guarded by explicit identity, scope and RBAC checks; direct table writes remain revoked.
- Functional create/edit/cancel/reschedule and concurrency tests with real JWT identities are deferred until test tenant/user/provider/schedule fixtures exist. The project currently has zero Auth users, tenants, memberships, appointments or provider profiles.
- Frontend and backend adapters are not yet wired to this RPC. Existing Base44 endpoints continue to be the active application path until that integration is implemented and validated.
