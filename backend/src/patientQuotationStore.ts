import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { PublicAuthUser } from "./authStore.ts";
import { MedicalCaseStore } from "./medicalCaseStore.ts";
import { MedicalDocumentStore, type MedicalDocumentRecord } from "./medicalDocumentStore.ts";
import { PatientPortalStore, type PatientIndicativeEstimateRecord } from "./patientPortalStore.ts";
import { PatientProfileStore, RecordAccessError } from "./patientProfileStore.ts";

export class QuotationValidationError extends Error {
  readonly statusCode = 400;
  readonly code = "validation_error";
  constructor(message: string) {
    super(message);
    this.name = "QuotationValidationError";
  }
}

export const QUOTATION_LINE_ITEM_CATEGORIES = [
  "DOCTOR_SURGEON_FEES",
  "HOSPITAL_PROCEDURE_CHARGES",
  "ROOM_CHARGES",
  "TESTS_INVESTIGATIONS",
  "MEDICINES",
  "IMPLANTS_CONSUMABLES",
  "OTHER_CHARGES",
] as const;

export type QuotationLineItemCategory = (typeof QUOTATION_LINE_ITEM_CATEGORIES)[number];

export type QuotationRequestStatus =
  | "PREPARED"
  | "SUBMITTED"
  | "AWAITING_HOSPITAL_RESPONSE"
  | "PARTIAL_QUOTATIONS"
  | "COMPLETED"
  | "CANCELLED";

export type RequestHospitalTransmissionStatus =
  | "CONSENT_RECORDED_AWAITING_TRANSMISSION"
  | "NOTIFIED"
  | "ACKNOWLEDGED"
  | "MORE_INFO_REQUESTED"
  | "QUOTATION_RECEIVED";

export type HospitalQuotationStatus =
  | "RECEIVED"
  | "UNDER_REVIEW"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED";

export interface QuotationRequestHospitalRecord {
  id: string;
  requestId: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string | null;
  hospitalState: string | null;
  consentId: string | null;
  sharingGrantId: string | null;
  transmissionStatus: RequestHospitalTransmissionStatus;
  transmissionLabel: string;
  hospitalResponseNote: string | null;
  respondedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface QuotationRequestRecord {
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
  status: QuotationRequestStatus;
  submittedAt: string;
  updatedAt: string;
  hospitals: QuotationRequestHospitalRecord[];
}

export interface QuotationLineItemRecord {
  id: string;
  quotationId: string;
  category: QuotationLineItemCategory;
  categoryLabel: string;
  description: string;
  amount: number;
  currency: string;
}

export interface QuotationStatusHistoryRecord {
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

export interface HospitalQuotationRecord {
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
  status: HospitalQuotationStatus;
  acceptedNote: string | null;
  lineItems: QuotationLineItemRecord[];
  statusHistory: QuotationStatusHistoryRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface PatientQuotationWorkspacePayload {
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
  quotations: HospitalQuotationRecord[];
  requests: QuotationRequestRecord[];
  indicativeEstimates: Array<
    PatientIndicativeEstimateRecord & {
      distinctionLabel: string;
    }
  >;
  statusTimeline: QuotationStatusHistoryRecord[];
}

function formatLineCategoryLabel(cat: QuotationLineItemCategory): string {
  switch (cat) {
    case "DOCTOR_SURGEON_FEES":
      return "Doctor and surgeon fees";
    case "HOSPITAL_PROCEDURE_CHARGES":
      return "Hospital or procedure charges";
    case "ROOM_CHARGES":
      return "Room charges";
    case "TESTS_INVESTIGATIONS":
      return "Tests and investigations";
    case "MEDICINES":
      return "Medicines";
    case "IMPLANTS_CONSUMABLES":
      return "Implants or consumables";
    default:
      return "Other charges";
  }
}

function formatTransmissionLabel(status: RequestHospitalTransmissionStatus): string {
  switch (status) {
    case "CONSENT_RECORDED_AWAITING_TRANSMISSION":
      return "Consent recorded — not yet transmitted to hospital";
    case "NOTIFIED":
      return "Hospital notified";
    case "ACKNOWLEDGED":
      return "Hospital acknowledged";
    case "MORE_INFO_REQUESTED":
      return "Hospital requested more information";
    case "QUOTATION_RECEIVED":
      return "Quotation received";
  }
}

function computeEffectiveQuotationStatus(
  status: HospitalQuotationStatus,
  validityDate: string | null,
): HospitalQuotationStatus {
  if ((status === "RECEIVED" || status === "UNDER_REVIEW") && validityDate) {
    const parsed = new Date(validityDate);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() < Date.now() - 86_400_000) {
      return "EXPIRED";
    }
  }
  return status;
}

function mapQuotationStatusToLegacy(
  status: HospitalQuotationStatus,
): "PENDING" | "RECEIVED" | "SELECTED" | "DECLINED" {
  if (status === "ACCEPTED") return "SELECTED";
  if (status === "DECLINED" || status === "EXPIRED") return "DECLINED";
  return "RECEIVED";
}

/**
 * Patient-scoped Hospital Quotation & Request Workspace Store.
 * Integrates shared Medical Case File consents, MedicalDocumentStore attachments,
 * PatientPortalStore overviews, and saved indicative cost comparison baselines
 * without fabricating prices or simulating automated hospital responses.
 */
export class PatientQuotationStore {
  private readonly db: DatabaseSync;
  private readonly profileStore: PatientProfileStore;
  private readonly docStore: MedicalDocumentStore;
  private readonly caseStore: MedicalCaseStore;
  private readonly portalStore: PatientPortalStore;

  constructor(
    db: DatabaseSync,
    profileStore: PatientProfileStore,
    docStore: MedicalDocumentStore,
    caseStore: MedicalCaseStore,
    portalStore: PatientPortalStore,
  ) {
    this.db = db;
    this.profileStore = profileStore;
    this.docStore = docStore;
    this.caseStore = caseStore;
    this.portalStore = portalStore;
  }

  private assertQuotationOwnership(quotationId: string, patientUserId: string): { id: string; status: HospitalQuotationStatus; legacyId: string | null; hospitalName: string; requestHospitalId: string | null; requestId: string | null } {
    const row = this.db
      .prepare(
        `SELECT id, patient_user_id, status, legacy_patient_quotation_id, hospital_name, request_hospital_id, request_id
         FROM hospital_quotations
         WHERE id = ?
         LIMIT 1`,
      )
      .get(quotationId) as
      | {
          id: string;
          patient_user_id: string;
          status: HospitalQuotationStatus;
          legacy_patient_quotation_id: string | null;
          hospital_name: string;
          request_hospital_id: string | null;
          request_id: string | null;
        }
      | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Hospital quotation not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "You do not have permission to access another patient's quotations.",
        403,
      );
    }
    return {
      id: row.id,
      status: row.status,
      legacyId: row.legacy_patient_quotation_id,
      hospitalName: row.hospital_name,
      requestHospitalId: row.request_hospital_id,
      requestId: row.request_id,
    };
  }

  private assertRequestOwnership(requestId: string, patientUserId: string): { id: string; patientUserId: string; treatment: string } {
    const row = this.db
      .prepare("SELECT id, patient_user_id, treatment FROM quotation_requests WHERE id = ? LIMIT 1")
      .get(requestId) as { id: string; patient_user_id: string; treatment: string } | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Quotation request not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "You do not have permission to access another patient's quotation request.",
        403,
      );
    }
    return {
      id: row.id,
      patientUserId: row.patient_user_id,
      treatment: row.treatment,
    };
  }

  private recordHistory(input: {
    patientUserId: string;
    requestId?: string | null;
    quotationId?: string | null;
    previousStatus?: string | null;
    newStatus: string;
    actor: string;
    note?: string | null;
    timestamp?: string;
  }) {
    const id = crypto.randomUUID();
    const ts = input.timestamp || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO quotation_status_history (
          id, patient_user_id, request_id, quotation_id, previous_status, new_status, actor, note, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.requestId ?? null,
        input.quotationId ?? null,
        input.previousStatus ?? null,
        input.newStatus,
        input.actor,
        input.note?.trim() || null,
        ts,
      );
  }

  listRequests(patientUserId: string): QuotationRequestRecord[] {
    const docs = this.docStore.listDocuments(patientUserId);
    const docMap = new Map<string, MedicalDocumentRecord>(docs.map((d) => [d.id, d]));

    const reqRows = this.db
      .prepare("SELECT * FROM quotation_requests WHERE patient_user_id = ? ORDER BY submitted_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      treatment: string;
      department_id: string | null;
      department_name: string;
      case_file_id: string | null;
      include_case_summary: number;
      shared_document_ids_json: string;
      patient_notes: string | null;
      status: QuotationRequestStatus;
      submitted_at: string;
      updated_at: string;
    }>;

    const hospRows = this.db
      .prepare("SELECT * FROM quotation_request_hospitals WHERE patient_user_id = ? ORDER BY created_at ASC")
      .all(patientUserId) as Array<{
      id: string;
      request_id: string;
      hospital_id: string;
      hospital_name: string;
      hospital_city: string | null;
      hospital_state: string | null;
      consent_id: string | null;
      sharing_grant_id: string | null;
      transmission_status: RequestHospitalTransmissionStatus;
      hospital_response_note: string | null;
      responded_at: string | null;
      updated_at: string;
      created_at: string;
    }>;

    const hospsByReq = new Map<string, QuotationRequestHospitalRecord[]>();
    for (const h of hospRows) {
      const list = hospsByReq.get(h.request_id) || [];
      list.push({
        id: h.id,
        requestId: h.request_id,
        hospitalId: h.hospital_id,
        hospitalName: h.hospital_name,
        hospitalCity: h.hospital_city,
        hospitalState: h.hospital_state,
        consentId: h.consent_id,
        sharingGrantId: h.sharing_grant_id,
        transmissionStatus: h.transmission_status,
        transmissionLabel: formatTransmissionLabel(h.transmission_status),
        hospitalResponseNote: h.hospital_response_note,
        respondedAt: h.responded_at,
        updatedAt: h.updated_at,
        createdAt: h.created_at,
      });
      hospsByReq.set(h.request_id, list);
    }

    return reqRows.map((r) => {
      let docIds: string[] = [];
      try {
        docIds = JSON.parse(r.shared_document_ids_json || "[]") as string[];
      } catch {
        docIds = [];
      }
      const sharedDocuments = docIds.map((id) => {
        const d = docMap.get(id);
        return {
          id,
          documentName: d?.documentName || "Archived document",
          category: d?.category || "Medical Record",
        };
      });

      return {
        id: r.id,
        patientUserId: r.patient_user_id,
        treatment: r.treatment,
        departmentId: r.department_id,
        departmentName: r.department_name,
        caseFileId: r.case_file_id,
        includeCaseSummary: Boolean(r.include_case_summary),
        sharedDocumentIds: docIds,
        sharedDocuments,
        patientNotes: r.patient_notes,
        status: r.status,
        submittedAt: r.submitted_at,
        updatedAt: r.updated_at,
        hospitals: hospsByReq.get(r.id) || [],
      };
    });
  }

  listQuotations(patientUserId: string): HospitalQuotationRecord[] {
    const docs = this.docStore.listDocuments(patientUserId);
    const docMap = new Map<string, MedicalDocumentRecord>(docs.map((d) => [d.id, d]));

    const qRows = this.db
      .prepare("SELECT * FROM hospital_quotations WHERE patient_user_id = ? ORDER BY quotation_date DESC, created_at DESC")
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      request_id: string | null;
      request_hospital_id: string | null;
      hospital_id: string | null;
      hospital_name: string;
      hospital_location: string | null;
      treatment: string;
      department: string | null;
      quotation_reference: string;
      original_currency: string;
      quoted_total: number;
      quotation_date: string;
      validity_date: string | null;
      inclusions_json: string;
      exclusions_json: string;
      expected_stay: string | null;
      hospital_contact: string | null;
      source_label: string;
      source_document_id: string | null;
      patient_notes: string | null;
      clarification_request_note: string | null;
      status: HospitalQuotationStatus;
      accepted_note: string | null;
      created_at: string;
      updated_at: string;
    }>;

    const liRows = this.db
      .prepare(
        `SELECT li.* FROM quotation_line_items li
         JOIN hospital_quotations hq ON hq.id = li.quotation_id
         WHERE hq.patient_user_id = ?
         ORDER BY li.sort_order ASC`,
      )
      .all(patientUserId) as Array<{
      id: string;
      quotation_id: string;
      category: QuotationLineItemCategory;
      description: string;
      amount: number;
      currency: string;
    }>;

    const histRows = this.db
      .prepare(
        "SELECT * FROM quotation_status_history WHERE patient_user_id = ? ORDER BY timestamp ASC",
      )
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      request_id: string | null;
      quotation_id: string | null;
      previous_status: string | null;
      new_status: string;
      actor: string;
      note: string | null;
      timestamp: string;
    }>;

    const itemsByQuotation = new Map<string, QuotationLineItemRecord[]>();
    for (const li of liRows) {
      const list = itemsByQuotation.get(li.quotation_id) || [];
      list.push({
        id: li.id,
        quotationId: li.quotation_id,
        category: li.category,
        categoryLabel: formatLineCategoryLabel(li.category),
        description: li.description,
        amount: Number(li.amount),
        currency: li.currency,
      });
      itemsByQuotation.set(li.quotation_id, list);
    }

    const histByQuotation = new Map<string, QuotationStatusHistoryRecord[]>();
    for (const h of histRows) {
      if (!h.quotation_id) continue;
      const list = histByQuotation.get(h.quotation_id) || [];
      list.push({
        id: h.id,
        patientUserId: h.patient_user_id,
        requestId: h.request_id,
        quotationId: h.quotation_id,
        previousStatus: h.previous_status,
        newStatus: h.new_status,
        actor: h.actor,
        note: h.note,
        timestamp: h.timestamp,
      });
      histByQuotation.set(h.quotation_id, list);
    }

    return qRows.map((row) => {
      let inclusions: string[] = [];
      let exclusions: string[] = [];
      try {
        inclusions = JSON.parse(row.inclusions_json || "[]") as string[];
      } catch {
        inclusions = [];
      }
      try {
        exclusions = JSON.parse(row.exclusions_json || "[]") as string[];
      } catch {
        exclusions = [];
      }

      const effectiveStatus = computeEffectiveQuotationStatus(row.status, row.validity_date);
      const srcDoc = row.source_document_id ? docMap.get(row.source_document_id) : undefined;

      return {
        id: row.id,
        patientUserId: row.patient_user_id,
        requestId: row.request_id,
        requestHospitalId: row.request_hospital_id,
        hospitalId: row.hospital_id,
        hospitalName: row.hospital_name,
        hospitalLocation: row.hospital_location,
        treatment: row.treatment,
        department: row.department,
        quotationReference: row.quotation_reference,
        originalCurrency: row.original_currency,
        quotedTotal: Number(row.quoted_total),
        quotationDate: row.quotation_date,
        validityDate: row.validity_date,
        inclusions,
        exclusions,
        expectedStay: row.expected_stay,
        hospitalContact: row.hospital_contact,
        sourceLabel: row.source_label,
        sourceDocumentId: row.source_document_id,
        sourceDocument: srcDoc
          ? {
              id: srcDoc.id,
              documentName: srcDoc.documentName,
              originalFileName: srcDoc.originalFileName,
              mimeType: srcDoc.mimeType,
            }
          : null,
        patientNotes: row.patient_notes,
        clarificationRequestNote: row.clarification_request_note,
        status: effectiveStatus,
        acceptedNote: row.accepted_note,
        lineItems: itemsByQuotation.get(row.id) || [],
        statusHistory: histByQuotation.get(row.id) || [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  getQuotationWorkspace(user: PublicAuthUser): PatientQuotationWorkspacePayload {
    const requests = this.listRequests(user.id);
    const quotations = this.listQuotations(user.id);

    const histRows = this.db
      .prepare(
        "SELECT * FROM quotation_status_history WHERE patient_user_id = ? ORDER BY timestamp DESC LIMIT 40",
      )
      .all(user.id) as Array<{
      id: string;
      patient_user_id: string;
      request_id: string | null;
      quotation_id: string | null;
      previous_status: string | null;
      new_status: string;
      actor: string;
      note: string | null;
      timestamp: string;
    }>;

    const statusTimeline: QuotationStatusHistoryRecord[] = histRows.map((h) => ({
      id: h.id,
      patientUserId: h.patient_user_id,
      requestId: h.request_id,
      quotationId: h.quotation_id,
      previousStatus: h.previous_status,
      newStatus: h.new_status,
      actor: h.actor,
      note: h.note,
      timestamp: h.timestamp,
    }));

    const indicativeEstimates = this.portalStore.listIndicativeEstimates(user.id).map((e) => ({
      ...e,
      distinctionLabel: "Indicative treatment cost estimate — not a hospital quotation.",
    }));

    const awaitingHospitalResponse = requests.reduce(
      (acc, r) =>
        acc +
        r.hospitals.filter((h) => h.transmissionStatus !== "QUOTATION_RECEIVED").length,
      0,
    );

    return {
      summaryCounts: {
        totalRequests: requests.length,
        awaitingHospitalResponse,
        received: quotations.length,
        underReview: quotations.filter((q) => q.status === "UNDER_REVIEW").length,
        accepted: quotations.filter((q) => q.status === "ACCEPTED").length,
        expiredOrDeclined: quotations.filter(
          (q) => q.status === "DECLINED" || q.status === "EXPIRED",
        ).length,
      },
      hospitalCommunicationConnected: false,
      communicationNotice:
        "Hospital response tracking will become available when the communication workflow is connected.",
      quotations,
      requests,
      indicativeEstimates,
      statusTimeline,
    };
  }

  createQuotationRequest(
    patientUserId: string,
    input: {
      treatment: string;
      departmentId?: string | null;
      departmentName: string;
      hospitals: Array<{
        hospitalId: string;
        hospitalName: string;
        hospitalCity?: string | null;
        hospitalState?: string | null;
      }>;
      includeCaseSummary: boolean;
      sharedDocumentIds: string[];
      patientNotes?: string | null;
      consentGranted: boolean;
      consentVersion?: string;
    },
  ): QuotationRequestRecord {
    if (!input.consentGranted) {
      throw new QuotationValidationError(
        "Explicit patient consent is required before submitting a quotation request.",
      );
    }

    const uniqueDocIds = [...new Set(input.sharedDocumentIds.filter(Boolean))];
    for (const docId of uniqueDocIds) {
      this.docStore.getOwnedDocument(docId, patientUserId);
    }

    const { id: caseFileId } = this.caseStore.ensureCaseFile(patientUserId);
    const requestId = crypto.randomUUID();
    const now = new Date().toISOString();
    const consentVersion = input.consentVersion?.trim() || "v1.0-quotation-sharing";

    this.db
      .prepare(
        `INSERT INTO quotation_requests (
          id, patient_user_id, treatment, department_id, department_name, case_file_id,
          include_case_summary, shared_document_ids_json, patient_notes, status, submitted_at, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'AWAITING_HOSPITAL_RESPONSE', ?, ?, ?)`,
      )
      .run(
        requestId,
        patientUserId,
        input.treatment.trim(),
        input.departmentId?.trim() || null,
        input.departmentName.trim(),
        caseFileId,
        input.includeCaseSummary ? 1 : 0,
        JSON.stringify(uniqueDocIds),
        input.patientNotes?.trim() || null,
        now,
        now,
        now,
      );

    this.recordHistory({
      patientUserId,
      requestId,
      previousStatus: null,
      newStatus: "Request prepared",
      actor: "Patient",
      note: `Treatment: ${input.treatment.trim()} (${input.departmentName.trim()})`,
      timestamp: now,
    });

    for (const h of input.hospitals) {
      const purpose = `Individualised treatment quotation request for ${input.treatment.trim()}`;
      const grant = this.caseStore.createSharingGrant(patientUserId, {
        hospitalId: h.hospitalId,
        hospitalName: h.hospitalName,
        hospitalCity: h.hospitalCity || null,
        includeCaseSummary: input.includeCaseSummary,
        documentIds: uniqueDocIds,
        purpose,
        consentVersion,
      });

      const consentRows = this.profileStore.listConsents(patientUserId);
      const latestConsentId = consentRows[0]?.id ?? null;

      const reqHospId = crypto.randomUUID();
      this.db
        .prepare(
          `INSERT INTO quotation_request_hospitals (
            id, request_id, patient_user_id, hospital_id, hospital_name, hospital_city, hospital_state,
            consent_id, sharing_grant_id, transmission_status, updated_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONSENT_RECORDED_AWAITING_TRANSMISSION', ?, ?)`,
        )
        .run(
          reqHospId,
          requestId,
          patientUserId,
          h.hospitalId.trim(),
          h.hospitalName.trim(),
          h.hospitalCity?.trim() || null,
          h.hospitalState?.trim() || null,
          latestConsentId,
          grant.id,
          now,
          now,
        );

      // Keep Patient Overview inquiry pipeline in sync with genuine request
      this.portalStore.addHospitalInquiry({
        patientUserId,
        hospitalId: h.hospitalId,
        hospitalName: h.hospitalName,
        status: "INQUIRY_SUBMITTED",
        exploredAt: now,
        inquirySubmittedAt: now,
        consentSharedAt: now,
      });

      this.recordHistory({
        patientUserId,
        requestId,
        previousStatus: "Request prepared",
        newStatus: "Consent granted",
        actor: "Patient",
        note: `Explicit sharing consent recorded for ${h.hospitalName.trim()} (${uniqueDocIds.length} doc(s))`,
        timestamp: now,
      });
    }

    this.recordHistory({
      patientUserId,
      requestId,
      previousStatus: "Consent granted",
      newStatus: "Request submitted",
      actor: "CareGo Platform",
      note: `Request saved for ${input.hospitals.length} hospital(s); awaiting hospital communication integration`,
      timestamp: now,
    });

    this.portalStore.addJourneyEvent({
      patientUserId,
      eventType: "QUOTATION_REQUEST_SUBMITTED",
      title: `Quotation request prepared for ${input.treatment.trim()}`,
      description: `Explicit consent recorded for ${input.hospitals.map((h) => h.hospitalName).join(", ")}.`,
      statusTone: "teal",
    });

    return this.listRequests(patientUserId).find((r) => r.id === requestId)!;
  }

  /**
   * Authorised backend ingestion for genuinely received hospital quotations
   * (called strictly by ADMIN coordinator or authenticated HOSPITAL role routes).
   */
  recordReceivedQuotation(input: {
    patientUserId: string;
    requestId?: string | null;
    requestHospitalId?: string | null;
    hospitalId?: string | null;
    hospitalName: string;
    hospitalLocation?: string | null;
    treatment: string;
    department?: string | null;
    quotationReference: string;
    originalCurrency: string;
    quotedTotal: number;
    quotationDate?: string;
    validityDate?: string | null;
    inclusions?: string[];
    exclusions?: string[];
    expectedStay?: string | null;
    hospitalContact?: string | null;
    sourceLabel: string;
    sourceDocumentId?: string | null;
    lineItems?: Array<{
      category: QuotationLineItemCategory;
      description: string;
      amount: number;
      currency?: string;
    }>;
    actorLabel: string;
  }): HospitalQuotationRecord {
    if (input.requestId) {
      this.assertRequestOwnership(input.requestId, input.patientUserId);
    }
    if (input.sourceDocumentId) {
      this.docStore.getOwnedDocument(input.sourceDocumentId, input.patientUserId);
    }

    const now = new Date().toISOString();
    const quotationDate = input.quotationDate || now.slice(0, 10);
    const id = crypto.randomUUID();
    const currency = input.originalCurrency.trim().toUpperCase();

    // Sync into legacy patient_quotations table so Patient Overview summary stays unified
    const legacyQuote = this.portalStore.addQuotation({
      patientUserId: input.patientUserId,
      hospitalName: input.hospitalName.trim(),
      amountMin: Math.round(input.quotedTotal),
      amountMax: Math.round(input.quotedTotal),
      currency,
      quotedAt: quotationDate,
      validUntil: input.validityDate ?? null,
      includedServices: input.inclusions ?? [],
      excludedServices: input.exclusions ?? [],
      status: "RECEIVED",
    });

    this.db
      .prepare(
        `INSERT INTO hospital_quotations (
          id, patient_user_id, request_id, request_hospital_id, legacy_patient_quotation_id,
          hospital_id, hospital_name, hospital_location, treatment, department,
          quotation_reference, original_currency, quoted_total, quotation_date, validity_date,
          inclusions_json, exclusions_json, expected_stay, hospital_contact, source_label,
          source_document_id, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?)`,
      )
      .run(
        id,
        input.patientUserId,
        input.requestId ?? null,
        input.requestHospitalId ?? null,
        legacyQuote.id,
        input.hospitalId ?? null,
        input.hospitalName.trim(),
        input.hospitalLocation?.trim() || null,
        input.treatment.trim(),
        input.department?.trim() || null,
        input.quotationReference.trim(),
        currency,
        input.quotedTotal,
        quotationDate,
        input.validityDate?.trim() || null,
        JSON.stringify(input.inclusions ?? []),
        JSON.stringify(input.exclusions ?? []),
        input.expectedStay?.trim() || null,
        input.hospitalContact?.trim() || null,
        input.sourceLabel.trim(),
        input.sourceDocumentId ?? null,
        now,
        now,
      );

    if (input.lineItems && input.lineItems.length > 0) {
      const insertLi = this.db.prepare(
        `INSERT INTO quotation_line_items (
          id, quotation_id, category, description, amount, currency, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      input.lineItems.forEach((item, idx) => {
        insertLi.run(
          crypto.randomUUID(),
          id,
          item.category,
          item.description.trim(),
          item.amount,
          (item.currency || currency).trim().toUpperCase(),
          idx,
        );
      });
    }

    if (input.requestHospitalId) {
      this.db
        .prepare(
          `UPDATE quotation_request_hospitals
           SET transmission_status = 'QUOTATION_RECEIVED', responded_at = ?, updated_at = ?
           WHERE id = ? AND patient_user_id = ?`,
        )
        .run(now, now, input.requestHospitalId, input.patientUserId);
    }

    if (input.requestId) {
      this.db
        .prepare(
          "UPDATE quotation_requests SET status = 'PARTIAL_QUOTATIONS', updated_at = ? WHERE id = ? AND patient_user_id = ?",
        )
        .run(now, input.requestId, input.patientUserId);
    }

    this.recordHistory({
      patientUserId: input.patientUserId,
      requestId: input.requestId ?? null,
      quotationId: id,
      previousStatus: "Awaiting hospital response",
      newStatus: "Quotation received",
      actor: input.actorLabel,
      note: `${input.hospitalName.trim()} reference ${input.quotationReference.trim()}`,
      timestamp: now,
    });

    return this.listQuotations(input.patientUserId).find((q) => q.id === id)!;
  }

  updateRequestHospitalTracking(
    requestHospitalId: string,
    patientUserId: string,
    input: {
      transmissionStatus: RequestHospitalTransmissionStatus;
      note?: string | null;
      actorLabel: string;
    },
  ): void {
    const row = this.db
      .prepare(
        `SELECT id, request_id, patient_user_id, hospital_name, transmission_status
         FROM quotation_request_hospitals
         WHERE id = ? LIMIT 1`,
      )
      .get(requestHospitalId) as
      | {
          id: string;
          request_id: string;
          patient_user_id: string;
          hospital_name: string;
          transmission_status: string;
        }
      | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Quotation request hospital link not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError("forbidden_ownership", "Cross-patient tracking access denied.", 403);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE quotation_request_hospitals
         SET transmission_status = ?, hospital_response_note = COALESCE(?, hospital_response_note), responded_at = COALESCE(responded_at, ?), updated_at = ?
         WHERE id = ?`,
      )
      .run(input.transmissionStatus, input.note?.trim() || null, now, now, requestHospitalId);

    this.recordHistory({
      patientUserId,
      requestId: row.request_id,
      previousStatus: row.transmission_status,
      newStatus: formatTransmissionLabel(input.transmissionStatus),
      actor: input.actorLabel,
      note: `${row.hospital_name}: ${input.note?.trim() || "Status updated"}`,
      timestamp: now,
    });
  }

  updateQuotationReview(
    quotationId: string,
    patientUserId: string,
    input: {
      markUnderReview?: boolean;
      patientNotes?: string | null;
      clarificationRequestNote?: string | null;
    },
  ): HospitalQuotationRecord {
    const owned = this.assertQuotationOwnership(quotationId, patientUserId);
    const now = new Date().toISOString();

    let nextStatus = owned.status;
    if (input.markUnderReview && owned.status === "RECEIVED") {
      nextStatus = "UNDER_REVIEW";
      this.recordHistory({
        patientUserId,
        requestId: owned.requestId,
        quotationId,
        previousStatus: owned.status,
        newStatus: "Patient reviewing quotation",
        actor: "Patient",
        timestamp: now,
      });
    }

    if (input.clarificationRequestNote && input.clarificationRequestNote.trim()) {
      nextStatus = "UNDER_REVIEW";
      this.recordHistory({
        patientUserId,
        requestId: owned.requestId,
        quotationId,
        previousStatus: owned.status,
        newStatus: "Clarification requested",
        actor: "Patient",
        note: input.clarificationRequestNote.trim(),
        timestamp: now,
      });
    }

    this.db
      .prepare(
        `UPDATE hospital_quotations
         SET status = ?,
             patient_notes = COALESCE(?, patient_notes),
             clarification_request_note = COALESCE(?, clarification_request_note),
             updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        nextStatus,
        input.patientNotes !== undefined ? (input.patientNotes?.trim() || null) : null,
        input.clarificationRequestNote !== undefined
          ? (input.clarificationRequestNote?.trim() || null)
          : null,
        now,
        quotationId,
        patientUserId,
      );

    return this.listQuotations(patientUserId).find((q) => q.id === quotationId)!;
  }

  decideQuotation(
    quotationId: string,
    patientUserId: string,
    input: {
      decision: "ACCEPTED" | "DECLINED";
      note?: string | null;
    },
  ): HospitalQuotationRecord {
    const owned = this.assertQuotationOwnership(quotationId, patientUserId);
    const now = new Date().toISOString();
    const defaultAcceptedNote =
      "Patient marked quotation as accepted preference — not a confirmed hospital admission or clinical appointment.";

    this.db
      .prepare(
        `UPDATE hospital_quotations
         SET status = ?,
             accepted_note = ?,
             updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        input.decision,
        input.decision === "ACCEPTED" ? input.note?.trim() || defaultAcceptedNote : input.note?.trim() || null,
        now,
        quotationId,
        patientUserId,
      );

    if (owned.legacyId) {
      this.db
        .prepare("UPDATE patient_quotations SET status = ? WHERE id = ? AND patient_user_id = ?")
        .run(mapQuotationStatusToLegacy(input.decision), owned.legacyId, patientUserId);
    }

    this.recordHistory({
      patientUserId,
      requestId: owned.requestId,
      quotationId,
      previousStatus: owned.status,
      newStatus: input.decision === "ACCEPTED" ? "Accepted" : "Declined",
      actor: "Patient",
      note:
        input.note?.trim() ||
        (input.decision === "ACCEPTED"
          ? defaultAcceptedNote
          : `Patient declined quotation from ${owned.hospitalName}`),
      timestamp: now,
    });

    return this.listQuotations(patientUserId).find((q) => q.id === quotationId)!;
  }

  getOwnedQuotation(quotationId: string, patientUserId: string): HospitalQuotationRecord {
    this.assertQuotationOwnership(quotationId, patientUserId);
    return this.listQuotations(patientUserId).find((q) => q.id === quotationId)!;
  }

  buildTextQuotationSummary(q: HospitalQuotationRecord): string {
    const lines = [
      "CareGo Hospital-Provided Quotation Record",
      "=========================================",
      `Quotation Reference: ${q.quotationReference}`,
      `Hospital: ${q.hospitalName}${q.hospitalLocation ? ` (${q.hospitalLocation})` : ""}`,
      `Treatment / Procedure: ${q.treatment}${q.department ? ` · ${q.department}` : ""}`,
      `Source Attribution: ${q.sourceLabel}`,
      `Date Received: ${q.quotationDate}`,
      `Validity Date: ${q.validityDate || "Not specified by hospital"}`,
      `Original Quoted Total: ${q.originalCurrency} ${q.quotedTotal.toLocaleString()}`,
      `Expected Stay: ${q.expectedStay || "Not specified by hospital"}`,
      `Hospital Contact: ${q.hospitalContact || "Not specified"}`,
      `Current Status: ${q.status}`,
      "",
      "Supplied Cost Breakdown:",
      ...(q.lineItems.length > 0
        ? q.lineItems.map(
            (li) => `- ${li.categoryLabel}: ${li.description} — ${li.currency} ${li.amount.toLocaleString()}`,
          )
        : ["- No separate itemised breakdown supplied by hospital."]),
      "",
      "Included Services:",
      ...(q.inclusions.length > 0 ? q.inclusions.map((i) => `- ${i}`) : ["- None specified"]),
      "",
      "Excluded Services:",
      ...(q.exclusions.length > 0 ? q.exclusions.map((e) => `- ${e}`) : ["- None specified"]),
      "",
      "Notice: Hospital-provided quotation record. Confirm clinical scheduling and final settlement directly with the hospital.",
    ];
    return lines.join("\n");
  }
}
