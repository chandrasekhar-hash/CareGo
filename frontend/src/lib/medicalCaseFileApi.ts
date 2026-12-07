import type {
  CaseConfirmationAction,
  CaseEntryKind,
  CaseOriginType,
  CaseTargetSection,
  PatientCaseWorkspace,
  StructuredCaseSummary,
} from "../types/medicalCaseFile";

async function caseApiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  }
  return data as T;
}

export function fetchCaseWorkspace(): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>("/api/portal/patient/case-file", { method: "GET" });
}

export async function addCaseEntry(payload: {
  entryKind: CaseEntryKind;
  eventType: string;
  title: string;
  description: string;
  entryDate?: string | null;
  originType?: CaseOriginType;
  sourceDocumentId?: string | null;
  sourcePage?: string | null;
  sourceSection?: string | null;
}): Promise<PatientCaseWorkspace> {
  const res = await caseApiJson<{ workspace: PatientCaseWorkspace }>(
    "/api/portal/patient/case-file/entries",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.workspace;
}

export function updateCaseEntry(
  entryId: string,
  payload: {
    eventType?: string;
    title?: string;
    description?: string;
    entryDate?: string | null;
    sourceDocumentId?: string | null;
    sourcePage?: string | null;
    sourceSection?: string | null;
    confirmationStatus?: "UNCONFIRMED" | "PATIENT_CONFIRMED" | "MARKED_INCORRECT" | "CLARIFICATION_REQUESTED";
    patientCorrectionNote?: string | null;
  },
): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>(
    `/api/portal/patient/case-file/entries/${encodeURIComponent(entryId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteCaseEntry(entryId: string): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>(
    `/api/portal/patient/case-file/entries/${encodeURIComponent(entryId)}`,
    { method: "DELETE" },
  );
}

export function submitCaseConfirmation(payload: {
  targetSection: CaseTargetSection;
  targetEntryId?: string | null;
  action: CaseConfirmationAction;
  note?: string | null;
}): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>("/api/portal/patient/case-file/confirmations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveCaseTreatmentNotes(payload: {
  previousTreatmentNotes?: string | null;
  questionsOrConcerns?: string | null;
}): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>("/api/portal/patient/case-file/treatment-notes", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function generateStructuredCaseSummary(): Promise<{
  summary: StructuredCaseSummary;
  workspace: PatientCaseWorkspace;
}> {
  return caseApiJson<{ summary: StructuredCaseSummary; workspace: PatientCaseWorkspace }>(
    "/api/portal/patient/case-file/generate-summary",
    { method: "POST" },
  );
}

export function submitCaseForHumanReview(): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>("/api/portal/patient/case-file/submit-for-review", {
    method: "POST",
  });
}

export async function createHospitalSharingGrant(payload: {
  hospitalId?: string | null;
  hospitalName: string;
  hospitalCity?: string | null;
  includeCaseSummary: boolean;
  documentIds: string[];
  purpose: string;
  consentVersion?: string;
}): Promise<PatientCaseWorkspace> {
  const res = await caseApiJson<{ workspace: PatientCaseWorkspace }>(
    "/api/portal/patient/case-file/sharing-grants",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.workspace;
}

export function revokeHospitalSharingGrant(grantId: string): Promise<PatientCaseWorkspace> {
  return caseApiJson<PatientCaseWorkspace>(
    `/api/portal/patient/case-file/sharing-grants/${encodeURIComponent(grantId)}/revoke`,
    { method: "POST" },
  );
}

export interface PickerHospitalItem {
  id: string;
  name: string;
  city: string;
  state: string;
}

export async function searchHospitalsForCaseSharing(
  city: string,
  q: string,
): Promise<PickerHospitalItem[]> {
  const qs = new URLSearchParams();
  if (city.trim()) qs.set("city", city.trim());
  if (q.trim()) qs.set("q", q.trim());
  qs.set("limit", "10");

  const res = await fetch(`/api/hospitals/search?${qs.toString()}`, {
    method: "GET",
    credentials: "same-origin",
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { hospitals?: PickerHospitalItem[] };
  return data.hospitals || [];
}
