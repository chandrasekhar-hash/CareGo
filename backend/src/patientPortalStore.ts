import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PublicAuthUser } from "./authStore.ts";

export type JourneyStageStatus =
  | "Not started"
  | "In progress"
  | "Awaiting patient"
  | "Awaiting CareGo review"
  | "Awaiting hospital response"
  | "Completed"
  | "Not applicable";

export interface PatientJourneyStage {
  number: number;
  key: string;
  title: string;
  status: JourneyStageStatus;
  completedAt: string | null;
  pendingAction: string | null;
}

export interface PatientNextAction {
  key: string;
  title: string;
  explanation: string;
  whyNeeded: string;
  ctaLabel: string;
  targetPath: string;
}

export interface PatientDocumentRecord {
  id: string;
  fileName: string;
  documentType: string;
  status: "UPLOADED" | "AWAITING_REVIEW" | "ORGANISED" | "MISSING_INFO";
  missingInfoNote: string | null;
  uploadedAt: string;
  organisedAt: string | null;
}

export interface PatientCaseFileRecord {
  id: string;
  patientUserId: string;
  status:
    | "NOT_STARTED"
    | "IN_PREPARATION"
    | "AWAITING_HUMAN_REVIEW"
    | "AWAITING_PATIENT_APPROVAL"
    | "APPROVED";
  aiExtractionStatus: "NOT_STARTED" | "EXTRACTED" | "NEEDS_CORRECTION";
  patientVerifiedExtraction: boolean;
  humanReviewStatus: "NOT_STARTED" | "AWAITING_REVIEW" | "COMPLETED";
  humanReviewedBy: string | null;
  humanReviewedAt: string | null;
  patientApprovedAt: string | null;
  sharingConsentGranted: boolean;
  sharingConsentAt: string | null;
  updatedAt: string;
}

export interface PatientHospitalInquiryRecord {
  id: string;
  hospitalId: string | null;
  hospitalName: string;
  exploredAt: string;
  inquirySubmittedAt: string | null;
  consentSharedAt: string | null;
  status:
    | "EXPLORED"
    | "INQUIRY_SUBMITTED"
    | "AWAITING_HOSPITAL_RESPONSE"
    | "RESPONDED"
    | "SELECTED";
  responseSummary: string | null;
  respondedAt: string | null;
  updatedAt: string;
}

export interface PatientQuotationRecord {
  id: string;
  inquiryId: string | null;
  hospitalName: string;
  amountMin: number | null;
  amountMax: number | null;
  currency: string;
  quotedAt: string;
  validUntil: string | null;
  includedServices: string[];
  excludedServices: string[];
  status: "PENDING" | "RECEIVED" | "SELECTED" | "DECLINED";
}

export interface PatientIndicativeEstimateRecord {
  id: string;
  treatmentName: string;
  homeCountry: string;
  destinationCountry: string;
  estimatedMin: number;
  estimatedMax: number;
  currency: string;
  sourceLabel: string;
  confidenceLevel: string;
  estimatedAt: string;
}

export interface PatientAppointmentRecord {
  id: string;
  providerName: string;
  appointmentType: string;
  scheduledAt: string;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  confirmedAt: string | null;
}

export interface PatientMessageRecord {
  id: string;
  conversationSubject: string;
  senderName: string;
  senderRole: string;
  bodyPreview: string;
  isUnread: boolean;
  sentAt: string;
}

export interface PatientJourneyEventRecord {
  id: string;
  eventType: string;
  title: string;
  description: string;
  statusTone: "teal" | "orange" | "neutral";
  createdAt: string;
}

export interface PatientProfileDetails {
  preferredLanguage: string | null;
  dateOfBirth: string | null;
  allergies: string | null;
  medications: string | null;
  medicalHistory: string | null;
  emergencyContact: string | null;
  enquirySummary: string | null;
  enquirySubmittedAt: string | null;
  travelCoordinatedAt: string | null;
  followUpCoordinatedAt: string | null;
  updatedAt: string | null;
}

export interface PatientOverviewPayload {
  authorizedRole: "PATIENT";
  dataSource: "sqlite-patient-records";
  user: PublicAuthUser;
  profile: PatientProfileDetails;
  onboarding?: {
    completedAt: string | null;
    currentStep: number;
  };
  profileCompletion: {
    percentage: number;
    completedFields: number;
    totalFields: number;
    missingFields: string[];
  };
  nextAction: PatientNextAction | null;
  journeyProgress: {
    completedStages: number;
    totalStages: number;
    inProgressStages: number;
    stages: PatientJourneyStage[];
  };
  summaryCards: {
    medicalRecords: {
      uploadedCount: number;
      awaitingReviewCount: number;
      organisedCount: number;
      missingInfoCount: number;
    };
    caseFile: {
      caseId: string | null;
      statusLabel: string;
      humanReviewLabel: string;
      lastUpdatedAt: string | null;
    };
    hospitalResponses: {
      inquiriesSubmittedCount: number;
      responsesReceivedCount: number;
      pendingResponsesCount: number;
    };
    quotations: {
      receivedCount: number;
      pendingCount: number;
      selectedCount: number;
    };
  };
  caseFilePreview: {
    id: string | null;
    preparationStatus: string;
    organisedDocumentCount: number;
    aiExtractionStatus: string;
    patientVerifiedExtraction: boolean;
    humanVerificationStatus: string;
    humanReviewedBy: string | null;
    humanReviewedAt: string | null;
    sharingConsentGranted: boolean;
    lastUpdatedAt: string | null;
  };
  hospitalActivity: {
    exploredCount: number;
    inquiriesSubmittedCount: number;
    authorizedSharingCount: number;
    responsesReceivedCount: number;
    pendingResponsesCount: number;
    items: PatientHospitalInquiryRecord[];
  };
  treatmentEstimates: {
    indicativeEstimates: PatientIndicativeEstimateRecord[];
    hospitalQuotations: PatientQuotationRecord[];
  };
  recentActivity: PatientJourneyEventRecord[];
  upcomingAppointments: PatientAppointmentRecord[];
  messages: {
    unreadCount: number;
    latestConversation: PatientMessageRecord | null;
    conversations: PatientMessageRecord[];
  };
  notifications: Array<{
    id: string;
    title: string;
    detail: string;
    time: string;
    targetPath: string;
  }>;
}

function splitServiceLines(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/\n|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatCaseStatusLabel(caseFile: PatientCaseFileRecord | null): string {
  if (!caseFile || caseFile.status === "NOT_STARTED") return "Not started";
  if (caseFile.status === "IN_PREPARATION") return "In preparation";
  if (caseFile.status === "AWAITING_HUMAN_REVIEW") return "Awaiting human review";
  if (caseFile.status === "AWAITING_PATIENT_APPROVAL") return "Awaiting patient approval";
  return "Approved";
}

function formatHumanReviewLabel(caseFile: PatientCaseFileRecord | null): string {
  if (!caseFile || caseFile.humanReviewStatus === "NOT_STARTED") return "Not started";
  if (caseFile.humanReviewStatus === "AWAITING_REVIEW") return "Awaiting CareGo review";
  return "Completed by reviewer";
}

function formatAiExtractionLabel(caseFile: PatientCaseFileRecord | null): string {
  if (!caseFile || caseFile.aiExtractionStatus === "NOT_STARTED") return "Not started";
  if (caseFile.aiExtractionStatus === "NEEDS_CORRECTION") {
    return "Needs correction (AI-assisted draft)";
  }
  return caseFile.patientVerifiedExtraction
    ? "Extracted & verified by patient"
    : "Extracted (AI-assisted · awaiting patient check)";
}

/**
 * Pure patient-owned workflow store reading and persisting strictly per-patient records
 * keyed by authenticated `patient_user_id`. Never mixes synthetic data with real patient rows.
 */
export class PatientPortalStore {
  private db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  upsertProfile(
    patientUserId: string,
    input: Partial<{
      preferredLanguage: string | null;
      dateOfBirth: string | null;
      allergies: string | null;
      medications: string | null;
      medicalHistory: string | null;
      emergencyContact: string | null;
      enquirySummary: string | null;
      enquirySubmittedAt: string | null;
      travelCoordinatedAt: string | null;
      followUpCoordinatedAt: string | null;
    }>,
  ): void {
    const now = new Date().toISOString();
    const existing = this.getProfile(patientUserId);

    if (!existing.updatedAt) {
      this.db
        .prepare(
          `INSERT INTO patient_profiles (
            user_id, preferred_language, date_of_birth, allergies, medications,
            medical_history, emergency_contact, enquiry_summary, enquiry_submitted_at,
            travel_coordinated_at, follow_up_coordinated_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          patientUserId,
          input.preferredLanguage ?? null,
          input.dateOfBirth ?? null,
          input.allergies ?? null,
          input.medications ?? null,
          input.medicalHistory ?? null,
          input.emergencyContact ?? null,
          input.enquirySummary ?? null,
          input.enquirySubmittedAt ?? null,
          input.travelCoordinatedAt ?? null,
          input.followUpCoordinatedAt ?? null,
          now,
        );
      return;
    }

    this.db
      .prepare(
        `UPDATE patient_profiles
         SET preferred_language = ?, date_of_birth = ?, allergies = ?, medications = ?,
             medical_history = ?, emergency_contact = ?, enquiry_summary = ?,
             enquiry_submitted_at = ?, travel_coordinated_at = ?, follow_up_coordinated_at = ?,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        input.preferredLanguage !== undefined ? input.preferredLanguage : existing.preferredLanguage,
        input.dateOfBirth !== undefined ? input.dateOfBirth : existing.dateOfBirth,
        input.allergies !== undefined ? input.allergies : existing.allergies,
        input.medications !== undefined ? input.medications : existing.medications,
        input.medicalHistory !== undefined ? input.medicalHistory : existing.medicalHistory,
        input.emergencyContact !== undefined ? input.emergencyContact : existing.emergencyContact,
        input.enquirySummary !== undefined ? input.enquirySummary : existing.enquirySummary,
        input.enquirySubmittedAt !== undefined
          ? input.enquirySubmittedAt
          : existing.enquirySubmittedAt,
        input.travelCoordinatedAt !== undefined
          ? input.travelCoordinatedAt
          : existing.travelCoordinatedAt,
        input.followUpCoordinatedAt !== undefined
          ? input.followUpCoordinatedAt
          : existing.followUpCoordinatedAt,
        now,
        patientUserId,
      );
  }

  getProfile(patientUserId: string): PatientProfileDetails {
    const row = this.db
      .prepare("SELECT * FROM patient_profiles WHERE user_id = ? LIMIT 1")
      .get(patientUserId) as
      | {
          preferred_language: string | null;
          date_of_birth: string | null;
          allergies: string | null;
          medications: string | null;
          medical_history: string | null;
          emergency_contact: string | null;
          enquiry_summary: string | null;
          enquiry_submitted_at: string | null;
          travel_coordinated_at: string | null;
          follow_up_coordinated_at: string | null;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return {
        preferredLanguage: null,
        dateOfBirth: null,
        allergies: null,
        medications: null,
        medicalHistory: null,
        emergencyContact: null,
        enquirySummary: null,
        enquirySubmittedAt: null,
        travelCoordinatedAt: null,
        followUpCoordinatedAt: null,
        updatedAt: null,
      };
    }

    return {
      preferredLanguage: row.preferred_language,
      dateOfBirth: row.date_of_birth,
      allergies: row.allergies,
      medications: row.medications,
      medicalHistory: row.medical_history,
      emergencyContact: row.emergency_contact,
      enquirySummary: row.enquiry_summary,
      enquirySubmittedAt: row.enquiry_submitted_at,
      travelCoordinatedAt: row.travel_coordinated_at,
      followUpCoordinatedAt: row.follow_up_coordinated_at,
      updatedAt: row.updated_at,
    };
  }

  addDocument(input: {
    patientUserId: string;
    fileName: string;
    documentType: string;
    status: PatientDocumentRecord["status"];
    missingInfoNote?: string | null;
    uploadedAt?: string;
    organisedAt?: string | null;
  }): PatientDocumentRecord {
    const id = crypto.randomUUID();
    const uploadedAt = input.uploadedAt ?? new Date().toISOString();
    const organisedAt =
      input.organisedAt !== undefined
        ? input.organisedAt
        : input.status === "ORGANISED"
          ? uploadedAt
          : null;

    this.db
      .prepare(
        `INSERT INTO patient_documents (id, patient_user_id, file_name, document_type, status, missing_info_note, uploaded_at, organised_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.fileName,
        input.documentType,
        input.status,
        input.missingInfoNote ?? null,
        uploadedAt,
        organisedAt,
      );

    return {
      id,
      fileName: input.fileName,
      documentType: input.documentType,
      status: input.status,
      missingInfoNote: input.missingInfoNote ?? null,
      uploadedAt,
      organisedAt,
    };
  }

  listDocuments(patientUserId: string): PatientDocumentRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_documents WHERE patient_user_id = ? ORDER BY uploaded_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      file_name: string;
      document_type: string;
      status: PatientDocumentRecord["status"];
      missing_info_note: string | null;
      uploaded_at: string;
      organised_at: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      fileName: row.file_name,
      documentType: row.document_type,
      status: row.status,
      missingInfoNote: row.missing_info_note,
      uploadedAt: row.uploaded_at,
      organisedAt: row.organised_at,
    }));
  }

  upsertCaseFile(input: {
    patientUserId: string;
    status: PatientCaseFileRecord["status"];
    aiExtractionStatus: PatientCaseFileRecord["aiExtractionStatus"];
    patientVerifiedExtraction?: boolean;
    humanReviewStatus: PatientCaseFileRecord["humanReviewStatus"];
    humanReviewedBy?: string | null;
    humanReviewedAt?: string | null;
    patientApprovedAt?: string | null;
    sharingConsentGranted?: boolean;
    sharingConsentAt?: string | null;
  }): PatientCaseFileRecord {
    const existing = this.getCaseFileForPatient(input.patientUserId);
    const id = existing?.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO patient_case_files (
            id, patient_user_id, status, ai_extraction_status, patient_verified_extraction,
            human_review_status, human_reviewed_by, human_reviewed_at, patient_approved_at,
            sharing_consent_granted, sharing_consent_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.patientUserId,
          input.status,
          input.aiExtractionStatus,
          input.patientVerifiedExtraction ? 1 : 0,
          input.humanReviewStatus,
          input.humanReviewedBy ?? null,
          input.humanReviewedAt ?? null,
          input.patientApprovedAt ?? null,
          input.sharingConsentGranted ? 1 : 0,
          input.sharingConsentAt ?? null,
          now,
        );
    } else {
      this.db
        .prepare(
          `UPDATE patient_case_files
           SET status = ?, ai_extraction_status = ?, patient_verified_extraction = ?,
               human_review_status = ?, human_reviewed_by = ?, human_reviewed_at = ?,
               patient_approved_at = ?, sharing_consent_granted = ?, sharing_consent_at = ?, updated_at = ?
           WHERE id = ? AND patient_user_id = ?`,
        )
        .run(
          input.status,
          input.aiExtractionStatus,
          input.patientVerifiedExtraction ? 1 : 0,
          input.humanReviewStatus,
          input.humanReviewedBy ?? null,
          input.humanReviewedAt ?? null,
          input.patientApprovedAt ?? null,
          input.sharingConsentGranted ? 1 : 0,
          input.sharingConsentAt ?? null,
          now,
          id,
          input.patientUserId,
        );
    }

    return this.getCaseFileForPatient(input.patientUserId)!;
  }

  getCaseFileForPatient(patientUserId: string): PatientCaseFileRecord | null {
    const row = this.db
      .prepare("SELECT * FROM patient_case_files WHERE patient_user_id = ? LIMIT 1")
      .get(patientUserId) as
      | {
          id: string;
          patient_user_id: string;
          status: PatientCaseFileRecord["status"];
          ai_extraction_status: PatientCaseFileRecord["aiExtractionStatus"];
          patient_verified_extraction: number;
          human_review_status: PatientCaseFileRecord["humanReviewStatus"];
          human_reviewed_by: string | null;
          human_reviewed_at: string | null;
          patient_approved_at: string | null;
          sharing_consent_granted: number;
          sharing_consent_at: string | null;
          updated_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      patientUserId: row.patient_user_id,
      status: row.status,
      aiExtractionStatus: row.ai_extraction_status,
      patientVerifiedExtraction: Boolean(row.patient_verified_extraction),
      humanReviewStatus: row.human_review_status,
      humanReviewedBy: row.human_reviewed_by,
      humanReviewedAt: row.human_reviewed_at,
      patientApprovedAt: row.patient_approved_at,
      sharingConsentGranted: Boolean(row.sharing_consent_granted),
      sharingConsentAt: row.sharing_consent_at,
      updatedAt: row.updated_at,
    };
  }

  /** Strict ownership lookup by case ID to verify unauthorized cross-patient ID access returns null/403. */
  getCaseFileById(caseId: string): PatientCaseFileRecord | null {
    const row = this.db
      .prepare("SELECT * FROM patient_case_files WHERE id = ? LIMIT 1")
      .get(caseId) as
      | {
          id: string;
          patient_user_id: string;
          status: PatientCaseFileRecord["status"];
          ai_extraction_status: PatientCaseFileRecord["aiExtractionStatus"];
          patient_verified_extraction: number;
          human_review_status: PatientCaseFileRecord["humanReviewStatus"];
          human_reviewed_by: string | null;
          human_reviewed_at: string | null;
          patient_approved_at: string | null;
          sharing_consent_granted: number;
          sharing_consent_at: string | null;
          updated_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      patientUserId: row.patient_user_id,
      status: row.status,
      aiExtractionStatus: row.ai_extraction_status,
      patientVerifiedExtraction: Boolean(row.patient_verified_extraction),
      humanReviewStatus: row.human_review_status,
      humanReviewedBy: row.human_reviewed_by,
      humanReviewedAt: row.human_reviewed_at,
      patientApprovedAt: row.patient_approved_at,
      sharingConsentGranted: Boolean(row.sharing_consent_granted),
      sharingConsentAt: row.sharing_consent_at,
      updatedAt: row.updated_at,
    };
  }

  addHospitalInquiry(input: {
    patientUserId: string;
    hospitalId?: string | null;
    hospitalName: string;
    status: PatientHospitalInquiryRecord["status"];
    exploredAt?: string;
    inquirySubmittedAt?: string | null;
    consentSharedAt?: string | null;
    responseSummary?: string | null;
    respondedAt?: string | null;
  }): PatientHospitalInquiryRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const exploredAt = input.exploredAt ?? now;

    this.db
      .prepare(
        `INSERT INTO patient_hospital_inquiries (
          id, patient_user_id, hospital_id, hospital_name, explored_at,
          inquiry_submitted_at, consent_shared_at, status, response_summary, responded_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.hospitalId ?? null,
        input.hospitalName,
        exploredAt,
        input.inquirySubmittedAt ?? null,
        input.consentSharedAt ?? null,
        input.status,
        input.responseSummary ?? null,
        input.respondedAt ?? null,
        now,
      );

    return this.listHospitalInquiries(input.patientUserId).find((item) => item.id === id)!;
  }

  listHospitalInquiries(patientUserId: string): PatientHospitalInquiryRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_hospital_inquiries WHERE patient_user_id = ? ORDER BY updated_at DESC",
      )
      .all(patientUserId) as Array<{
      id: string;
      hospital_id: string | null;
      hospital_name: string;
      explored_at: string;
      inquiry_submitted_at: string | null;
      consent_shared_at: string | null;
      status: PatientHospitalInquiryRecord["status"];
      response_summary: string | null;
      responded_at: string | null;
      updated_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      hospitalId: row.hospital_id,
      hospitalName: row.hospital_name,
      exploredAt: row.explored_at,
      inquirySubmittedAt: row.inquiry_submitted_at,
      consentSharedAt: row.consent_shared_at,
      status: row.status,
      responseSummary: row.response_summary,
      respondedAt: row.responded_at,
      updatedAt: row.updated_at,
    }));
  }

  addQuotation(input: {
    patientUserId: string;
    inquiryId?: string | null;
    hospitalName: string;
    amountMin?: number | null;
    amountMax?: number | null;
    currency: string;
    quotedAt?: string;
    validUntil?: string | null;
    includedServices?: string[];
    excludedServices?: string[];
    status: PatientQuotationRecord["status"];
  }): PatientQuotationRecord {
    const id = crypto.randomUUID();
    const quotedAt = input.quotedAt ?? new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO patient_quotations (
          id, patient_user_id, inquiry_id, hospital_name, amount_min, amount_max,
          currency, quoted_at, valid_until, included_services, excluded_services, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.inquiryId ?? null,
        input.hospitalName,
        input.amountMin ?? null,
        input.amountMax ?? null,
        input.currency,
        quotedAt,
        input.validUntil ?? null,
        input.includedServices?.join("\n") ?? null,
        input.excludedServices?.join("\n") ?? null,
        input.status,
      );

    return this.listQuotations(input.patientUserId).find((q) => q.id === id)!;
  }

  listQuotations(patientUserId: string): PatientQuotationRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_quotations WHERE patient_user_id = ? ORDER BY quoted_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      inquiry_id: string | null;
      hospital_name: string;
      amount_min: number | null;
      amount_max: number | null;
      currency: string;
      quoted_at: string;
      valid_until: string | null;
      included_services: string | null;
      excluded_services: string | null;
      status: PatientQuotationRecord["status"];
    }>;

    return rows.map((row) => ({
      id: row.id,
      inquiryId: row.inquiry_id,
      hospitalName: row.hospital_name,
      amountMin: row.amount_min,
      amountMax: row.amount_max,
      currency: row.currency,
      quotedAt: row.quoted_at,
      validUntil: row.valid_until,
      includedServices: splitServiceLines(row.included_services),
      excludedServices: splitServiceLines(row.excluded_services),
      status: row.status,
    }));
  }

  addIndicativeEstimate(input: {
    patientUserId: string;
    treatmentName: string;
    homeCountry: string;
    destinationCountry: string;
    estimatedMin: number;
    estimatedMax: number;
    currency: string;
    sourceLabel: string;
    confidenceLevel: string;
    estimatedAt?: string;
  }): PatientIndicativeEstimateRecord {
    const id = crypto.randomUUID();
    const estimatedAt = input.estimatedAt ?? new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_indicative_estimates (
          id, patient_user_id, treatment_name, home_country, destination_country,
          estimated_min, estimated_max, currency, source_label, confidence_level, estimated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.treatmentName,
        input.homeCountry,
        input.destinationCountry,
        input.estimatedMin,
        input.estimatedMax,
        input.currency,
        input.sourceLabel,
        input.confidenceLevel,
        estimatedAt,
      );

    return this.listIndicativeEstimates(input.patientUserId).find((e) => e.id === id)!;
  }

  listIndicativeEstimates(patientUserId: string): PatientIndicativeEstimateRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_indicative_estimates WHERE patient_user_id = ? ORDER BY estimated_at DESC",
      )
      .all(patientUserId) as Array<{
      id: string;
      treatment_name: string;
      home_country: string;
      destination_country: string;
      estimated_min: number;
      estimated_max: number;
      currency: string;
      source_label: string;
      confidence_level: string;
      estimated_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      treatmentName: row.treatment_name,
      homeCountry: row.home_country,
      destinationCountry: row.destination_country,
      estimatedMin: row.estimated_min,
      estimatedMax: row.estimated_max,
      currency: row.currency,
      sourceLabel: row.source_label,
      confidenceLevel: row.confidence_level,
      estimatedAt: row.estimated_at,
    }));
  }

  addAppointment(input: {
    patientUserId: string;
    providerName: string;
    appointmentType: string;
    scheduledAt: string;
    status: PatientAppointmentRecord["status"];
    confirmedAt?: string | null;
  }): PatientAppointmentRecord {
    const id = crypto.randomUUID();
    const confirmedAt =
      input.confirmedAt !== undefined
        ? input.confirmedAt
        : input.status === "CONFIRMED"
          ? new Date().toISOString()
          : null;

    this.db
      .prepare(
        `INSERT INTO patient_appointments (id, patient_user_id, provider_name, appointment_type, scheduled_at, status, confirmed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.providerName,
        input.appointmentType,
        input.scheduledAt,
        input.status,
        confirmedAt,
      );

    return {
      id,
      providerName: input.providerName,
      appointmentType: input.appointmentType,
      scheduledAt: input.scheduledAt,
      status: input.status,
      confirmedAt,
    };
  }

  listAppointments(patientUserId: string): PatientAppointmentRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_appointments WHERE patient_user_id = ? ORDER BY scheduled_at ASC",
      )
      .all(patientUserId) as Array<{
      id: string;
      provider_name: string;
      appointment_type: string;
      scheduled_at: string;
      status: PatientAppointmentRecord["status"];
      confirmed_at: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      providerName: row.provider_name,
      appointmentType: row.appointment_type,
      scheduledAt: row.scheduled_at,
      status: row.status,
      confirmedAt: row.confirmed_at,
    }));
  }

  addMessage(input: {
    patientUserId: string;
    conversationSubject: string;
    senderName: string;
    senderRole: string;
    bodyPreview: string;
    isUnread?: boolean;
    sentAt?: string;
  }): PatientMessageRecord {
    const id = crypto.randomUUID();
    const sentAt = input.sentAt ?? new Date().toISOString();
    const isUnread = input.isUnread !== false;

    this.db
      .prepare(
        `INSERT INTO patient_messages (id, patient_user_id, conversation_subject, sender_name, sender_role, body_preview, is_unread, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.conversationSubject,
        input.senderName,
        input.senderRole,
        input.bodyPreview,
        isUnread ? 1 : 0,
        sentAt,
      );

    return {
      id,
      conversationSubject: input.conversationSubject,
      senderName: input.senderName,
      senderRole: input.senderRole,
      bodyPreview: input.bodyPreview,
      isUnread,
      sentAt,
    };
  }

  listMessages(patientUserId: string): PatientMessageRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM patient_messages WHERE patient_user_id = ? ORDER BY sent_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      conversation_subject: string;
      sender_name: string;
      sender_role: string;
      body_preview: string;
      is_unread: number;
      sent_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      conversationSubject: row.conversation_subject,
      senderName: row.sender_name,
      senderRole: row.sender_role,
      bodyPreview: row.body_preview,
      isUnread: Boolean(row.is_unread),
      sentAt: row.sent_at,
    }));
  }

  addJourneyEvent(input: {
    patientUserId: string;
    eventType: string;
    title: string;
    description: string;
    statusTone?: "teal" | "orange" | "neutral";
    createdAt?: string;
  }): PatientJourneyEventRecord {
    const id = crypto.randomUUID();
    const createdAt = input.createdAt ?? new Date().toISOString();
    const statusTone = input.statusTone ?? "teal";

    this.db
      .prepare(
        `INSERT INTO patient_journey_events (id, patient_user_id, event_type, title, description, status_tone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.patientUserId, input.eventType, input.title, input.description, statusTone, createdAt);

    return {
      id,
      eventType: input.eventType,
      title: input.title,
      description: input.description,
      statusTone,
      createdAt,
    };
  }

  listJourneyEvents(patientUserId: string): PatientJourneyEventRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM patient_journey_events WHERE patient_user_id = ? ORDER BY created_at DESC LIMIT 20",
      )
      .all(patientUserId) as Array<{
      id: string;
      event_type: string;
      title: string;
      description: string;
      status_tone: "teal" | "orange" | "neutral";
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      eventType: row.event_type,
      title: row.title,
      description: row.description,
      statusTone: row.status_tone,
      createdAt: row.created_at,
    }));
  }

  /** Compute complete patient-specific dashboard overview strictly from authenticated user's records. */
  getPatientOverview(user: PublicAuthUser): PatientOverviewPayload {
    const profile = this.getProfile(user.id);
    const docs = this.listDocuments(user.id);
    const caseFile = this.getCaseFileForPatient(user.id);
    const inquiries = this.listHospitalInquiries(user.id);
    const quotations = this.listQuotations(user.id);
    const estimates = this.listIndicativeEstimates(user.id);
    const allAppointments = this.listAppointments(user.id);
    const confirmedAppointments = allAppointments.filter((a) => a.status === "CONFIRMED");
    const requestedAppointments = allAppointments.filter((a) => a.status === "REQUESTED");
    const messages = this.listMessages(user.id);
    const events = this.listJourneyEvents(user.id);

    const emergencyContactCountRow = this.db
      .prepare("SELECT COUNT(*) AS total FROM patient_emergency_contacts WHERE patient_user_id = ?")
      .get(user.id) as { total: number } | undefined;
    const hasStructuredEmergencyContact = Number(emergencyContactCountRow?.total || 0) > 0;

    const onboardingRow = this.db
      .prepare("SELECT onboarding_step, onboarding_completed_at FROM patient_profiles WHERE user_id = ? LIMIT 1")
      .get(user.id) as { onboarding_step: number | null; onboarding_completed_at: string | null } | undefined;

    // Real field-level profile completion
    const profileFields: Array<[string, string | null | undefined]> = [
      ["Full name", user.fullName],
      ["Email address", user.email],
      ["Country", user.country],
      ["Phone number", user.phone],
      ["Preferred language", profile.preferredLanguage],
      ["Date of birth", profile.dateOfBirth],
      [
        "Emergency contact",
        hasStructuredEmergencyContact ? "structured-contact" : profile.emergencyContact,
      ],
    ];
    const missingFields = profileFields
      .filter(([, val]) => !val || !val.trim())
      .map(([label]) => label);
    const completedFields = profileFields.length - missingFields.length;
    const profilePercentage = Math.round((completedFields / profileFields.length) * 100);

    // Document metrics
    const awaitingDocsCount = docs.filter(
      (d) => d.status === "UPLOADED" || d.status === "AWAITING_REVIEW" || d.status === "MISSING_INFO",
    ).length;
    const organisedDocsCount = docs.filter((d) => d.status === "ORGANISED").length;
    const missingInfoDocs = docs.filter((d) => d.status === "MISSING_INFO");

    // Hospital inquiry & quotation metrics
    const submittedInquiries = inquiries.filter((i) => i.status !== "EXPLORED");
    const responsesReceived = inquiries.filter(
      (i) => i.status === "RESPONDED" || i.status === "SELECTED",
    );
    const pendingInquiries = inquiries.filter(
      (i) => i.status === "INQUIRY_SUBMITTED" || i.status === "AWAITING_HOSPITAL_RESPONSE",
    );
    const authorizedSharingCount = inquiries.filter((i) => Boolean(i.consentSharedAt)).length;

    const receivedQuotations = quotations.filter(
      (q) => q.status === "RECEIVED" || q.status === "SELECTED",
    );
    const pendingQuotations = quotations.filter((q) => q.status === "PENDING");
    const selectedQuotations = quotations.filter((q) => q.status === "SELECTED");
    const selectedHospitals = inquiries.filter((i) => i.status === "SELECTED");

    // Priority Next Action derived strictly from current workflow state
    let nextAction: PatientNextAction | null = null;
    if (missingFields.length > 0) {
      nextAction = {
        key: "complete_profile",
        title: "Complete your patient profile",
        explanation: `Add ${missingFields.slice(0, 3).join(", ").toLowerCase()}${missingFields.length > 3 ? " and remaining details" : ""} so hospital teams can coordinate smoothly.`,
        whyNeeded: "Verified contact, language, and emergency details are required before sharing a case with hospitals.",
        ctaLabel: "Complete Profile",
        targetPath: "/patient/profile",
      };
    } else if (!profile.enquirySubmittedAt) {
      nextAction = {
        key: "submit_enquiry",
        title: "Submit a medical enquiry",
        explanation: "Share the treatment or condition you are exploring in India so your case workflow can begin.",
        whyNeeded: "Your medical enquiry defines the clinical specialty and hospital criteria for your coordination.",
        ctaLabel: "Submit Medical Enquiry",
        targetPath: "/contact",
      };
    } else if (docs.length === 0) {
      nextAction = {
        key: "upload_records",
        title: "Upload medical records",
        explanation: "Upload discharge summaries, diagnostic scans, or clinician notes for CareGo to organise.",
        whyNeeded: "Hospitals need structured clinical reports before assessing suitability or preparing treatment quotations.",
        ctaLabel: "Upload Records",
        targetPath: "/patient/records",
      };
    } else if (missingInfoDocs.length > 0) {
      nextAction = {
        key: "complete_missing_doc_info",
        title: "Complete missing document information",
        explanation:
          missingInfoDocs[0].missingInfoNote ||
          `${missingInfoDocs[0].fileName} is missing required pages or metadata.`,
        whyNeeded: "Incomplete scans or undated reports delay clinical structuring and hospital review.",
        ctaLabel: "Update Records",
        targetPath: "/patient/records",
      };
    } else if (caseFile && caseFile.aiExtractionStatus === "EXTRACTED" && !caseFile.patientVerifiedExtraction) {
      nextAction = {
        key: "verify_extracted_info",
        title: "Verify extracted medical information",
        explanation: "Check the AI-assisted summary against your uploaded reports and confirm accuracy before human review.",
        whyNeeded: "CareGo requires patient confirmation that automated document summaries match your records.",
        ctaLabel: "Verify Information",
        targetPath: "/patient/case-file",
      };
    } else if (
      !caseFile ||
      caseFile.status === "NOT_STARTED" ||
      caseFile.status === "IN_PREPARATION"
    ) {
      nextAction = {
        key: "review_case_file",
        title: "Review your structured medical case file",
        explanation: "Your uploaded records are being organised into a structured case file.",
        whyNeeded: "Inspect your organised case file before submitting it for CareGo human verification.",
        ctaLabel: "Open Case File",
        targetPath: "/patient/case-file",
      };
    } else if (caseFile.humanReviewStatus === "COMPLETED" && !caseFile.patientApprovedAt) {
      nextAction = {
        key: "approve_case_file",
        title: "Review your structured medical case file",
        explanation: "Human review is complete. Inspect the reviewed case summary and approve it.",
        whyNeeded: "Your approval is required before your case can be shared with selected hospitals.",
        ctaLabel: "Review & Approve Case File",
        targetPath: "/patient/case-file",
      };
    } else if (!caseFile.sharingConsentGranted) {
      nextAction = {
        key: "grant_sharing_consent",
        title: "Provide consent for hospital sharing",
        explanation: "Authorise CareGo to share your approved case file only with hospitals you select.",
        whyNeeded: "CareGo never shares medical documents with third parties without your explicit consent.",
        ctaLabel: "Review Sharing Consent",
        targetPath: "/patient/settings",
      };
    } else if (inquiries.length === 0) {
      nextAction = {
        key: "explore_hospitals",
        title: "Explore hospitals",
        explanation: "Browse hospitals in India by city and specialty to shortlist providers for your inquiry.",
        whyNeeded: "Selecting hospitals lets CareGo transmit your consented case file for treatment evaluation.",
        ctaLabel: "Find Hospitals",
        targetPath: "/patient/hospitals",
      };
    } else if (responsesReceived.length > 0 && selectedHospitals.length === 0 && receivedQuotations.length === 0) {
      nextAction = {
        key: "review_hospital_response",
        title: "Review a hospital response",
        explanation: `${responsesReceived[0].hospitalName} has responded to your medical inquiry.`,
        whyNeeded: "Review clinician feedback and requested details before progressing to quotations.",
        ctaLabel: "View Hospital Response",
        targetPath: "/patient/hospitals",
      };
    } else if (receivedQuotations.length > 0 && selectedQuotations.length === 0) {
      nextAction = {
        key: "compare_quotations",
        title: "Compare received treatment quotations",
        explanation: `Compare ${receivedQuotations.length} hospital quotation${receivedQuotations.length === 1 ? "" : "s"} including included and excluded services.`,
        whyNeeded: "Comparing hospital inclusions and validity terms helps you choose a preferred hospital.",
        ctaLabel: "Compare Quotations",
        targetPath: "/patient/quotations",
      };
    } else if (requestedAppointments.length > 0) {
      nextAction = {
        key: "confirm_appointment",
        title: "Confirm a coordination appointment",
        explanation: `Confirm your requested ${requestedAppointments[0].appointmentType} with ${requestedAppointments[0].providerName}.`,
        whyNeeded: "Confirming a time locks in your coordination call or clinical consultation.",
        ctaLabel: "Confirm Appointment",
        targetPath: "/patient/journey",
      };
    }

    // 12 Workflow Stages calculated from real DB records
    const hasApprovedHospitalOrQuotation =
      selectedHospitals.length > 0 || selectedQuotations.length > 0;
    const hasAnyQuotationOrEstimate =
      receivedQuotations.length > 0 || pendingQuotations.length > 0 || estimates.length > 0;

    const stages: PatientJourneyStage[] = [
      {
        number: 1,
        key: "enquiry",
        title: "Enquiry submitted",
        status: profile.enquirySubmittedAt ? "Completed" : "Not started",
        completedAt: profile.enquirySubmittedAt,
        pendingAction: profile.enquirySubmittedAt ? null : "Submit a medical enquiry",
      },
      {
        number: 2,
        key: "profile",
        title: "Patient profile completed",
        status:
          profilePercentage === 100
            ? "Completed"
            : completedFields > 0
              ? "In progress"
              : "Not started",
        completedAt: profilePercentage === 100 ? profile.updatedAt : null,
        pendingAction:
          profilePercentage === 100
            ? null
            : `Missing ${missingFields.length} field${missingFields.length === 1 ? "" : "s"}`,
      },
      {
        number: 3,
        key: "records",
        title: "Medical records uploaded",
        status:
          docs.length === 0
            ? "Not started"
            : missingInfoDocs.length > 0
              ? "Awaiting patient"
              : "Completed",
        completedAt:
          docs.length > 0 && missingInfoDocs.length === 0 ? docs[docs.length - 1].uploadedAt : null,
        pendingAction:
          docs.length === 0
            ? "Upload medical records"
            : missingInfoDocs.length > 0
              ? "Complete missing document details"
              : null,
      },
      {
        number: 4,
        key: "case_prepared",
        title: "Structured medical case file prepared",
        status:
          !caseFile || caseFile.status === "NOT_STARTED"
            ? "Not started"
            : caseFile.status === "IN_PREPARATION"
              ? "In progress"
              : "Completed",
        completedAt:
          caseFile &&
          caseFile.status !== "NOT_STARTED" &&
          caseFile.status !== "IN_PREPARATION"
            ? caseFile.updatedAt
            : null,
        pendingAction:
          !caseFile || caseFile.status === "IN_PREPARATION" ? "Organising documents" : null,
      },
      {
        number: 5,
        key: "human_review",
        title: "Human review completed",
        status: !caseFile
          ? "Not started"
          : caseFile.humanReviewStatus === "COMPLETED"
            ? "Completed"
            : caseFile.humanReviewStatus === "AWAITING_REVIEW" ||
                caseFile.status === "AWAITING_HUMAN_REVIEW"
              ? "Awaiting CareGo review"
              : "Not started",
        completedAt: caseFile?.humanReviewedAt ?? null,
        pendingAction:
          caseFile?.humanReviewStatus === "AWAITING_REVIEW" ? "Awaiting CareGo reviewer" : null,
      },
      {
        number: 6,
        key: "patient_approval",
        title: "Patient reviews and approves the case file",
        status: caseFile?.patientApprovedAt
          ? "Completed"
          : caseFile &&
              (caseFile.humanReviewStatus === "COMPLETED" ||
                (caseFile.aiExtractionStatus === "EXTRACTED" && !caseFile.patientVerifiedExtraction))
            ? "Awaiting patient"
            : "Not started",
        completedAt: caseFile?.patientApprovedAt ?? null,
        pendingAction: caseFile?.patientApprovedAt
          ? null
          : caseFile?.humanReviewStatus === "COMPLETED"
            ? "Approve reviewed case file"
            : null,
      },
      {
        number: 7,
        key: "hospitals_and_consent",
        title: "Patient explores hospitals and grants sharing consent",
        status:
          caseFile?.sharingConsentGranted && inquiries.length > 0
            ? "Completed"
            : caseFile?.sharingConsentGranted || inquiries.length > 0
              ? "In progress"
              : caseFile?.patientApprovedAt
                ? "Awaiting patient"
                : "Not started",
        completedAt:
          caseFile?.sharingConsentGranted && inquiries.length > 0
            ? caseFile.sharingConsentAt
            : null,
        pendingAction: !caseFile?.sharingConsentGranted
          ? "Provide sharing consent"
          : inquiries.length === 0
            ? "Explore hospitals"
            : null,
      },
      {
        number: 8,
        key: "hospital_review",
        title: "Hospital reviews the authorised case",
        status:
          responsesReceived.length > 0
            ? "Completed"
            : pendingInquiries.length > 0
              ? "Awaiting hospital response"
              : "Not started",
        completedAt: responsesReceived[0]?.respondedAt ?? null,
        pendingAction:
          pendingInquiries.length > 0 && responsesReceived.length === 0
            ? "Awaiting hospital response"
            : null,
      },
      {
        number: 9,
        key: "estimates_or_quotes",
        title: "Treatment estimates or hospital quotations received",
        status:
          receivedQuotations.length > 0
            ? "Completed"
            : hasAnyQuotationOrEstimate
              ? "In progress"
              : "Not started",
        completedAt: receivedQuotations[0]?.quotedAt ?? null,
        pendingAction:
          pendingQuotations.length > 0 && receivedQuotations.length === 0
            ? "Quotation in preparation"
            : null,
      },
      {
        number: 10,
        key: "select_hospital",
        title: "Patient compares options and selects a hospital",
        status: hasApprovedHospitalOrQuotation
          ? "Completed"
          : receivedQuotations.length > 0
            ? "Awaiting patient"
            : "Not started",
        completedAt: hasApprovedHospitalOrQuotation ? new Date().toISOString() : null,
        pendingAction:
          !hasApprovedHospitalOrQuotation && receivedQuotations.length > 0
            ? "Compare quotations"
            : null,
      },
      {
        number: 11,
        key: "travel_coordination",
        title: "Treatment and travel coordination",
        status: profile.travelCoordinatedAt
          ? "Completed"
          : hasApprovedHospitalOrQuotation || confirmedAppointments.length > 0
            ? "In progress"
            : "Not started",
        completedAt: profile.travelCoordinatedAt,
        pendingAction:
          !profile.travelCoordinatedAt && requestedAppointments.length > 0
            ? "Confirm coordination appointment"
            : null,
      },
      {
        number: 12,
        key: "follow_up",
        title: "Follow-up coordination",
        status: profile.followUpCoordinatedAt
          ? "Completed"
          : profile.travelCoordinatedAt
            ? "In progress"
            : "Not applicable",
        completedAt: profile.followUpCoordinatedAt,
        pendingAction: null,
      },
    ];

    const completedStages = stages.filter((s) => s.status === "Completed").length;
    const inProgressStages = stages.filter(
      (s) =>
        s.status === "In progress" ||
        s.status === "Awaiting patient" ||
        s.status === "Awaiting CareGo review" ||
        s.status === "Awaiting hospital response",
    ).length;

    // Privacy-safe dashboard notifications (never exposes clinical diagnoses/labs)
    const unreadMessages = messages.filter((m) => m.isUnread);
    const notifications: PatientOverviewPayload["notifications"] = [];
    if (unreadMessages.length > 0) {
      notifications.push({
        id: "unread-msg",
        title: `${unreadMessages.length} unread message${unreadMessages.length === 1 ? "" : "s"}`,
        detail: "Open Messages to view coordinator or hospital updates.",
        time: unreadMessages[0].sentAt,
        targetPath: "/patient/messages",
      });
    }
    if (responsesReceived.length > 0) {
      notifications.push({
        id: "hosp-resp",
        title: "Hospital inquiry update",
        detail: `${responsesReceived.length} hospital response${responsesReceived.length === 1 ? "" : "s"} available.`,
        time: responsesReceived[0].respondedAt || responsesReceived[0].updatedAt,
        targetPath: "/patient/hospitals",
      });
    }
    if (receivedQuotations.length > 0) {
      notifications.push({
        id: "quote-recv",
        title: "Hospital quotation received",
        detail: `${receivedQuotations.length} treatment quotation${receivedQuotations.length === 1 ? "" : "s"} ready to compare.`,
        time: receivedQuotations[0].quotedAt,
        targetPath: "/patient/quotations",
      });
    }
    if (caseFile?.humanReviewStatus === "COMPLETED" && !caseFile.patientApprovedAt) {
      notifications.push({
        id: "case-ready",
        title: "Case file ready for review",
        detail: "CareGo human review has been completed for your case file.",
        time: caseFile.humanReviewedAt || caseFile.updatedAt,
        targetPath: "/patient/case-file",
      });
    }

    return {
      authorizedRole: "PATIENT",
      dataSource: "sqlite-patient-records",
      user,
      profile,
      onboarding: {
        completedAt: onboardingRow?.onboarding_completed_at ?? null,
        currentStep: Number(onboardingRow?.onboarding_step || 1),
      },
      profileCompletion: {
        percentage: profilePercentage,
        completedFields,
        totalFields: profileFields.length,
        missingFields,
      },
      nextAction,
      journeyProgress: {
        completedStages,
        totalStages: stages.length,
        inProgressStages,
        stages,
      },
      summaryCards: {
        medicalRecords: {
          uploadedCount: docs.length,
          awaitingReviewCount: awaitingDocsCount,
          organisedCount: organisedDocsCount,
          missingInfoCount: missingInfoDocs.length,
        },
        caseFile: {
          caseId: caseFile?.id ?? null,
          statusLabel: formatCaseStatusLabel(caseFile),
          humanReviewLabel: formatHumanReviewLabel(caseFile),
          lastUpdatedAt: caseFile?.updatedAt ?? null,
        },
        hospitalResponses: {
          inquiriesSubmittedCount: submittedInquiries.length,
          responsesReceivedCount: responsesReceived.length,
          pendingResponsesCount: pendingInquiries.length,
        },
        quotations: {
          receivedCount: receivedQuotations.length,
          pendingCount: pendingQuotations.length,
          selectedCount: selectedQuotations.length,
        },
      },
      caseFilePreview: {
        id: caseFile?.id ?? null,
        preparationStatus: formatCaseStatusLabel(caseFile),
        organisedDocumentCount: organisedDocsCount,
        aiExtractionStatus: formatAiExtractionLabel(caseFile),
        patientVerifiedExtraction: Boolean(caseFile?.patientVerifiedExtraction),
        humanVerificationStatus: formatHumanReviewLabel(caseFile),
        humanReviewedBy: caseFile?.humanReviewedBy ?? null,
        humanReviewedAt: caseFile?.humanReviewedAt ?? null,
        sharingConsentGranted: Boolean(caseFile?.sharingConsentGranted),
        lastUpdatedAt: caseFile?.updatedAt ?? null,
      },
      hospitalActivity: {
        exploredCount: inquiries.length,
        inquiriesSubmittedCount: submittedInquiries.length,
        authorizedSharingCount,
        responsesReceivedCount: responsesReceived.length,
        pendingResponsesCount: pendingInquiries.length,
        items: inquiries,
      },
      treatmentEstimates: {
        indicativeEstimates: estimates,
        hospitalQuotations: quotations,
      },
      recentActivity: events,
      upcomingAppointments: confirmedAppointments,
      messages: {
        unreadCount: unreadMessages.length,
        latestConversation: messages[0] ?? null,
        conversations: messages,
      },
      notifications,
    };
  }
}
