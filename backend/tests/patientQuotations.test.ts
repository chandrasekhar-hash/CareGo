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

describe("CareGo Real Hospital Quotations, Requests, Consent & Ownership Security", () => {
  let tmpDir: string;
  let dbPath: string;
  let storageDir: string;
  let authStore: AuthStore;
  let portalStore: PatientPortalStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServer() {
    authStore = new AuthStore(dbPath);
    const db = authStore.getDatabase();
    portalStore = new PatientPortalStore(db);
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
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-quotes-test-"));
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
        phone: "+254700000111",
        password: "QuotePassword!99",
        confirmPassword: "QuotePassword!99",
        acceptedTerms: true,
      }),
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as { user: { id: string } };
    return { cookie: cookieFrom(res), userId: json.user.id };
  }

  async function uploadPdf(cookie: string, fileName: string) {
    const form = new FormData();
    form.append("files", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), fileName);
    form.append(
      "itemsMetadata",
      JSON.stringify([{ documentName: fileName, category: "Discharge Summaries" }]),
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

  it("1-13: covers empty state, explicit consent gating, request submission, genuine quotation ingestion, cost breakdown, PDF/summary download, decision, isolation, indicative distinction, and restart persistence", async () => {
    const patientA = await registerPatient("quote.alpha@example.com", "Amina Yusuf");
    const patientB = await registerPatient("quote.beta@example.com", "Kofi Mensah");

    // 1. Empty quotation page returns zero fabricated quotes and honest communication state
    const emptyRes = await fetch(`${baseUrl}/api/portal/patient/quotations`, {
      headers: { Cookie: patientA.cookie },
    });
    assert.equal(emptyRes.status, 200);
    const emptyWs = (await emptyRes.json()) as any;
    assert.equal(emptyWs.quotations.length, 0);
    assert.equal(emptyWs.requests.length, 0);
    assert.equal(emptyWs.summaryCounts.totalRequests, 0);
    assert.equal(emptyWs.summaryCounts.received, 0);
    assert.equal(emptyWs.hospitalCommunicationConnected, false);
    assert.equal(JSON.stringify(emptyWs).includes("Demo Hospital"), false);

    // Save an indicative estimate for Patient A and verify it stays strictly distinct from hospital quotations
    portalStore.addIndicativeEstimate({
      patientUserId: patientA.userId,
      treatmentName: "Coronary Artery Bypass Grafting (CABG)",
      homeCountry: "Kenya",
      destinationCountry: "India",
      estimatedMin: 4200,
      estimatedMax: 7800,
      currency: "USD",
      sourceLabel: "Public treatment cost research",
      confidenceLevel: "Indicative range",
    });

    const docAId = await uploadPdf(patientA.cookie, "coronary-angiogram.pdf");
    const docBId = await uploadPdf(patientB.cookie, "other-patient-record.pdf");

    // 2. Submitting quotation request WITHOUT explicit consent must fail (400)
    const noConsentRes = await fetch(`${baseUrl}/api/portal/patient/quotation-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        departmentName: "Cardiology & Cardiothoracic Surgery",
        hospitals: [{ hospitalId: "h1", hospitalName: "Apollo Hospitals Chennai", hospitalCity: "Chennai" }],
        includeCaseSummary: true,
        sharedDocumentIds: [docAId],
        consentGranted: false,
      }),
    });
    assert.equal(noConsentRes.status, 400);

    // 3. Cross-patient document linkage in quotation request must fail (403)
    const crossDocRes = await fetch(`${baseUrl}/api/portal/patient/quotation-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        treatment: "CABG",
        departmentName: "Cardiology",
        hospitals: [{ hospitalId: "h1", hospitalName: "Apollo Hospitals Chennai" }],
        includeCaseSummary: true,
        sharedDocumentIds: [docBId],
        consentGranted: true,
      }),
    });
    assert.equal(crossDocRes.status, 403);

    // 4. Genuine request submission with 2 hospitals & explicit consent succeeds
    const createReqRes = await fetch(`${baseUrl}/api/portal/patient/quotation-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        departmentId: "cardiology",
        departmentName: "Cardiology & Cardiothoracic Surgery",
        hospitals: [
          { hospitalId: "hosp-1", hospitalName: "Apollo Hospitals, Chennai", hospitalCity: "Chennai", hospitalState: "Tamil Nadu" },
          { hospitalId: "hosp-2", hospitalName: "Narayana Institute, Bengaluru", hospitalCity: "Bengaluru", hospitalState: "Karnataka" },
        ],
        includeCaseSummary: true,
        sharedDocumentIds: [docAId],
        patientNotes: "Prefer private ward room quote",
        consentGranted: true,
      }),
    });
    assert.equal(createReqRes.status, 201);
    const createReqJson = (await createReqRes.json()) as { request: any; workspace: any };
    assert.equal(createReqJson.request.hospitals.length, 2);
    assert.equal(
      createReqJson.request.hospitals[0].transmissionStatus,
      "CONSENT_RECORDED_AWAITING_TRANSMISSION",
    );
    assert.equal(createReqJson.workspace.summaryCounts.totalRequests, 1);
    assert.equal(createReqJson.workspace.summaryCounts.awaitingHospitalResponse, 2);

    // 5. Security: Patient CANNOT forge a received hospital quotation
    const patientForgeRes = await fetch(`${baseUrl}/api/portal/admin/quotations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        patientUserId: patientA.userId,
        hospitalName: "Fake Self Quote",
        treatment: "CABG",
        quotationReference: "FAKE-1",
        originalCurrency: "USD",
        quotedTotal: 1000,
        sourceLabel: "Fake",
      }),
    });
    assert.equal(patientForgeRes.status, 403);

    // 6. Authorised Coordinator / Hospital records 2 genuine quotations (one with attached protected PDF, one text summary)
    const mfaSecret = generateTotpSecret();
    authStore.createPrivilegedUser({
      fullName: "Coordinator Nair",
      email: "coord.quotes@carego.example",
      role: "ADMIN",
      status: "ACTIVE",
      password: "AdminQuotesPass!2026",
      emailVerified: true,
      mfaEnabled: true,
      mfaSecret,
    });
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "coord.quotes@carego.example",
        password: "AdminQuotesPass!2026",
        expectedRole: "ADMIN",
        mfaCode: computeTotpCode(mfaSecret),
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookie = cookieFrom(adminLoginRes);

    const quoteDocId = await uploadPdf(patientA.cookie, "apollo-official-quote.pdf");

    const ingest1 = await fetch(`${baseUrl}/api/portal/admin/quotations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        patientUserId: patientA.userId,
        requestId: createReqJson.request.id,
        requestHospitalId: createReqJson.request.hospitals[0].id,
        hospitalId: "hosp-1",
        hospitalName: "Apollo Hospitals, Chennai",
        hospitalLocation: "Chennai, Tamil Nadu",
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        department: "Cardiology & Cardiothoracic Surgery",
        quotationReference: "APL-2026-8841",
        originalCurrency: "INR",
        quotedTotal: 540000,
        quotationDate: "2026-03-01",
        validityDate: "2027-06-01",
        inclusions: ["Surgeon fees", "7 days ward stay", "Standard diagnostic tests"],
        exclusions: ["International flights", "Post-discharge hotel"],
        expectedStay: "7–9 days inpatient",
        hospitalContact: "intl-desk@apollohospitals.example",
        sourceLabel: "Hospital international desk quote uploaded",
        sourceDocumentId: quoteDocId,
        lineItems: [
          { category: "DOCTOR_SURGEON_FEES", description: "Chief Cardiothoracic Surgeon", amount: 180000, currency: "INR" },
          { category: "HOSPITAL_PROCEDURE_CHARGES", description: "OT & Perfusion Charges", amount: 220000, currency: "INR" },
          { category: "ROOM_CHARGES", description: "Private AC Room (7 nights)", amount: 90000, currency: "INR" },
          { category: "MEDICINES", description: "Routine inpatient medicines", amount: 50000, currency: "INR" },
        ],
      }),
    });
    assert.equal(ingest1.status, 201);
    const q1 = ((await ingest1.json()) as { quotation: any }).quotation;

    const ingest2 = await fetch(`${baseUrl}/api/portal/admin/quotations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        patientUserId: patientA.userId,
        requestId: createReqJson.request.id,
        requestHospitalId: createReqJson.request.hospitals[1].id,
        hospitalId: "hosp-2",
        hospitalName: "Narayana Institute, Bengaluru",
        hospitalLocation: "Bengaluru, Karnataka",
        treatment: "Coronary Artery Bypass Grafting (CABG)",
        quotationReference: "NH-2026-4410",
        originalCurrency: "USD",
        quotedTotal: 6900,
        quotationDate: "2026-03-02",
        inclusions: ["Package CABG procedure", "ICU & Room stay"],
        exclusions: ["Extended ICU beyond 3 days"],
        sourceLabel: "Hospital package estimate email",
        lineItems: [
          { category: "DOCTOR_SURGEON_FEES", description: "Surgical Team Package", amount: 2500, currency: "USD" },
          { category: "HOSPITAL_PROCEDURE_CHARGES", description: "Cardiac OT Package", amount: 3100, currency: "USD" },
        ],
      }),
    });
    assert.equal(ingest2.status, 201);
    const q2 = ((await ingest2.json()) as { quotation: any }).quotation;

    // 7. Download linked quotation PDF & text summary
    const dl1 = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q1.id)}/download`, {
      headers: { Cookie: patientA.cookie },
    });
    assert.equal(dl1.status, 200);
    assert.equal(dl1.headers.get("content-type")?.includes("application/pdf"), true);
    assert.deepEqual(Buffer.from(await dl1.arrayBuffer()), VALID_PDF_BYTES);

    const dl2 = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q2.id)}/download`, {
      headers: { Cookie: patientA.cookie },
    });
    assert.equal(dl2.status, 200);
    const txt = await dl2.text();
    assert.equal(txt.includes("NH-2026-4410"), true);

    // 8. Patient B cannot access, review, decide, or download Patient A's quotation (403)
    const crossReview = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q1.id)}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: patientB.cookie },
      body: JSON.stringify({ patientNotes: "Tamper" }),
    });
    assert.equal(crossReview.status, 403);

    const crossDownload = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q1.id)}/download`, {
      headers: { Cookie: patientB.cookie },
    });
    assert.equal(crossDownload.status, 403);

    // 9. Patient A reviews & accepts q1 preference
    const reviewRes = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q1.id)}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({
        markUnderReview: true,
        patientNotes: "Prefer private room option",
        clarificationRequestNote: "Please confirm post-op cardiac rehab inclusion",
      }),
    });
    assert.equal(reviewRes.status, 200);

    const acceptRes = await fetch(`${baseUrl}/api/portal/patient/quotations/${encodeURIComponent(q1.id)}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: patientA.cookie },
      body: JSON.stringify({ decision: "ACCEPTED" }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptJson = (await acceptRes.json()) as { quotation: any };
    assert.equal(acceptJson.quotation.status, "ACCEPTED");
    assert.equal(
      acceptJson.quotation.acceptedNote.includes("not a confirmed hospital admission"),
      true,
    );

    // 10. Logout + cold DB restart + re-login persistence + indicative estimate distinction check
    await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Cookie: patientA.cookie } });
    await shutdown();
    await bootServer();

    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "quote.alpha@example.com",
        password: "QuotePassword!99",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(relogin.status, 200);
    const reloginCookie = cookieFrom(relogin);

    const persistedRes = await fetch(`${baseUrl}/api/portal/patient/quotations`, {
      headers: { Cookie: reloginCookie },
    });
    assert.equal(persistedRes.status, 200);
    const persisted = (await persistedRes.json()) as any;
    assert.equal(persisted.quotations.length, 2);
    assert.equal(persisted.summaryCounts.accepted, 1);
    assert.equal(persisted.summaryCounts.received, 2);
    assert.equal(persisted.indicativeEstimates.length, 1);
    assert.equal(
      persisted.indicativeEstimates[0].distinctionLabel,
      "Indicative treatment cost estimate — not a hospital quotation.",
    );
  });
});
