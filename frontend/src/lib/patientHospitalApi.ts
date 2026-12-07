import type {
  HospitalDirectoryMetaResponse,
  HospitalDiscoveryRecord,
  HospitalSearchResponse,
  PatientShortlistItem,
} from "../types/hospitalDiscovery";

async function hospitalApiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function fetchHospitalDirectoryMeta(): Promise<HospitalDirectoryMetaResponse> {
  return hospitalApiJson<HospitalDirectoryMetaResponse>("/api/hospitals/meta", { method: "GET" });
}

export async function searchPatientHospitals(
  params: {
    city?: string;
    state?: string;
    q?: string;
    specialty?: string;
    hospitalType?: string;
    accreditation?: string;
    sort?: string;
    userLat?: number | null;
    userLng?: number | null;
    page?: number;
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<HospitalSearchResponse> {
  const qs = new URLSearchParams();
  if (params.city && !/^all(\s+(cities|india))?$/i.test(params.city.trim())) {
    qs.set("city", params.city.trim());
  }
  if (params.state && !/^all/i.test(params.state.trim())) {
    qs.set("state", params.state.trim());
  }
  if (params.q && params.q.trim()) qs.set("q", params.q.trim());
  if (params.specialty && !/^all/i.test(params.specialty.trim())) {
    qs.set("specialty", params.specialty.trim());
  }
  if (params.hospitalType && !/^all/i.test(params.hospitalType.trim())) {
    qs.set("hospitalType", params.hospitalType.trim());
  }
  if (params.accreditation && !/^all/i.test(params.accreditation.trim())) {
    qs.set("accreditation", params.accreditation.trim());
  }
  if (params.sort) qs.set("sort", params.sort);
  if (typeof params.userLat === "number" && typeof params.userLng === "number") {
    qs.set("userLat", String(params.userLat));
    qs.set("userLng", String(params.userLng));
  }
  qs.set("page", String(params.page || 1));
  qs.set("limit", String(params.limit || 18));

  const res = await fetch(`/api/hospitals/search?${qs.toString()}`, {
    method: "GET",
    credentials: "same-origin",
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : `Search failed (${res.status}).`);
  }
  return data as unknown as HospitalSearchResponse;
}

export async function fetchHospitalDetails(hospitalId: string): Promise<{
  hospital: HospitalDiscoveryRecord;
  transparencyNotice?: string;
  clinicalDisclaimer?: string;
}> {
  return hospitalApiJson<{
    hospital: HospitalDiscoveryRecord;
    transparencyNotice?: string;
    clinicalDisclaimer?: string;
  }>(`/api/hospitals/${encodeURIComponent(hospitalId)}`, { method: "GET" });
}

export async function fetchPatientShortlist(): Promise<PatientShortlistItem[]> {
  const res = await hospitalApiJson<{ items: PatientShortlistItem[] }>(
    "/api/portal/patient/hospital-shortlist",
    { method: "GET" },
  );
  return res.items || [];
}

export async function saveHospitalToShortlist(
  hospital: HospitalDiscoveryRecord,
  patientNotes?: string | null,
): Promise<PatientShortlistItem[]> {
  const res = await hospitalApiJson<{ items: PatientShortlistItem[] }>(
    "/api/portal/patient/hospital-shortlist",
    {
      method: "POST",
      body: JSON.stringify({
        hospital: {
          ...hospital,
          photoName: hospital.photos?.[0]?.name ?? hospital.photoName ?? null,
        },
        patientNotes: patientNotes ?? null,
      }),
    },
  );
  return res.items || [];
}

export async function updateShortlistNotes(
  shortlistId: string,
  patientNotes: string | null,
): Promise<PatientShortlistItem[]> {
  const res = await hospitalApiJson<{ items: PatientShortlistItem[] }>(
    `/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ patientNotes }),
    },
  );
  return res.items || [];
}

export async function removeHospitalFromShortlist(
  shortlistId: string,
): Promise<PatientShortlistItem[]> {
  const res = await hospitalApiJson<{ items: PatientShortlistItem[] }>(
    `/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
    { method: "DELETE" },
  );
  return res.items || [];
}
