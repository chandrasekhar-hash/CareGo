import type {
  ConsentType,
  MedicalBackgroundStatus,
  MedicalHistoryType,
  PatientProfileWorkspace,
} from "../types/patientProfile";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export function fetchPatientProfile(): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/profile", { method: "GET" });
}

export function savePersonalInfo(payload: {
  fullName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  country: string;
  state?: string | null;
  city?: string | null;
  phoneNumber?: string | null;
  preferredLanguage?: string | null;
  onboardingStep?: number;
}): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/profile/personal", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function saveContactInfo(payload: {
  phoneNumber?: string | null;
}): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/profile/contact", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function saveCommunicationPrefs(payload: {
  preferredMethod?: string | null;
  preferredLanguage?: string | null;
  preferredContactTime?: string | null;
  onboardingStep?: number;
}): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/profile/communication", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function saveMedicalStatus(payload: {
  allergiesStatus?: MedicalBackgroundStatus;
  medicationsStatus?: MedicalBackgroundStatus;
  conditionsStatus?: MedicalBackgroundStatus;
}): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/profile/medical-status", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function addEmergencyContact(payload: {
  fullName: string;
  relationship: string;
  countryCode: string;
  phoneNumber: string;
  email?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>(
    "/api/portal/patient/emergency-contacts",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.profile;
}

export function updateEmergencyContact(
  id: string,
  payload: {
    fullName: string;
    relationship: string;
    countryCode: string;
    phoneNumber: string;
    email?: string | null;
  },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/emergency-contacts/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteEmergencyContact(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/emergency-contacts/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function addAllergy(payload: {
  allergyName: string;
  reaction?: string | null;
  notes?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>("/api/portal/patient/allergies", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.profile;
}

export function updateAllergy(
  id: string,
  payload: { allergyName: string; reaction?: string | null; notes?: string | null },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(`/api/portal/patient/allergies/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAllergy(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(`/api/portal/patient/allergies/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function addMedication(payload: {
  medicationName: string;
  dosage?: string | null;
  frequency?: string | null;
  notes?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>(
    "/api/portal/patient/medications",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.profile;
}

export function updateMedication(
  id: string,
  payload: {
    medicationName: string;
    dosage?: string | null;
    frequency?: string | null;
    notes?: string | null;
  },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/medications/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteMedication(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/medications/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function addCondition(payload: {
  conditionName: string;
  diagnosedDate?: string | null;
  currentStatus?: string | null;
  notes?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>(
    "/api/portal/patient/conditions",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.profile;
}

export function updateCondition(
  id: string,
  payload: {
    conditionName: string;
    diagnosedDate?: string | null;
    currentStatus?: string | null;
    notes?: string | null;
  },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/conditions/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteCondition(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/conditions/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function addMedicalHistory(payload: {
  historyType: MedicalHistoryType;
  description: string;
  eventDate?: string | null;
  notes?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>(
    "/api/portal/patient/medical-history",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.profile;
}

export function updateMedicalHistory(
  id: string,
  payload: {
    historyType: MedicalHistoryType;
    description: string;
    eventDate?: string | null;
    notes?: string | null;
  },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/medical-history/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteMedicalHistory(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/medical-history/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function addTreatmentInterest(payload: {
  department: string;
  conditionOrProcedure?: string | null;
  destinationCountry: string;
  notes?: string | null;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>(
    "/api/portal/patient/treatment-interests",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.profile;
}

export function updateTreatmentInterest(
  id: string,
  payload: {
    department: string;
    conditionOrProcedure?: string | null;
    destinationCountry: string;
    notes?: string | null;
  },
): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/treatment-interests/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteTreatmentInterest(id: string): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>(
    `/api/portal/patient/treatment-interests/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function submitConsentDecision(payload: {
  consentType: ConsentType;
  granted: boolean;
  purpose: string;
  sharingScope?: string | null;
  recipientHospitalName?: string | null;
  consentVersion?: string;
}): Promise<PatientProfileWorkspace> {
  const res = await apiJson<{ profile: PatientProfileWorkspace }>("/api/portal/patient/consents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.profile;
}

export function saveOnboardingProgress(payload: {
  currentStep?: number;
  complete?: boolean;
}): Promise<PatientProfileWorkspace> {
  return apiJson<PatientProfileWorkspace>("/api/portal/patient/onboarding", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
