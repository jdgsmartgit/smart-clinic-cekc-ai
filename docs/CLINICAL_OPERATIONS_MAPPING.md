# FASE 001.8.4–001.8.5 — Clinical operations and scheduling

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
