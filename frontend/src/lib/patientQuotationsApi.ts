import type {
  DepartmentOption,
  HospitalQuotationItem,
  PatientQuotationWorkspace,
  TreatmentOption,
  VerifiedExchangeRate,
} from "../types/patientQuotations";

async function quoteApiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export function fetchQuotationWorkspace(): Promise<PatientQuotationWorkspace> {
  return quoteApiJson<PatientQuotationWorkspace>("/api/portal/patient/quotations", {
    method: "GET",
  });
}

export function createQuotationRequest(payload: {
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
}): Promise<{ workspace: PatientQuotationWorkspace }> {
  return quoteApiJson<{ workspace: PatientQuotationWorkspace }>(
    "/api/portal/patient/quotation-requests",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function updateQuotationReview(
  quotationId: string,
  payload: {
    markUnderReview?: boolean;
    patientNotes?: string | null;
    clarificationRequestNote?: string | null;
  },
): Promise<{ quotation: HospitalQuotationItem; workspace: PatientQuotationWorkspace }> {
  return quoteApiJson<{ quotation: HospitalQuotationItem; workspace: PatientQuotationWorkspace }>(
    `/api/portal/patient/quotations/${encodeURIComponent(quotationId)}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function decideQuotation(
  quotationId: string,
  payload: {
    decision: "ACCEPTED" | "DECLINED";
    note?: string | null;
  },
): Promise<{ quotation: HospitalQuotationItem; workspace: PatientQuotationWorkspace }> {
  return quoteApiJson<{ quotation: HospitalQuotationItem; workspace: PatientQuotationWorkspace }>(
    `/api/portal/patient/quotations/${encodeURIComponent(quotationId)}/decision`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function getQuotationDownloadUrl(quotationId: string): string {
  return `/api/portal/patient/quotations/${encodeURIComponent(quotationId)}/download`;
}

export async function fetchMedicalDepartments(): Promise<DepartmentOption[]> {
  const res = await quoteApiJson<{ departments: DepartmentOption[] }>("/api/departments", {
    method: "GET",
  });
  return res.departments || [];
}

export async function searchCatalogueTreatments(
  departmentId?: string,
  q?: string,
): Promise<TreatmentOption[]> {
  const qs = new URLSearchParams();
  if (departmentId) qs.set("departmentId", departmentId);
  if (q && q.trim()) qs.set("q", q.trim());
  qs.set("limit", "100");
  const res = await quoteApiJson<{ entries: TreatmentOption[] }>(
    `/api/treatment-catalogue?${qs.toString()}`,
    { method: "GET" },
  );
  return res.entries || [];
}

export function fetchVerifiedExchangeRateApi(
  from: string,
  to: string,
): Promise<VerifiedExchangeRate> {
  const qs = new URLSearchParams({ from, to });
  return quoteApiJson<VerifiedExchangeRate>(`/api/exchange-rate?${qs.toString()}`, {
    method: "GET",
  });
}
