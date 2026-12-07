import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PublicAuthUser } from "./authStore.ts";
import { MedicalDocumentStore, type MedicalDocumentRecord } from "./medicalDocumentStore.ts";
import {
  PatientProfileStore,
  RecordAccessError,
  type PatientAllergyRecord,
  type PatientMedicalConditionRecord,
  type PatientMedicalHistoryRecord,
  type PatientMedicationRecord,
  type PatientTreatmentInterestRecord,
} from "./patientProfileStore.ts";

export const CASE_TIMELINE_EVENT_TYPES = [
  "Consultation",
  "Diagnosis documented in a source record",
  "Investigation or laboratory test",
  "Imaging",
  "Medication prescribed",
  "Hospital admission",
  "Surgery or procedure",
  "Discharge",
  "Follow-up",
] as const;

export type CaseTimelineEventType = (typeof CASE_TIMELINE_EVENT_TYPES)[number];

export type CaseEntryKind = "TIMELINE_EVENT" | "CLINICAL_FINDING" | "MISSING_INFO" | "CONFLICT";
export type CaseOriginType = "PATIENT_REPORTED" | "EXTRACTED_FROM_DOCUMENT" | "COORDINATOR_FLAGGED";
export type CaseConfirmationStatus =
  | "UNCONFIRMED"
  | "PATIENT_CONFIRMED"
  | "MARKED_INCORRECT"
  | "CLARIFICATION_REQUESTED";
export type CaseTargetSection =
  | "MEDICAL_BACKGROUND"
  | "MEDICATIONS"
  | "ALLERGIES"
  | "REPORTS"
  | "TREATMENT_INFO"
  | "TIMELINE"
  | "SUMMARY";
export type CaseConfirmationAction =
  | "CONFIRMED"
  | "CORRECTED"
  | "MARKED_INCORRECT"
  | "CLARIFICATION_REQUESTED";

export interface CaseEntryRecord {
  id: string;
  patientUserId: string;
  caseFileId: string;
  entryKind: CaseEntryKind;
  eventType: string;
  title: string;
  description: string;
  entryDate: string | null;
  originType: CaseOriginType;
  originLabel: string;
  sourceDocumentId: string | null;
  sourceDocumentName: string | null;
  sourceDocumentMimeType: string | null;
  sourceDocumentPreviewable: boolean;
  sourcePage: string | null;
  sourceSection: string | null;
  sourceReferenceLabel: string;
  confirmationStatus: CaseConfirmationStatus;
  patientCorrectionNote: string | null;
  reviewStatus: "NOT_REVIEWED" | "HUMAN_VERIFIED";
  createdAt: string;
  updatedAt: string;
}

export interface CaseConfirmationRecord {
  id: string;
  patientUserId: string;
  caseFileId: string;
  targetSection: CaseTargetSection;
  targetEntryId: string | null;
  action: CaseConfirmationAction;
  note: string | null;
  createdAt: string;
}

export interface CaseSharingGrantRecord {
  id: string;
  patientUserId: string;
  caseFileId: string;
  hospitalId: string | null;
  hospitalName: string;
  hospitalCity: string | null;
  includeCaseSummary: boolean;
  sharedDocumentIds: string[];
  sharedDocuments: Array<{ id: string; documentName: string; category: string }>;
  purpose: string;
  consentVersion: string;
  status: "ACTIVE" | "REVOKED";
  deliveryStatus: "CONSENT_RECORDED_AWAITING_EXPORT" | "TRANSMITTED";
  grantedAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface StructuredCaseSummarySnapshot {
  generatedAt: string;
  nonDiagnosticNotice: string;
  extractionCapabilityNotice: string;
  patientBackground: {
    fullName: string;
    country: string | null;
    dateOfBirth: string | null;
    preferredLanguage: string | null;
  };
  statedMedicalConcern: string[];
  documentedMedicalHistory: string[];
  currentMedications: Array<{
    name: string;
    dosage: string | null;
    frequency: string | null;
    verificationStatus: string;
    sourceReference: string;
  }>;
  knownAllergies: Array<{
    substance: string;
    reaction: string | null;
    verificationStatus: string;
    sourceReference: string;
  }>;
  investigationsAndReports: Array<{
    documentName: string;
    category: string;
    documentDate: string | null;
    processingLabel: string;
  }>;
  previousProcedures: string[];
  missingOrUnclearInformation: string[];
  sourceDocumentReferences: Array<{
    documentId: string;
    documentName: string;
    category: string;
  }>;
}

export type CaseHeaderStatus =
  | "Not started"
  | "Records available"
  | "Information being organised"
  | "Awaiting patient confirmation"
  | "Ready for human review"
  | "Verified by authorised reviewer";

export interface PatientCaseWorkspacePayload {
  isEmptyCase: boolean;
  timelineEventTypes: readonly string[];
  caseFile: {
    id: string;
    status: string;
    headerStatus: CaseHeaderStatus;
    aiExtractionStatus: "NOT_STARTED" | "EXTRACTED" | "NEEDS_CORRECTION";
    extractionImplemented: boolean;
    extractionCapabilityNotice: string;
    patientVerifiedExtraction: boolean;
    humanReviewStatus: "NOT_STARTED" | "AWAITING_REVIEW" | "COMPLETED";
    humanReviewAvailable: boolean;
    humanReviewAvailabilityNotice: string;
    humanReviewedBy: string | null;
    humanReviewerQualification: string | null;
    humanReviewedAt: string | null;
    humanReviewNotes: string | null;
    patientApprovedAt: string | null;
    sharingConsentGranted: boolean;
    sharingConsentAt: string | null;
    previousTreatmentNotes: string | null;
    questionsOrConcerns: string | null;
    updatedAt: string;
  };
  sections: {
    medicalBackground: {
      conditions: PatientMedicalConditionRecord[];
      surgeriesAndHistory: PatientMedicalHistoryRecord[];
      familyHistory: PatientMedicalHistoryRecord[];
      allergiesStatus: string;
      medicationsStatus: string;
      conditionsStatus: string;
      confirmation: CaseConfirmationRecord | null;
    };
    medications: {
      items: PatientMedicationRecord[];
      status: string;
      confirmation: CaseConfirmationRecord | null;
    };
    allergies: {
      items: PatientAllergyRecord[];
      status: string;
      confirmation: CaseConfirmationRecord | null;
    };
    reports: {
      documents: MedicalDocumentRecord[];
      groupedByCategory: Record<string, MedicalDocumentRecord[]>;
      confirmation: CaseConfirmationRecord | null;
    };
    treatmentInfo: {
      interests: PatientTreatmentInterestRecord[];
      previousTreatmentNotes: string | null;
      questionsOrConcerns: string | null;
      confirmation: CaseConfirmationRecord | null;
    };
    clinicalFindings: {
      extractedFindings: CaseEntryRecord[];
      missingInformation: CaseEntryRecord[];
      conflictingInformation: CaseEntryRecord[];
    };
  };
  timeline: CaseEntryRecord[];
  confirmationsHistory: CaseConfirmationRecord[];
  workflowStages: Array<{
    step: number;
    key: string;
    title: string;
    completed: boolean;
    active: boolean;
    detail: string;
    timestamp: string | null;
  }>;
  generatedSummary: StructuredCaseSummarySnapshot | null;
  sharingGrants: CaseSharingGrantRecord[];
}

function formatOriginLabel(origin: CaseOriginType): string {
  if (origin === "EXTRACTED_FROM_DOCUMENT") return "Extracted from document";
  if (origin === "COORDINATOR_FLAGGED") return "Organised by coordinator";
  return "Provided directly by patient";
}

function buildSourceRefLabel(
  docName: string | null,
  page: string | null,
  section: string | null,
): string {
  if (!docName) return "Source reference unavailable";
  const parts = [docName];
  if (page && page.trim()) parts.push(`page ${page.trim()}`);
  if (section && section.trim()) parts.push(section.trim());
  return parts.join(", ");
}

/**
 * Traceable patient-scoped Medical Case File repository linking patient profile
 * records, uploaded medical documents, structured entries, patient confirmations,
 * honest human review states, and explicit hospital sharing grants.
 */
export class MedicalCaseStore {
  private readonly db: DatabaseSync;
  private readonly profileStore: PatientProfileStore;
  private readonly docStore: MedicalDocumentStore;

  constructor(
    db: DatabaseSync,
    profileStore: PatientProfileStore,
    docStore: MedicalDocumentStore,
  ) {
    this.db = db;
    this.profileStore = profileStore;
    this.docStore = docStore;
  }

  ensureCaseFile(patientUserId: string): { id: string } {
    const existing = this.db
      .prepare("SELECT id FROM patient_case_files WHERE patient_user_id = ? LIMIT 1")
      .get(patientUserId) as { id: string } | undefined;
    if (existing) return existing;

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_case_files (
          id, patient_user_id, status, ai_extraction_status, patient_verified_extraction,
          human_review_status, sharing_consent_granted, created_at, updated_at
        ) VALUES (?, ?, 'NOT_STARTED', 'NOT_STARTED', 0, 'NOT_STARTED', 0, ?, ?)`,
      )
      .run(id, patientUserId, now, now);
    return { id };
  }

  private assertEntryOwnership(entryId: string, patientUserId: string) {
    const row = this.db
      .prepare("SELECT id, patient_user_id FROM patient_case_entries WHERE id = ? LIMIT 1")
      .get(entryId) as { id: string; patient_user_id: string } | undefined;
    if (!row) {
      throw new RecordAccessError("not_found", "Case entry not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "Access denied. You cannot access another patient's medical case entry.",
        403,
      );
    }
  }

  private assertGrantOwnership(grantId: string, patientUserId: string) {
    const row = this.db
      .prepare("SELECT id, patient_user_id FROM patient_case_sharing_grants WHERE id = ? LIMIT 1")
      .get(grantId) as { id: string; patient_user_id: string } | undefined;
    if (!row) {
      throw new RecordAccessError("not_found", "Hospital sharing grant not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "Access denied. You cannot manage another patient's sharing permissions.",
        403,
      );
    }
  }

  addCaseEntry(
    patientUserId: string,
    input: {
      entryKind: CaseEntryKind;
      eventType: string;
      title: string;
      description: string;
      entryDate?: string | null;
      originType?: CaseOriginType;
      sourceDocumentId?: string | null;
      sourcePage?: string | null;
      sourceSection?: string | null;
    },
  ): CaseEntryRecord {
    const { id: caseFileId } = this.ensureCaseFile(patientUserId);
    if (input.sourceDocumentId) {
      // Enforce ownership of referenced document (throws 403/404 if not owned by patient)
      this.docStore.getOwnedDocument(input.sourceDocumentId, patientUserId);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const originType = input.originType ?? "PATIENT_REPORTED";

    this.db
      .prepare(
        `INSERT INTO patient_case_entries (
          id, patient_user_id, case_file_id, entry_kind, event_type, title, description,
          entry_date, origin_type, source_document_id, source_page, source_section,
          confirmation_status, review_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNCONFIRMED', 'NOT_REVIEWED', ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        caseFileId,
        input.entryKind,
        input.eventType.trim(),
        input.title.trim(),
        input.description.trim(),
        input.entryDate?.trim() || null,
        originType,
        input.sourceDocumentId || null,
        input.sourcePage?.trim() || null,
        input.sourceSection?.trim() || null,
        now,
        now,
      );

    this.syncCaseFileStateFromRealEvents(patientUserId);
    return this.listEntries(patientUserId).find((e) => e.id === id)!;
  }

  updateCaseEntry(
    entryId: string,
    patientUserId: string,
    input: {
      eventType?: string;
      title?: string;
      description?: string;
      entryDate?: string | null;
      sourceDocumentId?: string | null;
      sourcePage?: string | null;
      sourceSection?: string | null;
      confirmationStatus?: CaseConfirmationStatus;
      patientCorrectionNote?: string | null;
    },
  ): CaseEntryRecord {
    this.assertEntryOwnership(entryId, patientUserId);
    const existing = this.db
      .prepare("SELECT * FROM patient_case_entries WHERE id = ? AND patient_user_id = ?")
      .get(entryId, patientUserId) as {
      event_type: string;
      title: string;
      description: string;
      entry_date: string | null;
      source_document_id: string | null;
      source_page: string | null;
      source_section: string | null;
      confirmation_status: CaseConfirmationStatus;
      patient_correction_note: string | null;
      origin_type: CaseOriginType;
    };

    if (input.sourceDocumentId) {
      this.docStore.getOwnedDocument(input.sourceDocumentId, patientUserId);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_case_entries
         SET event_type = ?, title = ?, description = ?, entry_date = ?,
             source_document_id = ?, source_page = ?, source_section = ?,
             confirmation_status = ?, patient_correction_note = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.eventType !== undefined ? input.eventType.trim() : existing.event_type,
        input.title !== undefined ? input.title.trim() : existing.title,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.entryDate !== undefined ? input.entryDate?.trim() || null : existing.entry_date,
        input.sourceDocumentId !== undefined
          ? input.sourceDocumentId || null
          : existing.source_document_id,
        input.sourcePage !== undefined ? input.sourcePage?.trim() || null : existing.source_page,
        input.sourceSection !== undefined
          ? input.sourceSection?.trim() || null
          : existing.source_section,
        input.confirmationStatus ?? existing.confirmation_status,
        input.patientCorrectionNote !== undefined
          ? input.patientCorrectionNote?.trim() || null
          : existing.patient_correction_note,
        now,
        entryId,
        patientUserId,
      );

    this.syncCaseFileStateFromRealEvents(patientUserId);
    return this.listEntries(patientUserId).find((e) => e.id === entryId)!;
  }

  deleteCaseEntry(entryId: string, patientUserId: string): void {
    this.assertEntryOwnership(entryId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_case_entries WHERE id = ? AND patient_user_id = ?")
      .run(entryId, patientUserId);
    this.syncCaseFileStateFromRealEvents(patientUserId);
  }

  listEntries(patientUserId: string): CaseEntryRecord[] {
    const rows = this.db
      .prepare(
        `SELECT e.*, d.file_name AS doc_name, d.mime_type AS doc_mime
         FROM patient_case_entries e
         LEFT JOIN patient_documents d ON d.id = e.source_document_id AND d.patient_user_id = e.patient_user_id
         WHERE e.patient_user_id = ?
         ORDER BY CASE WHEN e.entry_date IS NULL THEN 1 ELSE 0 END ASC, e.entry_date DESC, e.created_at DESC`,
      )
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      case_file_id: string;
      entry_kind: CaseEntryKind;
      event_type: string;
      title: string;
      description: string;
      entry_date: string | null;
      origin_type: CaseOriginType;
      source_document_id: string | null;
      source_page: string | null;
      source_section: string | null;
      confirmation_status: CaseConfirmationStatus;
      patient_correction_note: string | null;
      review_status: "NOT_REVIEWED" | "HUMAN_VERIFIED";
      created_at: string;
      updated_at: string;
      doc_name: string | null;
      doc_mime: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      caseFileId: r.case_file_id,
      entryKind: r.entry_kind,
      eventType: r.event_type,
      title: r.title,
      description: r.description,
      entryDate: r.entry_date,
      originType: r.origin_type,
      originLabel: formatOriginLabel(r.origin_type),
      sourceDocumentId: r.source_document_id,
      sourceDocumentName: r.doc_name || null,
      sourceDocumentMimeType: r.doc_mime || null,
      sourceDocumentPreviewable:
        r.doc_mime === "application/pdf" ||
        r.doc_mime === "image/jpeg" ||
        r.doc_mime === "image/png",
      sourcePage: r.source_page,
      sourceSection: r.source_section,
      sourceReferenceLabel: buildSourceRefLabel(r.doc_name, r.source_page, r.source_section),
      confirmationStatus: r.confirmation_status,
      patientCorrectionNote: r.patient_correction_note,
      reviewStatus: r.review_status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  recordConfirmationAction(
    patientUserId: string,
    input: {
      targetSection: CaseTargetSection;
      targetEntryId?: string | null;
      action: CaseConfirmationAction;
      note?: string | null;
    },
  ): CaseConfirmationRecord {
    const { id: caseFileId } = this.ensureCaseFile(patientUserId);
    if (input.targetEntryId) {
      this.assertEntryOwnership(input.targetEntryId, patientUserId);
      const nextStatus: CaseConfirmationStatus =
        input.action === "CONFIRMED"
          ? "PATIENT_CONFIRMED"
          : input.action === "MARKED_INCORRECT"
            ? "MARKED_INCORRECT"
            : input.action === "CLARIFICATION_REQUESTED"
              ? "CLARIFICATION_REQUESTED"
              : "PATIENT_CONFIRMED";
      this.updateCaseEntry(input.targetEntryId, patientUserId, {
        confirmationStatus: nextStatus,
        patientCorrectionNote: input.note,
      });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_case_confirmations (
          id, patient_user_id, case_file_id, target_section, target_entry_id, action, note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        caseFileId,
        input.targetSection,
        input.targetEntryId || null,
        input.action,
        input.note?.trim() || null,
        now,
      );

    if (input.action === "CONFIRMED") {
      this.db
        .prepare("UPDATE patient_case_files SET patient_verified_extraction = 1, updated_at = ? WHERE id = ?")
        .run(now, caseFileId);
    }

    this.syncCaseFileStateFromRealEvents(patientUserId);
    return {
      id,
      patientUserId,
      caseFileId,
      targetSection: input.targetSection,
      targetEntryId: input.targetEntryId || null,
      action: input.action,
      note: input.note?.trim() || null,
      createdAt: now,
    };
  }

  listConfirmations(patientUserId: string): CaseConfirmationRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_case_confirmations WHERE patient_user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      case_file_id: string;
      target_section: CaseTargetSection;
      target_entry_id: string | null;
      action: CaseConfirmationAction;
      note: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      patientUserId: r.patient_user_id,
      caseFileId: r.case_file_id,
      targetSection: r.target_section,
      targetEntryId: r.target_entry_id,
      action: r.action,
      note: r.note,
      createdAt: r.created_at,
    }));
  }

  saveTreatmentNotes(
    patientUserId: string,
    input: { previousTreatmentNotes?: string | null; questionsOrConcerns?: string | null },
  ): void {
    const { id: caseFileId } = this.ensureCaseFile(patientUserId);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_case_files
         SET previous_treatment_notes = ?, concerned_treatment_notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.previousTreatmentNotes?.trim() || null,
        input.questionsOrConcerns?.trim() || null,
        now,
        caseFileId,
        patientUserId,
      );
    this.syncCaseFileStateFromRealEvents(patientUserId);
  }

  generateAndSaveStructuredSummary(user: PublicAuthUser): StructuredCaseSummarySnapshot {
    const profile = this.profileStore.getWorkspaceProfile(user);
    const docs = this.docStore.listDocuments(user.id);
    const entries = this.listEntries(user.id);
    const caseRow = this.ensureAndFetchCaseRow(user.id);

    const hasRealContent =
      docs.length > 0 ||
      entries.length > 0 ||
      profile.medicalBackground.conditions.length > 0 ||
      profile.medicalBackground.medications.length > 0 ||
      profile.medicalBackground.allergies.length > 0 ||
      profile.medicalHistory.length > 0 ||
      profile.treatmentInterests.length > 0;

    if (!hasRealContent) {
      throw new RecordAccessError(
        "not_found",
        "Add medical records or complete medical background details before generating a structured case summary.",
        404,
      );
    }

    const missing: string[] = [];
    if (docs.length === 0) missing.push("No diagnostic or medical documents uploaded yet.");
    if (profile.medicalBackground.allergiesStatus === "UNSET" && profile.medicalBackground.allergies.length === 0) {
      missing.push("Allergy information has not yet been confirmed.");
    }
    if (profile.medicalBackground.medicationsStatus === "UNSET" && profile.medicalBackground.medications.length === 0) {
      missing.push("Current medication list has not yet been confirmed.");
    }
    if (profile.emergencyContacts.length === 0) {
      missing.push("Emergency contact not provided.");
    }
    for (const m of entries.filter((e) => e.entryKind === "MISSING_INFO" || e.entryKind === "CONFLICT")) {
      missing.push(`${m.title}: ${m.description}`);
    }

    const summary: StructuredCaseSummarySnapshot = {
      generatedAt: new Date().toISOString(),
      nonDiagnosticNotice:
        "Organisational summary only — compiled strictly from patient-submitted records and uploaded filenames. This is not a diagnosis, medical advice, or clinical confirmation.",
      extractionCapabilityNotice:
        "Automated extraction of diagnostic values from PDF/image contents is not yet active; uploaded documents remain attached unmodified for review.",
      patientBackground: {
        fullName: profile.personal.fullName,
        country: profile.personal.country,
        dateOfBirth: profile.personal.dateOfBirth,
        preferredLanguage: profile.personal.preferredLanguage,
      },
      statedMedicalConcern: [
        ...profile.treatmentInterests.map(
          (t) =>
            `${t.department}${t.conditionOrProcedure ? ` — ${t.conditionOrProcedure}` : ""} (Preferred destination: ${t.destinationCountry})`,
        ),
        ...(caseRow.concerned_treatment_notes ? [`Questions/concerns: ${caseRow.concerned_treatment_notes}`] : []),
      ],
      documentedMedicalHistory: [
        ...profile.medicalBackground.conditions.map(
          (c) =>
            `Patient-reported condition: ${c.conditionName}${c.currentStatus ? ` (${c.currentStatus})` : ""}`,
        ),
        ...profile.medicalHistory.map(
          (h) => `${h.historyType}: ${h.description}${h.eventDate ? ` (${h.eventDate})` : ""}`,
        ),
        ...entries
          .filter((e) => e.entryKind === "TIMELINE_EVENT")
          .map(
            (e) =>
              `${e.entryDate || "Date not provided"} · ${e.eventType}: ${e.title} (${e.sourceReferenceLabel})`,
          ),
      ],
      currentMedications: profile.medicalBackground.medications.map((m) => ({
        name: m.medicationName,
        dosage: m.dosage,
        frequency: m.frequency,
        verificationStatus: "Self-reported (unverified)",
        sourceReference: "Patient Profile (direct entry)",
      })),
      knownAllergies: profile.medicalBackground.allergies.map((a) => ({
        substance: a.allergyName,
        reaction: a.reaction,
        verificationStatus: "Self-reported (unverified)",
        sourceReference: "Patient Profile (direct entry)",
      })),
      investigationsAndReports: docs.map((d) => ({
        documentName: d.documentName,
        category: d.category,
        documentDate: d.documentDate,
        processingLabel: d.processingLabel,
      })),
      previousProcedures: [
        ...profile.medicalHistory
          .filter((h) => h.historyType === "Previous Surgery")
          .map((h) => `${h.description}${h.eventDate ? ` (${h.eventDate})` : ""}`),
        ...(caseRow.previous_treatment_notes ? [caseRow.previous_treatment_notes] : []),
      ],
      missingOrUnclearInformation: missing,
      sourceDocumentReferences: docs.map((d) => ({
        documentId: d.id,
        documentName: d.originalFileName,
        category: d.category,
      })),
    };

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_case_files
         SET prepared_summary_json = ?, prepared_summary_at = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(JSON.stringify(summary), now, now, caseRow.id, user.id);

    this.syncCaseFileStateFromRealEvents(user.id);
    return summary;
  }

  submitPatientConfirmationForReview(patientUserId: string): void {
    const docs = this.docStore.listDocuments(patientUserId);
    const entries = this.listEntries(patientUserId);
    const { id: caseFileId } = this.ensureCaseFile(patientUserId);
    const now = new Date().toISOString();

    if (docs.length === 0 && entries.length === 0) {
      throw new RecordAccessError(
        "not_found",
        "Upload at least one medical document or add structured case entries before submitting for review.",
        404,
      );
    }

    this.db
      .prepare(
        `UPDATE patient_case_files
         SET status = 'AWAITING_HUMAN_REVIEW',
             patient_verified_extraction = 1,
             patient_approved_at = COALESCE(patient_approved_at, ?),
             human_review_status = CASE WHEN human_review_status = 'COMPLETED' THEN 'COMPLETED' ELSE 'AWAITING_REVIEW' END,
             updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(now, now, caseFileId, patientUserId);
  }

  recordAuthorisedHumanReview(
    caseFileId: string,
    input: {
      reviewerName: string;
      qualification: string;
      notes?: string | null;
    },
  ): { patientUserId: string } {
    const row = this.db
      .prepare("SELECT id, patient_user_id FROM patient_case_files WHERE id = ? LIMIT 1")
      .get(caseFileId) as { id: string; patient_user_id: string } | undefined;
    if (!row) {
      throw new RecordAccessError("not_found", "Patient medical case file not found.", 404);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE patient_case_files
         SET status = 'APPROVED',
             human_review_status = 'COMPLETED',
             human_reviewed_by = ?,
             human_reviewer_qualification = ?,
             human_reviewed_at = ?,
             human_review_notes = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(
        input.reviewerName.trim(),
        input.qualification.trim(),
        now,
        input.notes?.trim() || null,
        now,
        caseFileId,
      );

    this.db
      .prepare("UPDATE patient_case_entries SET review_status = 'HUMAN_VERIFIED', updated_at = ? WHERE case_file_id = ?")
      .run(now, caseFileId);

    return { patientUserId: row.patient_user_id };
  }

  createSharingGrant(
    patientUserId: string,
    input: {
      hospitalId?: string | null;
      hospitalName: string;
      hospitalCity?: string | null;
      includeCaseSummary: boolean;
      documentIds: string[];
      purpose: string;
      consentVersion?: string;
    },
  ): CaseSharingGrantRecord {
    const { id: caseFileId } = this.ensureCaseFile(patientUserId);
    const uniqueDocIds = [...new Set(input.documentIds.filter(Boolean))];
    for (const docId of uniqueDocIds) {
      this.docStore.getOwnedDocument(docId, patientUserId);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const consentVersion = input.consentVersion?.trim() || "v1.0-2026";

    this.db
      .prepare(
        `INSERT INTO patient_case_sharing_grants (
          id, patient_user_id, case_file_id, hospital_id, hospital_name, hospital_city,
          include_case_summary, shared_document_ids_json, purpose, consent_version,
          status, delivery_status, granted_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'CONSENT_RECORDED_AWAITING_EXPORT', ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        caseFileId,
        input.hospitalId?.trim() || null,
        input.hospitalName.trim(),
        input.hospitalCity?.trim() || null,
        input.includeCaseSummary ? 1 : 0,
        JSON.stringify(uniqueDocIds),
        input.purpose.trim(),
        consentVersion,
        now,
        now,
      );

    // Sync patient_case_files and patient_consents auditable ledger
    this.db
      .prepare(
        `UPDATE patient_case_files
         SET sharing_consent_granted = 1, sharing_consent_at = COALESCE(sharing_consent_at, ?), updated_at = ?
         WHERE id = ?`,
      )
      .run(now, now, caseFileId);

    this.profileStore.recordConsentDecision(patientUserId, {
      consentType: "HOSPITAL_RECORD_SHARING",
      granted: true,
      purpose: input.purpose.trim(),
      recipientHospitalName: input.hospitalName.trim(),
      sharingScope: `${input.includeCaseSummary ? "Case summary + " : ""}${uniqueDocIds.length} document(s)`,
      consentVersion,
    });

    return this.listSharingGrants(patientUserId).find((g) => g.id === id)!;
  }

  revokeSharingGrant(grantId: string, patientUserId: string): CaseSharingGrantRecord {
    this.assertGrantOwnership(grantId, patientUserId);
    const now = new Date().toISOString();
    const target = this.listSharingGrants(patientUserId).find((g) => g.id === grantId)!;

    this.db
      .prepare(
        "UPDATE patient_case_sharing_grants SET status = 'REVOKED', revoked_at = ? WHERE id = ? AND patient_user_id = ?",
      )
      .run(now, grantId, patientUserId);

    const activeRemaining = this.db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM patient_case_sharing_grants WHERE patient_user_id = ? AND status = 'ACTIVE'",
      )
      .get(patientUserId) as { cnt: number };

    if (Number(activeRemaining.cnt) === 0) {
      this.db
        .prepare(
          "UPDATE patient_case_files SET sharing_consent_granted = 0, updated_at = ? WHERE patient_user_id = ?",
        )
        .run(now, patientUserId);
    }

    this.profileStore.recordConsentDecision(patientUserId, {
      consentType: "HOSPITAL_RECORD_SHARING",
      granted: false,
      purpose: `Patient revoked sharing access for ${target.hospitalName}`,
      recipientHospitalName: target.hospitalName,
      sharingScope: "Revoked",
      consentVersion: target.consentVersion,
    });

    return this.listSharingGrants(patientUserId).find((g) => g.id === grantId)!;
  }

  listSharingGrants(patientUserId: string): CaseSharingGrantRecord[] {
    const docsMap = new Map(
      this.docStore.listDocuments(patientUserId).map((d) => [d.id, d]),
    );
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_case_sharing_grants WHERE patient_user_id = ? ORDER BY granted_at DESC",
      )
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      case_file_id: string;
      hospital_id: string | null;
      hospital_name: string;
      hospital_city: string | null;
      include_case_summary: number;
      shared_document_ids_json: string;
      purpose: string;
      consent_version: string;
      status: "ACTIVE" | "REVOKED";
      delivery_status: "CONSENT_RECORDED_AWAITING_EXPORT" | "TRANSMITTED";
      granted_at: string;
      revoked_at: string | null;
      created_at: string;
    }>;

    return rows.map((r) => {
      let docIds: string[] = [];
      try {
        const parsed = JSON.parse(r.shared_document_ids_json);
        if (Array.isArray(parsed)) docIds = parsed.map(String);
      } catch {
        docIds = [];
      }
      return {
        id: r.id,
        patientUserId: r.patient_user_id,
        caseFileId: r.case_file_id,
        hospitalId: r.hospital_id,
        hospitalName: r.hospital_name,
        hospitalCity: r.hospital_city,
        includeCaseSummary: Boolean(r.include_case_summary),
        sharedDocumentIds: docIds,
        sharedDocuments: docIds
          .map((id) => docsMap.get(id))
          .filter((d): d is MedicalDocumentRecord => Boolean(d))
          .map((d) => ({
            id: d.id,
            documentName: d.documentName,
            category: d.category,
          })),
        purpose: r.purpose,
        consentVersion: r.consent_version,
        status: r.status,
        deliveryStatus: r.delivery_status,
        grantedAt: r.granted_at,
        revokedAt: r.revoked_at,
        createdAt: r.created_at,
      };
    });
  }

  private ensureAndFetchCaseRow(patientUserId: string) {
    this.ensureCaseFile(patientUserId);
    return this.db
      .prepare("SELECT * FROM patient_case_files WHERE patient_user_id = ? LIMIT 1")
      .get(patientUserId) as {
      id: string;
      patient_user_id: string;
      status: string;
      ai_extraction_status: "NOT_STARTED" | "EXTRACTED" | "NEEDS_CORRECTION";
      patient_verified_extraction: number;
      human_review_status: "NOT_STARTED" | "AWAITING_REVIEW" | "COMPLETED";
      human_reviewed_by: string | null;
      human_reviewer_qualification: string | null;
      human_reviewed_at: string | null;
      human_review_notes: string | null;
      patient_approved_at: string | null;
      sharing_consent_granted: number;
      sharing_consent_at: string | null;
      concerned_treatment_notes: string | null;
      previous_treatment_notes: string | null;
      prepared_summary_json: string | null;
      prepared_summary_at: string | null;
      updated_at: string;
    };
  }

  private syncCaseFileStateFromRealEvents(patientUserId: string): void {
    const caseRow = this.ensureAndFetchCaseRow(patientUserId);
    if (caseRow.human_review_status === "COMPLETED") return;

    const docs = this.docStore.listDocuments(patientUserId);
    const entries = this.listEntries(patientUserId);
    const hasSummary = Boolean(caseRow.prepared_summary_json);
    const nextStatus =
      caseRow.human_review_status === "AWAITING_REVIEW"
        ? "AWAITING_HUMAN_REVIEW"
        : hasSummary || entries.length > 0 || docs.length > 0
          ? "IN_PREPARATION"
          : "NOT_STARTED";

    if (nextStatus !== caseRow.status) {
      this.db
        .prepare("UPDATE patient_case_files SET status = ?, updated_at = ? WHERE id = ?")
        .run(nextStatus, new Date().toISOString(), caseRow.id);
    }
  }

  getCaseWorkspace(user: PublicAuthUser): PatientCaseWorkspacePayload {
    const profile = this.profileStore.getWorkspaceProfile(user);
    const docs = this.docStore.listDocuments(user.id);
    const entries = this.listEntries(user.id);
    const confirmations = this.listConfirmations(user.id);
    const grants = this.listSharingGrants(user.id);
    const caseRow = this.ensureAndFetchCaseRow(user.id);

    const hasProfileMedicalInfo =
      profile.medicalBackground.conditions.length > 0 ||
      profile.medicalBackground.medications.length > 0 ||
      profile.medicalBackground.allergies.length > 0 ||
      profile.medicalHistory.length > 0 ||
      profile.treatmentInterests.length > 0;

    const isEmptyCase = docs.length === 0 && entries.length === 0 && !hasProfileMedicalInfo && !caseRow.prepared_summary_json;

    const latestConfirmationFor = (sec: CaseTargetSection): CaseConfirmationRecord | null =>
      confirmations.find((c) => c.targetSection === sec) ?? null;

    const groupedByCategory: Record<string, MedicalDocumentRecord[]> = {};
    for (const d of docs) {
      if (!groupedByCategory[d.category]) groupedByCategory[d.category] = [];
      groupedByCategory[d.category].push(d);
    }

    const activeGrants = grants.filter((g) => g.status === "ACTIVE");
    const hasPatientConfirmedAnything = confirmations.some((c) => c.action === "CONFIRMED") || Boolean(caseRow.patient_approved_at);

    let headerStatus: CaseHeaderStatus = "Not started";
    if (caseRow.human_review_status === "COMPLETED") {
      headerStatus = "Verified by authorised reviewer";
    } else if (caseRow.human_review_status === "AWAITING_REVIEW" || caseRow.status === "AWAITING_HUMAN_REVIEW") {
      headerStatus = "Ready for human review";
    } else if (caseRow.prepared_summary_json && !hasPatientConfirmedAnything) {
      headerStatus = "Awaiting patient confirmation";
    } else if (entries.length > 0 || caseRow.prepared_summary_json || hasPatientConfirmedAnything) {
      headerStatus = "Information being organised";
    } else if (docs.length > 0) {
      headerStatus = "Records available";
    }

    let generatedSummary: StructuredCaseSummarySnapshot | null = null;
    if (caseRow.prepared_summary_json) {
      try {
        generatedSummary = JSON.parse(caseRow.prepared_summary_json) as StructuredCaseSummarySnapshot;
      } catch {
        generatedSummary = null;
      }
    }

    const timeline = entries.filter((e) => e.entryKind === "TIMELINE_EVENT");
    const extractedFindings = entries.filter((e) => e.entryKind === "CLINICAL_FINDING");
    const missingInformation = entries.filter((e) => e.entryKind === "MISSING_INFO");
    const conflictingInformation = entries.filter((e) => e.entryKind === "CONFLICT");

    const surgeriesAndHistory = profile.medicalHistory.filter(
      (h) => h.historyType !== "Family History",
    );
    const familyHistory = profile.medicalHistory.filter((h) => h.historyType === "Family History");

    const workflowStages = [
      {
        step: 1,
        key: "records_uploaded",
        title: "Medical records uploaded",
        completed: docs.length > 0,
        active: docs.length === 0,
        detail:
          docs.length > 0
            ? `${docs.length} source document${docs.length === 1 ? "" : "s"} uploaded to private storage`
            : "Upload your prescriptions, lab results, or imaging reports",
        timestamp: docs[0]?.uploadedAt ?? null,
      },
      {
        step: 2,
        key: "extraction",
        title: "Information extraction",
        completed: caseRow.ai_extraction_status === "EXTRACTED",
        active: false,
        detail:
          caseRow.ai_extraction_status === "EXTRACTED"
            ? "Automated extraction completed"
            : "Automated extraction is not yet enabled; source documents remain unmodified",
        timestamp: null,
      },
      {
        step: 3,
        key: "case_prepared",
        title: "Structured case file prepared",
        completed: Boolean(caseRow.prepared_summary_json) || entries.length > 0,
        active: docs.length > 0 && !caseRow.prepared_summary_json,
        detail: caseRow.prepared_summary_at
          ? "Organisational summary prepared from saved information"
          : "Generate an organisational summary when your records are ready",
        timestamp: caseRow.prepared_summary_at,
      },
      {
        step: 4,
        key: "patient_confirms",
        title: "Patient reviews and confirms information",
        completed: hasPatientConfirmedAnything,
        active: (docs.length > 0 || entries.length > 0) && !hasPatientConfirmedAnything,
        detail: hasPatientConfirmedAnything
          ? "Patient review recorded (note: patient confirmation is not clinical verification)"
          : "Review sections, correct details if needed, and confirm accuracy",
        timestamp: confirmations.find((c) => c.action === "CONFIRMED")?.createdAt ?? null,
      },
      {
        step: 5,
        key: "awaiting_human_review",
        title: "Awaiting authorised human review",
        completed: caseRow.human_review_status === "COMPLETED",
        active: caseRow.human_review_status === "AWAITING_REVIEW",
        detail:
          caseRow.human_review_status === "AWAITING_REVIEW"
            ? "Submitted for CareGo authorised reviewer assessment"
            : "Human review queue is only entered after patient confirmation",
        timestamp: caseRow.patient_approved_at,
      },
      {
        step: 6,
        key: "human_review_completed",
        title: "Human review completed",
        completed: caseRow.human_review_status === "COMPLETED",
        active: false,
        detail:
          caseRow.human_review_status === "COMPLETED" && caseRow.human_reviewed_by
            ? `Reviewed by ${caseRow.human_reviewed_by}${caseRow.human_reviewer_qualification ? ` (${caseRow.human_reviewer_qualification})` : ""}`
            : "Human review is not yet available or not yet completed.",
        timestamp: caseRow.human_reviewed_at,
      },
      {
        step: 7,
        key: "hospital_sharing",
        title: "Patient authorises sharing with selected hospitals",
        completed: activeGrants.length > 0,
        active: activeGrants.length === 0 && hasPatientConfirmedAnything,
        detail:
          activeGrants.length > 0
            ? `Explicit consent active for ${activeGrants.length} hospital${activeGrants.length === 1 ? "" : "s"}`
            : "No hospitals have been authorised yet",
        timestamp: activeGrants[0]?.grantedAt ?? null,
      },
    ];

    return {
      isEmptyCase,
      timelineEventTypes: CASE_TIMELINE_EVENT_TYPES,
      caseFile: {
        id: caseRow.id,
        status: caseRow.status,
        headerStatus,
        aiExtractionStatus: caseRow.ai_extraction_status,
        extractionImplemented: false,
        extractionCapabilityNotice:
          "Automated PDF/image text extraction is not yet implemented. Uploaded files remain attached unmodified alongside your patient-reported history and manual timeline entries.",
        patientVerifiedExtraction: Boolean(caseRow.patient_verified_extraction),
        humanReviewStatus: caseRow.human_review_status,
        humanReviewAvailable: true,
        humanReviewAvailabilityNotice:
          caseRow.human_review_status === "COMPLETED"
            ? "Authorised reviewer assessment has been recorded."
            : "Human review is not yet available in self-service mode; your case awaits an authorised CareGo reviewer once submitted.",
        humanReviewedBy: caseRow.human_reviewed_by,
        humanReviewerQualification: caseRow.human_reviewer_qualification,
        humanReviewedAt: caseRow.human_reviewed_at,
        humanReviewNotes: caseRow.human_review_notes,
        patientApprovedAt: caseRow.patient_approved_at,
        sharingConsentGranted: activeGrants.length > 0 || Boolean(caseRow.sharing_consent_granted),
        sharingConsentAt: activeGrants[0]?.grantedAt ?? caseRow.sharing_consent_at,
        previousTreatmentNotes: caseRow.previous_treatment_notes,
        questionsOrConcerns: caseRow.concerned_treatment_notes,
        updatedAt: caseRow.updated_at,
      },
      sections: {
        medicalBackground: {
          conditions: profile.medicalBackground.conditions,
          surgeriesAndHistory,
          familyHistory,
          allergiesStatus: profile.medicalBackground.allergiesStatus,
          medicationsStatus: profile.medicalBackground.medicationsStatus,
          conditionsStatus: profile.medicalBackground.conditionsStatus,
          confirmation: latestConfirmationFor("MEDICAL_BACKGROUND"),
        },
        medications: {
          items: profile.medicalBackground.medications,
          status: profile.medicalBackground.medicationsStatus,
          confirmation: latestConfirmationFor("MEDICATIONS"),
        },
        allergies: {
          items: profile.medicalBackground.allergies,
          status: profile.medicalBackground.allergiesStatus,
          confirmation: latestConfirmationFor("ALLERGIES"),
        },
        reports: {
          documents: docs,
          groupedByCategory,
          confirmation: latestConfirmationFor("REPORTS"),
        },
        treatmentInfo: {
          interests: profile.treatmentInterests,
          previousTreatmentNotes: caseRow.previous_treatment_notes,
          questionsOrConcerns: caseRow.concerned_treatment_notes,
          confirmation: latestConfirmationFor("TREATMENT_INFO"),
        },
        clinicalFindings: {
          extractedFindings,
          missingInformation,
          conflictingInformation,
        },
      },
      timeline,
      confirmationsHistory: confirmations,
      workflowStages,
      generatedSummary,
      sharingGrants: grants,
    };
  }
}
