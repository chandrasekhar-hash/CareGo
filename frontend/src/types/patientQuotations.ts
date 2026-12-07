export type QuotationLineItemCategory =
  | "DOCTOR_SURGEON_FEES"
  | "HOSPITAL_PROCEDURE_CHARGES"
  | "ROOM_CHARGES"
  | "TESTS_INVESTIGATIONS"
  | "MEDICINES"
  | "IMPLANTS_CONSUMABLES"
  | "OTHER_CHARGES";

export type QuotationSectionTab =
  | "all"
  | "awaiting"
  | "received"
  | "under_review"
  | "accepted"
  | "expired_declined";

export interface QuotationRequestHospitalItem {
  id: string;
  requestId: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string | null;
  hospitalState: string | null;
  consentId: string | null;
  sharingGrantId: string | null;
  transmissionStatus:
    | "CONSENT_RECORDED_AWAITING_TRANSMISSION"
    | "NOTIFIED"
    | "ACKNOWLEDGED"
    | "MORE_INFO_REQUESTED"
    | "QUOTATION_RECEIVED";
  transmissionLabel: string;
  hospitalResponseNote: string | null;
  respondedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface QuotationRequestItem {
  id: string;
  patientUserId: string;
  treatment: string;
  departmentId: string | null;
  departmentName: string;
  caseFileId: string | null;
  includeCaseSummary: boolean;
  sharedDocumentIds: string[];
  sharedDocuments: Array<{ id: string; documentName: string; category: string }>;
  patientNotes: string | null;
  status: string;
  submittedAt: string;
  updatedAt: string;
  hospitals: QuotationRequestHospitalItem[];
}

export interface QuotationLineItem {
  id: string;
  quotationId: string;
  category: QuotationLineItemCategory;
  categoryLabel: string;
  description: string;
  amount: number;
  currency: string;
}

export interface QuotationStatusHistoryItem {
  id: string;
  patientUserId: string;
  requestId: string | null;
  quotationId: string | null;
  previousStatus: string | null;
  newStatus: string;
  actor: string;
  note: string | null;
  timestamp: string;
}

export interface HospitalQuotationItem {
  id: string;
  patientUserId: string;
  requestId: string | null;
  requestHospitalId: string | null;
  hospitalId: string | null;
  hospitalName: string;
  hospitalLocation: string | null;
  treatment: string;
  department: string | null;
  quotationReference: string;
  originalCurrency: string;
  quotedTotal: number;
  quotationDate: string;
  validityDate: string | null;
  inclusions: string[];
  exclusions: string[];
  expectedStay: string | null;
  hospitalContact: string | null;
  sourceLabel: string;
  sourceDocumentId: string | null;
  sourceDocument: {
    id: string;
    documentName: string;
    originalFileName: string;
    mimeType: string;
  } | null;
  patientNotes: string | null;
  clarificationRequestNote: string | null;
  status: "RECEIVED" | "UNDER_REVIEW" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  acceptedNote: string | null;
  lineItems: QuotationLineItem[];
  statusHistory: QuotationStatusHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface IndicativeEstimateEntry {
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
  distinctionLabel: string;
}

export interface PatientQuotationWorkspace {
  summaryCounts: {
    totalRequests: number;
    awaitingHospitalResponse: number;
    received: number;
    underReview: number;
    accepted: number;
    expiredOrDeclined: number;
  };
  hospitalCommunicationConnected: boolean;
  communicationNotice: string;
  quotations: HospitalQuotationItem[];
  requests: QuotationRequestItem[];
  indicativeEstimates: IndicativeEstimateEntry[];
  statusTimeline: QuotationStatusHistoryItem[];
}

export interface VerifiedExchangeRate {
  baseCurrency: string;
  targetCurrency: string;
  rate: number;
  sourceName: string;
  sourceUrl: string;
  asOfDate: string;
}

export interface DepartmentOption {
  departmentId: string;
  name: string;
  shortDescription: string;
}

export interface TreatmentOption {
  treatmentId: string;
  treatmentName: string;
  departmentId: string;
  departmentName?: string;
}
