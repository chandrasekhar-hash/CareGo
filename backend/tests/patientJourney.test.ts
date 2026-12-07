import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { PatientPortalStore } from "../src/patientPortalStore.ts";
import { PatientProfileStore } from "../src/patientProfileStore.ts";
import { MedicalDocumentStore } from "../src/medicalDocumentStore.ts";
import { MedicalCaseStore } from "../src/medicalCaseStore.ts";
import { PatientShortlistStore } from "../src/patientShortlistStore.ts";
import { PatientQuotationStore } from "../src/patientQuotationStore.ts";
import { PatientJourneyStore } from "../src/patientJourneyStore.ts";
import { LocalPrivateDocumentStorage } from "../src/documentStorage.ts";
import { computeTotpCode, generateTotpSecret } from "../src/authSecurity.ts";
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

const VALID_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "ascii",
);

function cookieFrom(res: Response): string {
  return (res.headers.get("set-cookie") || "").split(";")[0].trim();
}

describe("CareGo Real Patient Treatment Journey Tracker (All 10 Scenarios)", () => {
  let tmpDir: string;
  let dbPath: string;
  let storageDir: string;
  let authStore: AuthStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServer() {
    authStore = new AuthStore(dbPath);
    const db = authStore.getDatabase();
    const portalStore = new PatientPortalStore(db);
    const profileStore = new PatientProfileStore(db, authStore);
    const documentStore = new MedicalDocumentStore(db);
    const caseStore = new MedicalCaseStore(db, profileStore, documentStore);
    const shortlistStore = new PatientShortlistStore(db);
    const quotationStore = new PatientQuotationStore(
      db,
      profileStore,
      documentStore,
      caseStore,
      portalStore,
    );
    const journeyStore = new PatientJourneyStore(
      db,
      portalStore,
      profileStore,
      documentStore,
      caseStore,
      shortlistStore,
      quotationStore,
    );

    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: portalStore,
        patientProfileStore: profileStore,
        medicalDocumentStore: documentStore,
        medicalCaseStore: caseStore,
        patientShortlistStore: shortlistStore,
        patientQuotationStore: quotationStore,
        patientJourneyStore: journeyStore,
        documentStorage: new LocalPrivateDocumentStorage(storageDir),
        emailService: new StubDisabledEmailService(),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }

  async function shutdown() {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-journey-test-"));
    dbPath = path.join(tmpDir, "auth.sqlite");
    storageDir = path.join(tmpDir, "private-docs");
    await bootServer();
  });

  afterEach(async () => {
    await shutdown();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function registerPatient(email: string, fullName: string) {
    const res = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        email,
        country: "Kenya",
        phone: "+254700000123",
        password: "JourneyPassword!99",
        confirmPassword: "JourneyPassword!99",
        acceptedTerms: true,
      }),
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as { user: { id: string } };
    return { cookie: cookieFrom(res), userId: json.user.id };
  }

  async function uploadPdf(cookie: string, fileName: string, category = "Blood and Laboratory Reports") {
    const form = new FormData();
    form.append("files", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), fileName);
    form.append(
      "itemsMetadata",
      JSON.stringify([{ documentName: fileName, category }]),
    );
    const res = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as { uploaded: Array<{ id: string }> };
    return json.uploaded[0].id;
  }

  it("covers all 10 real patient treatment journey scenarios, security rules, and DB persistence", async () => {
    // ------------------------------------------------------------------
    // Scenario 1: Empty State for Newly Registered Patient
    // ------------------------------------------------------------------
    const patientA = await registerPatient("journey.alpha@example.com", "Amina Yusuf");
    const patientB = await registerPatient("journey.beta@example.com", "Kofi Mensah");

    const j1Res = await fetch(`${baseUrl}/api/portal/patient/journey`, {
      headers: { Cookie: patientA.cookie },
    });
    assert.equal(j1Res.status, 200);
    const j1 = (await j1Res.json()) as any;
    assert.equal(j1.isNewEmptyJourney, true);
    assert.equal(j1.journey.completedCount, 0);
    assert.equal(j1.journey.totalStages, 10);
    assert.equal(j1.journey.currentTreatment, null);
    assert.equal(j1.notifications.length, 0);
    assert.equal(j1.appointments.length, 0);
    assert.equal(j1.travelCoordination, null);
    assert.equal(j1.followUpUpdates.length, 0);
    assert.equal(j1.milestones.length, 10);
    assert.ok(j1.milestones.every((m: any) => m.status === "NOT_STARTED"));
    assert.equal(j1.nextAction.key, "complete_profile");

    // ------------------------------------------------------------------
    // Scenario 2: Initial Enquiry + Incomplete Profile -> Completed Profile
    // ------------------------------------------------------------------
    const enqRes = await fetch(`${baseUrl}/api/portal/patient/journey/enquiry`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        treatmentName: "Coronary Artery Bypass Grafting (CABG)",
        homeCountry: "Kenya",
        destinationCountry: "India",
        notes: "Seeking cardiac evaluation in Chennai or Bengaluru",
      }),
    });
    assert.equal(enqRes.status, 201);
    const jEnq = (await enqRes.json()) as any;
    assert.equal(jEnq.isNewEmptyJourney, false);
    assert.equal(jEnq.milestones[0].status, "COMPLETED");
    assert.equal(jEnq.journey.currentTreatment, "Coronary Artery Bypass Grafting (CABG)");

    // Partial profile edit only -> Stage 2 must remain WAITING_PATIENT (not prematurely completed)
    const partialRes = await fetch(`${baseUrl}/api/portal/patient/profile/personal`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        fullName: "Amina Yusuf",
        dateOfBirth: "1982-05-14",
        country: "Kenya",
        city: "Nairobi",
      }),
    });
    assert.equal(partialRes.status, 200);

    const jPartialRes = await fetch(`${baseUrl}/api/portal/patient/journey`, {
      headers: { Cookie: patientA.cookie },
    });
    const jPartial = (await jPartialRes.json()) as any;
    assert.equal(jPartial.milestones[1].status, "WAITING_PATIENT");
    assert.equal(jPartial.nextAction.key, "complete_profile");

    // Complete communication + medical background + privacy consent
    assert.equal(
      (
        await fetch(`${baseUrl}/api/portal/patient/profile/communication`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
          body: JSON.stringify({
            preferredMethod: "WhatsApp",
            preferredLanguage: "English",
            preferredContactTime: "Morning EAT",
          }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/portal/patient/profile/medical-status`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
          body: JSON.stringify({
            allergiesStatus: "NONE_KNOWN",
            medicationsStatus: "NONE_KNOWN",
            conditionsStatus: "NONE_KNOWN",
          }),
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/portal/patient/consents`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
          body: JSON.stringify({
            consentType: "PRIVACY_PROCESSING",
            granted: true,
            purpose: "Allow CareGo coordination of patient profile and medical journey.",
          }),
        })
      ).status,
      201,
    );

    const jProfileDoneRes = await fetch(`${baseUrl}/api/portal/patient/journey`, {
      headers: { Cookie: patientA.cookie },
    });
    const jProfileDone = (await jProfileDoneRes.json()) as any;
    assert.equal(jProfileDone.milestones[1].status, "COMPLETED");
    assert.equal(jProfileDone.nextAction.key, "upload_records");

    // ------------------------------------------------------------------
    // Scenario 3: Record Upload Progression
    // ------------------------------------------------------------------
    const docA1 = await uploadPdf(patientA.cookie, "coronary-angiogram.pdf", "Radiology and Imaging Reports");
    const docA2 = await uploadPdf(patientA.cookie, "cardiac-discharge.pdf", "Discharge Summaries");

    const jDocsRes = await fetch(`${baseUrl}/api/portal/patient/journey`, {
      headers: { Cookie: patientA.cookie },
    });
    const jDocs = (await jDocsRes.json()) as any;
    assert.equal(jDocs.milestones[2].status, "COMPLETED");
    assert.equal(jDocs.milestones[2].relatedDocuments.length, 2);
    assert.ok(jDocs.activities.some((a: any) => a.eventType === "DOCUMENT_UPLOADED"));
    assert.equal(jDocs.nextAction.key, "review_case_file");

    // ------------------------------------------------------------------
    // Scenario 4: Medical Case File + Authorised Human Review Workflow
    // ------------------------------------------------------------------
    const submitReviewRes = await fetch(`${baseUrl}/api/portal/patient/case-file/submit-for-review`, {
      method: "POST",
      headers: { Cookie: patientA.cookie },
    });
    assert.equal(submitReviewRes.status, 200);
    const casePayload = (await submitReviewRes.json()) as { caseFile: { id: string } };

    const jAwaitingReview = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: patientA.cookie } })
    ).json()) as any;
    assert.equal(jAwaitingReview.milestones[3].status, "COMPLETED");
    assert.equal(jAwaitingReview.milestones[4].status, "IN_PROGRESS");
    assert.equal(jAwaitingReview.nextAction.key, "awaiting_human_review");

    // Security check: Patient CANNOT forge human review
    const patientForgeReview = await fetch(
      `${baseUrl}/api/portal/admin/case-files/${casePayload.caseFile.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
        body: JSON.stringify({
          reviewerName: "Fake Self",
          qualification: "MD",
        }),
      },
    );
    assert.equal(patientForgeReview.status, 403);

    // Boot Authorised Admin & perform real review
    const adminSecret = generateTotpSecret();
    authStore.createPrivilegedUser({
      fullName: "Dr. Meera Iyer",
      email: "reviewer.journey@carego.example",
      role: "ADMIN",
      status: "ACTIVE",
      password: "AdminJourneyPass!2026",
      emailVerified: true,
      mfaEnabled: true,
      mfaSecret: adminSecret,
    });
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "reviewer.journey@carego.example",
        password: "AdminJourneyPass!2026",
        expectedRole: "ADMIN",
        mfaCode: computeTotpCode(adminSecret),
      }),
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = cookieFrom(adminLogin);

    const reviewDoneRes = await fetch(
      `${baseUrl}/api/portal/admin/case-files/${casePayload.caseFile.id}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          reviewerName: "Dr. Meera Iyer",
          qualification: "CareGo Senior Medical Coordinator",
          notes: "Angiogram and cardiac summary verified.",
        }),
      },
    );
    assert.equal(reviewDoneRes.status, 200);

    const jReviewed = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: patientA.cookie } })
    ).json()) as any;
    assert.equal(jReviewed.milestones[4].status, "COMPLETED");
    assert.ok(jReviewed.notifications.some((n: any) => n.kind === "CASE_REVIEW_COMPLETED"));
    assert.equal(jReviewed.nextAction.key, "review_consent");

    // ------------------------------------------------------------------
    // Scenario 5: Hospital Selection & Sharing Consent
    // ------------------------------------------------------------------
    const grantRes = await fetch(`${baseUrl}/api/portal/patient/case-file/sharing-grants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        hospitalId: "hosp-apollo-che",
        hospitalName: "Apollo Hospitals, Chennai",
        hospitalCity: "Chennai",
        includeCaseSummary: true,
        documentIds: [docA1],
        purpose: "Authorise Apollo Hospitals Chennai to review case summary and angiogram.",
      }),
    });
    assert.equal(grantRes.status, 201);

    const jConsent = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: patientA.cookie } })
    ).json()) as any;
    assert.equal(jConsent.milestones[5].status, "COMPLETED");
    assert.equal(jConsent.nextAction.key, "request_quotations");

    // ------------------------------------------------------------------
    // Scenario 6 & 7: Quotation Request -> Hospital Quotation Received
    // ------------------------------------------------------------------
    const qReqRes = await fetch(`${baseUrl}/api/portal/patient/quotation-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        departmentName: "Cardiology & Cardiothoracic Surgery",
        hospitals: [
          {
            hospitalId: "hosp-apollo-che",
            hospitalName: "Apollo Hospitals, Chennai",
            hospitalCity: "Chennai",
            hospitalState: "Tamil Nadu",
          },
        ],
        includeCaseSummary: true,
        sharedDocumentIds: [docA1],
        consentGranted: true,
      }),
    });
    assert.equal(qReqRes.status, 201);
    const qReqJson = (await qReqRes.json()) as { request: { id: string; hospitals: Array<{ id: string }> } };

    const jQuoteWait = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: patientA.cookie } })
    ).json()) as any;
    assert.equal(jQuoteWait.milestones[6].status, "WAITING_HOSPITAL");
    assert.equal(jQuoteWait.nextAction.key, "awaiting_hospital_quotation");

    const ingestQuoteRes = await fetch(`${baseUrl}/api/portal/admin/quotations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        patientUserId: patientA.userId,
        requestId: qReqJson.request.id,
        requestHospitalId: qReqJson.request.hospitals[0].id,
        hospitalId: "hosp-apollo-che",
        hospitalName: "Apollo Hospitals, Chennai",
        hospitalLocation: "Chennai, Tamil Nadu",
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        department: "Cardiology & Cardiothoracic Surgery",
        quotationReference: "APL-JRN-2026-101",
        originalCurrency: "INR",
        quotedTotal: 520000,
        quotationDate: "2026-04-10",
        validityDate: "2027-04-10",
        inclusions: ["Surgeon fees", "7 days inpatient ward"],
        exclusions: ["Airfare"],
        sourceLabel: "Apollo International Patient Desk",
        sourceDocumentId: docA1,
      }),
    });
    assert.equal(ingestQuoteRes.status, 201);
    const ingestedQuote = ((await ingestQuoteRes.json()) as { quotation: { id: string } }).quotation;

    const jQuoteRecv = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: patientA.cookie } })
    ).json()) as any;
    assert.equal(jQuoteRecv.milestones[6].status, "COMPLETED");
    assert.equal(jQuoteRecv.milestones[7].status, "WAITING_PATIENT");
    assert.ok(jQuoteRecv.notifications.some((n: any) => n.kind === "HOSPITAL_RESPONSE"));

    // Accept the quotation so hospital selection is official
    const acceptQuoteRes = await fetch(
      `${baseUrl}/api/portal/patient/quotations/${ingestedQuote.id}/decision`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
        body: JSON.stringify({ decision: "ACCEPTED", note: "Proceeding with Apollo Chennai" }),
      },
    );
    assert.equal(acceptQuoteRes.status, 200);

    // ------------------------------------------------------------------
    // Scenario 8: Appointment Request (Pending) vs Hospital/Admin Confirmation
    // ------------------------------------------------------------------
    const apptReqRes = await fetch(`${baseUrl}/api/portal/patient/journey/appointments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        providerName: "Apollo Hospitals, Chennai",
        appointmentType: "Pre-treatment Cardiothoracic Video Consultation",
        scheduledAt: "2027-02-20 11:00 IST",
      }),
    });
    assert.equal(apptReqRes.status, 201);
    const apptJson = (await apptReqRes.json()) as {
      appointment: { id: string; status: string };
      workspace: any;
    };
    assert.equal(apptJson.appointment.status, "REQUESTED");
    assert.equal(apptJson.workspace.milestones[7].status, "WAITING_HOSPITAL");
    assert.equal(apptJson.workspace.nextAction.key, "awaiting_appointment");

    // Patient cannot self-confirm appointment via admin endpoint
    const patientSelfConfirm = await fetch(
      `${baseUrl}/api/portal/admin/appointments/${apptJson.appointment.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
        body: JSON.stringify({ status: "CONFIRMED" }),
      },
    );
    assert.equal(patientSelfConfirm.status, 403);

    // Authorised coordinator confirms the appointment
    const adminConfirmRes = await fetch(
      `${baseUrl}/api/portal/admin/appointments/${apptJson.appointment.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ status: "CONFIRMED" }),
      },
    );
    assert.equal(adminConfirmRes.status, 200);
    const confirmedResJson = (await adminConfirmRes.json()) as {
      appointment: { status: string; confirmedAt: string | null };
    };
    assert.equal(confirmedResJson.appointment.status, "CONFIRMED");
    assert.ok(confirmedResJson.appointment.confirmedAt);

    // Travel coordination + honest visa disclaimer + Follow-up update with discharge document
    const travelRes = await fetch(`${baseUrl}/api/portal/patient/journey/travel`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        visaStatus: "APPLIED",
        visaNotes: "Medical visa application filed with invitation letter",
        flightDetails: "Kenya Airways KQ-210 arriving Chennai",
        accommodationDetails: "Hospital guesthouse booked",
        admissionDate: "2027-03-02",
        hospitalName: "Apollo Hospitals, Chennai",
      }),
    });
    assert.equal(travelRes.status, 200);
    const travelWs = (await travelRes.json()) as any;
    assert.equal(travelWs.travelCoordination.visaDisclaimer, "CareGo does not guarantee visa approval.");
    assert.equal(travelWs.milestones[8].status, "IN_PROGRESS");

    const followUpRes = await fetch(`${baseUrl}/api/portal/patient/journey/follow-up`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        eventKind: "FOLLOW_UP_SCHEDULED",
        title: "2-week post-CABG cardiology review scheduled",
        eventDate: "2027-03-20",
        notes: "Attach cardiac discharge summary for review",
        documentId: docA2,
      }),
    });
    assert.equal(followUpRes.status, 201);
    const followUpWs = (await followUpRes.json()) as { workspace: any };
    assert.equal(followUpWs.workspace.milestones[7].status, "COMPLETED");
    assert.equal(followUpWs.workspace.milestones[9].status, "COMPLETED");
    assert.ok(
      followUpWs.workspace.notifications.some((n: any) => n.kind === "APPOINTMENT_CONFIRMED"),
    );

    // ------------------------------------------------------------------
    // Scenario 9: Logout / Re-login + Cold DB Server Restart Persistence
    // ------------------------------------------------------------------
    await shutdown();
    await bootServer();

    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "journey.alpha@example.com",
        password: "JourneyPassword!99",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(reloginRes.status, 200);
    const freshCookieA = cookieFrom(reloginRes);

    const persistedWs = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: freshCookieA } })
    ).json()) as any;
    assert.equal(persistedWs.milestones[0].status, "COMPLETED");
    assert.equal(persistedWs.milestones[4].status, "COMPLETED");
    assert.equal(persistedWs.milestones[7].status, "COMPLETED");
    assert.equal(persistedWs.milestones[9].status, "COMPLETED");
    assert.equal(persistedWs.travelCoordination.visaStatus, "APPLIED");
    assert.equal(persistedWs.followUpUpdates[0].documentId, docA2);

    // ------------------------------------------------------------------
    // Scenario 10: Cross-Patient Isolation
    // ------------------------------------------------------------------
    const loginB = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "journey.beta@example.com",
        password: "JourneyPassword!99",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(loginB.status, 200);
    const cookieB = cookieFrom(loginB);

    const wsB = (await (
      await fetch(`${baseUrl}/api/portal/patient/journey`, { headers: { Cookie: cookieB } })
    ).json()) as any;
    assert.equal(wsB.isNewEmptyJourney, true);
    assert.equal(wsB.journey.completedCount, 0);
    assert.equal(wsB.appointments.length, 0);
    assert.equal(wsB.travelCoordination, null);
    assert.equal(wsB.followUpUpdates.length, 0);
    assert.equal(wsB.notifications.length, 0);

    // Patient B cannot link Patient A's private document in a follow-up update
    const crossDocAttempt = await fetch(`${baseUrl}/api/portal/patient/journey/follow-up`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({
        eventKind: "DISCHARGE_SUMMARY_ADDED",
        title: "Attempted cross-patient doc",
        documentId: docA2,
      }),
    });
    assert.ok(crossDocAttempt.status === 403 || crossDocAttempt.status === 404);
  });
});
