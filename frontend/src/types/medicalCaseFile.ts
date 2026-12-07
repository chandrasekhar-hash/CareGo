import type { MedicalDocumentItem } from "./medicalDocuments";
import type {
  PatientAllergyItem,
  PatientConditionItem,
  PatientMedicalHistoryItem,
  PatientMedicationItem,
  PatientTreatmentInterestItem,
} from "./patientProfile";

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

export interface CaseEntryItem {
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

export interface CaseConfirmationItem {
  id: string;
  patientUserId: string;
  caseFileId: string;
  targetSection: CaseTargetSection;
  targetEntryId: string | null;
  action: CaseConfirmationAction;
  note: string | null;
  createdAt: string;
}

export interface CaseSharingGrantItem {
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

export interface StructuredCaseSummary {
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

export interface PatientCaseWorkspace {
  isEmptyCase: boolean;
  timelineEventTypes: readonly string[];
  caseFile: {
    id: string;
    status: string;
    headerStatus:
      | "Not started"
      | "Records available"
      | "Information being organised"
      | "Awaiting patient confirmation"
      | "Ready for human review"
      | "Verified by authorised reviewer";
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
      conditions: PatientConditionItem[];
      surgeriesAndHistory: PatientMedicalHistoryItem[];
      familyHistory: PatientMedicalHistoryItem[];
      allergiesStatus: string;
      medicationsStatus: string;
      conditionsStatus: string;
      confirmation: CaseConfirmationItem | null;
    };
    medications: {
      items: PatientMedicationItem[];
      status: string;
      confirmation: CaseConfirmationItem | null;
    };
    allergies: {
      items: PatientAllergyItem[];
      status: string;
      confirmation: CaseConfirmationItem | null;
    };
    reports: {
      documents: MedicalDocumentItem[];
      groupedByCategory: Record<string, MedicalDocumentItem[]>;
      confirmation: CaseConfirmationItem | null;
    };
    treatmentInfo: {
      interests: PatientTreatmentInterestItem[];
      previousTreatmentNotes: string | null;
      questionsOrConcerns: string | null;
      confirmation: CaseConfirmationItem | null;
    };
    clinicalFindings: {
      extractedFindings: CaseEntryItem[];
      missingInformation: CaseEntryItem[];
      conflictingInformation: CaseEntryItem[];
    };
  };
  timeline: CaseEntryItem[];
  confirmationsHistory: CaseConfirmationItem[];
  workflowStages: Array<{
    step: number;
    key: string;
    title: string;
    completed: boolean;
    active: boolean;
    detail: string;
    timestamp: string | null;
  }>;
  generatedSummary: StructuredCaseSummary | null;
  sharingGrants: CaseSharingGrantItem[];
}
