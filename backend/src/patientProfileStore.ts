import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { AuthStore, PublicAuthUser } from "./authStore.ts";

export type MedicalBackgroundStatus = "UNSET" | "HAS_ENTRIES" | "NONE_KNOWN" | "NOT_SURE";
export type MedicalHistoryType =
  | "General History"
  | "Previous Surgery"
  | "Hospitalisation"
  | "Family History"
  | "Other";
export type ConsentType =
  | "PRIVACY_PROCESSING"
  | "HOSPITAL_RECORD_SHARING"
  | "COMMUNICATIONS";

export interface EmergencyContactRecord {
  id: string;
  patientUserId: string;
  fullName: string;
  relationship: string;
  countryCode: string;
  phoneNumber: string;
  email: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientAllergyRecord {
  id: string;
  patientUserId: string;
  allergyName: string;
  reaction: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicationRecord {
  id: string;
  patientUserId: string;
  medicationName: string;
  dosage: string | null;
  frequency: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicalConditionRecord {
  id: string;
  patientUserId: string;
  conditionName: string;
  diagnosedDate: string | null;
  currentStatus: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicalHistoryRecord {
  id: string;
  patientUserId: string;
  historyType: MedicalHistoryType;
  description: string;
  eventDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientTreatmentInterestRecord {
  id: string;
  patientUserId: string;
  department: string;
  conditionOrProcedure: string | null;
  destinationCountry: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientConsentRecord {
  id: string;
  patientUserId: string;
  consentType: ConsentType;
  purpose: string;
  sharingScope: string | null;
  recipientHospitalName: string | null;
  granted: boolean;
  consentVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  createdAt: string;
}

export interface ProfileSectionCompletion {
  key: string;
  label: string;
  completed: boolean;
  completedCount: number;
  totalCount: number;
}

export interface PatientProfileWorkspacePayload {
  user: PublicAuthUser;
  personal: {
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
    country: string | null;
    state: string | null;
    city: string | null;
    preferredLanguage: string | null;
  };
  contact: {
    email: string;
    emailVerified: boolean;
    phoneNumber: string | null;
  };
  communication: {
    preferredMethod: string | null;
    preferredLanguage: string | null;
    preferredContactTime: string | null;
  };
  emergencyContacts: EmergencyContactRecord[];
  medicalBackground: {
    disclaimer: string;
    allergiesStatus: MedicalBackgroundStatus;
    medicationsStatus: MedicalBackgroundStatus;
    conditionsStatus: MedicalBackgroundStatus;
    allergies: PatientAllergyRecord[];
    medications: PatientMedicationRecord[];
    conditions: PatientMedicalConditionRecord[];
  };
  medicalHistory: PatientMedicalHistoryRecord[];
  treatmentInterests: PatientTreatmentInterestRecord[];
  consents: {
    current: {
      privacyProcessing: PatientConsentRecord | null;
      hospitalSharing: PatientConsentRecord | null;
      communications: PatientConsentRecord | null;
    };
    history: PatientConsentRecord[];
  };
  onboarding: {
    completedAt: string | null;
    currentStep: number;
  };
  completion: {
    percentage: number;
    completedSections: number;
    totalSections: number;
    missingSections: string[];
    sections: ProfileSectionCompletion[];
  };
  lastUpdatedAt: string | null;
}

export class RecordAccessError extends Error {
  readonly code: "not_found" | "forbidden_ownership";
  readonly statusCode: 403 | 404;

  constructor(code: "not_found" | "forbidden_ownership", message: string, statusCode: 403 | 404) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const MEDICAL_BACKGROUND_DISCLAIMER =
  "Self-reported medical information. It has not necessarily been clinically verified.";

function validStatus(raw: string | null | undefined): MedicalBackgroundStatus {
  if (raw === "HAS_ENTRIES" || raw === "NONE_KNOWN" || raw === "NOT_SURE") return raw;
  return "UNSET";
}

function summarizeListNames(items: string[]): string | null {
  return items.length > 0 ? items.join("; ") : null;
}

/**
 * Relational patient profile, onboarding, self-reported medical background,
 * treatment interest, and auditable consent persistence strictly keyed by
 * authenticated `patient_user_id`.
 */
export class PatientProfileStore {
  private db: DatabaseSync;
  private authStore: AuthStore;

  constructor(db: DatabaseSync, authStore: AuthStore) {
    this.db = db;
    this.authStore = authStore;
  }

  private ensureProfileRow(patientUserId: string): void {
    const existing = this.db
      .prepare("SELECT user_id FROM patient_profiles WHERE user_id = ? LIMIT 1")
      .get(patientUserId) as { user_id: string } | undefined;
    if (existing) return;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_profiles (
          user_id, created_at, updated_at, onboarding_step,
          allergies_status, medications_status, conditions_status
        ) VALUES (?, ?, ?, 1, 'UNSET', 'UNSET', 'UNSET')`,
      )
      .run(patientUserId, now, now);
  }

  private assertRowOwnership(
    table:
      | "patient_emergency_contacts"
      | "patient_allergies"
      | "patient_medications"
      | "patient_medical_conditions"
      | "patient_medical_history"
      | "patient_treatment_interests",
    recordId: string,
    patientUserId: string,
  ): void {
    const row = this.db
      .prepare(`SELECT id, patient_user_id FROM ${table} WHERE id = ? LIMIT 1`)
      .get(recordId) as { id: string; patient_user_id: string } | undefined;
    if (!row) {
      throw new RecordAccessError("not_found", "Requested record was not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "Access denied. You cannot access or modify another patient's record.",
        403,
      );
    }
  }

  private touchProfileTimestamp(patientUserId: string): void {
    this.ensureProfileRow(patientUserId);
    this.db
      .prepare("UPDATE patient_profiles SET updated_at = ? WHERE user_id = ?")
      .run(new Date().toISOString(), patientUserId);
  }

  private syncSummaryColumns(patientUserId: string): void {
    const allergies = this.listAllergies(patientUserId);
    const meds = this.listMedications(patientUserId);
    const conds = this.listConditions(patientUserId);
    const history = this.listMedicalHistory(patientUserId);
    const contacts = this.listEmergencyContacts(patientUserId);

    const row = this.db
      .prepare(
        "SELECT allergies_status, medications_status, conditions_status FROM patient_profiles WHERE user_id = ?",
      )
      .get(patientUserId) as
      | { allergies_status: string; medications_status: string; conditions_status: string }
      | undefined;

    const nextAllergyStatus: MedicalBackgroundStatus =
      allergies.length > 0
        ? "HAS_ENTRIES"
        : row?.allergies_status === "NONE_KNOWN" || row?.allergies_status === "NOT_SURE"
          ? row.allergies_status
          : "UNSET";
    const nextMedStatus: MedicalBackgroundStatus =
      meds.length > 0
        ? "HAS_ENTRIES"
        : row?.medications_status === "NONE_KNOWN" || row?.medications_status === "NOT_SURE"
          ? row.medications_status
          : "UNSET";
    const nextCondStatus: MedicalBackgroundStatus =
      conds.length > 0
        ? "HAS_ENTRIES"
        : row?.conditions_status === "NONE_KNOWN" || row?.conditions_status === "NOT_SURE"
          ? row.conditions_status
          : "UNSET";

    const emergencyText =
      contacts.length > 0
        ? `${contacts[0].fullName} (${contacts[0].relationship}, ${contacts[0].countryCode} ${contacts[0].phoneNumber})`
        : null;

    this.db
      .prepare(
        `UPDATE patient_profiles
         SET allergies = ?, medications = ?, medical_history = ?, emergency_contact = ?,
             allergies_status = ?, medications_status = ?, conditions_status = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        allergies.length > 0
          ? summarizeListNames(allergies.map((a) => a.allergyName))
          : nextAllergyStatus === "NONE_KNOWN"
            ? "None known"
            : null,
        meds.length > 0
          ? summarizeListNames(meds.map((m) => m.medicationName))
          : nextMedStatus === "NONE_KNOWN"
            ? "None known"
            : null,
        summarizeListNames(
          [...conds.map((c) => c.conditionName), ...history.map((h) => `${h.historyType}: ${h.description}`)],
        ),
        emergencyText,
        nextAllergyStatus,
        nextMedStatus,
        nextCondStatus,
        new Date().toISOString(),
        patientUserId,
      );
  }

  updatePersonalInformation(
    patientUserId: string,
    input: {
      fullName: string;
      dateOfBirth?: string | null;
      gender?: string | null;
      country: string;
      state?: string | null;
      city?: string | null;
      phoneNumber?: string | null;
      preferredLanguage?: string | null;
      onboardingStep?: number;
    },
  ): PublicAuthUser {
    this.ensureProfileRow(patientUserId);
    const updatedUser = this.authStore.updatePatientUserIdentity(patientUserId, {
      fullName: input.fullName,
      country: input.country,
      phone: input.phoneNumber,
    });
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_profiles
         SET date_of_birth = ?, gender = ?, state = ?, city = ?, preferred_language = ?,
             onboarding_step = CASE WHEN ? IS NOT NULL AND ? > onboarding_step THEN ? ELSE onboarding_step END,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        input.dateOfBirth?.trim() || null,
        input.gender?.trim() || null,
        input.state?.trim() || null,
        input.city?.trim() || null,
        input.preferredLanguage?.trim() || null,
        input.onboardingStep ?? null,
        input.onboardingStep ?? null,
        input.onboardingStep ?? 1,
        now,
        patientUserId,
      );
    return updatedUser;
  }

  updateContactInformation(
    patientUserId: string,
    input: { phoneNumber?: string | null },
  ): PublicAuthUser {
    this.ensureProfileRow(patientUserId);
    const updatedUser = this.authStore.updatePatientUserIdentity(patientUserId, {
      phone: input.phoneNumber,
    });
    this.touchProfileTimestamp(patientUserId);
    return updatedUser;
  }

  updateCommunicationPreferences(
    patientUserId: string,
    input: {
      preferredMethod?: string | null;
      preferredLanguage?: string | null;
      preferredContactTime?: string | null;
      onboardingStep?: number;
    },
  ): void {
    this.ensureProfileRow(patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_profiles
         SET communication_preference = ?, preferred_language = ?, preferred_contact_time = ?,
             onboarding_step = CASE WHEN ? IS NOT NULL AND ? > onboarding_step THEN ? ELSE onboarding_step END,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        input.preferredMethod?.trim() || null,
        input.preferredLanguage?.trim() || null,
        input.preferredContactTime?.trim() || null,
        input.onboardingStep ?? null,
        input.onboardingStep ?? null,
        input.onboardingStep ?? 1,
        now,
        patientUserId,
      );
  }

  setMedicalBackgroundStatus(
    patientUserId: string,
    input: {
      allergiesStatus?: MedicalBackgroundStatus;
      medicationsStatus?: MedicalBackgroundStatus;
      conditionsStatus?: MedicalBackgroundStatus;
    },
  ): void {
    this.ensureProfileRow(patientUserId);
    const row = this.db
      .prepare(
        "SELECT allergies_status, medications_status, conditions_status FROM patient_profiles WHERE user_id = ?",
      )
      .get(patientUserId) as {
      allergies_status: string;
      medications_status: string;
      conditions_status: string;
    };

    this.db
      .prepare(
        `UPDATE patient_profiles
         SET allergies_status = ?, medications_status = ?, conditions_status = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        input.allergiesStatus ?? row.allergies_status,
        input.medicationsStatus ?? row.medications_status,
        input.conditionsStatus ?? row.conditions_status,
        new Date().toISOString(),
        patientUserId,
      );
    this.syncSummaryColumns(patientUserId);
  }

  listEmergencyContacts(patientUserId: string): EmergencyContactRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_emergency_contacts WHERE patient_user_id = ? ORDER BY updated_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      full_name: string;
      relationship: string;
      country_code: string;
      phone_number: string;
      email: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      fullName: r.full_name,
      relationship: r.relationship,
      countryCode: r.country_code,
      phoneNumber: r.phone_number,
      email: r.email,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addEmergencyContact(
    patientUserId: string,
    input: {
      fullName: string;
      relationship: string;
      countryCode: string;
      phoneNumber: string;
      email?: string | null;
    },
  ): EmergencyContactRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_emergency_contacts (
          id, patient_user_id, full_name, relationship, country_code, phone_number, email, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.fullName.trim(),
        input.relationship.trim(),
        input.countryCode.trim(),
        input.phoneNumber.trim(),
        input.email?.trim() || null,
        now,
        now,
      );
    this.syncSummaryColumns(patientUserId);
    return {
      id,
      patientUserId,
      fullName: input.fullName.trim(),
      relationship: input.relationship.trim(),
      countryCode: input.countryCode.trim(),
      phoneNumber: input.phoneNumber.trim(),
      email: input.email?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateEmergencyContact(
    patientUserId: string,
    contactId: string,
    input: {
      fullName: string;
      relationship: string;
      countryCode: string;
      phoneNumber: string;
      email?: string | null;
    },
  ): void {
    this.assertRowOwnership("patient_emergency_contacts", contactId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_emergency_contacts
         SET full_name = ?, relationship = ?, country_code = ?, phone_number = ?, email = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.fullName.trim(),
        input.relationship.trim(),
        input.countryCode.trim(),
        input.phoneNumber.trim(),
        input.email?.trim() || null,
        now,
        contactId,
        patientUserId,
      );
    this.syncSummaryColumns(patientUserId);
  }

  deleteEmergencyContact(patientUserId: string, contactId: string): void {
    this.assertRowOwnership("patient_emergency_contacts", contactId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_emergency_contacts WHERE id = ? AND patient_user_id = ?")
      .run(contactId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  listAllergies(patientUserId: string): PatientAllergyRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_allergies WHERE patient_user_id = ? ORDER BY created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      allergy_name: string;
      reaction: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      allergyName: r.allergy_name,
      reaction: r.reaction,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addAllergy(
    patientUserId: string,
    input: { allergyName: string; reaction?: string | null; notes?: string | null },
  ): PatientAllergyRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_allergies (id, patient_user_id, allergy_name, reaction, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, patientUserId, input.allergyName.trim(), input.reaction?.trim() || null, input.notes?.trim() || null, now, now);
    this.syncSummaryColumns(patientUserId);
    return {
      id,
      patientUserId,
      allergyName: input.allergyName.trim(),
      reaction: input.reaction?.trim() || null,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateAllergy(
    patientUserId: string,
    allergyId: string,
    input: { allergyName: string; reaction?: string | null; notes?: string | null },
  ): void {
    this.assertRowOwnership("patient_allergies", allergyId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_allergies
         SET allergy_name = ?, reaction = ?, notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(input.allergyName.trim(), input.reaction?.trim() || null, input.notes?.trim() || null, now, allergyId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  deleteAllergy(patientUserId: string, allergyId: string): void {
    this.assertRowOwnership("patient_allergies", allergyId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_allergies WHERE id = ? AND patient_user_id = ?")
      .run(allergyId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  listMedications(patientUserId: string): PatientMedicationRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_medications WHERE patient_user_id = ? ORDER BY created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      medication_name: string;
      dosage: string | null;
      frequency: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      medicationName: r.medication_name,
      dosage: r.dosage,
      frequency: r.frequency,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addMedication(
    patientUserId: string,
    input: { medicationName: string; dosage?: string | null; frequency?: string | null; notes?: string | null },
  ): PatientMedicationRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_medications (id, patient_user_id, medication_name, dosage, frequency, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.medicationName.trim(),
        input.dosage?.trim() || null,
        input.frequency?.trim() || null,
        input.notes?.trim() || null,
        now,
        now,
      );
    this.syncSummaryColumns(patientUserId);
    return {
      id,
      patientUserId,
      medicationName: input.medicationName.trim(),
      dosage: input.dosage?.trim() || null,
      frequency: input.frequency?.trim() || null,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateMedication(
    patientUserId: string,
    medicationId: string,
    input: { medicationName: string; dosage?: string | null; frequency?: string | null; notes?: string | null },
  ): void {
    this.assertRowOwnership("patient_medications", medicationId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_medications
         SET medication_name = ?, dosage = ?, frequency = ?, notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.medicationName.trim(),
        input.dosage?.trim() || null,
        input.frequency?.trim() || null,
        input.notes?.trim() || null,
        now,
        medicationId,
        patientUserId,
      );
    this.syncSummaryColumns(patientUserId);
  }

  deleteMedication(patientUserId: string, medicationId: string): void {
    this.assertRowOwnership("patient_medications", medicationId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_medications WHERE id = ? AND patient_user_id = ?")
      .run(medicationId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  listConditions(patientUserId: string): PatientMedicalConditionRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_medical_conditions WHERE patient_user_id = ? ORDER BY created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      condition_name: string;
      diagnosed_date: string | null;
      current_status: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      conditionName: r.condition_name,
      diagnosedDate: r.diagnosed_date,
      currentStatus: r.current_status,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addCondition(
    patientUserId: string,
    input: { conditionName: string; diagnosedDate?: string | null; currentStatus?: string | null; notes?: string | null },
  ): PatientMedicalConditionRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_medical_conditions (id, patient_user_id, condition_name, diagnosed_date, current_status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.conditionName.trim(),
        input.diagnosedDate?.trim() || null,
        input.currentStatus?.trim() || null,
        input.notes?.trim() || null,
        now,
        now,
      );
    this.syncSummaryColumns(patientUserId);
    return {
      id,
      patientUserId,
      conditionName: input.conditionName.trim(),
      diagnosedDate: input.diagnosedDate?.trim() || null,
      currentStatus: input.currentStatus?.trim() || null,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateCondition(
    patientUserId: string,
    conditionId: string,
    input: { conditionName: string; diagnosedDate?: string | null; currentStatus?: string | null; notes?: string | null },
  ): void {
    this.assertRowOwnership("patient_medical_conditions", conditionId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_medical_conditions
         SET condition_name = ?, diagnosed_date = ?, current_status = ?, notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.conditionName.trim(),
        input.diagnosedDate?.trim() || null,
        input.currentStatus?.trim() || null,
        input.notes?.trim() || null,
        now,
        conditionId,
        patientUserId,
      );
    this.syncSummaryColumns(patientUserId);
  }

  deleteCondition(patientUserId: string, conditionId: string): void {
    this.assertRowOwnership("patient_medical_conditions", conditionId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_medical_conditions WHERE id = ? AND patient_user_id = ?")
      .run(conditionId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  listMedicalHistory(patientUserId: string): PatientMedicalHistoryRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_medical_history WHERE patient_user_id = ? ORDER BY created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      history_type: MedicalHistoryType;
      description: string;
      event_date: string | null;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      historyType: r.history_type,
      description: r.description,
      eventDate: r.event_date,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addMedicalHistory(
    patientUserId: string,
    input: { historyType: MedicalHistoryType; description: string; eventDate?: string | null; notes?: string | null },
  ): PatientMedicalHistoryRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_medical_history (id, patient_user_id, history_type, description, event_date, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.historyType,
        input.description.trim(),
        input.eventDate?.trim() || null,
        input.notes?.trim() || null,
        now,
        now,
      );
    this.syncSummaryColumns(patientUserId);
    return {
      id,
      patientUserId,
      historyType: input.historyType,
      description: input.description.trim(),
      eventDate: input.eventDate?.trim() || null,
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateMedicalHistory(
    patientUserId: string,
    historyId: string,
    input: { historyType: MedicalHistoryType; description: string; eventDate?: string | null; notes?: string | null },
  ): void {
    this.assertRowOwnership("patient_medical_history", historyId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_medical_history
         SET history_type = ?, description = ?, event_date = ?, notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.historyType,
        input.description.trim(),
        input.eventDate?.trim() || null,
        input.notes?.trim() || null,
        now,
        historyId,
        patientUserId,
      );
    this.syncSummaryColumns(patientUserId);
  }

  deleteMedicalHistory(patientUserId: string, historyId: string): void {
    this.assertRowOwnership("patient_medical_history", historyId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_medical_history WHERE id = ? AND patient_user_id = ?")
      .run(historyId, patientUserId);
    this.syncSummaryColumns(patientUserId);
  }

  listTreatmentInterests(patientUserId: string): PatientTreatmentInterestRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_treatment_interests WHERE patient_user_id = ? ORDER BY created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      department: string;
      condition_or_procedure: string | null;
      destination_country: string;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      department: r.department,
      conditionOrProcedure: r.condition_or_procedure,
      destinationCountry: r.destination_country,
      notes: r.notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addTreatmentInterest(
    patientUserId: string,
    input: { department: string; conditionOrProcedure?: string | null; destinationCountry: string; notes?: string | null },
  ): PatientTreatmentInterestRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_treatment_interests (
          id, patient_user_id, department, condition_or_procedure, destination_country, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.department.trim(),
        input.conditionOrProcedure?.trim() || null,
        input.destinationCountry.trim(),
        input.notes?.trim() || null,
        now,
        now,
      );
    this.touchProfileTimestamp(patientUserId);
    return {
      id,
      patientUserId,
      department: input.department.trim(),
      conditionOrProcedure: input.conditionOrProcedure?.trim() || null,
      destinationCountry: input.destinationCountry.trim(),
      notes: input.notes?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateTreatmentInterest(
    patientUserId: string,
    interestId: string,
    input: { department: string; conditionOrProcedure?: string | null; destinationCountry: string; notes?: string | null },
  ): void {
    this.assertRowOwnership("patient_treatment_interests", interestId, patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_treatment_interests
         SET department = ?, condition_or_procedure = ?, destination_country = ?, notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.department.trim(),
        input.conditionOrProcedure?.trim() || null,
        input.destinationCountry.trim(),
        input.notes?.trim() || null,
        now,
        interestId,
        patientUserId,
      );
    this.touchProfileTimestamp(patientUserId);
  }

  deleteTreatmentInterest(patientUserId: string, interestId: string): void {
    this.assertRowOwnership("patient_treatment_interests", interestId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_treatment_interests WHERE id = ? AND patient_user_id = ?")
      .run(interestId, patientUserId);
    this.touchProfileTimestamp(patientUserId);
  }

  listConsents(patientUserId: string): PatientConsentRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_consents WHERE patient_user_id = ? ORDER BY created_at DESC, rowid DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      consent_type: ConsentType;
      purpose: string;
      sharing_scope: string | null;
      recipient_hospital_name: string | null;
      granted: number;
      consent_version: string;
      granted_at: string | null;
      withdrawn_at: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      consentType: r.consent_type,
      purpose: r.purpose,
      sharingScope: r.sharing_scope,
      recipientHospitalName: r.recipient_hospital_name,
      granted: Boolean(r.granted),
      consentVersion: r.consent_version,
      grantedAt: r.granted_at,
      withdrawnAt: r.withdrawn_at,
      createdAt: r.created_at,
    }));
  }

  recordConsentDecision(
    patientUserId: string,
    input: {
      consentType: ConsentType;
      granted: boolean;
      purpose: string;
      sharingScope?: string | null;
      recipientHospitalName?: string | null;
      consentVersion?: string;
    },
  ): PatientConsentRecord {
    this.ensureProfileRow(patientUserId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const consentVersion = input.consentVersion?.trim() || "v1.0-2026";
    const grantedAt = input.granted ? now : null;
    const withdrawnAt = input.granted ? null : now;

    this.db
      .prepare(
        `INSERT INTO patient_consents (
          id, patient_user_id, consent_type, purpose, sharing_scope, recipient_hospital_name,
          granted, consent_version, granted_at, withdrawn_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.consentType,
        input.purpose.trim(),
        input.sharingScope?.trim() || null,
        input.recipientHospitalName?.trim() || null,
        input.granted ? 1 : 0,
        consentVersion,
        grantedAt,
        withdrawnAt,
        now,
      );

    // Keep patient_case_files.sharing_consent_granted synchronized only if hospital sharing consent changed
    if (input.consentType === "HOSPITAL_RECORD_SHARING") {
      const existingCase = this.db
        .prepare("SELECT id FROM patient_case_files WHERE patient_user_id = ? LIMIT 1")
        .get(patientUserId) as { id: string } | undefined;
      if (existingCase) {
        this.db
          .prepare(
            "UPDATE patient_case_files SET sharing_consent_granted = ?, sharing_consent_at = ?, updated_at = ? WHERE id = ?",
          )
          .run(input.granted ? 1 : 0, input.granted ? now : null, now, existingCase.id);
      }
    }

    this.touchProfileTimestamp(patientUserId);
    return {
      id,
      patientUserId,
      consentType: input.consentType,
      purpose: input.purpose.trim(),
      sharingScope: input.sharingScope?.trim() || null,
      recipientHospitalName: input.recipientHospitalName?.trim() || null,
      granted: input.granted,
      consentVersion,
      grantedAt,
      withdrawnAt,
      createdAt: now,
    };
  }

  updateOnboardingProgress(
    patientUserId: string,
    input: { currentStep?: number; complete?: boolean },
  ): void {
    this.ensureProfileRow(patientUserId);
    const now = new Date().toISOString();
    const step = input.currentStep ? Math.min(6, Math.max(1, input.currentStep)) : null;
    this.db
      .prepare(
        `UPDATE patient_profiles
         SET onboarding_step = COALESCE(?, onboarding_step),
             onboarding_completed_at = CASE WHEN ? = 1 THEN COALESCE(onboarding_completed_at, ?) ELSE onboarding_completed_at END,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(step, input.complete ? 1 : 0, now, now, patientUserId);
  }

  getWorkspaceProfile(user: PublicAuthUser): PatientProfileWorkspacePayload {
    const profileRow = this.db
      .prepare("SELECT * FROM patient_profiles WHERE user_id = ? LIMIT 1")
      .get(user.id) as
      | {
          preferred_language: string | null;
          date_of_birth: string | null;
          gender: string | null;
          state: string | null;
          city: string | null;
          communication_preference: string | null;
          preferred_contact_time: string | null;
          allergies_status: string | null;
          medications_status: string | null;
          conditions_status: string | null;
          onboarding_step: number | null;
          onboarding_completed_at: string | null;
          updated_at: string | null;
        }
      | undefined;

    const emergencyContacts = this.listEmergencyContacts(user.id);
    const allergies = this.listAllergies(user.id);
    const medications = this.listMedications(user.id);
    const conditions = this.listConditions(user.id);
    const medicalHistory = this.listMedicalHistory(user.id);
    const treatmentInterests = this.listTreatmentInterests(user.id);
    const consentHistory = this.listConsents(user.id);

    const latestConsent = (type: ConsentType): PatientConsentRecord | null =>
      consentHistory.find((c) => c.consentType === type) ?? null;

    const allergiesStatus =
      allergies.length > 0 ? "HAS_ENTRIES" : validStatus(profileRow?.allergies_status);
    const medicationsStatus =
      medications.length > 0 ? "HAS_ENTRIES" : validStatus(profileRow?.medications_status);
    const conditionsStatus =
      conditions.length > 0 ? "HAS_ENTRIES" : validStatus(profileRow?.conditions_status);

    const personalCompleteCount = [
      user.fullName,
      profileRow?.date_of_birth,
      user.country,
      profileRow?.preferred_language,
    ].filter((v) => Boolean(v && v.trim())).length;

    const contactCompleteCount = [user.email, user.phone].filter((v) =>
      Boolean(v && v.trim()),
    ).length;

    const commCompleteCount = [
      profileRow?.communication_preference,
      profileRow?.preferred_language,
    ].filter((v) => Boolean(v && v.trim())).length;

    const medBgCompletedCount =
      (allergiesStatus !== "UNSET" ? 1 : 0) +
      (medicationsStatus !== "UNSET" ? 1 : 0) +
      (conditionsStatus !== "UNSET" ? 1 : 0);

    const privacyConsent = latestConsent("PRIVACY_PROCESSING");

    const sections: ProfileSectionCompletion[] = [
      {
        key: "personal",
        label: "Personal Information",
        completed: personalCompleteCount === 4,
        completedCount: personalCompleteCount,
        totalCount: 4,
      },
      {
        key: "contact",
        label: "Contact Information",
        completed: contactCompleteCount === 2,
        completedCount: contactCompleteCount,
        totalCount: 2,
      },
      {
        key: "communication",
        label: "Communication Preferences",
        completed: commCompleteCount === 2,
        completedCount: commCompleteCount,
        totalCount: 2,
      },
      {
        key: "emergency",
        label: "Emergency Contact",
        completed: emergencyContacts.length > 0,
        completedCount: emergencyContacts.length > 0 ? 1 : 0,
        totalCount: 1,
      },
      {
        key: "medical_background",
        label: "Medical Background",
        completed: medBgCompletedCount >= 2,
        completedCount: medBgCompletedCount,
        totalCount: 3,
      },
      {
        key: "medical_history",
        label: "Medical History",
        completed: medicalHistory.length > 0,
        completedCount: medicalHistory.length > 0 ? 1 : 0,
        totalCount: 1,
      },
      {
        key: "treatment_interests",
        label: "Treatment Interests",
        completed: treatmentInterests.length > 0,
        completedCount: treatmentInterests.length > 0 ? 1 : 0,
        totalCount: 1,
      },
      {
        key: "consents",
        label: "Privacy & Consent",
        completed: Boolean(privacyConsent?.granted),
        completedCount: privacyConsent?.granted ? 1 : 0,
        totalCount: 1,
      },
    ];

    const completedSections = sections.filter((s) => s.completed).length;
    const totalSections = sections.length;
    const missingSections = sections.filter((s) => !s.completed).map((s) => s.label);
    const totalItems = sections.reduce((sum, s) => sum + s.totalCount, 0);
    const doneItems = sections.reduce((sum, s) => sum + s.completedCount, 0);
    const percentage = Math.round((doneItems / Math.max(1, totalItems)) * 100);

    return {
      user,
      personal: {
        fullName: user.fullName,
        dateOfBirth: profileRow?.date_of_birth ?? null,
        gender: profileRow?.gender ?? null,
        country: user.country,
        state: profileRow?.state ?? null,
        city: profileRow?.city ?? null,
        preferredLanguage: profileRow?.preferred_language ?? null,
      },
      contact: {
        email: user.email,
        emailVerified: user.emailVerified,
        phoneNumber: user.phone,
      },
      communication: {
        preferredMethod: profileRow?.communication_preference ?? null,
        preferredLanguage: profileRow?.preferred_language ?? null,
        preferredContactTime: profileRow?.preferred_contact_time ?? null,
      },
      emergencyContacts,
      medicalBackground: {
        disclaimer: MEDICAL_BACKGROUND_DISCLAIMER,
        allergiesStatus,
        medicationsStatus,
        conditionsStatus,
        allergies,
        medications,
        conditions,
      },
      medicalHistory,
      treatmentInterests,
      consents: {
        current: {
          privacyProcessing: latestConsent("PRIVACY_PROCESSING"),
          hospitalSharing: latestConsent("HOSPITAL_RECORD_SHARING"),
          communications: latestConsent("COMMUNICATIONS"),
        },
        history: consentHistory,
      },
      onboarding: {
        completedAt: profileRow?.onboarding_completed_at ?? null,
        currentStep: Number(profileRow?.onboarding_step || 1),
      },
      completion: {
        percentage,
        completedSections,
        totalSections,
        missingSections,
        sections,
      },
      lastUpdatedAt: profileRow?.updated_at ?? null,
    };
  }
}
