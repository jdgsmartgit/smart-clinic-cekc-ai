-- FASE 001.8.3 — Core Clinical schema.
-- Source: Base44 Patient, ClinicalNote, MedicalHistory, PhotoRecord definitions.
-- No legacy records or production PII are imported.

create or replace function private.can_access_clinical_scope(p_tenant_id uuid,p_empresa_id uuid,p_sede_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth as $$
 select auth.uid() is not null and exists (
  select 1 from public.usuario_tenant ut
  where ut.user_id=auth.uid() and ut.tenant_id=p_tenant_id and ut.activo=true
   and (ut.empresa_id is null or (p_empresa_id is not null and ut.empresa_id=p_empresa_id))
   and ((p_sede_id is null and ut.sede_id is null) or
    (p_sede_id is not null and (ut.sede_id=p_sede_id or exists(
     select 1 from public.usuario_tenant_sede uts where uts.usuario_tenant_id=ut.id
      and uts.tenant_id=ut.tenant_id and uts.sede_id=p_sede_id and uts.activo=true))))
 );
$$;
revoke all on function private.can_access_clinical_scope(uuid,uuid,uuid) from public,anon;
grant execute on function private.can_access_clinical_scope(uuid,uuid,uuid) to authenticated,service_role;

create table public.patients(
 id uuid primary key default gen_random_uuid(),legacy_id text,
 tenant_id uuid not null references public.tenants(id) on delete restrict,empresa_id uuid,sede_id uuid,
 first_name text not null check(length(btrim(first_name))>0),last_name text not null check(length(btrim(last_name))>0),full_name text,
 document_type text not null check(document_type in('CC','CE','TI','PA','RC')),
 document_number text not null check(length(btrim(document_number))>0),birth_date date,
 sex text check(sex is null or sex in('Femenino','Masculino','Otro')),
 phone text,whatsapp text,email text,perfil_social text,address text,occupation text,
 marital_status text check(marital_status is null or marital_status in('Soltero/a','Casado/a','Unión libre','Divorciado/a','Viudo/a')),
 emergency_contact_name text,emergency_contact_phone text,emergency_contact_relationship text,eps text,ips text,nota text,
 profile_photo text,profile_photo_source text check(profile_photo_source is null or profile_photo_source in('MANUAL','ZERNIO')),
 status text not null default 'Activo' check(status in('Activo','Inactivo','Archivado')),
 estado_relacion text not null default 'LEAD' check(estado_relacion in('LEAD','PACIENTE')),
 archived_at timestamptz,archived_by uuid references auth.users(id) on delete set null,
 created_by uuid references auth.users(id) on delete set null,updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,tenant_id),unique(tenant_id,legacy_id),
 foreign key(empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
 foreign key(sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
 check(sede_id is null or empresa_id is not null)
);
create unique index patients_tenant_document_unique on public.patients(tenant_id,document_type,upper(btrim(document_number)));
create index patients_tenant_name_idx on public.patients(tenant_id,lower(last_name),lower(first_name));
create index patients_tenant_phone_idx on public.patients(tenant_id,phone) where phone is not null;
create index patients_tenant_email_idx on public.patients(tenant_id,lower(email)) where email is not null;
create index patients_scope_idx on public.patients(tenant_id,empresa_id,sede_id,status);

create table public.clinical_notes(
 id uuid primary key default gen_random_uuid(),legacy_id text,patient_id uuid not null,tenant_id uuid not null,empresa_id uuid,sede_id uuid,
 note_date date not null,
 note_type text check(note_type is null or note_type in('Observación general','Alerta importante','Recomendación','Seguimiento')),
 content text not null check(length(btrim(content))>0),is_alert boolean not null default false,professional_name text,
 author_user_id uuid references auth.users(id) on delete set null,
 created_by uuid references auth.users(id) on delete set null,updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,tenant_id),unique(tenant_id,legacy_id),
 foreign key(patient_id,tenant_id) references public.patients(id,tenant_id) on delete restrict,
 foreign key(empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
 foreign key(sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
 check(sede_id is null or empresa_id is not null)
);
create index clinical_notes_patient_date_idx on public.clinical_notes(tenant_id,patient_id,note_date desc);
create index clinical_notes_scope_idx on public.clinical_notes(tenant_id,empresa_id,sede_id,note_date desc);

create table public.medical_histories(
 id uuid primary key default gen_random_uuid(),legacy_id text,patient_id uuid not null,tenant_id uuid not null,empresa_id uuid,sede_id uuid,
 pathologies text[] not null default '{}',pathologies_notes text,surgical_history text,allergies text,current_medications text,
 previous_aesthetic_history text,
 pregnancy_lactation text check(pregnancy_lactation is null or pregnancy_lactation in('No aplica','Embarazo','Lactancia','Ninguno')),
 has_pacemaker boolean not null default false,has_metal_prosthesis boolean not null default false,clinical_observations text,
 created_by_legacy text,updated_by_legacy text,
 created_by uuid references auth.users(id) on delete set null,updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,tenant_id),unique(tenant_id,legacy_id),
 foreign key(patient_id,tenant_id) references public.patients(id,tenant_id) on delete restrict,
 foreign key(empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
 foreign key(sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
 check(sede_id is null or empresa_id is not null)
);
create index medical_histories_patient_idx on public.medical_histories(tenant_id,patient_id,created_at desc);
create index medical_histories_scope_idx on public.medical_histories(tenant_id,empresa_id,sede_id);

create table public.photo_records(
 id uuid primary key default gen_random_uuid(),legacy_id text,patient_id uuid not null,tenant_id uuid not null,empresa_id uuid,sede_id uuid,
 treatment_plan_legacy_id text,photo_url text not null check(length(btrim(photo_url))>0),
 photo_type text not null check(photo_type in('Antes','Durante','Después')),photo_date date not null,body_area text,notes text,
 image_consent boolean not null default false,
 created_by uuid references auth.users(id) on delete set null,updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,tenant_id),unique(tenant_id,legacy_id),
 foreign key(patient_id,tenant_id) references public.patients(id,tenant_id) on delete restrict,
 foreign key(empresa_id,tenant_id) references public.empresas(id,tenant_id) on delete restrict,
 foreign key(sede_id,tenant_id,empresa_id) references public.sedes(id,tenant_id,empresa_id) on delete restrict,
 check(sede_id is null or empresa_id is not null)
);
create index photo_records_patient_date_idx on public.photo_records(tenant_id,patient_id,photo_date desc);
create index photo_records_scope_idx on public.photo_records(tenant_id,empresa_id,sede_id,photo_date desc);

create or replace function private.validate_clinical_patient_scope()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public as $$
declare patient_scope record;
begin
 select p.empresa_id,p.sede_id into patient_scope from public.patients p where p.id=new.patient_id and p.tenant_id=new.tenant_id;
 if not found then raise exception 'PATIENT_NOT_FOUND_IN_TENANT' using errcode='23503'; end if;
 if new.empresa_id is distinct from patient_scope.empresa_id or new.sede_id is distinct from patient_scope.sede_id then
  raise exception 'CLINICAL_RECORD_SCOPE_MISMATCH' using errcode='23514';
 end if;
 return new;
end;
$$;
create trigger clinical_notes_validate_patient_scope before insert or update of patient_id,tenant_id,empresa_id,sede_id on public.clinical_notes for each row execute function private.validate_clinical_patient_scope();
create trigger medical_histories_validate_patient_scope before insert or update of patient_id,tenant_id,empresa_id,sede_id on public.medical_histories for each row execute function private.validate_clinical_patient_scope();
create trigger photo_records_validate_patient_scope before insert or update of patient_id,tenant_id,empresa_id,sede_id on public.photo_records for each row execute function private.validate_clinical_patient_scope();
create trigger patients_set_updated_at before update on public.patients for each row execute function private.set_updated_at();
create trigger clinical_notes_set_updated_at before update on public.clinical_notes for each row execute function private.set_updated_at();
create trigger medical_histories_set_updated_at before update on public.medical_histories for each row execute function private.set_updated_at();
create trigger photo_records_set_updated_at before update on public.photo_records for each row execute function private.set_updated_at();

alter table public.patients enable row level security;
alter table public.clinical_notes enable row level security;
alter table public.medical_histories enable row level security;
alter table public.photo_records enable row level security;
revoke all privileges on table public.patients,public.clinical_notes,public.medical_histories,public.photo_records from public,anon,authenticated;
grant select on table public.patients,public.clinical_notes,public.medical_histories,public.photo_records to authenticated;
grant all privileges on table public.patients,public.clinical_notes,public.medical_histories,public.photo_records to service_role;

insert into public.permisos(codigo,modulo,accion,descripcion) values
('clinical.patient.read','clinical.patient','read','Consultar pacientes dentro del ámbito autorizado'),
('clinical.patient.write','clinical.patient','write','Crear y actualizar pacientes mediante servicios backend'),
('clinical.note.read','clinical.note','read','Consultar notas clínicas dentro del ámbito autorizado'),
('clinical.note.write','clinical.note','write','Crear y actualizar notas clínicas mediante servicios backend'),
('clinical.medical_history.read','clinical.medical_history','read','Consultar antecedentes médicos dentro del ámbito autorizado'),
('clinical.medical_history.write','clinical.medical_history','write','Crear y actualizar antecedentes médicos mediante servicios backend'),
('clinical.photo.read','clinical.photo','read','Consultar registros fotográficos dentro del ámbito autorizado'),
('clinical.photo.write','clinical.photo','write','Crear y actualizar registros fotográficos mediante servicios backend')
on conflict(codigo) do nothing;

create policy patients_read_scoped on public.patients for select to authenticated using(
 (select private.can_access_clinical_scope(tenant_id,empresa_id,sede_id)) and (select private.has_tenant_permission(tenant_id,'clinical.patient.read')));
create policy clinical_notes_read_scoped on public.clinical_notes for select to authenticated using(
 (select private.can_access_clinical_scope(tenant_id,empresa_id,sede_id)) and (select private.has_tenant_permission(tenant_id,'clinical.note.read')));
create policy medical_histories_read_scoped on public.medical_histories for select to authenticated using(
 (select private.can_access_clinical_scope(tenant_id,empresa_id,sede_id)) and (select private.has_tenant_permission(tenant_id,'clinical.medical_history.read')));
create policy photo_records_read_scoped on public.photo_records for select to authenticated using(
 (select private.can_access_clinical_scope(tenant_id,empresa_id,sede_id)) and (select private.has_tenant_permission(tenant_id,'clinical.photo.read')));

comment on table public.patients is 'Clinical patient/person identity. LEAD remains until effective purchase; PACIENTE after conversion. Archived rows remain historical and are not deleted.';
comment on column public.patients.legacy_id is 'Original Base44 Patient record ID, preserved for controlled migration and reconciliation.';
comment on column public.patients.estado_relacion is 'Commercial lifecycle: LEAD until effective purchase of a treatment/service; PACIENTE after conversion.';
comment on table public.clinical_notes is 'Clinical notes linked to a patient and constrained to the same tenant/company/site scope.';
comment on table public.medical_histories is 'Medical and aesthetic history records; legacy actor identifiers are retained separately from Auth UUIDs.';
comment on table public.photo_records is 'Patient photo records. treatment_plan_legacy_id remains a legacy reference until TreatmentPlan is migrated.';
comment on function private.can_access_clinical_scope(uuid,uuid,uuid) is 'Validates active tenant membership and explicit company/site scope for clinical reads.';
