# Core Clinical — Base44 to Supabase mapping

**Phase:** 001.8.3  
**Source files:** base44/entities/Patient.jsonc, ClinicalNote.jsonc, MedicalHistory.jsonc, PhotoRecord.jsonc  
**Status:** schema applied; no records migrated.

## Patient → public.patients

| Base44 field | Supabase field | Notes |
|---|---|---|
| implicit id | legacy_id | Original Base44 ID retained; new Supabase UUID is primary key |
| first_name, last_name, full_name | same | Names preserved |
| document_type, document_number | same | Required; normalized document unique per tenant |
| birth_date, sex, phone, whatsapp, email | same | Typed date and contact data |
| perfil_social, address, occupation, marital_status | same | Preserved |
| emergency_contact_name, emergency_contact_phone, emergency_contact_relationship | same | Preserved |
| eps, ips, nota | same | Preserved |
| profile_photo, profile_photo_source | same | MANUAL/ZERNIO source retained |
| status | status | Activo/Inactivo/Archivado; no physical deletion |
| tenant_id, empresa_id, sede_id | same | UUID scope and composite FK validation |
| estado_relacion | same | LEAD until effective purchase; PACIENTE after conversion |

## ClinicalNote → public.clinical_notes

- implicit id → legacy_id; patient_id → tenant-scoped patient UUID.
- note_date, note_type, content, is_alert and professional_name preserved.
- tenant_id, empresa_id and sede_id preserved as validated scope columns.
- professional_name retained as text; author_user_id is nullable and separate.

## MedicalHistory → public.medical_histories

All clinical fields preserved: pathologies (text array), pathologies_notes, surgical_history, allergies, current_medications, previous_aesthetic_history, pregnancy_lactation, has_pacemaker, has_metal_prosthesis and clinical_observations.
- patient_id becomes a resolved UUID plus tenant-scoped FK.
- creado_por and modificado_por retained as created_by_legacy and updated_by_legacy; Auth UUID columns remain separate.
- fecha_creacion / fecha_modificacion map to created_at / updated_at after validating legacy date formats.

## PhotoRecord → public.photo_records

- implicit id → legacy_id; patient_id → tenant-scoped patient UUID.
- treatment_plan_id → treatment_plan_legacy_id until TreatmentPlan is migrated.
- photo_url, photo_type, photo_date, body_area, notes and image_consent preserved; consent defaults false.

## Security and integrity

- RLS enabled on all four tables.
- Authenticated reads require active membership, matching company/site scope and the corresponding normalized RBAC read permission.
- Direct authenticated writes/deletes are revoked; writes must pass through backend services with explicit authorization checks.
- Clinical child rows must match the parent patient's tenant/company/site exactly.
- Archived patient identities remain historical; DELETE is revoked for service_role and a database trigger rejects physical deletion. Archiving stamps archived_at.
- Eight clinical permission codes are inserted, but no role receives them in this phase.
- TreatmentPlan relation is deferred until that schema is migrated.

## Verification

- Smoke transactions inserted a patient, clinical note, medical history and photo record; verified LEAD default; rejected scope mismatch and cross-tenant references; verified archive timestamping and blocked physical deletion; then rolled back.
- No production users, patients, clinical notes, histories, photos or files were imported.
- No frontend or API integration was performed.
