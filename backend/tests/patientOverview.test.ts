import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { PatientPortalStore, type PatientOverviewPayload } from "../src/patientPortalStore.ts";
import type { EmailDispatchService } from "../src/emailService.ts";

class StubDisabledEmailService implements EmailDispatchService {
  isConfigured() {
    return false;
  }
  async sendPasswordResetEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendVerificationEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendAdminInviteEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
}

async function loginPatient(baseUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, expectedRole: "PATIENT" }),
  });
  assert.equal(res.status, 200);
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0].trim();
  assert.ok(cookie.startsWith("carego_session="));
  return cookie;
}

describe("CareGo Real Patient Portal Overview — 12 Workflow Scenarios & Ownership Security", () => {
  let authStore: AuthStore;
  let portalStore: PatientPortalStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  beforeEach(async () => {
    authStore = new AuthStore(":memory:");
    portalStore = new PatientPortalStore(authStore.getDatabase());
    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: portalStore,
        emailService: new StubDisabledEmailService(),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
  });

  it("Scenario 1 & 13: newly registered patient gets zero fake data, real next action, and cannot access another patient's case by ID", async () => {
    const p1 = authStore.createPatientUser({
      fullName: "Amina Patel",
      email: "amina.patel@example.com",
      country: "Kenya",
      phone: null,
      password: "CareGoUser#2026",
      acceptedTerms: true,
    });
    const p2 = authStore.createPatientUser({
      fullName: "Other Patient",
      email: "other.patient@example.com",
      country: "Ghana",
      password: "CareGoUser#2026",
      acceptedTerms: true,
    });
    const p2Case = portalStore.upsertCaseFile({
      patientUserId: p2.id,
      status: "IN_PREPARATION",
      aiExtractionStatus: "NOT_STARTED",
      humanReviewStatus: "NOT_STARTED",
    });

    const cookie = await loginPatient(baseUrl, "amina.patel@example.com", "CareGoUser#2026");
    const overviewRes = await fetch(`${baseUrl}/api/portal/patient/overview`, {
      headers: { Cookie: cookie },
    });
    assert.equal(overviewRes.status, 200);
    const data = (await overviewRes.json()) as PatientOverviewPayload;

    assert.equal(data.user.fullName, "Amina Patel");
    assert.equal(data.summaryCards.medicalRecords.uploadedCount, 0);
    assert.equal(data.summaryCards.caseFile.statusLabel, "Not started");
    assert.equal(data.summaryCards.hospitalResponses.inquiriesSubmittedCount, 0);
    assert.equal(data.summaryCards.quotations.receivedCount, 0);
    assert.equal(data.upcomingAppointments.length, 0);
    assert.equal(data.recentActivity.length, 0);
    assert.equal(data.messages.latestConversation, null);
    assert.equal(data.notifications.length, 0);
    assert.equal(data.nextAction?.title, "Complete your patient profile");
    assert.equal(data.journeyProgress.completedStages, 0);

    // Ownership test: P1 attempting to read P2's case ID returns 403 Forbidden
    const crossAccess = await fetch(`${baseUrl}/api/portal/patient/cases/${p2Case.id}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(crossAccess.status, 403);
  });

  it("Scenarios 2-6: progresses cleanly across completed profile, uploaded records, case preparation, human review, and consent", async () => {
    const p = authStore.createPatientUser({
      fullName: "Liam O'Connor",
      email: "liam@example.com",
      country: "Ireland",
      phone: "+353871234567",
      password: "CareGoUser#2026",
      acceptedTerms: true,
    });
    const cookie = await loginPatient(baseUrl, "liam@example.com", "CareGoUser#2026");

    // Scenario 2: Completed profile only -> Next step = Submit medical enquiry
    portalStore.upsertProfile(p.id, {
      preferredLanguage: "English",
      dateOfBirth: "1979-04-12",
      emergencyContact: "Claire O'Connor (+353870000000)",
    });
    let res = await fetch(`${baseUrl}/api/portal/patient/overview`, {
      headers: { Cookie: cookie },
    });
    let overview = (await res.json()) as PatientOverviewPayload;
    assert.equal(overview.profileCompletion.percentage, 100);
    assert.equal(overview.nextAction?.title, "Submit a medical enquiry");

    // Scenario 3: Enquiry submitted + document uploaded (with missing info vs organised)
    portalStore.upsertProfile(p.id, {
      enquirySubmittedAt: "2026-11-28T10:00:00.000Z",
      enquirySummary: "Knee replacement evaluation",
    });
    portalStore.addDocument({
      patientUserId: p.id,
      fileName: "Orthopaedic_XRay_Summary.pdf",
      documentType: "Imaging Report",
      status: "ORGANISED",
    });

    // Scenario 4: Case file in preparation (AI extracted, patient not yet verified)
    portalStore.upsertCaseFile({
      patientUserId: p.id,
      status: "IN_PREPARATION",
      aiExtractionStatus: "EXTRACTED",
      patientVerifiedExtraction: false,
      humanReviewStatus: "NOT_STARTED",
    });
    res = await fetch(`${baseUrl}/api/portal/patient/overview`, { headers: { Cookie: cookie } });
    overview = (await res.json()) as PatientOverviewPayload;
    assert.equal(overview.nextAction?.title, "Verify extracted medical information");
    assert.equal(overview.caseFilePreview.humanVerificationStatus, "Not started");

    // Scenario 5: Patient verified extraction, awaiting human review
    portalStore.upsertCaseFile({
      patientUserId: p.id,
      status: "AWAITING_HUMAN_REVIEW",
      aiExtractionStatus: "EXTRACTED",
      patientVerifiedExtraction: true,
      humanReviewStatus: "AWAITING_REVIEW",
    });
    res = await fetch(`${baseUrl}/api/portal/patient/overview`, { headers: { Cookie: cookie } });
    overview = (await res.json()) as PatientOverviewPayload;
    assert.equal(overview.caseFilePreview.humanVerificationStatus, "Awaiting CareGo review");
    const stage5 = overview.journeyProgress.stages.find((s) => s.number === 5);
    assert.equal(stage5?.status, "Awaiting CareGo review");

    // Scenario 6: Human review completed & patient approves -> awaiting hospital sharing consent
    portalStore.upsertCaseFile({
      patientUserId: p.id,
      status: "APPROVED",
      aiExtractionStatus: "EXTRACTED",
      patientVerifiedExtraction: true,
      humanReviewStatus: "COMPLETED",
      humanReviewedBy: "Clinical Review Team",
      humanReviewedAt: "2026-11-30T09:00:00.000Z",
      patientApprovedAt: "2026-11-30T11:00:00.000Z",
      sharingConsentGranted: false,
    });
    res = await fetch(`${baseUrl}/api/portal/patient/overview`, { headers: { Cookie: cookie } });
    overview = (await res.json()) as PatientOverviewPayload;
    assert.equal(overview.nextAction?.title, "Provide consent for hospital sharing");
    assert.equal(overview.caseFilePreview.humanVerificationStatus, "Completed by reviewer");
  });

  it("Scenarios 7-12: handles hospital inquiries, responses, quotations, confirmed appointments, unread messages, and completed journey stage", async () => {
    const p = authStore.createPatientUser({
      fullName: "Sarah Al-Harbi",
      email: "sarah.alharbi@example.com",
      country: "Saudi Arabia",
      phone: "+966500001234",
      password: "CareGoUser#2026",
      acceptedTerms: true,
    });
    portalStore.upsertProfile(p.id, {
      preferredLanguage: "Arabic",
      dateOfBirth: "1984-08-21",
      emergencyContact: "Tariq Al-Harbi",
      enquirySubmittedAt: "2026-11-20T08:00:00.000Z",
    });
    portalStore.addDocument({
      patientUserId: p.id,
      fileName: "Echo_Report.pdf",
      documentType: "Cardiology",
      status: "ORGANISED",
    });
    portalStore.upsertCaseFile({
      patientUserId: p.id,
      status: "APPROVED",
      aiExtractionStatus: "EXTRACTED",
      patientVerifiedExtraction: true,
      humanReviewStatus: "COMPLETED",
      humanReviewedAt: "2026-11-22T12:00:00.000Z",
      patientApprovedAt: "2026-11-22T14:00:00.000Z",
      sharingConsentGranted: true,
      sharingConsentAt: "2026-11-22T14:05:00.000Z",
    });

    const cookie = await loginPatient(baseUrl, "sarah.alharbi@example.com", "CareGoUser#2026");

    // Scenario 7: Hospital inquiry submitted (pending response)
    const inquiry = portalStore.addHospitalInquiry({
      patientUserId: p.id,
      hospitalName: "Verified Partner Heart Institute",
      status: "AWAITING_HOSPITAL_RESPONSE",
      inquirySubmittedAt: "2026-11-23T09:00:00.000Z",
      consentSharedAt: "2026-11-23T09:00:00.000Z",
    });
    let res = await fetch(`${baseUrl}/api/portal/patient/overview`, { headers: { Cookie: cookie } });
    let overview = (await res.json()) as PatientOverviewPayload;
    assert.equal(overview.summaryCards.hospitalResponses.inquiriesSubmittedCount, 1);
    assert.equal(overview.summaryCards.hospitalResponses.pendingResponsesCount, 1);

    // Scenario 8 & 9: Hospital response + Indicative estimate + Actual Quotation received
    portalStore.addHospitalInquiry({
      patientUserId: p.id,
      hospitalName: "Apollo Speciality Chennai",
      status: "RESPONDED",
      inquirySubmittedAt: "2026-11-24T09:00:00.000Z",
      consentSharedAt: "2026-11-24T09:00:00.000Z",
      responseSummary: "Cardiology team reviewed reports and prepared an itemised quotation.",
      respondedAt: "2026-11-25T15:00:00.000Z",
    });
    portalStore.addIndicativeEstimate({
      patientUserId: p.id,
      treatmentName: "Coronary Artery Bypass Grafting (CABG)",
      homeCountry: "Saudi Arabia",
      destinationCountry: "India",
      estimatedMin: 6000,
      estimatedMax: 10500,
      currency: "USD",
      sourceLabel: "CareGo Research Estimate",
      confidenceLevel: "Moderate",
    });
    portalStore.addQuotation({
      patientUserId: p.id,
      inquiryId: inquiry.id,
      hospitalName: "Apollo Speciality Chennai",
      amountMin: 7400,
      amountMax: 8200,
      currency: "USD",
      validUntil: "2026-12-30T00:00:00.000Z",
      includedServices: ["Surgeon fees", "7-day inpatient room", "ICU care"],
      excludedServices: ["Flights", "Extended ICU stay"],
      status: "RECEIVED",
    });

    // Scenario 10 & 11: Confirmed appointment + Unread message + Activity event
    portalStore.addAppointment({
      patientUserId: p.id,
      providerName: "Apollo International Desk",
      appointmentType: "Pre-travel video consultation",
      scheduledAt: "2026-12-08T10:30:00.000Z",
      status: "CONFIRMED",
    });
    portalStore.addAppointment({
      patientUserId: p.id,
      providerName: "Unconfirmed Slot",
      appointmentType: "Tentative call",
      scheduledAt: "2026-12-10T10:00:00.000Z",
      status: "REQUESTED",
    });
    portalStore.addMessage({
      patientUserId: p.id,
      conversationSubject: "Pre-travel cardiology call",
      senderName: "CareGo Coordination Team",
      senderRole: "COORDINATOR",
      bodyPreview: "Your video consultation slot has been confirmed.",
      isUnread: true,
    });
    portalStore.addJourneyEvent({
      patientUserId: p.id,
      eventType: "QUOTATION_RECEIVED",
      title: "Hospital quotation received",
      description: "Apollo Speciality Chennai uploaded an itemised quotation.",
      statusTone: "teal",
    });

    // Scenario 12: Mark travel coordination completed
    portalStore.upsertProfile(p.id, {
      travelCoordinatedAt: "2026-12-01T16:00:00.000Z",
    });

    res = await fetch(`${baseUrl}/api/portal/patient/overview`, { headers: { Cookie: cookie } });
    overview = (await res.json()) as PatientOverviewPayload;

    assert.equal(overview.nextAction?.title, "Compare received treatment quotations");
    assert.equal(overview.summaryCards.quotations.receivedCount, 1);
    assert.equal(overview.treatmentEstimates.indicativeEstimates.length, 1);
    assert.equal(overview.treatmentEstimates.hospitalQuotations.length, 1);
    // Only CONFIRMED appointments shown in upcomingAppointments
    assert.equal(overview.upcomingAppointments.length, 1);
    assert.equal(overview.upcomingAppointments[0].providerName, "Apollo International Desk");
    assert.equal(overview.messages.unreadCount, 1);
    assert.equal(overview.recentActivity.length, 1);
    assert.ok(overview.notifications.length >= 2);
    const stage11 = overview.journeyProgress.stages.find((s) => s.number === 11);
    assert.equal(stage11?.status, "Completed");
  });
});
