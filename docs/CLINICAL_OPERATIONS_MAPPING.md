# FASE 001.8.4 — Clinical operations and scheduling

## Applied database migrations
- 20261207181941_007_clinical_operations_scheduling.sql
- 20261207182041_008_fix_consent_measurement_scope_guards.sql
- 20261207182140_009_clinical_operations_fk_indexes.sql
- 20261207182206_010_harden_operational_scope_and_booking.sql
- 20261207182544_011_strict_operational_site_scope.sql
- 20261207182639_012_hashed_agenda_lock_release.sql
- 20261207182807_013_service_cost_components.sql
- 20261207182830_014_componentes_sesion_fk_indexes.sql

## Base44 source entities reviewed
- Servicio
- SesionServicio
- ComponenteServicio
- TreatmentPlan
- Cita
- SessionEvolution
- Consent
- BodyMeasurement
- BloqueoAgenda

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

## Important mappings and business rules
- Service catalog fields, commercial state, price mode, duration, session count, gifts, online availability, invasive flag, site scope declaration, cost totals, direct sale cost and costing version are retained.
- Service session blueprint and components reference their service and session under the same tenant.
- TreatmentPlan retains patient, treatment type, invasive flag, objectives, session counts, frequency, equipment/products, home recommendations, dates, professional, status, origin, invoice and order-line identifiers.
- Treatment plans generated from sales have a tenant-scoped unique index on linea_orden_id for idempotency.
- Cita retains the Spanish source fields and adds normalized service, Auth professional, duration minutes, captured IANA timezone, UTC instants and an idempotency key.
- Active appointments require duration_minutos. start_at and end_at are derived from fecha + hora + tenant timezone.
- Transaction-scoped advisory locks prevent overlapping active bookings for the same professional (Auth UUID where available, normalized legacy professional name otherwise) and patient across sites in the tenant.
- SessionEvolution links to its patient, treatment plan and appointment. Cita may link back to the evolution; cita_realizada can only be true for a completed appointment with a linked evolution.
- Consent and BodyMeasurement are patient-scoped and validate that optional treatment/session references belong to that same patient and tenant.
- BloqueoAgenda stores a 64-character SHA-256 token_hash only; the raw reservation token is not persisted. private.claim_agenda_lock atomically claims a free/expired lock and private.release_agenda_lock releases only when the matching hash is presented. Both are executable only by service_role.
- RLS is enabled on all nine tables. Authenticated clients receive SELECT only; read policies require operational scope and normalized RBAC permission. Writes are backend-only. Null sede_id is not a wildcard: a site-scoped membership cannot read rows with no site assignment; company/tenant-wide memberships must be explicitly scoped.
- Role grants are intentionally not seeded. Permission codes are inserted, but tenant role-to-permission assignment is a separate controlled step.

## Deliberately deferred
- Weekly opening hours, provider availability and agenda templates: the reviewed entity definitions expose BloqueoAgenda but no authoritative availability entity. Do not invent a weekly schedule schema until its actual source model and BCE consumers are inspected.
- Weekly opening hours, provider availability and agenda templates: the reviewed entity definitions expose BloqueoAgenda but no authoritative availability entity. Do not invent a weekly schedule schema until its actual source model and BCE consumers are inspected.
- A normalized foreign key from the legacy virtual product bucket to its service is resolved by the migration backend; the original sesion_id string remains preserved for reconciliation.

## Verification
- Transactional smoke test created service, service session, service component, patient, treatment plan, appointment, session evolution, consent, body measurement and an agenda lock; then rolled back.
- Verified tenant timezone conversion for America/Bogota.
- Verified overlapping active appointments for the same provider are rejected.
- Verified overlapping active appointments for the same patient are rejected.
- Verified active appointments without duration are rejected.
- Verified appointment/evolution linkage and completion invariant.
- Verified agenda lock double-claim is rejected.
- All smoke-test data rolled back. No production users, appointments, clinical records or service catalog data were migrated.
- No frontend/API integration or production-data migration was performed.
