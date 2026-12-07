import type {
  FollowUpEventKind,
  PatientAppointmentItem,
  PatientJourneyWorkspacePayload,
  VisaStatus,
} from "../types/patientJourney";

async function journeyApiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export function fetchPatientJourney(): Promise<PatientJourneyWorkspacePayload> {
  return journeyApiJson<PatientJourneyWorkspacePayload>("/api/portal/patient/journey", {
    method: "GET",
  });
}

export function submitJourneyEnquiry(payload: {
  treatmentName: string;
  homeCountry?: string | null;
  destinationCountry?: string | null;
  notes?: string | null;
}): Promise<PatientJourneyWorkspacePayload> {
  return journeyApiJson<PatientJourneyWorkspacePayload>("/api/portal/patient/journey/enquiry", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveJourneyTravelCoordination(payload: {
  visaStatus: VisaStatus;
  visaNotes?: string | null;
  flightDetails?: string | null;
  accommodationDetails?: string | null;
  admissionDate?: string | null;
  hospitalName?: string | null;
  coordinatorNote?: string | null;
}): Promise<PatientJourneyWorkspacePayload> {
  return journeyApiJson<PatientJourneyWorkspacePayload>("/api/portal/patient/journey/travel", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function requestJourneyConsultation(payload: {
  providerName: string;
  appointmentType: string;
  scheduledAt: string;
}): Promise<{
  appointment: PatientAppointmentItem;
  workspace: PatientJourneyWorkspacePayload;
}> {
  return journeyApiJson<{
    appointment: PatientAppointmentItem;
    workspace: PatientJourneyWorkspacePayload;
  }>("/api/portal/patient/journey/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function addJourneyFollowUpUpdate(payload: {
  eventKind: FollowUpEventKind;
  title: string;
  notes?: string | null;
  eventDate?: string | null;
  documentId?: string | null;
}): Promise<{
  update: unknown;
  workspace: PatientJourneyWorkspacePayload;
}> {
  return journeyApiJson<{
    update: unknown;
    workspace: PatientJourneyWorkspacePayload;
  }>("/api/portal/patient/journey/follow-up", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
