import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PublicAuthUser } from "./authStore.ts";
import { MedicalCaseStore } from "./medicalCaseStore.ts";
import { MedicalDocumentStore } from "./medicalDocumentStore.ts";
import { PatientPortalStore, type PatientAppointmentRecord } from "./patientPortalStore.ts";
import { PatientProfileStore, RecordAccessError } from "./patientProfileStore.ts";
import { PatientQuotationStore } from "./patientQuotationStore.ts";
import { PatientShortlistStore } from "./patientShortlistStore.ts";

export type JourneyMilestoneStatus =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "WAITING_PATIENT"
  | "WAITING_HOSPITAL"
  | "NOT_STARTED"
  | "BLOCKED";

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
  relatedDocuments: Array<{ id: string; documentName: string; category: string }>;
  requiredAction: string | null;
  actionLabel: string | null;
  actionPath: string | null;
  factsSummary: string[];
}

export interface TravelCoordinationRecord {
  id: string;
  visaStatus: "NOT_STARTED" | "IN_PREPARATION" | "APPLIED" | "APPROVED" | "NOT_NEEDED";
  visaNotes: string | null;
  flightDetails: string | null;
  accommodationDetails: string | null;
  admissionDate: string | null;
  hospitalName: string | null;
  coordinatorNote: string | null;
  updatedAt: string;
  visaDisclaimer: string;
}

export interface FollowUpUpdateRecord {
  id: string;
  eventKind:
    | "ADMISSION_CONFIRMED"
    | "TREATMENT_COMPLETED"
    | "DISCHARGE_SUMMARY_ADDED"
    | "FOLLOW_UP_SCHEDULED"
    | "FOLLOW_UP_NOTE";
  title: string;
  notes: string | null;
  eventDate: string | null;
  documentId: string | null;
  documentName: string | null;
  actorType: "PATIENT" | "COORDINATOR" | "HOSPITAL";
  createdAt: string;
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
  appointments: PatientAppointmentRecord[];
  travelCoordination: TravelCoordinationRecord | null;
  followUpUpdates: FollowUpUpdateRecord[];
  activities: JourneyActivityItem[];
  notifications: JourneyNotificationItem[];
}

function statusDisplayLabel(status: JourneyMilestoneStatus): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "IN_PROGRESS":
      return "In progress";
    case "WAITING_PATIENT":
      return "Waiting for patient";
    case "WAITING_HOSPITAL":
      return "Waiting for hospital";
    case "BLOCKED":
      return "Blocked";
    default:
      return "Not started";
  }
}

/**
 * Unified Patient Treatment Journey Store deriving all 10 milestones directly from
 * verified database records across Profile, Documents, Medical Case File, Hospital Shortlist,
 * Quotations, Appointments, Travel Coordination, and Follow-Up updates.
 */
export class PatientJourneyStore {
  private readonly db: DatabaseSync;
  private readonly portalStore: PatientPortalStore;
  private readonly profileStore: PatientProfileStore;
  private readonly docStore: MedicalDocumentStore;
  private readonly caseStore: MedicalCaseStore;
  private readonly shortlistStore: PatientShortlistStore;
  private readonly quotationStore: PatientQuotationStore;

  constructor(
    db: DatabaseSync,
    portalStore: PatientPortalStore,
    profileStore: PatientProfileStore,
    docStore: MedicalDocumentStore,
    caseStore: MedicalCaseStore,
    shortlistStore: PatientShortlistStore,
    quotationStore: PatientQuotationStore,
  ) {
    this.db = db;
    this.portalStore = portalStore;
    this.profileStore = profileStore;
    this.docStore = docStore;
    this.caseStore = caseStore;
    this.shortlistStore = shortlistStore;
    this.quotationStore = quotationStore;
  }

  private ensureProfileRow(patientUserId: string): {
    user_id: string;
    enquiry_summary: string | null;
    enquiry_submitted_at: string | null;
    travel_coordinated_at: string | null;
    follow_up_coordinated_at: string | null;
    updated_at: string;
  } {
    const existing = this.db
      .prepare(
        `SELECT user_id, enquiry_summary, enquiry_submitted_at, travel_coordinated_at, follow_up_coordinated_at, updated_at
         FROM patient_profiles WHERE user_id = ? LIMIT 1`,
      )
      .get(patientUserId) as
      | {
          user_id: string;
          enquiry_summary: string | null;
          enquiry_submitted_at: string | null;
          travel_coordinated_at: string | null;
          follow_up_coordinated_at: string | null;
          updated_at: string;
        }
      | undefined;

    if (existing) return existing;

    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_profiles (
          user_id, created_at, updated_at, onboarding_step,
          allergies_status, medications_status, conditions_status
        ) VALUES (?, ?, ?, 1, 'UNSET', 'UNSET', 'UNSET')`,
      )
      .run(patientUserId, now, now);

    return {
      user_id: patientUserId,
      enquiry_summary: null,
      enquiry_submitted_at: null,
      travel_coordinated_at: null,
      follow_up_coordinated_at: null,
      updated_at: now,
    };
  }

  private getTravelCoordination(patientUserId: string): TravelCoordinationRecord | null {
    const row = this.db
      .prepare("SELECT * FROM patient_travel_coordination WHERE patient_user_id = ? LIMIT 1")
      .get(patientUserId) as
      | {
          id: string;
          visa_status: TravelCoordinationRecord["visaStatus"];
          visa_notes: string | null;
          flight_details: string | null;
          accommodation_details: string | null;
          admission_date: string | null;
          hospital_name: string | null;
          coordinator_note: string | null;
          updated_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      visaStatus: row.visa_status,
      visaNotes: row.visa_notes,
      flightDetails: row.flight_details,
      accommodationDetails: row.accommodation_details,
      admissionDate: row.admission_date,
      hospitalName: row.hospital_name,
      coordinatorNote: row.coordinator_note,
      updatedAt: row.updated_at,
      visaDisclaimer: "CareGo does not guarantee visa approval.",
    };
  }

  private listFollowUpUpdates(patientUserId: string): FollowUpUpdateRecord[] {
    const docs = this.docStore.listDocuments(patientUserId);
    const docMap = new Map(docs.map((d) => [d.id, d.documentName]));

    const rows = this.db
      .prepare(
        "SELECT * FROM patient_follow_up_updates WHERE patient_user_id = ? ORDER BY created_at DESC",
      )
      .all(patientUserId) as Array<{
      id: string;
      event_kind: FollowUpUpdateRecord["eventKind"];
      title: string;
      notes: string | null;
      event_date: string | null;
      document_id: string | null;
      actor_type: FollowUpUpdateRecord["actorType"];
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      eventKind: r.event_kind,
      title: r.title,
      notes: r.notes,
      eventDate: r.event_date,
      documentId: r.document_id,
      documentName: r.document_id ? docMap.get(r.document_id) || "Attached discharge record" : null,
      actorType: r.actor_type,
      createdAt: r.created_at,
    }));
  }

  recordInitialEnquiry(
    patientUserId: string,
    input: {
      treatmentName: string;
      homeCountry?: string | null;
      destinationCountry?: string | null;
      notes?: string | null;
    },
  ): void {
    const now = new Date().toISOString();
    this.profileStore.addTreatmentInterest(patientUserId, {
      department: "Treatment Inquiry",
      conditionOrProcedure: input.treatmentName.trim(),
      destinationCountry: input.destinationCountry?.trim() || "India",
      notes: input.notes?.trim() || null,
    });

    this.ensureProfileRow(patientUserId);
    this.db
      .prepare(
        `UPDATE patient_profiles
         SET enquiry_submitted_at = COALESCE(enquiry_submitted_at, ?),
             enquiry_summary = COALESCE(enquiry_summary, ?),
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(
        now,
        input.treatmentName.trim(),
        now,
        patientUserId,
      );
    if (input.homeCountry?.trim()) {
      this.db
        .prepare("UPDATE users SET country = COALESCE(NULLIF(country, ''), ?) WHERE id = ?")
        .run(input.homeCountry.trim(), patientUserId);
    }

    this.addEnrichedActivity({
      patientUserId,
      milestoneKey: "initial_enquiry",
      eventType: "ENQUIRY_SUBMITTED",
      title: "Treatment enquiry submitted",
      description: `Recorded treatment interest: ${input.treatmentName.trim()}.`,
      statusTone: "teal",
      actorType: "PATIENT",
    });
  }

  saveTravelCoordination(
    patientUserId: string,
    input: {
      visaStatus: TravelCoordinationRecord["visaStatus"];
      visaNotes?: string | null;
      flightDetails?: string | null;
      accommodationDetails?: string | null;
      admissionDate?: string | null;
      hospitalName?: string | null;
      coordinatorNote?: string | null;
    },
  ): TravelCoordinationRecord {
    const now = new Date().toISOString();
    const existing = this.getTravelCoordination(patientUserId);
    if (!existing) {
      const id = crypto.randomUUID();
      this.db
        .prepare(
          `INSERT INTO patient_travel_coordination (
            id, patient_user_id, visa_status, visa_notes, flight_details,
            accommodation_details, admission_date, hospital_name, coordinator_note, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          patientUserId,
          input.visaStatus,
          input.visaNotes?.trim() || null,
          input.flightDetails?.trim() || null,
          input.accommodationDetails?.trim() || null,
          input.admissionDate?.trim() || null,
          input.hospitalName?.trim() || null,
          input.coordinatorNote?.trim() || null,
          now,
          now,
        );
    } else {
      this.db
        .prepare(
          `UPDATE patient_travel_coordination
           SET visa_status = ?, visa_notes = ?, flight_details = ?, accommodation_details = ?,
               admission_date = ?, hospital_name = ?, coordinator_note = ?, updated_at = ?
           WHERE patient_user_id = ?`,
        )
        .run(
          input.visaStatus,
          input.visaNotes?.trim() || null,
          input.flightDetails?.trim() || null,
          input.accommodationDetails?.trim() || null,
          input.admissionDate?.trim() || null,
          input.hospitalName?.trim() || null,
          input.coordinatorNote?.trim() || null,
          now,
          patientUserId,
        );
    }

    this.addEnrichedActivity({
      patientUserId,
      milestoneKey: "travel_coordination",
      eventType: "TRAVEL_COORDINATION_UPDATED",
      title: "Travel and visa coordination updated",
      description: `Visa status: ${input.visaStatus.replace(/_/g, " ")}${input.admissionDate ? ` · Admission target: ${input.admissionDate}` : ""}.`,
      statusTone: "teal",
      actorType: "PATIENT",
    });

    return this.getTravelCoordination(patientUserId)!;
  }

  requestConsultationAppointment(
    patientUserId: string,
    input: {
      providerName: string;
      appointmentType: string;
      scheduledAt: string;
    },
  ): PatientAppointmentRecord {
    const appt = this.portalStore.addAppointment({
      patientUserId,
      providerName: input.providerName.trim(),
      appointmentType: input.appointmentType.trim(),
      scheduledAt: input.scheduledAt.trim(),
      status: "REQUESTED",
      confirmedAt: null,
    });

    this.addEnrichedActivity({
      patientUserId,
      milestoneKey: "hospital_consultation",
      eventType: "APPOINTMENT_REQUESTED",
      title: `Consultation requested with ${input.providerName.trim()}`,
      description: `${input.appointmentType.trim()} requested for ${input.scheduledAt.trim()} (awaiting hospital confirmation).`,
      statusTone: "orange",
      actorType: "PATIENT",
    });

    return appt;
  }

  decideAppointmentStatus(
    appointmentId: string,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED",
    actorLabel: string,
  ): { patientUserId: string; appointment: PatientAppointmentRecord } {
    const row = this.db
      .prepare("SELECT * FROM patient_appointments WHERE id = ? LIMIT 1")
      .get(appointmentId) as
      | {
          id: string;
          patient_user_id: string;
          provider_name: string;
          appointment_type: string;
          scheduled_at: string;
          status: PatientAppointmentRecord["status"];
          confirmed_at: string | null;
        }
      | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Appointment record not found.", 404);
    }

    const now = new Date().toISOString();
    const confirmedAt = status === "CONFIRMED" ? row.confirmed_at || now : row.confirmed_at;

    this.db
      .prepare("UPDATE patient_appointments SET status = ?, confirmed_at = ? WHERE id = ?")
      .run(status, confirmedAt, appointmentId);

    if (status === "CONFIRMED") {
      this.addEnrichedActivity({
        patientUserId: row.patient_user_id,
        milestoneKey: "hospital_consultation",
        eventType: "APPOINTMENT_CONFIRMED",
        title: `Appointment confirmed with ${row.provider_name}`,
        description: `${row.appointment_type} confirmed by ${actorLabel} for ${row.scheduled_at}.`,
        statusTone: "teal",
        actorType: "COORDINATOR",
      });
    }

    return {
      patientUserId: row.patient_user_id,
      appointment: {
        id: row.id,
        providerName: row.provider_name,
        appointmentType: row.appointment_type,
        scheduledAt: row.scheduled_at,
        status,
        confirmedAt,
      },
    };
  }

  addFollowUpUpdate(
    patientUserId: string,
    input: {
      eventKind: FollowUpUpdateRecord["eventKind"];
      title: string;
      notes?: string | null;
      eventDate?: string | null;
      documentId?: string | null;
      actorType?: FollowUpUpdateRecord["actorType"];
    },
  ): FollowUpUpdateRecord {
    if (input.documentId) {
      this.docStore.getOwnedDocument(input.documentId, patientUserId);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const actor = input.actorType || "PATIENT";

    this.db
      .prepare(
        `INSERT INTO patient_follow_up_updates (
          id, patient_user_id, event_kind, title, notes, event_date, document_id, actor_type, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        input.eventKind,
        input.title.trim(),
        input.notes?.trim() || null,
        input.eventDate?.trim() || null,
        input.documentId || null,
        actor,
        now,
      );

    if (input.eventKind === "TREATMENT_COMPLETED" || input.eventKind === "FOLLOW_UP_SCHEDULED") {
      this.ensureProfileRow(patientUserId);
      this.db
        .prepare(
          "UPDATE patient_profiles SET follow_up_coordinated_at = COALESCE(follow_up_coordinated_at, ?), updated_at = ? WHERE user_id = ?",
        )
        .run(now, now, patientUserId);
    }

    this.addEnrichedActivity({
      patientUserId,
      milestoneKey: "treatment_followup",
      eventType: input.eventKind,
      title: input.title.trim(),
      description: input.notes?.trim() || "Recorded treatment or follow-up update.",
      statusTone: "teal",
      actorType: actor,
    });

    return this.listFollowUpUpdates(patientUserId).find((u) => u.id === id)!;
  }

  private addEnrichedActivity(input: {
    patientUserId: string;
    milestoneKey: string;
    eventType: string;
    title: string;
    description: string;
    statusTone: "teal" | "orange" | "neutral";
    actorType: string;
    actorId?: string | null;
  }) {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO patient_journey_events (
          id, patient_user_id, event_type, title, description, status_tone, created_at, milestone_key, actor_type, actor_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.eventType,
        input.title,
        input.description,
        input.statusTone,
        createdAt,
        input.milestoneKey,
        input.actorType,
        input.actorId ?? null,
      );
  }

  getJourneyWorkspace(user: PublicAuthUser): PatientJourneyWorkspacePayload {
    const profileRow = this.ensureProfileRow(user.id);
    const workspaceProfile = this.profileStore.getWorkspaceProfile(user);
    const docs = this.docStore.listDocuments(user.id);
    const caseWs = this.caseStore.getCaseWorkspace(user);
    const shortlist = this.shortlistStore.listShortlist(user.id);
    const quoteWs = this.quotationStore.getQuotationWorkspace(user);
    const inquiries = this.portalStore.listHospitalInquiries(user.id);
    const appointments = this.portalStore.listAppointments(user.id);
    const messages = this.portalStore.listMessages(user.id);
    const travel = this.getTravelCoordination(user.id);
    const followUps = this.listFollowUpUpdates(user.id);

    const now = new Date().toISOString();
    const currentTreatment =
      workspaceProfile.treatmentInterests[0]?.conditionOrProcedure ||
      workspaceProfile.treatmentInterests[0]?.department ||
      profileRow.enquiry_summary ||
      quoteWs.requests[0]?.treatment ||
      null;

    // 1. Derive all 10 Stages strictly from real DB entities
    const missingInfoDocs = docs.filter((d) => d.processingStatus === "NEEDS_CORRECTION");
    const docsWithDates = [...docs].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    const latestDocUploadAt = docsWithDates[0]?.uploadedAt || null;

    const hasEnquiry =
      Boolean(profileRow.enquiry_submitted_at) ||
      workspaceProfile.treatmentInterests.length > 0 ||
      quoteWs.requests.length > 0;
    const enquiryDate =
      profileRow.enquiry_submitted_at ||
      workspaceProfile.treatmentInterests[0]?.createdAt ||
      quoteWs.requests[0]?.submittedAt ||
      null;

    const coreProfileKeys = new Set([
      "personal",
      "contact",
      "communication",
      "medical_background",
      "consents",
    ]);
    const coreProfileCompleted = workspaceProfile.completion.sections
      .filter((s) => coreProfileKeys.has(s.key))
      .every((s) => s.completed);

    const profilePct = workspaceProfile.completion.percentage;
    const profileDoneFields = workspaceProfile.completion.completedSections;
    const hasCustomProfileProgress =
      Boolean(workspaceProfile.personal.dateOfBirth) ||
      Boolean(workspaceProfile.personal.preferredLanguage) ||
      Boolean(workspaceProfile.communication.preferredMethod) ||
      workspaceProfile.medicalBackground.allergiesStatus !== "UNSET" ||
      workspaceProfile.medicalBackground.medicationsStatus !== "UNSET" ||
      workspaceProfile.medicalBackground.conditionsStatus !== "UNSET" ||
      workspaceProfile.emergencyContacts.length > 0 ||
      Boolean(workspaceProfile.onboarding.completedAt);
    const profileUpdatedAt =
      coreProfileCompleted || hasCustomProfileProgress
        ? workspaceProfile.lastUpdatedAt || profileRow.updated_at
        : null;

    const hasCaseConfirmed =
      caseWs.caseFile.patientVerifiedExtraction ||
      caseWs.confirmationsHistory.some((c) => c.action === "CONFIRMED");
    const hasCaseFlaggedClarification = caseWs.confirmationsHistory.some(
      (c) => c.action === "MARKED_INCORRECT" || c.action === "CLARIFICATION_REQUESTED",
    );

    const activeSharingGrants = caseWs.sharingGrants.filter((g) => g.status === "ACTIVE");
    const acceptedQuotes = quoteWs.quotations.filter((q) => q.status === "ACCEPTED");
    const selectedInquiries = inquiries.filter((i) => i.status === "SELECTED");
    const confirmedAppts = appointments.filter(
      (a) => a.status === "CONFIRMED" || a.status === "COMPLETED",
    );
    const requestedAppts = appointments.filter((a) => a.status === "REQUESTED");

    const hasHospitalSelection = acceptedQuotes.length > 0 || selectedInquiries.length > 0;

    const travelDone =
      Boolean(profileRow.travel_coordinated_at) ||
      Boolean(
        travel &&
          (travel.visaStatus === "APPROVED" || travel.visaStatus === "NOT_NEEDED") &&
          Boolean(travel.admissionDate),
      );
    const travelStarted =
      Boolean(travel) &&
      (travel!.visaStatus !== "NOT_STARTED" ||
        Boolean(travel!.flightDetails) ||
        Boolean(travel!.accommodationDetails) ||
        Boolean(travel!.admissionDate));

    const followUpDone =
      Boolean(profileRow.follow_up_coordinated_at) ||
      followUps.some(
        (u) => u.eventKind === "TREATMENT_COMPLETED" || u.eventKind === "FOLLOW_UP_SCHEDULED",
      );

    // Stage 1 status
    const s1Status: JourneyMilestoneStatus = hasEnquiry ? "COMPLETED" : "NOT_STARTED";
    // Stage 2 status
    const s2Status: JourneyMilestoneStatus = coreProfileCompleted
      ? "COMPLETED"
      : hasCustomProfileProgress
        ? "WAITING_PATIENT"
        : "NOT_STARTED";
    // Stage 3 status
    const s3Status: JourneyMilestoneStatus =
      docs.length === 0
        ? hasCaseConfirmed || profilePct === 100
          ? "WAITING_PATIENT"
          : "NOT_STARTED"
        : missingInfoDocs.length > 0 || caseWs.sections.clinicalFindings.missingInformation.length > 0
          ? "WAITING_PATIENT"
          : "COMPLETED";
    // Stage 4 status
    const s4Status: JourneyMilestoneStatus =
      hasCaseConfirmed || caseWs.caseFile.humanReviewStatus !== "NOT_STARTED"
        ? "COMPLETED"
        : docs.length > 0 || !caseWs.isEmptyCase
          ? "WAITING_PATIENT"
          : "NOT_STARTED";
    // Stage 5 status
    const s5Status: JourneyMilestoneStatus =
      caseWs.caseFile.humanReviewStatus === "COMPLETED"
        ? "COMPLETED"
        : hasCaseFlaggedClarification && !hasCaseConfirmed
          ? "WAITING_PATIENT"
          : caseWs.caseFile.humanReviewStatus === "AWAITING_REVIEW"
            ? "IN_PROGRESS"
            : "NOT_STARTED";
    // Stage 6 status
    const s6Status: JourneyMilestoneStatus =
      activeSharingGrants.length > 0
        ? "COMPLETED"
        : shortlist.length > 0
          ? "WAITING_PATIENT"
          : "NOT_STARTED";
    // Stage 7 status
    const s7Status: JourneyMilestoneStatus =
      quoteWs.quotations.length > 0
        ? "COMPLETED"
        : quoteWs.requests.length > 0 || inquiries.some((i) => i.status === "INQUIRY_SUBMITTED" || i.status === "AWAITING_HOSPITAL_RESPONSE")
          ? "WAITING_HOSPITAL"
          : "NOT_STARTED";
    // Stage 8 status
    const s8Status: JourneyMilestoneStatus =
      confirmedAppts.length > 0
        ? "COMPLETED"
        : requestedAppts.length > 0
          ? "WAITING_HOSPITAL"
          : quoteWs.quotations.length > 0 && !hasHospitalSelection
            ? "WAITING_PATIENT"
            : hasHospitalSelection
              ? "IN_PROGRESS"
              : "NOT_STARTED";
    // Stage 9 status
    const s9Status: JourneyMilestoneStatus = travelDone
      ? "COMPLETED"
      : travelStarted
        ? "IN_PROGRESS"
        : "NOT_STARTED";
    // Stage 10 status
    const s10Status: JourneyMilestoneStatus = followUpDone
      ? "COMPLETED"
      : followUps.length > 0
        ? "IN_PROGRESS"
        : "NOT_STARTED";

    const docSummaries = docs.slice(0, 6).map((d) => ({
      id: d.id,
      documentName: d.documentName,
      category: d.category,
    }));

    const milestones: JourneyMilestoneItem[] = [
      {
        id: "ms-1",
        stageNumber: 1,
        stageKey: "initial_enquiry",
        title: "Initial enquiry",
        description: "Treatment interest, destination preference, and home country details are recorded.",
        meaning: "Records the medical specialty or procedure you are seeking care for and your home country context.",
        status: s1Status,
        statusLabel: statusDisplayLabel(s1Status),
        responsibleParty: "Patient & CareGo",
        completedAt: enquiryDate,
        updatedAt: enquiryDate || profileRow.updated_at,
        relatedEntityType: currentTreatment ? "treatment_interest" : null,
        relatedEntityId: workspaceProfile.treatmentInterests[0]?.id || null,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction: hasEnquiry ? null : "Record your treatment interest to begin tracking",
        actionLabel: null,
        actionPath: "/patient/journey",
        factsSummary: [
          `Treatment interest: ${currentTreatment || "Not recorded yet"}`,
          `Home country: ${workspaceProfile.personal.country || "Not recorded"}`,
          enquiryDate ? `Submitted: ${enquiryDate.slice(0, 10)}` : "Submission date: Not yet recorded",
        ],
      },
      {
        id: "ms-2",
        stageNumber: 2,
        stageKey: "patient_profile",
        title: "Patient profile",
        description: "Essential demographics, preferred language, medical background, and communication preferences.",
        meaning: "Ensures hospitals and CareGo coordinators know your preferred language, medications, allergies, and contact preferences. Emergency contacts can be added later.",
        status: s2Status,
        statusLabel: statusDisplayLabel(s2Status),
        responsibleParty: "Patient",
        completedAt: s2Status === "COMPLETED" ? profileUpdatedAt : null,
        updatedAt: profileUpdatedAt || profileRow.updated_at,
        relatedEntityType: "patient_profile",
        relatedEntityId: user.id,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction:
          s2Status === "COMPLETED"
            ? null
            : `Complete profile sections (${workspaceProfile.completion.missingSections.slice(0, 3).join(", ")})`,
        actionLabel: s2Status === "COMPLETED" ? "View Profile" : "Update Personal Information",
        actionPath: "/patient/profile",
        factsSummary: [
          `Profile completeness: ${profilePct}% (${profileDoneFields}/${workspaceProfile.completion.totalSections} core sections)`,
          `Preferred language: ${workspaceProfile.personal.preferredLanguage || "Not specified"}`,
          `Emergency contacts saved: ${workspaceProfile.emergencyContacts.length} (optional during onboarding)`,
        ],
      },
      {
        id: "ms-3",
        stageNumber: 3,
        stageKey: "medical_records",
        title: "Medical records",
        description: "Upload prescriptions, lab reports, imaging summaries, and discharge documents.",
        meaning: "Stores authentic copies of your medical reports privately so they can be organised for review.",
        status: s3Status,
        statusLabel: statusDisplayLabel(s3Status),
        responsibleParty: "Patient",
        completedAt: s3Status === "COMPLETED" ? latestDocUploadAt : null,
        updatedAt: latestDocUploadAt || profileRow.updated_at,
        relatedEntityType: docs.length > 0 ? "medical_documents" : null,
        relatedEntityId: docs[0]?.id || null,
        blockerReason:
          missingInfoDocs.length > 0
            ? missingInfoDocs.map((d) => `${d.documentName}: ${d.processingLabel || d.description || "Needs clarification"}`).join("; ")
            : null,
        relatedDocuments: docSummaries,
        requiredAction:
          docs.length === 0
            ? "Upload your relevant prescriptions or reports"
            : missingInfoDocs.length > 0
              ? "Address missing document notes"
              : null,
        actionLabel: docs.length > 0 ? "Manage Medical Records" : "Upload Records",
        actionPath: "/patient/records",
        factsSummary: [
          `Uploaded documents: ${docs.length}`,
          `Missing information notes: ${missingInfoDocs.length}`,
        ],
      },
      {
        id: "ms-4",
        stageNumber: 4,
        stageKey: "case_file",
        title: "Medical Case File preparation",
        description: "Uploaded documents and patient history organised with source references for review.",
        meaning: "Links uploaded documents and timeline entries in one structured file. Automated PDF/image extraction is not active; patient confirmation is separate from clinical verification.",
        status: s4Status,
        statusLabel: statusDisplayLabel(s4Status),
        responsibleParty: "Patient & CareGo",
        completedAt: s4Status === "COMPLETED" ? (caseWs.caseFile.patientApprovedAt || caseWs.caseFile.updatedAt) : null,
        updatedAt: caseWs.caseFile.updatedAt,
        relatedEntityType: "patient_case_file",
        relatedEntityId: caseWs.caseFile.id,
        blockerReason: null,
        relatedDocuments: docSummaries,
        requiredAction:
          s4Status === "WAITING_PATIENT" ? "Review your structured case file and confirm accuracy" : null,
        actionLabel: "Open Case File",
        actionPath: "/patient/case-file",
        factsSummary: [
          `Case status: ${caseWs.caseFile.headerStatus}`,
          `Timeline / structured entries: ${caseWs.timeline.length}`,
          "Automated extraction: Not active (human review required for clinical verification)",
        ],
      },
      {
        id: "ms-5",
        stageNumber: 5,
        stageKey: "human_review",
        title: "Human review",
        description: "An authorised CareGo medical coordinator verifies your prepared case file.",
        meaning: "A qualified CareGo coordinator checks that uploaded records and case entries align clearly before hospital evaluation.",
        status: s5Status,
        statusLabel: statusDisplayLabel(s5Status),
        responsibleParty: "Authorised CareGo Reviewer",
        completedAt: caseWs.caseFile.humanReviewedAt,
        updatedAt: caseWs.caseFile.humanReviewedAt || caseWs.caseFile.updatedAt,
        relatedEntityType: "patient_case_file",
        relatedEntityId: caseWs.caseFile.id,
        blockerReason:
          hasCaseFlaggedClarification && !hasCaseConfirmed
            ? "Clarification or correction note was flagged in Case File."
            : null,
        relatedDocuments: docSummaries,
        requiredAction:
          s5Status === "WAITING_PATIENT" ? "Resolve flagged clarifications in My Case File" : null,
        actionLabel: "Review Status in Case File",
        actionPath: "/patient/case-file",
        factsSummary: [
          caseWs.caseFile.humanReviewStatus === "COMPLETED"
            ? `Reviewed by ${caseWs.caseFile.humanReviewedBy}${caseWs.caseFile.humanReviewerQualification ? ` (${caseWs.caseFile.humanReviewerQualification})` : ""}`
            : `Review state: ${caseWs.caseFile.humanReviewStatus === "AWAITING_REVIEW" ? "Submitted — awaiting authorised CareGo reviewer" : "Not yet submitted"}`,
          caseWs.caseFile.humanReviewNotes
            ? `Reviewer note: ${caseWs.caseFile.humanReviewNotes}`
            : "No reviewer updates recorded yet",
        ],
      },
      {
        id: "ms-6",
        stageNumber: 6,
        stageKey: "hospital_consent",
        title: "Hospital discovery and consent",
        description: "Explore suitable hospitals, save a shortlist, and authorise explicit per-hospital sharing.",
        meaning: "Medical records stay strictly private until you select specific hospitals and grant explicit consent.",
        status: s6Status,
        statusLabel: statusDisplayLabel(s6Status),
        responsibleParty: "Patient",
        completedAt: activeSharingGrants[0]?.grantedAt || null,
        updatedAt: activeSharingGrants[0]?.grantedAt || shortlist[0]?.savedAt || profileRow.updated_at,
        relatedEntityType: activeSharingGrants.length > 0 ? "sharing_grants" : null,
        relatedEntityId: activeSharingGrants[0]?.id || null,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction:
          s6Status === "WAITING_PATIENT"
            ? "Authorise hospital sharing for your shortlisted hospitals"
            : s6Status === "NOT_STARTED"
              ? "Explore hospitals and shortlist options"
              : null,
        actionLabel: "Find Hospitals",
        actionPath: "/patient/hospitals",
        factsSummary: [
          `Shortlisted hospitals: ${shortlist.length}`,
          `Active explicit hospital consents: ${activeSharingGrants.length}`,
          ...activeSharingGrants.map((g) => `Consent active for ${g.hospitalName} (${g.sharedDocumentIds.length} doc(s))`),
        ],
      },
      {
        id: "ms-7",
        stageNumber: 7,
        stageKey: "treatment_quotations",
        title: "Treatment quotations",
        description: "Submit individualised quotation requests and track genuine hospital quotation responses.",
        meaning: "Tracks prepared quotation requests, hospital responses, and itemised quotations in original currency.",
        status: s7Status,
        statusLabel: statusDisplayLabel(s7Status),
        responsibleParty: "Selected Hospitals",
        completedAt: quoteWs.quotations[0]?.quotationDate || null,
        updatedAt: quoteWs.quotations[0]?.updatedAt || quoteWs.requests[0]?.submittedAt || profileRow.updated_at,
        relatedEntityType: quoteWs.quotations.length > 0 ? "hospital_quotations" : quoteWs.requests.length > 0 ? "quotation_requests" : null,
        relatedEntityId: quoteWs.quotations[0]?.id || quoteWs.requests[0]?.id || null,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction:
          s7Status === "WAITING_HOSPITAL"
            ? "Quotation request prepared; awaiting hospital response integration"
            : null,
        actionLabel: "Review Quotations",
        actionPath: "/patient/quotations",
        factsSummary: [
          `Quotation requests submitted: ${quoteWs.requests.length}`,
          `Received hospital quotations: ${quoteWs.quotations.length}`,
          quoteWs.requests.length > 0 && quoteWs.quotations.length === 0
            ? quoteWs.communicationNotice
            : quoteWs.quotations.length > 0
              ? `Latest quotation: ${quoteWs.quotations[0].hospitalName} (${quoteWs.quotations[0].originalCurrency} ${quoteWs.quotations[0].quotedTotal.toLocaleString()})`
              : "No quotation requests prepared yet",
        ],
      },
      {
        id: "ms-8",
        stageNumber: 8,
        stageKey: "hospital_consultation",
        title: "Hospital selection and consultation",
        description: "Select a preferred hospital and track clinical video/in-person consultation confirmations.",
        meaning: "Choosing a preferred hospital or quotation is separate from having a confirmed consultation or clinical appointment.",
        status: s8Status,
        statusLabel: statusDisplayLabel(s8Status),
        responsibleParty: "Patient & Hospital",
        completedAt: confirmedAppts[0]?.confirmedAt || null,
        updatedAt:
          confirmedAppts[0]?.confirmedAt ||
          requestedAppts[0]?.scheduledAt ||
          acceptedQuotes[0]?.updatedAt ||
          profileRow.updated_at,
        relatedEntityType: appointments.length > 0 ? "appointments" : null,
        relatedEntityId: appointments[0]?.id || null,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction:
          s8Status === "WAITING_PATIENT"
            ? "Compare quotations and select a preferred hospital"
            : s8Status === "IN_PROGRESS" && appointments.length === 0
              ? "Request a hospital consultation date"
              : null,
        actionLabel: "View Quotations",
        actionPath: "/patient/quotations",
        factsSummary: [
          `Accepted quotation preferences: ${acceptedQuotes.length}`,
          `Requested consultations: ${requestedAppts.length} · Confirmed consultations: ${confirmedAppts.length}`,
        ],
      },
      {
        id: "ms-9",
        stageNumber: 9,
        stageKey: "travel_coordination",
        title: "Travel and treatment coordination",
        description: "Medical visa assistance notes, flight planning, accommodation, and admission date alignment.",
        meaning: "Active only when travel or hospital admission coordination activities exist. CareGo does not guarantee visa approval.",
        status: s9Status,
        statusLabel: statusDisplayLabel(s9Status),
        responsibleParty: "Patient & CareGo Coordination",
        completedAt: travelDone ? (profileRow.travel_coordinated_at || travel?.updatedAt || null) : null,
        updatedAt: travel?.updatedAt || profileRow.travel_coordinated_at || profileRow.updated_at,
        relatedEntityType: travel ? "travel_coordination" : null,
        relatedEntityId: travel?.id || null,
        blockerReason: null,
        relatedDocuments: [],
        requiredAction: null,
        actionLabel: null,
        actionPath: "/patient/journey",
        factsSummary: travel
          ? [
              `Visa status: ${travel.visaStatus.replace(/_/g, " ")} (CareGo does not guarantee visa approval)`,
              `Admission target: ${travel.admissionDate || "Not scheduled"}${travel.hospitalName ? ` at ${travel.hospitalName}` : ""}`,
              `Flight details: ${travel.flightDetails || "Not recorded"}`,
              `Accommodation: ${travel.accommodationDetails || "Not recorded"}`,
            ]
          : ["No travel, visa, or admission coordination updates recorded yet."],
      },
      {
        id: "ms-10",
        stageNumber: 10,
        stageKey: "treatment_followup",
        title: "Treatment and follow-up",
        description: "Confirmed treatment progress, discharge summary attachment, and post-treatment follow-up notes.",
        meaning: "Stores discharge documentation and confirmed post-treatment follow-up schedules once care occurs.",
        status: s10Status,
        statusLabel: statusDisplayLabel(s10Status),
        responsibleParty: "Hospital & CareGo",
        completedAt: followUpDone ? (profileRow.follow_up_coordinated_at || followUps[0]?.createdAt || null) : null,
        updatedAt: followUps[0]?.createdAt || profileRow.follow_up_coordinated_at || profileRow.updated_at,
        relatedEntityType: followUps.length > 0 ? "follow_up_updates" : null,
        relatedEntityId: followUps[0]?.id || null,
        blockerReason: null,
        relatedDocuments: followUps
          .filter((u) => u.documentId && u.documentName)
          .map((u) => ({ id: u.documentId!, documentName: u.documentName!, category: "Discharge & Follow-up" })),
        requiredAction: null,
        actionLabel: "Upload Discharge Records",
        actionPath: "/patient/records",
        factsSummary:
          followUps.length > 0
            ? followUps.slice(0, 4).map((u) => `${u.title}${u.eventDate ? ` (${u.eventDate})` : ""}`)
            : ["No treatment, discharge, or follow-up updates recorded yet."],
      },
    ];

    // Calculate honest overall progress
    const completedCount = milestones.filter((m) => m.status === "COMPLETED").length;
    const overallProgressPercent = Math.round((completedCount / milestones.length) * 100);

    // Determine dynamic Current Stage & Next Action strictly from real state
    const activeMilestone =
      milestones.find((m) => m.status === "WAITING_PATIENT" || m.status === "BLOCKED") ||
      milestones.find((m) => m.status === "IN_PROGRESS" || m.status === "WAITING_HOSPITAL") ||
      milestones.find((m) => m.status === "NOT_STARTED") ||
      milestones[milestones.length - 1];

    const isNewEmptyJourney =
      !hasEnquiry &&
      !coreProfileCompleted &&
      !hasCustomProfileProgress &&
      docs.length === 0 &&
      caseWs.isEmptyCase &&
      shortlist.length === 0 &&
      quoteWs.requests.length === 0 &&
      quoteWs.quotations.length === 0 &&
      appointments.length === 0 &&
      !travel &&
      followUps.length === 0;

    let nextAction: PatientJourneyNextAction;
    if (s2Status !== "COMPLETED") {
      nextAction = {
        key: "complete_profile",
        title: "Complete your patient profile",
        description: "Add your core personal, medical background, and language details to begin.",
        ctaLabel: "Complete Profile",
        targetPath: "/patient/profile",
      };
    } else if (docs.length === 0 || s3Status === "WAITING_PATIENT") {
      nextAction = {
        key: "upload_records",
        title: "Upload your medical records",
        description:
          missingInfoDocs.length > 0
            ? "Complete missing document details requested for your uploaded files."
            : "Upload prescriptions, lab reports, and imaging files in your private library.",
        ctaLabel: "Upload Records",
        targetPath: "/patient/records",
      };
    } else if (s4Status === "WAITING_PATIENT" || s4Status === "NOT_STARTED") {
      nextAction = {
        key: "review_case_file",
        title: "Review your structured medical case file",
        description:
          "Inspect your structured medical history, source references, and confirm accuracy for coordinator review.",
        ctaLabel: "Open Case File",
        targetPath: "/patient/case-file",
      };
    } else if (s5Status === "IN_PROGRESS") {
      nextAction = {
        key: "awaiting_human_review",
        title: "Your case file is awaiting CareGo human review",
        description:
          "An authorised CareGo reviewer will assess your submitted records. No simulation is applied.",
        ctaLabel: "Open Case File",
        targetPath: "/patient/case-file",
      };
    } else if (s6Status !== "COMPLETED") {
      nextAction = {
        key: "review_consent",
        title: "Review and authorise hospital sharing",
        description:
          "Shortlist hospitals in India and explicitly grant consent for the records you choose to share.",
        ctaLabel: "Review Consent",
        targetPath: "/patient/hospitals",
      };
    } else if (s7Status === "NOT_STARTED") {
      nextAction = {
        key: "request_quotations",
        title: "Request hospital treatment quotations",
        description:
          "You have consented to share records with shortlisted hospitals. Request formal quotations to compare transparent pricing.",
        ctaLabel: "Go to Quotations",
        targetPath: "/patient/quotations",
      };
    } else if (s7Status === "WAITING_HOSPITAL") {
      nextAction = {
        key: "awaiting_hospital_quotation",
        title: "Your quotation request is awaiting a hospital response",
        description: quoteWs.communicationNotice,
        ctaLabel: "View Requests",
        targetPath: "/patient/quotations",
      };
    } else if (quoteWs.quotations.length > 0 && acceptedQuotes.length === 0) {
      nextAction = {
        key: "review_quotations",
        title: "Review your available treatment quotations",
        description: `Compare ${quoteWs.quotations.length} received quotation(s), check inclusions/exclusions, and choose a preferred hospital.`,
        ctaLabel: "View Quotations",
        targetPath: "/patient/quotations",
      };
    } else if (hasHospitalSelection && requestedAppts.length === 0 && confirmedAppts.length === 0) {
      nextAction = {
        key: "request_consultation",
        title: "Request a consultation with your selected hospital",
        description:
          "Submit a preferred consultation date. An authorised coordinator or hospital must confirm the slot before admission dates are finalised.",
        ctaLabel: "Request Consultation",
        targetPath: "#consultation",
      };
    } else if (requestedAppts.length > 0 && confirmedAppts.length === 0) {
      nextAction = {
        key: "awaiting_appointment",
        title: "Awaiting consultation appointment confirmation",
        description: `Consultation requested with ${requestedAppts[0].providerName}. Confirmation must come from the hospital or coordinator.`,
        ctaLabel: "View Quotations",
        targetPath: "/patient/quotations",
      };
    } else {
      const latestActivity = this.portalStore.listJourneyEvents(user.id)[0];
      nextAction = {
        key: "up_to_date",
        title: "You're up to date",
        description: latestActivity
          ? `Latest update: ${latestActivity.title} (${latestActivity.createdAt.slice(0, 10)})`
          : "All current coordination items have been completed.",
        ctaLabel: "Open Overview",
        targetPath: "/patient/dashboard",
      };
    }

    // Persist synchronized PatientJourney & JourneyMilestones rows cleanly in SQLite
    const journeyId = this.syncJourneyTables(
      user.id,
      activeMilestone.stageKey,
      activeMilestone.status,
      milestones,
      now,
    );

    // Build genuine activities from patient_journey_events + fallback milestone timestamps if needed
    const rawEvents = this.db
      .prepare(
        "SELECT * FROM patient_journey_events WHERE patient_user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .all(user.id) as Array<{
      id: string;
      event_type: string;
      title: string;
      description: string;
      status_tone: "teal" | "orange" | "neutral";
      created_at: string;
      milestone_key: string | null;
      actor_type: string | null;
    }>;

    const explicitActivities: JourneyActivityItem[] = rawEvents.map((e) => ({
      id: e.id,
      milestoneKey: e.milestone_key,
      eventType: e.event_type,
      title: e.title,
      description: e.description,
      statusTone: e.status_tone,
      actorType: e.actor_type || "SYSTEM",
      sourceLabel: e.actor_type ? `${e.actor_type} · CareGo audit log` : "CareGo workflow event",
      createdAt: e.created_at,
    }));

    const derivedCrossStoreEvents: JourneyActivityItem[] = [];
    for (const d of docs) {
      derivedCrossStoreEvents.push({
        id: `doc-upload-${d.id}`,
        milestoneKey: "medical_records",
        eventType: "DOCUMENT_UPLOADED",
        title: `Medical document uploaded: ${d.documentName}`,
        description: `Category: ${d.category}.`,
        statusTone: d.processingStatus === "NEEDS_CORRECTION" ? "orange" : "teal",
        actorType: "PATIENT",
        sourceLabel: "Medical Records Library",
        createdAt: d.uploadedAt,
      });
    }
    if (caseWs.caseFile.patientApprovedAt) {
      derivedCrossStoreEvents.push({
        id: `case-patient-approved-${caseWs.caseFile.id}`,
        milestoneKey: "case_file",
        eventType: "CASE_FILE_CONFIRMED",
        title: "Patient confirmed medical case file accuracy",
        description: "Case file marked ready for authorised CareGo human review.",
        statusTone: "teal",
        actorType: "PATIENT",
        sourceLabel: "Medical Case File",
        createdAt: caseWs.caseFile.patientApprovedAt,
      });
    }
    if (caseWs.caseFile.humanReviewedAt && caseWs.caseFile.humanReviewStatus === "COMPLETED") {
      derivedCrossStoreEvents.push({
        id: `case-human-reviewed-${caseWs.caseFile.id}`,
        milestoneKey: "human_review",
        eventType: "HUMAN_REVIEW_COMPLETED",
        title: "Human case review completed",
        description: `Reviewed by ${caseWs.caseFile.humanReviewedBy || "Authorised CareGo Reviewer"}.`,
        statusTone: "teal",
        actorType: "COORDINATOR",
        sourceLabel: "CareGo Review Workspace",
        createdAt: caseWs.caseFile.humanReviewedAt,
      });
    }
    for (const grant of caseWs.sharingGrants) {
      if (grant.status === "ACTIVE") {
        derivedCrossStoreEvents.push({
          id: `share-grant-${grant.id}`,
          milestoneKey: "hospital_consent",
          eventType: "CONSENT_GRANTED",
          title: `Hospital sharing consent granted: ${grant.hospitalName}`,
          description: `Case summary: ${grant.includeCaseSummary ? "Included" : "Excluded"}, shared documents: ${grant.sharedDocuments.length}.`,
          statusTone: "teal",
          actorType: "PATIENT",
          sourceLabel: "Consent Registry",
          createdAt: grant.grantedAt,
        });
      }
    }
    for (const reqItem of quoteWs.requests) {
      const targetHospitalNames =
        reqItem.hospitals.map((h) => h.hospitalName).join(", ") || "selected hospital(s)";
      derivedCrossStoreEvents.push({
        id: `quote-req-${reqItem.id}`,
        milestoneKey: "treatment_quotations",
        eventType: "QUOTATION_REQUESTED",
        title: `Quotation request submitted to ${targetHospitalNames}`,
        description: `Treatment: ${reqItem.treatment}.`,
        statusTone: "neutral",
        actorType: "PATIENT",
        sourceLabel: "Hospital Quotations",
        createdAt: reqItem.submittedAt,
      });
    }
    for (const q of quoteWs.quotations) {
      derivedCrossStoreEvents.push({
        id: `quote-recv-${q.id}`,
        milestoneKey: "treatment_quotations",
        eventType: "QUOTATION_RECEIVED",
        title: `Hospital quotation received from ${q.hospitalName}`,
        description: `Total: ${q.originalCurrency} ${q.quotedTotal.toLocaleString()} (${q.status}).`,
        statusTone: q.status === "ACCEPTED" ? "teal" : "orange",
        actorType: "HOSPITAL",
        sourceLabel: "Hospital Quotations",
        createdAt: q.createdAt,
      });
    }

    const activities: JourneyActivityItem[] = [...explicitActivities, ...derivedCrossStoreEvents]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60);

    // Genuine notifications derived strictly from real state (never fabricated)
    const notifications: JourneyNotificationItem[] = [];
    if (missingInfoDocs.length > 0) {
      notifications.push({
        id: "notif-missing-docs",
        kind: "DOCUMENTS_REQUESTED",
        title: "Additional document details requested",
        detail: `${missingInfoDocs.length} uploaded file(s) need missing information completed.`,
        timestamp: missingInfoDocs[0].uploadedAt,
        targetPath: "/patient/records",
      });
    }
    if (caseWs.caseFile.humanReviewStatus === "COMPLETED" && caseWs.caseFile.humanReviewedAt) {
      notifications.push({
        id: "notif-review-done",
        kind: "CASE_REVIEW_COMPLETED",
        title: "Case review completed",
        detail: `Reviewed by ${caseWs.caseFile.humanReviewedBy || "Authorised CareGo Reviewer"}.`,
        timestamp: caseWs.caseFile.humanReviewedAt,
        targetPath: "/patient/case-file",
      });
    }
    if (quoteWs.quotations.length > 0) {
      notifications.push({
        id: "notif-quote-recv",
        kind: "HOSPITAL_RESPONSE",
        title: "Hospital quotation received",
        detail: `${quoteWs.quotations[0].hospitalName} quotation (${quoteWs.quotations[0].originalCurrency} ${quoteWs.quotations[0].quotedTotal.toLocaleString()}) available.`,
        timestamp: quoteWs.quotations[0].updatedAt,
        targetPath: "/patient/quotations",
      });
    }
    if (confirmedAppts.length > 0) {
      notifications.push({
        id: "notif-appt-conf",
        kind: "APPOINTMENT_CONFIRMED",
        title: "Appointment confirmed",
        detail: `${confirmedAppts[0].appointmentType} with ${confirmedAppts[0].providerName} on ${confirmedAppts[0].scheduledAt}.`,
        timestamp: confirmedAppts[0].confirmedAt || confirmedAppts[0].scheduledAt,
        targetPath: "/patient/journey",
      });
    }
    if (travel && travelStarted) {
      notifications.push({
        id: "notif-travel-upd",
        kind: "COORDINATION_UPDATE",
        title: "Travel & admission coordination update",
        detail: `Visa status: ${travel.visaStatus.replace(/_/g, " ")}.`,
        timestamp: travel.updatedAt,
        targetPath: "/patient/journey",
      });
    }
    if (messages.some((m) => m.isUnread)) {
      const unread = messages.find((m) => m.isUnread)!;
      notifications.push({
        id: "notif-msg",
        kind: "COORDINATION_UPDATE",
        title: "Unread coordinator/hospital message",
        detail: unread.conversationSubject,
        timestamp: unread.sentAt,
        targetPath: "/patient/messages",
      });
    }

    const lastUpdatedAt =
      activities[0]?.createdAt ||
      milestones
        .map((m) => m.updatedAt)
        .filter(Boolean)
        .sort()
        .pop() ||
      null;

    return {
      isNewEmptyJourney,
      journey: {
        id: journeyId,
        patientUserId: user.id,
        currentStageNumber: activeMilestone.stageNumber,
        currentStageKey: activeMilestone.stageKey,
        currentStageTitle: activeMilestone.title,
        status: activeMilestone.status,
        overallProgressPercent,
        completedCount,
        totalStages: milestones.length,
        currentTreatment,
        homeCountry: workspaceProfile.personal.country || null,
        lastUpdatedAt: isNewEmptyJourney ? null : lastUpdatedAt,
      },
      nextAction,
      milestones,
      appointments,
      travelCoordination: travel,
      followUpUpdates: followUps,
      activities,
      notifications,
    };
  }

  private syncJourneyTables(
    patientUserId: string,
    currentStageKey: string,
    overallStatus: JourneyMilestoneStatus,
    milestones: JourneyMilestoneItem[],
    now: string,
  ): string {
    const existing = this.db
      .prepare("SELECT id FROM patient_journeys WHERE patient_user_id = ? LIMIT 1")
      .get(patientUserId) as { id: string } | undefined;

    const journeyId = existing?.id || crypto.randomUUID();
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO patient_journeys (id, patient_user_id, current_stage_key, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(journeyId, patientUserId, currentStageKey, overallStatus, now, now);
    } else {
      this.db
        .prepare(
          "UPDATE patient_journeys SET current_stage_key = ?, status = ?, updated_at = ? WHERE id = ?",
        )
        .run(currentStageKey, overallStatus, now, journeyId);
    }

    const upsertMs = this.db.prepare(`
      INSERT INTO patient_journey_milestones (
        id, journey_id, patient_user_id, stage_number, stage_key, title, description,
        status, responsible_party, completed_at, updated_at, related_entity_type, related_entity_id, blocker_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(patient_user_id, stage_key) DO UPDATE SET
        status = excluded.status,
        completed_at = excluded.completed_at,
        updated_at = excluded.updated_at,
        related_entity_type = excluded.related_entity_type,
        related_entity_id = excluded.related_entity_id,
        blocker_reason = excluded.blocker_reason
    `);

    for (const m of milestones) {
      upsertMs.run(
        crypto.randomUUID(),
        journeyId,
        patientUserId,
        m.stageNumber,
        m.stageKey,
        m.title,
        m.description,
        m.status,
        m.responsibleParty,
        m.completedAt,
        m.updatedAt,
        m.relatedEntityType,
        m.relatedEntityId,
        m.blockerReason,
      );
    }

    return journeyId;
  }
}
