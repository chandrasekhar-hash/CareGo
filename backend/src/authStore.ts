import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";
import { generateOpaqueToken, hashPassword, hashToken } from "./authSecurity.ts";

export const AUTH_ROLES = ["PATIENT", "HOSPITAL", "ADMIN"] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "PENDING_APPROVAL", "SUSPENDED", "INVITED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface PublicAuthUser {
  id: string;
  email: string;
  fullName: string;
  role: AuthRole;
  status: UserStatus;
  country: string | null;
  phone: string | null;
  hospitalName: string | null;
  emailVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
}

export interface StoredUserRecord extends PublicAuthUser {
  passwordHash: string;
  mfaSecret: string | null;
  acceptedTermsAt: string | null;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  role: AuthRole;
  rememberMe: boolean;
  expiresAt: string;
  createdAt: string;
  lastSeenAt: string;
}

export interface HospitalAccessRequestRecord {
  id: string;
  hospitalName: string;
  officialEmail: string;
  contactPerson: string;
  designation: string;
  hospitalLocation: string;
  website: string | null;
  message: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedByUserId: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AuthAuditLogRecord {
  id: string;
  userId: string | null;
  email: string | null;
  role: string | null;
  eventType: string;
  ipAddress: string | null;
  outcome: string;
  detail: string | null;
  createdAt: string;
}

interface RawUserRow {
  id: string;
  email: string;
  full_name: string;
  role: AuthRole;
  status: UserStatus;
  country: string | null;
  phone: string | null;
  hospital_name: string | null;
  password_hash: string;
  email_verified: number;
  mfa_enabled: number;
  mfa_secret: string | null;
  accepted_terms_at: string | null;
  created_at: string;
  updated_at: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toPublicUser(row: RawUserRow): PublicAuthUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    country: row.country,
    phone: row.phone,
    hospitalName: row.hospital_name,
    emailVerified: Boolean(row.email_verified),
    mfaEnabled: Boolean(row.mfa_enabled),
    createdAt: row.created_at,
  };
}

function toStoredUser(row: RawUserRow): StoredUserRecord {
  return {
    ...toPublicUser(row),
    passwordHash: row.password_hash,
    mfaSecret: row.mfa_secret,
    acceptedTermsAt: row.accepted_terms_at,
    updatedAt: row.updated_at,
  };
}

const MIGRATIONS: Array<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: "001_initial_auth_and_rbac",
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('PATIENT', 'HOSPITAL', 'ADMIN')),
        status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED', 'INVITED')),
        country TEXT,
        phone TEXT,
        hospital_name TEXT,
        password_hash TEXT NOT NULL,
        email_verified INTEGER NOT NULL DEFAULT 0,
        mfa_enabled INTEGER NOT NULL DEFAULT 0,
        mfa_secret TEXT,
        accepted_terms_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, status);

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('PATIENT', 'HOSPITAL', 'ADMIN')),
        remember_me INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS hospital_access_requests (
        id TEXT PRIMARY KEY,
        hospital_name TEXT NOT NULL,
        official_email TEXT NOT NULL,
        contact_person TEXT NOT NULL,
        designation TEXT NOT NULL,
        hospital_location TEXT NOT NULL,
        website TEXT,
        message TEXT,
        status TEXT NOT NULL CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')),
        reviewed_by_user_id TEXT REFERENCES users(id),
        review_note TEXT,
        created_at TEXT NOT NULL,
        reviewed_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_hospital_requests_status ON hospital_access_requests(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS email_verification_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_invitations (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        full_name TEXT NOT NULL,
        invited_by_user_id TEXT REFERENCES users(id),
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        accepted_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        email TEXT,
        role TEXT,
        event_type TEXT NOT NULL,
        ip_address TEXT,
        outcome TEXT NOT NULL,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_auth_audit_created_at ON auth_audit_logs(created_at DESC);
    `,
  },
  {
    version: 2,
    name: "002_patient_portal_workflow",
    sql: `
      CREATE TABLE IF NOT EXISTS patient_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        preferred_language TEXT,
        date_of_birth TEXT,
        allergies TEXT,
        medications TEXT,
        medical_history TEXT,
        emergency_contact TEXT,
        enquiry_summary TEXT,
        enquiry_submitted_at TEXT,
        travel_coordinated_at TEXT,
        follow_up_coordinated_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patient_documents (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        file_name TEXT NOT NULL,
        document_type TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('UPLOADED', 'AWAITING_REVIEW', 'ORGANISED', 'MISSING_INFO')),
        missing_info_note TEXT,
        uploaded_at TEXT NOT NULL,
        organised_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_patient_docs_user ON patient_documents(patient_user_id, uploaded_at DESC);

      CREATE TABLE IF NOT EXISTS patient_case_files (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK(status IN ('NOT_STARTED', 'IN_PREPARATION', 'AWAITING_HUMAN_REVIEW', 'AWAITING_PATIENT_APPROVAL', 'APPROVED')),
        ai_extraction_status TEXT NOT NULL CHECK(ai_extraction_status IN ('NOT_STARTED', 'EXTRACTED', 'NEEDS_CORRECTION')),
        patient_verified_extraction INTEGER NOT NULL DEFAULT 0,
        human_review_status TEXT NOT NULL CHECK(human_review_status IN ('NOT_STARTED', 'AWAITING_REVIEW', 'COMPLETED')),
        human_reviewed_by TEXT,
        human_reviewed_at TEXT,
        patient_approved_at TEXT,
        sharing_consent_granted INTEGER NOT NULL DEFAULT 0,
        sharing_consent_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patient_hospital_inquiries (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        hospital_id TEXT,
        hospital_name TEXT NOT NULL,
        explored_at TEXT NOT NULL,
        inquiry_submitted_at TEXT,
        consent_shared_at TEXT,
        status TEXT NOT NULL CHECK(status IN ('EXPLORED', 'INQUIRY_SUBMITTED', 'AWAITING_HOSPITAL_RESPONSE', 'RESPONDED', 'SELECTED')),
        response_summary TEXT,
        responded_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_patient_hosp_user ON patient_hospital_inquiries(patient_user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS patient_quotations (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        inquiry_id TEXT REFERENCES patient_hospital_inquiries(id) ON DELETE SET NULL,
        hospital_name TEXT NOT NULL,
        amount_min INTEGER,
        amount_max INTEGER,
        currency TEXT NOT NULL,
        quoted_at TEXT NOT NULL,
        valid_until TEXT,
        included_services TEXT,
        excluded_services TEXT,
        status TEXT NOT NULL CHECK(status IN ('PENDING', 'RECEIVED', 'SELECTED', 'DECLINED'))
      );
      CREATE INDEX IF NOT EXISTS idx_patient_quotes_user ON patient_quotations(patient_user_id, quoted_at DESC);

      CREATE TABLE IF NOT EXISTS patient_indicative_estimates (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        treatment_name TEXT NOT NULL,
        home_country TEXT NOT NULL,
        destination_country TEXT NOT NULL,
        estimated_min INTEGER NOT NULL,
        estimated_max INTEGER NOT NULL,
        currency TEXT NOT NULL,
        source_label TEXT NOT NULL,
        confidence_level TEXT NOT NULL,
        estimated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patient_appointments (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider_name TEXT NOT NULL,
        appointment_type TEXT NOT NULL,
        scheduled_at TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
        confirmed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_patient_appts_user ON patient_appointments(patient_user_id, scheduled_at ASC);

      CREATE TABLE IF NOT EXISTS patient_messages (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        conversation_subject TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        sender_role TEXT NOT NULL,
        body_preview TEXT NOT NULL,
        is_unread INTEGER NOT NULL DEFAULT 1,
        sent_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_patient_msgs_user ON patient_messages(patient_user_id, sent_at DESC);

      CREATE TABLE IF NOT EXISTS patient_journey_events (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status_tone TEXT NOT NULL CHECK(status_tone IN ('teal', 'orange', 'neutral')),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_patient_events_user ON patient_journey_events(patient_user_id, created_at DESC);
    `,
  },
  {
    version: 3,
    name: "003_patient_profile_onboarding_and_consents",
    sql: `
      ALTER TABLE patient_profiles ADD COLUMN gender TEXT;
      ALTER TABLE patient_profiles ADD COLUMN state TEXT;
      ALTER TABLE patient_profiles ADD COLUMN city TEXT;
      ALTER TABLE patient_profiles ADD COLUMN communication_preference TEXT;
      ALTER TABLE patient_profiles ADD COLUMN preferred_contact_time TEXT;
      ALTER TABLE patient_profiles ADD COLUMN allergies_status TEXT NOT NULL DEFAULT 'UNSET';
      ALTER TABLE patient_profiles ADD COLUMN medications_status TEXT NOT NULL DEFAULT 'UNSET';
      ALTER TABLE patient_profiles ADD COLUMN conditions_status TEXT NOT NULL DEFAULT 'UNSET';
      ALTER TABLE patient_profiles ADD COLUMN onboarding_step INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE patient_profiles ADD COLUMN onboarding_completed_at TEXT;
      ALTER TABLE patient_profiles ADD COLUMN created_at TEXT;

      UPDATE patient_profiles SET created_at = updated_at WHERE created_at IS NULL;

      CREATE TABLE IF NOT EXISTS patient_emergency_contacts (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        relationship TEXT NOT NULL,
        country_code TEXT NOT NULL,
        phone_number TEXT NOT NULL,
        email TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_emergency_contacts_user ON patient_emergency_contacts(patient_user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS patient_allergies (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        allergy_name TEXT NOT NULL,
        reaction TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_allergies_user ON patient_allergies(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_medications (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        medication_name TEXT NOT NULL,
        dosage TEXT,
        frequency TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_medications_user ON patient_medications(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_medical_conditions (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        condition_name TEXT NOT NULL,
        diagnosed_date TEXT,
        current_status TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_conditions_user ON patient_medical_conditions(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_medical_history (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        history_type TEXT NOT NULL CHECK(history_type IN ('General History', 'Previous Surgery', 'Hospitalisation', 'Family History', 'Other')),
        description TEXT NOT NULL,
        event_date TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_med_history_user ON patient_medical_history(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_treatment_interests (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        department TEXT NOT NULL,
        condition_or_procedure TEXT,
        destination_country TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_treatment_interests_user ON patient_treatment_interests(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_consents (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        consent_type TEXT NOT NULL CHECK(consent_type IN ('PRIVACY_PROCESSING', 'HOSPITAL_RECORD_SHARING', 'COMMUNICATIONS')),
        purpose TEXT NOT NULL,
        sharing_scope TEXT,
        recipient_hospital_name TEXT,
        granted INTEGER NOT NULL DEFAULT 0,
        consent_version TEXT NOT NULL,
        granted_at TEXT,
        withdrawn_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_consents_user_type ON patient_consents(patient_user_id, consent_type, created_at DESC);
    `,
  },
  {
    version: 4,
    name: "004_medical_documents_storage_and_metadata",
    sql: `
      ALTER TABLE patient_documents ADD COLUMN original_file_name TEXT;
      ALTER TABLE patient_documents ADD COLUMN storage_key TEXT;
      ALTER TABLE patient_documents ADD COLUMN storage_provider TEXT;
      ALTER TABLE patient_documents ADD COLUMN mime_type TEXT;
      ALTER TABLE patient_documents ADD COLUMN file_size INTEGER;
      ALTER TABLE patient_documents ADD COLUMN category TEXT;
      ALTER TABLE patient_documents ADD COLUMN document_date TEXT;
      ALTER TABLE patient_documents ADD COLUMN source_organisation TEXT;
      ALTER TABLE patient_documents ADD COLUMN description TEXT;
      ALTER TABLE patient_documents ADD COLUMN processing_status TEXT NOT NULL DEFAULT 'NOT_PROCESSED';
      ALTER TABLE patient_documents ADD COLUMN sha256_checksum TEXT;
      ALTER TABLE patient_documents ADD COLUMN updated_at TEXT;

      UPDATE patient_documents
      SET
        original_file_name = COALESCE(original_file_name, file_name),
        category = COALESCE(category, document_type, 'Other Documents'),
        updated_at = COALESCE(updated_at, uploaded_at)
      WHERE original_file_name IS NULL OR updated_at IS NULL OR category IS NULL;

      CREATE INDEX IF NOT EXISTS idx_patient_docs_category ON patient_documents(patient_user_id, category, uploaded_at DESC);
    `,
  },
  {
    version: 5,
    name: "005_medical_case_file_and_sharing",
    sql: `
      ALTER TABLE patient_case_files ADD COLUMN concerned_treatment_notes TEXT;
      ALTER TABLE patient_case_files ADD COLUMN previous_treatment_notes TEXT;
      ALTER TABLE patient_case_files ADD COLUMN human_reviewer_qualification TEXT;
      ALTER TABLE patient_case_files ADD COLUMN human_review_notes TEXT;
      ALTER TABLE patient_case_files ADD COLUMN prepared_summary_json TEXT;
      ALTER TABLE patient_case_files ADD COLUMN prepared_summary_at TEXT;
      ALTER TABLE patient_case_files ADD COLUMN created_at TEXT;

      UPDATE patient_case_files
      SET created_at = COALESCE(created_at, updated_at)
      WHERE created_at IS NULL;

      CREATE TABLE IF NOT EXISTS patient_case_entries (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_file_id TEXT NOT NULL REFERENCES patient_case_files(id) ON DELETE CASCADE,
        entry_kind TEXT NOT NULL CHECK(entry_kind IN ('TIMELINE_EVENT', 'CLINICAL_FINDING', 'MISSING_INFO', 'CONFLICT')),
        event_type TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        entry_date TEXT,
        origin_type TEXT NOT NULL CHECK(origin_type IN ('PATIENT_REPORTED', 'EXTRACTED_FROM_DOCUMENT', 'COORDINATOR_FLAGGED')),
        source_document_id TEXT REFERENCES patient_documents(id) ON DELETE SET NULL,
        source_page TEXT,
        source_section TEXT,
        confirmation_status TEXT NOT NULL DEFAULT 'UNCONFIRMED' CHECK(confirmation_status IN ('UNCONFIRMED', 'PATIENT_CONFIRMED', 'MARKED_INCORRECT', 'CLARIFICATION_REQUESTED')),
        patient_correction_note TEXT,
        review_status TEXT NOT NULL DEFAULT 'NOT_REVIEWED' CHECK(review_status IN ('NOT_REVIEWED', 'HUMAN_VERIFIED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_case_entries_patient ON patient_case_entries(patient_user_id, entry_date DESC, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_case_confirmations (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_file_id TEXT NOT NULL REFERENCES patient_case_files(id) ON DELETE CASCADE,
        target_section TEXT NOT NULL CHECK(target_section IN ('MEDICAL_BACKGROUND', 'MEDICATIONS', 'ALLERGIES', 'REPORTS', 'TREATMENT_INFO', 'TIMELINE', 'SUMMARY')),
        target_entry_id TEXT,
        action TEXT NOT NULL CHECK(action IN ('CONFIRMED', 'CORRECTED', 'MARKED_INCORRECT', 'CLARIFICATION_REQUESTED')),
        note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_case_confirmations_patient ON patient_case_confirmations(patient_user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS patient_case_sharing_grants (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        case_file_id TEXT NOT NULL REFERENCES patient_case_files(id) ON DELETE CASCADE,
        hospital_id TEXT,
        hospital_name TEXT NOT NULL,
        hospital_city TEXT,
        include_case_summary INTEGER NOT NULL DEFAULT 1,
        shared_document_ids_json TEXT NOT NULL DEFAULT '[]',
        purpose TEXT NOT NULL,
        consent_version TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'REVOKED')),
        delivery_status TEXT NOT NULL DEFAULT 'CONSENT_RECORDED_AWAITING_EXPORT',
        granted_at TEXT NOT NULL,
        revoked_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_case_sharing_patient ON patient_case_sharing_grants(patient_user_id, status, granted_at DESC);
    `,
  },
  {
    version: 6,
    name: "006_patient_hospital_shortlist",
    sql: `
      CREATE TABLE IF NOT EXISTS patient_hospital_shortlist (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        hospital_id TEXT NOT NULL,
        hospital_name TEXT NOT NULL,
        hospital_city TEXT,
        hospital_state TEXT,
        hospital_snapshot_json TEXT NOT NULL,
        patient_notes TEXT,
        saved_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(patient_user_id, hospital_id)
      );
      CREATE INDEX IF NOT EXISTS idx_patient_shortlist_user
        ON patient_hospital_shortlist(patient_user_id, saved_at DESC);
    `,
  },
  {
    version: 7,
    name: "007_quotation_management_centre",
    sql: `
      CREATE TABLE IF NOT EXISTS quotation_requests (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        treatment TEXT NOT NULL,
        department_id TEXT,
        department_name TEXT NOT NULL,
        case_file_id TEXT REFERENCES patient_case_files(id) ON DELETE SET NULL,
        include_case_summary INTEGER NOT NULL DEFAULT 1,
        shared_document_ids_json TEXT NOT NULL DEFAULT '[]',
        patient_notes TEXT,
        status TEXT NOT NULL CHECK(status IN ('PREPARED', 'SUBMITTED', 'AWAITING_HOSPITAL_RESPONSE', 'PARTIAL_QUOTATIONS', 'COMPLETED', 'CANCELLED')),
        submitted_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quote_req_patient
        ON quotation_requests(patient_user_id, submitted_at DESC);

      CREATE TABLE IF NOT EXISTS quotation_request_hospitals (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL REFERENCES quotation_requests(id) ON DELETE CASCADE,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        hospital_id TEXT NOT NULL,
        hospital_name TEXT NOT NULL,
        hospital_city TEXT,
        hospital_state TEXT,
        consent_id TEXT REFERENCES patient_consents(id) ON DELETE SET NULL,
        sharing_grant_id TEXT REFERENCES patient_case_sharing_grants(id) ON DELETE SET NULL,
        transmission_status TEXT NOT NULL CHECK(transmission_status IN ('CONSENT_RECORDED_AWAITING_TRANSMISSION', 'NOTIFIED', 'ACKNOWLEDGED', 'MORE_INFO_REQUESTED', 'QUOTATION_RECEIVED')),
        hospital_response_note TEXT,
        responded_at TEXT,
        updated_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quote_req_hosp_req
        ON quotation_request_hospitals(request_id);

      CREATE TABLE IF NOT EXISTS hospital_quotations (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        request_id TEXT REFERENCES quotation_requests(id) ON DELETE SET NULL,
        request_hospital_id TEXT REFERENCES quotation_request_hospitals(id) ON DELETE SET NULL,
        legacy_patient_quotation_id TEXT REFERENCES patient_quotations(id) ON DELETE SET NULL,
        hospital_id TEXT,
        hospital_name TEXT NOT NULL,
        hospital_location TEXT,
        treatment TEXT NOT NULL,
        department TEXT,
        quotation_reference TEXT NOT NULL,
        original_currency TEXT NOT NULL,
        quoted_total REAL NOT NULL,
        quotation_date TEXT NOT NULL,
        validity_date TEXT,
        inclusions_json TEXT NOT NULL DEFAULT '[]',
        exclusions_json TEXT NOT NULL DEFAULT '[]',
        expected_stay TEXT,
        hospital_contact TEXT,
        source_label TEXT NOT NULL,
        source_document_id TEXT REFERENCES patient_documents(id) ON DELETE SET NULL,
        patient_notes TEXT,
        clarification_request_note TEXT,
        status TEXT NOT NULL CHECK(status IN ('RECEIVED', 'UNDER_REVIEW', 'ACCEPTED', 'DECLINED', 'EXPIRED')),
        accepted_note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_hosp_quotations_patient
        ON hospital_quotations(patient_user_id, quotation_date DESC);

      CREATE TABLE IF NOT EXISTS quotation_line_items (
        id TEXT PRIMARY KEY,
        quotation_id TEXT NOT NULL REFERENCES hospital_quotations(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK(category IN ('DOCTOR_SURGEON_FEES', 'HOSPITAL_PROCEDURE_CHARGES', 'ROOM_CHARGES', 'TESTS_INVESTIGATIONS', 'MEDICINES', 'IMPLANTS_CONSUMABLES', 'OTHER_CHARGES')),
        description TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_quote_line_items_q
        ON quotation_line_items(quotation_id, sort_order ASC);

      CREATE TABLE IF NOT EXISTS quotation_status_history (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        request_id TEXT REFERENCES quotation_requests(id) ON DELETE CASCADE,
        quotation_id TEXT REFERENCES hospital_quotations(id) ON DELETE CASCADE,
        previous_status TEXT,
        new_status TEXT NOT NULL,
        actor TEXT NOT NULL,
        note TEXT,
        timestamp TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_quote_history_patient
        ON quotation_status_history(patient_user_id, timestamp DESC);
    `,
  },
  {
    version: 8,
    name: "008_patient_journey_tracker",
    sql: `
      CREATE TABLE IF NOT EXISTS patient_journeys (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        current_stage_key TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('NOT_STARTED', 'IN_PROGRESS', 'WAITING_PATIENT', 'WAITING_HOSPITAL', 'COMPLETED', 'BLOCKED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patient_journey_milestones (
        id TEXT PRIMARY KEY,
        journey_id TEXT NOT NULL REFERENCES patient_journeys(id) ON DELETE CASCADE,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stage_number INTEGER NOT NULL,
        stage_key TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('COMPLETED', 'IN_PROGRESS', 'WAITING_PATIENT', 'WAITING_HOSPITAL', 'NOT_STARTED', 'BLOCKED')),
        responsible_party TEXT NOT NULL,
        completed_at TEXT,
        updated_at TEXT NOT NULL,
        related_entity_type TEXT,
        related_entity_id TEXT,
        blocker_reason TEXT,
        UNIQUE(patient_user_id, stage_key)
      );
      CREATE INDEX IF NOT EXISTS idx_journey_milestones_patient
        ON patient_journey_milestones(patient_user_id, stage_number ASC);

      CREATE TABLE IF NOT EXISTS patient_travel_coordination (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        visa_status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK(visa_status IN ('NOT_STARTED', 'IN_PREPARATION', 'APPLIED', 'APPROVED', 'NOT_NEEDED')),
        visa_notes TEXT,
        flight_details TEXT,
        accommodation_details TEXT,
        admission_date TEXT,
        hospital_name TEXT,
        coordinator_note TEXT,
        updated_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patient_follow_up_updates (
        id TEXT PRIMARY KEY,
        patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_kind TEXT NOT NULL CHECK(event_kind IN ('ADMISSION_CONFIRMED', 'TREATMENT_COMPLETED', 'DISCHARGE_SUMMARY_ADDED', 'FOLLOW_UP_SCHEDULED', 'FOLLOW_UP_NOTE')),
        title TEXT NOT NULL,
        notes TEXT,
        event_date TEXT,
        document_id TEXT REFERENCES patient_documents(id) ON DELETE SET NULL,
        actor_type TEXT NOT NULL DEFAULT 'PATIENT' CHECK(actor_type IN ('PATIENT', 'COORDINATOR', 'HOSPITAL')),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_follow_up_patient
        ON patient_follow_up_updates(patient_user_id, created_at DESC);

      ALTER TABLE patient_journey_events ADD COLUMN milestone_key TEXT;
      ALTER TABLE patient_journey_events ADD COLUMN actor_type TEXT;
      ALTER TABLE patient_journey_events ADD COLUMN actor_id TEXT;
    `,
  },
];

/**
 * SQLite-backed authentication, session, RBAC, hospital approval, and recovery store
 * built on Node's native `node:sqlite` engine.
 */
export class AuthStore {
  private db: DatabaseSync;

  constructor(dbPath = config.authDbPath) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.applyMigrations();
  }

  close(): void {
    this.db.close();
  }

  getDatabase(): DatabaseSync {
    return this.db;
  }

  private applyMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db
      .prepare("SELECT version FROM schema_migrations")
      .all() as Array<{ version: number }>;
    const appliedVersions = new Set(appliedRows.map((row) => row.version));

    for (const migration of MIGRATIONS) {
      if (appliedVersions.has(migration.version)) continue;
      this.db.exec("BEGIN");
      try {
        this.db.exec(migration.sql);
        this.db
          .prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)")
          .run(migration.version, migration.name, new Date().toISOString());
        this.db.exec("COMMIT");
      } catch (err) {
        this.db.exec("ROLLBACK");
        throw err;
      }
    }
  }

  getMigrationVersion(): number {
    const row = this.db
      .prepare("SELECT MAX(version) as latest FROM schema_migrations")
      .get() as { latest: number | null };
    return row.latest ?? 0;
  }

  countUsersByRole(): Record<AuthRole, number> {
    const rows = this.db
      .prepare("SELECT role, COUNT(*) as total FROM users GROUP BY role")
      .all() as Array<{ role: AuthRole; total: number }>;
    const counts: Record<AuthRole, number> = { PATIENT: 0, HOSPITAL: 0, ADMIN: 0 };
    for (const row of rows) {
      counts[row.role] = Number(row.total);
    }
    return counts;
  }

  findUserByEmail(email: string): StoredUserRecord | null {
    const row = this.db
      .prepare("SELECT * FROM users WHERE email = ? LIMIT 1")
      .get(normalizeEmail(email)) as RawUserRow | undefined;
    return row ? toStoredUser(row) : null;
  }

  findUserById(userId: string): StoredUserRecord | null {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(userId) as
      | RawUserRow
      | undefined;
    return row ? toStoredUser(row) : null;
  }

  createPatientUser(input: {
    fullName: string;
    email: string;
    country: string;
    phone?: string | null;
    password: string;
    acceptedTerms: boolean;
  }): PublicAuthUser {
    if (!input.acceptedTerms) {
      throw new Error("Privacy policy and terms acceptance is required.");
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const email = normalizeEmail(input.email);
    const passwordHash = hashPassword(input.password);

    this.db
      .prepare(
        `INSERT INTO users (
          id, email, full_name, role, status, country, phone, hospital_name,
          password_hash, email_verified, mfa_enabled, mfa_secret, accepted_terms_at, created_at, updated_at
        ) VALUES (?, ?, ?, 'PATIENT', 'ACTIVE', ?, ?, NULL, ?, 0, 0, NULL, ?, ?, ?)`,
      )
      .run(
        id,
        email,
        input.fullName.trim(),
        input.country.trim(),
        input.phone?.trim() || null,
        passwordHash,
        now,
        now,
        now,
      );

    const created = this.findUserById(id);
    if (!created) throw new Error("Failed to read created patient account.");
    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } =
      created;
    return pub;
  }

  updatePatientUserIdentity(
    userId: string,
    input: {
      fullName?: string;
      country?: string;
      phone?: string | null;
    },
  ): PublicAuthUser {
    const existing = this.findUserById(userId);
    if (!existing) throw new Error("User account not found.");
    const now = new Date().toISOString();
    const nextFullName = input.fullName !== undefined ? input.fullName.trim() : existing.fullName;
    const nextCountry = input.country !== undefined ? input.country.trim() : existing.country;
    const nextPhone = input.phone !== undefined ? input.phone?.trim() || null : existing.phone;

    this.db
      .prepare("UPDATE users SET full_name = ?, country = ?, phone = ?, updated_at = ? WHERE id = ?")
      .run(nextFullName, nextCountry, nextPhone, now, userId);

    const updated = this.findUserById(userId);
    if (!updated) throw new Error("Failed to reload updated patient account.");
    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } =
      updated;
    return pub;
  }

  /**
   * Server/CLI/Admin-only user creation helper for ADMIN bootstrap/invites and ADMIN-approved
   * HOSPITAL provisioning. Never exposed to unauthenticated registration endpoints.
   */
  createPrivilegedUser(input: {
    fullName: string;
    email: string;
    role: AuthRole;
    status?: UserStatus;
    country?: string | null;
    phone?: string | null;
    hospitalName?: string | null;
    password: string;
    emailVerified?: boolean;
    mfaSecret?: string | null;
    mfaEnabled?: boolean;
  }): PublicAuthUser {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const email = normalizeEmail(input.email);
    const passwordHash = hashPassword(input.password);

    this.db
      .prepare(
        `INSERT INTO users (
          id, email, full_name, role, status, country, phone, hospital_name,
          password_hash, email_verified, mfa_enabled, mfa_secret, accepted_terms_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        email,
        input.fullName.trim(),
        input.role,
        input.status ?? "ACTIVE",
        input.country?.trim() || null,
        input.phone?.trim() || null,
        input.hospitalName?.trim() || null,
        passwordHash,
        input.emailVerified ? 1 : 0,
        input.mfaEnabled ? 1 : 0,
        input.mfaSecret ?? null,
        now,
        now,
        now,
      );

    const created = this.findUserById(id);
    if (!created) throw new Error("Failed to read created account.");
    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } =
      created;
    return pub;
  }

  updateUserStatus(userId: string, status: UserStatus): void {
    this.db
      .prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?")
      .run(status, new Date().toISOString(), userId);
  }

  setUserMfa(userId: string, enabled: boolean, secret: string | null): void {
    this.db
      .prepare("UPDATE users SET mfa_enabled = ?, mfa_secret = ?, updated_at = ? WHERE id = ?")
      .run(enabled ? 1 : 0, secret, new Date().toISOString(), userId);
  }

  createSession(
    userId: string,
    role: AuthRole,
    rememberMe = false,
  ): { sessionId: string; rawToken: string; expiresAt: string } {
    const sessionId = crypto.randomUUID();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const ttlMs = rememberMe
      ? config.rememberMeTtlDays * 24 * 60 * 60 * 1000
      : config.sessionTtlHours * 60 * 60 * 1000;
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMs).toISOString();

    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, role, remember_me, expires_at, created_at, last_seen_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(sessionId, userId, tokenHash, role, rememberMe ? 1 : 0, expiresAt, nowIso, nowIso);

    return { sessionId, rawToken, expiresAt };
  }

  resolveSession(rawToken: string): { session: SessionRecord; user: PublicAuthUser } | null {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();

    const row = this.db
      .prepare(
        `SELECT
           s.id AS session_id,
           s.user_id AS session_user_id,
           s.role AS session_role,
           s.remember_me AS session_remember_me,
           s.expires_at AS session_expires_at,
           s.created_at AS session_created_at,
           s.last_seen_at AS session_last_seen_at,
           s.revoked_at AS session_revoked_at,
           u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?
         LIMIT 1`,
      )
      .get(tokenHash) as
      | (RawUserRow & {
          session_id: string;
          session_user_id: string;
          session_role: AuthRole;
          session_remember_me: number;
          session_expires_at: string;
          session_created_at: string;
          session_last_seen_at: string;
          session_revoked_at: string | null;
        })
      | undefined;

    if (!row) return null;
    if (row.session_revoked_at !== null) return null;
    if (row.session_expires_at <= nowIso) return null;

    this.db
      .prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?")
      .run(nowIso, row.session_id);

    const user: PublicAuthUser = {
      id: row.session_user_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      status: row.status,
      country: row.country,
      phone: row.phone,
      hospitalName: row.hospital_name,
      emailVerified: Boolean(row.email_verified),
      mfaEnabled: Boolean(row.mfa_enabled),
      createdAt: row.created_at,
    };

    const session: SessionRecord = {
      id: row.session_id,
      userId: row.session_user_id,
      role: row.role,
      rememberMe: Boolean(row.session_remember_me),
      expiresAt: row.session_expires_at,
      createdAt: row.session_created_at,
      lastSeenAt: nowIso,
    };

    return { session, user };
  }

  revokeSession(rawToken: string): boolean {
    if (!rawToken) return false;
    const tokenHash = hashToken(rawToken);
    const result = this.db
      .prepare("UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
      .run(new Date().toISOString(), tokenHash);
    return Number(result.changes) > 0;
  }

  revokeAllUserSessions(userId: string): void {
    this.db
      .prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
      .run(new Date().toISOString(), userId);
  }

  createHospitalAccessRequest(input: {
    hospitalName: string;
    officialEmail: string;
    contactPerson: string;
    designation: string;
    hospitalLocation: string;
    website?: string | null;
    message?: string | null;
  }): HospitalAccessRequestRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const email = normalizeEmail(input.officialEmail);

    this.db
      .prepare(
        `INSERT INTO hospital_access_requests (
          id, hospital_name, official_email, contact_person, designation,
          hospital_location, website, message, status, reviewed_by_user_id, review_note, created_at, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, NULL, ?, NULL)`,
      )
      .run(
        id,
        input.hospitalName.trim(),
        email,
        input.contactPerson.trim(),
        input.designation.trim(),
        input.hospitalLocation.trim(),
        input.website?.trim() || null,
        input.message?.trim() || null,
        now,
      );

    return this.getHospitalAccessRequestById(id)!;
  }

  getHospitalAccessRequestById(id: string): HospitalAccessRequestRecord | null {
    const row = this.db
      .prepare("SELECT * FROM hospital_access_requests WHERE id = ? LIMIT 1")
      .get(id) as
      | {
          id: string;
          hospital_name: string;
          official_email: string;
          contact_person: string;
          designation: string;
          hospital_location: string;
          website: string | null;
          message: string | null;
          status: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by_user_id: string | null;
          review_note: string | null;
          created_at: string;
          reviewed_at: string | null;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      hospitalName: row.hospital_name,
      officialEmail: row.official_email,
      contactPerson: row.contact_person,
      designation: row.designation,
      hospitalLocation: row.hospital_location,
      website: row.website,
      message: row.message,
      status: row.status,
      reviewedByUserId: row.reviewed_by_user_id,
      reviewNote: row.review_note,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    };
  }

  listHospitalAccessRequests(status?: "PENDING" | "APPROVED" | "REJECTED"): HospitalAccessRequestRecord[] {
    const rows = (status
      ? this.db
          .prepare("SELECT * FROM hospital_access_requests WHERE status = ? ORDER BY created_at DESC LIMIT 100")
          .all(status)
      : this.db
          .prepare("SELECT * FROM hospital_access_requests ORDER BY created_at DESC LIMIT 100")
          .all()) as Array<{
      id: string;
      hospital_name: string;
      official_email: string;
      contact_person: string;
      designation: string;
      hospital_location: string;
      website: string | null;
      message: string | null;
      status: "PENDING" | "APPROVED" | "REJECTED";
      reviewed_by_user_id: string | null;
      review_note: string | null;
      created_at: string;
      reviewed_at: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      hospitalName: row.hospital_name,
      officialEmail: row.official_email,
      contactPerson: row.contact_person,
      designation: row.designation,
      hospitalLocation: row.hospital_location,
      website: row.website,
      message: row.message,
      status: row.status,
      reviewedByUserId: row.reviewed_by_user_id,
      reviewNote: row.review_note,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    }));
  }

  decideHospitalAccessRequest(input: {
    requestId: string;
    adminUserId: string;
    decision: "APPROVED" | "REJECTED";
    reviewNote?: string | null;
  }): {
    request: HospitalAccessRequestRecord;
    provisionedUser: PublicAuthUser | null;
    resetToken: string | null;
  } {
    const existing = this.getHospitalAccessRequestById(input.requestId);
    if (!existing) {
      throw new Error("Hospital access request not found.");
    }
    const now = new Date().toISOString();
    let provisionedUser: PublicAuthUser | null = null;
    let resetToken: string | null = null;

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare(
          `UPDATE hospital_access_requests
           SET status = ?, reviewed_by_user_id = ?, review_note = ?, reviewed_at = ?
           WHERE id = ?`,
        )
        .run(input.decision, input.adminUserId, input.reviewNote?.trim() || null, now, input.requestId);

      if (input.decision === "APPROVED") {
        const existingUser = this.findUserByEmail(existing.officialEmail);
        if (!existingUser) {
          const tempSecretPassword = generateOpaqueToken(24);
          provisionedUser = this.createPrivilegedUser({
            fullName: existing.contactPerson,
            email: existing.officialEmail,
            role: "HOSPITAL",
            status: "ACTIVE",
            hospitalName: existing.hospitalName,
            password: tempSecretPassword,
            emailVerified: false,
          });
          resetToken = this.createPasswordResetToken(provisionedUser.id, 60 * 24).rawToken;
        } else if (existingUser.role === "HOSPITAL") {
          this.updateUserStatus(existingUser.id, "ACTIVE");
          const updated = this.findUserById(existingUser.id)!;
          const {
            passwordHash: _ph,
            mfaSecret: _ms,
            acceptedTermsAt: _at,
            updatedAt: _ua,
            ...pub
          } = updated;
          provisionedUser = pub;
        }
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return {
      request: this.getHospitalAccessRequestById(input.requestId)!,
      provisionedUser,
      resetToken,
    };
  }

  createPasswordResetToken(
    userId: string,
    ttlMinutes = 30,
  ): { id: string; rawToken: string; expiresAt: string } {
    const id = crypto.randomUUID();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlMinutes * 60 * 1000).toISOString();

    this.db
      .prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, NULL, ?)`,
      )
      .run(id, userId, tokenHash, expiresAt, nowIso);

    return { id, rawToken, expiresAt };
  }

  consumePasswordResetToken(
    rawToken: string,
    newPassword: string,
  ): { ok: true; userId: string } | { ok: false; code: "invalid_token" | "expired_token" } {
    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const row = this.db
      .prepare("SELECT * FROM password_reset_tokens WHERE token_hash = ? LIMIT 1")
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          expires_at: string;
          used_at: string | null;
        }
      | undefined;

    if (!row || row.used_at !== null) {
      return { ok: false, code: "invalid_token" };
    }
    if (row.expires_at <= nowIso) {
      return { ok: false, code: "expired_token" };
    }

    const newHash = hashPassword(newPassword);
    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
        .run(newHash, nowIso, row.user_id);
      this.db
        .prepare("UPDATE password_reset_tokens SET used_at = ? WHERE id = ?")
        .run(nowIso, row.id);
      this.db
        .prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
        .run(nowIso, row.user_id);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, userId: row.user_id };
  }

  createEmailVerificationToken(
    userId: string,
    ttlHours = 24,
  ): { id: string; rawToken: string; expiresAt: string } {
    const id = crypto.randomUUID();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + ttlHours * 60 * 60 * 1000).toISOString();

    this.db
      .prepare(
        `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, NULL, ?)`,
      )
      .run(id, userId, tokenHash, expiresAt, nowIso);

    return { id, rawToken, expiresAt };
  }

  consumeEmailVerificationToken(
    rawToken: string,
  ): { ok: true; userId: string } | { ok: false; code: "invalid_token" | "expired_token" } {
    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const row = this.db
      .prepare("SELECT * FROM email_verification_tokens WHERE token_hash = ? LIMIT 1")
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          expires_at: string;
          used_at: string | null;
        }
      | undefined;

    if (!row || row.used_at !== null) {
      return { ok: false, code: "invalid_token" };
    }
    if (row.expires_at <= nowIso) {
      return { ok: false, code: "expired_token" };
    }

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?")
        .run(nowIso, row.user_id);
      this.db
        .prepare("UPDATE email_verification_tokens SET used_at = ? WHERE id = ?")
        .run(nowIso, row.id);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, userId: row.user_id };
  }

  createAdminInvitation(input: {
    email: string;
    fullName: string;
    invitedByUserId: string | null;
    ttlHours?: number;
  }): { id: string; rawToken: string; expiresAt: string; email: string } {
    const id = crypto.randomUUID();
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + (input.ttlHours ?? 48) * 60 * 60 * 1000).toISOString();
    const email = normalizeEmail(input.email);

    this.db
      .prepare(
        `INSERT INTO admin_invitations (id, email, full_name, invited_by_user_id, token_hash, expires_at, accepted_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(id, email, input.fullName.trim(), input.invitedByUserId, tokenHash, expiresAt, nowIso);

    return { id, rawToken, expiresAt, email };
  }

  acceptAdminInvitation(input: {
    rawToken: string;
    password: string;
  }): { ok: true; user: PublicAuthUser } | { ok: false; code: "invalid_token" | "expired_token" | "email_exists" } {
    const tokenHash = hashToken(input.rawToken);
    const nowIso = new Date().toISOString();
    const row = this.db
      .prepare("SELECT * FROM admin_invitations WHERE token_hash = ? LIMIT 1")
      .get(tokenHash) as
      | {
          id: string;
          email: string;
          full_name: string;
          expires_at: string;
          accepted_at: string | null;
        }
      | undefined;

    if (!row || row.accepted_at !== null) {
      return { ok: false, code: "invalid_token" };
    }
    if (row.expires_at <= nowIso) {
      return { ok: false, code: "expired_token" };
    }
    if (this.findUserByEmail(row.email)) {
      return { ok: false, code: "email_exists" };
    }

    let user!: PublicAuthUser;
    this.db.exec("BEGIN");
    try {
      user = this.createPrivilegedUser({
        fullName: row.full_name,
        email: row.email,
        role: "ADMIN",
        status: "ACTIVE",
        password: input.password,
        emailVerified: true,
      });
      this.db
        .prepare("UPDATE admin_invitations SET accepted_at = ? WHERE id = ?")
        .run(nowIso, row.id);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return { ok: true, user };
  }

  recordAuditEvent(event: {
    userId?: string | null;
    email?: string | null;
    role?: string | null;
    eventType: string;
    ipAddress?: string | null;
    outcome: "SUCCESS" | "DENIED" | "ERROR" | "INFO";
    detail?: string | null;
  }): void {
    this.db
      .prepare(
        `INSERT INTO auth_audit_logs (id, user_id, email, role, event_type, ip_address, outcome, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        event.userId ?? null,
        event.email ? normalizeEmail(event.email) : null,
        event.role ?? null,
        event.eventType,
        event.ipAddress ?? null,
        event.outcome,
        event.detail ?? null,
        new Date().toISOString(),
      );
  }

  listRecentAuditLogs(limit = 50): AuthAuditLogRecord[] {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const rows = this.db
      .prepare("SELECT * FROM auth_audit_logs ORDER BY created_at DESC LIMIT ?")
      .all(safeLimit) as Array<{
      id: string;
      user_id: string | null;
      email: string | null;
      role: string | null;
      event_type: string;
      ip_address: string | null;
      outcome: string;
      detail: string | null;
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      email: row.email,
      role: row.role,
      eventType: row.event_type,
      ipAddress: row.ip_address,
      outcome: row.outcome,
      detail: row.detail,
      createdAt: row.created_at,
    }));
  }
}
