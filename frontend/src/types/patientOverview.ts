import type { AuthenticatedUser } from "../context/AuthContext";
import type { PortalNotificationItem } from "../data/portalNavigation";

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

export interface PatientHospitalInquiryItem {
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

export interface PatientQuotationItem {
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

export interface PatientIndicativeEstimateItem {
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

export interface PatientAppointmentItem {
  id: string;
  providerName: string;
  appointmentType: string;
  scheduledAt: string;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  confirmedAt: string | null;
}

export interface PatientMessageItem {
  id: string;
  conversationSubject: string;
  senderName: string;
  senderRole: string;
  bodyPreview: string;
  isUnread: boolean;
  sentAt: string;
}

export interface PatientJourneyEventItem {
  id: string;
  eventType: string;
  title: string;
  description: string;
  statusTone: "teal" | "orange" | "neutral";
  createdAt: string;
}

export interface PatientOverviewData {
  authorizedRole: "PATIENT";
  dataSource: "sqlite-patient-records";
  user: AuthenticatedUser;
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
    items: PatientHospitalInquiryItem[];
  };
  treatmentEstimates: {
    indicativeEstimates: PatientIndicativeEstimateItem[];
    hospitalQuotations: PatientQuotationItem[];
  };
  recentActivity: PatientJourneyEventItem[];
  upcomingAppointments: PatientAppointmentItem[];
  messages: {
    unreadCount: number;
    latestConversation: PatientMessageItem | null;
    conversations: PatientMessageItem[];
  };
  notifications: PortalNotificationItem[];
}
