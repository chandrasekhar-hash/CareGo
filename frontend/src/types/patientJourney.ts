export type JourneyMilestoneStatus =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "WAITING_PATIENT"
  | "WAITING_HOSPITAL"
  | "NOT_STARTED"
  | "BLOCKED";

export interface JourneyMilestoneDocumentSummary {
  id: string;
  documentName: string;
  category: string;
}

export interface JourneyMilestoneItem {
  id: string;
  stageNumber: number;
  stageKey: string;
  title: string;
  description: string;
  meaning: string;
  status: JourneyMilestoneStatus;
  statusLabel: string;
  responsibleParty: string;
  completedAt: string | null;
  updatedAt: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  blockerReason: string | null;
  relatedDocuments: JourneyMilestoneDocumentSummary[];
  requiredAction: string | null;
  actionLabel: string | null;
  actionPath: string | null;
  factsSummary: string[];
}

export type VisaStatus =
  | "NOT_STARTED"
  | "IN_PREPARATION"
  | "APPLIED"
  | "APPROVED"
  | "NOT_NEEDED";

export interface TravelCoordinationRecord {
  id: string;
  visaStatus: VisaStatus;
  visaNotes: string | null;
  flightDetails: string | null;
  accommodationDetails: string | null;
  admissionDate: string | null;
  hospitalName: string | null;
  coordinatorNote: string | null;
  updatedAt: string;
  visaDisclaimer: string;
}

export type FollowUpEventKind =
  | "ADMISSION_CONFIRMED"
  | "TREATMENT_COMPLETED"
  | "DISCHARGE_SUMMARY_ADDED"
  | "FOLLOW_UP_SCHEDULED"
  | "FOLLOW_UP_NOTE";

export interface FollowUpUpdateRecord {
  id: string;
  eventKind: FollowUpEventKind;
  title: string;
  notes: string | null;
  eventDate: string | null;
  documentId: string | null;
  documentName: string | null;
  actorType: "PATIENT" | "COORDINATOR" | "HOSPITAL";
  createdAt: string;
}

export interface PatientAppointmentItem {
  id: string;
  providerName: string;
  appointmentType: string;
  scheduledAt: string;
  status: "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  confirmedAt: string | null;
}

export interface JourneyActivityItem {
  id: string;
  milestoneKey: string | null;
  eventType: string;
  title: string;
  description: string;
  statusTone: "teal" | "orange" | "neutral";
  actorType: string;
  sourceLabel: string;
  createdAt: string;
}

export interface JourneyNotificationItem {
  id: string;
  kind:
    | "DOCUMENTS_REQUESTED"
    | "CASE_REVIEW_COMPLETED"
    | "HOSPITAL_RESPONSE"
    | "APPOINTMENT_CONFIRMED"
    | "COORDINATION_UPDATE";
  title: string;
  detail: string;
  timestamp: string;
  targetPath: string;
}

export interface PatientJourneyNextAction {
  key: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetPath: string;
}

export interface PatientJourneyWorkspacePayload {
  isNewEmptyJourney: boolean;
  journey: {
    id: string;
    patientUserId: string;
    currentStageNumber: number;
    currentStageKey: string;
    currentStageTitle: string;
    status: JourneyMilestoneStatus;
    overallProgressPercent: number;
    completedCount: number;
    totalStages: number;
    currentTreatment: string | null;
    homeCountry: string | null;
    lastUpdatedAt: string | null;
  };
  nextAction: PatientJourneyNextAction;
  milestones: JourneyMilestoneItem[];
  appointments: PatientAppointmentItem[];
  travelCoordination: TravelCoordinationRecord | null;
  followUpUpdates: FollowUpUpdateRecord[];
  activities: JourneyActivityItem[];
  notifications: JourneyNotificationItem[];
}
