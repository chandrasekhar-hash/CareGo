export const MEDICAL_DOCUMENT_CATEGORIES = [
  "Prescriptions",
  "Blood and Laboratory Reports",
  "Radiology and Imaging Reports",
  "Discharge Summaries",
  "Consultation Notes",
  "Diagnosis and Medical History",
  "Surgery and Procedure Records",
  "Medication Records",
  "Other Documents",
] as const;

export type MedicalDocumentCategory = (typeof MEDICAL_DOCUMENT_CATEGORIES)[number];

export type DocumentProcessingStatus =
  | "NOT_PROCESSED"
  | "PROCESSING_UNAVAILABLE"
  | "AWAITING_HUMAN_REVIEW"
  | "ORGANISED"
  | "NEEDS_CORRECTION";

export interface MedicalDocumentItem {
  id: string;
  patientId: string;
  documentName: string;
  originalFileName: string;
  storageKey: string | null;
  storageProvider: string | null;
  mimeType: string;
  fileSize: number;
  category: MedicalDocumentCategory;
  documentDate: string | null;
  sourceOrganisation: string | null;
  description: string | null;
  processingStatus: DocumentProcessingStatus;
  processingLabel: string;
  previewable: boolean;
  uploadedAt: string;
  updatedAt: string;
}

export interface DocumentStorageInfo {
  providerKey: "local" | "s3";
  providerLabel: string;
  isProductionCloudStorage: boolean;
  notice: string;
}

export interface DocumentsListResponse {
  documents: MedicalDocumentItem[];
  categories: readonly MedicalDocumentCategory[];
  maxFileSizeBytes: number;
  storageInfo: DocumentStorageInfo;
}

export interface DocumentMetadataPayload {
  documentName: string;
  category: MedicalDocumentCategory;
  documentDate?: string | null;
  sourceOrganisation?: string | null;
  description?: string | null;
}

export interface StagedUploadFile {
  localId: string;
  file: File;
  documentName: string;
  category: MedicalDocumentCategory;
  documentDate: string;
  sourceOrganisation: string;
  description: string;
}
