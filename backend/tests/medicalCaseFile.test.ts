import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import { LocalPrivateDocumentStorage } from "../src/documentStorage.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { PatientPortalStore } from "../src/patientPortalStore.ts";
import { PatientProfileStore } from "../src/patientProfileStore.ts";
import { MedicalDocumentStore } from "../src/medicalDocumentStore.ts";
import { MedicalCaseStore } from "../src/medicalCaseStore.ts";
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

describe("CareGo Real Medical Case File, Human Review Gating & Consent Sharing", () => {
  let tmpDir: string;
  let dbPath: string;
  let storageDir: string;
  let authStore: AuthStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServer() {
    authStore = new AuthStore(dbPath);
    const db = authStore.getDatabase();
    const storage = new LocalPrivateDocumentStorage(storageDir);
    const portalStore = new PatientPortalStore(db);
    const profileStore = new PatientProfileStore(db, authStore);
    const documentStore = new MedicalDocumentStore(db);
    const caseStore = new MedicalCaseStore(db, profileStore, documentStore);

    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: portalStore,
        patientProfileStore: profileStore,
        medicalDocumentStore: documentStore,
        medicalCaseStore: caseStore,
        documentStorage: storage,
        emailService: new StubDisabledEmailService(),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }

  async function shutdownServer() {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-casefile-test-"));
    dbPath = path.join(tmpDir, "auth.sqlite");
    storageDir = path.join(tmpDir, "private-documents");
    await bootServer();
  });

  afterEach(async () => {
    await shutdownServer();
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
        password: "CasePassword!99",
        confirmPassword: "CasePassword!99",
        acceptedTerms: true,
      }),
    });
    assert.equal(res.status, 201);
    return cookieFrom(res);
  }

  async function uploadPdf(cookie: string, fileName: string, category: string) {
    const form = new FormData();
    form.append("files", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), fileName);
    form.append(
      "itemsMetadata",
      JSON.stringify([
        {
          documentName: fileName,
          category,
          description: "Authentic patient-supplied diagnostic PDF",
        },
      ]),
    );
    const res = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: form,
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as { uploaded: Array<{ id: string; documentName: string }> };
    return json.uploaded[0];
  }

  it("1-2: new patient has intentional empty case file (no synthetic entries), and document upload updates status honestly", async () => {
    const cookie = await registerPatient("empty.case@example.com", "Amina Yusuf");

    const initRes = await fetch(`${baseUrl}/api/portal/patient/case-file`, {
      headers: { Cookie: cookie },
    });
    assert.equal(initRes.status, 200);
    const initWs = (await initRes.json()) as any;

    assert.equal(initWs.isEmptyCase, true);
    assert.equal(initWs.caseFile.headerStatus, "Not started");
    assert.equal(initWs.caseFile.extractionImplemented, false);
    assert.equal(initWs.caseFile.humanReviewStatus, "NOT_STARTED");
    assert.equal(initWs.sections.reports.documents.length, 0);
    assert.equal(initWs.timeline.length, 0);
    assert.equal(initWs.sharingGrants.length, 0);
    assert.equal(JSON.stringify(initWs).includes("Coronary"), false);
    assert.equal(JSON.stringify(initWs).includes("Amara"), false);

    // Upload real PDF via Medical Records system
    const uploaded = await uploadPdf(cookie, "cardiology-echo-2026.pdf", "Radiology and Imaging Reports");

    const afterUploadRes = await fetch(`${baseUrl}/api/portal/patient/case-file`, {
      headers: { Cookie: cookie },
    });
    assert.equal(afterUploadRes.status, 200);
    const afterUpload = (await afterUploadRes.json()) as any;

    assert.equal(afterUpload.isEmptyCase, false);
    assert.equal(afterUpload.caseFile.headerStatus, "Records available");
    assert.equal(afterUpload.sections.reports.documents.length, 1);
    assert.equal(afterUpload.sections.reports.documents[0].id, uploaded.id);
    // Honest: no automated extraction was fabricated from the PDF
    assert.equal(afterUpload.caseFile.aiExtractionStatus, "NOT_STARTED");
    assert.equal(afterUpload.sections.clinicalFindings.extractedFindings.length, 0);
  });

  it("3-5: traceable entry creation/editing preserves original binary, supports confirmation & deterministic summary, and enforces Admin-only human review", async () => {
    const cookieA = await registerPatient("patient.alpha@example.com", "Kofi Mensah");
    const cookieB = await registerPatient("patient.beta@example.com", "Zainab Ali");

    // Add real allergy & medication in Patient Profile
    const addMed = await fetch(`${baseUrl}/api/portal/patient/medications`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        medicationName: "Amlodipine",
        dosage: "5 mg",
        frequency: "Once daily",
      }),
    });
    assert.equal(addMed.status, 201);

    const pdfDoc = await uploadPdf(cookieA, "angiogram-report.pdf", "Radiology and Imaging Reports");
    const otherPatientDoc = await uploadPdf(cookieB, "private-other-report.pdf", "Blood and Laboratory Reports");

    // Cross-patient sourceDocumentId linkage must be blocked (403)
    const crossDocRes = await fetch(`${baseUrl}/api/portal/patient/case-file/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        entryKind: "TIMELINE_EVENT",
        eventType: "Diagnostic Test",
        title: "Attempted cross-patient link",
        description: "Should be blocked",
        sourceDocumentId: otherPatientDoc.id,
        sourcePage: "1",
      }),
    });
    assert.equal(crossDocRes.status, 403);

    // Patient A creates a traceable timeline entry linked to their own PDF
    const createEntryRes = await fetch(`${baseUrl}/api/portal/patient/case-file/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        entryKind: "TIMELINE_EVENT",
        eventType: "Diagnostic Test",
        title: "Resting echocardiogram performed",
        description: "Uploaded echo study for coordinator review.",
        entryDate: "2026-02-14",
        originType: "PATIENT_REPORTED",
        sourceDocumentId: pdfDoc.id,
        sourcePage: "2",
      }),
    });
    assert.equal(createEntryRes.status, 201);
    const createdPayload = (await createEntryRes.json()) as {
      entry: { id: string; sourceReferenceLabel: string };
      workspace: any;
    };
    assert.equal(createdPayload.entry.sourceReferenceLabel, "angiogram-report.pdf, page 2");

    // Edit entry + record correction note; verify original uploaded file metadata stays untouched
    const entryId = createdPayload.entry.id;
    const patchEntryRes = await fetch(
      `${baseUrl}/api/portal/patient/case-file/entries/${encodeURIComponent(entryId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({
          title: "Resting echocardiogram (follow-up study)",
          confirmationStatus: "PATIENT_CONFIRMED",
          patientCorrectionNote: "Corrected study date note",
        }),
      },
    );
    assert.equal(patchEntryRes.status, 200);
    const patchedWs = (await patchEntryRes.json()) as any;
    assert.equal(patchedWs.timeline[0].title, "Resting echocardiogram (follow-up study)");
    assert.equal(patchedWs.timeline[0].confirmationStatus, "PATIENT_CONFIRMED");

    // Original binary download check
    const tokenRes = await fetch(
      `${baseUrl}/api/portal/patient/documents/${encodeURIComponent(pdfDoc.id)}/access-token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({ disposition: "inline" }),
      },
    );
    const { url } = (await tokenRes.json()) as { url: string };
    const binRes = await fetch(`${baseUrl}${url}`, { headers: { Cookie: cookieA } });
    assert.equal(binRes.status, 200);
    const downloadedBuf = Buffer.from(await binRes.arrayBuffer());
    assert.deepEqual(downloadedBuf, VALID_PDF_BYTES);

    // Save treatment notes and generate deterministic summary
    const notesRes = await fetch(`${baseUrl}/api/portal/patient/case-file/treatment-notes`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        previousTreatmentNotes: "Managed with oral medication locally.",
        questionsOrConcerns: "Requesting second-opinion cardiac review in India.",
      }),
    });
    assert.equal(notesRes.status, 200);

    const summaryRes = await fetch(`${baseUrl}/api/portal/patient/case-file/generate-summary`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    assert.equal(summaryRes.status, 201);
    const summaryPayload = (await summaryRes.json()) as { summary: any; workspace: any };
    assert.equal(summaryPayload.summary.patientBackground.fullName, "Kofi Mensah");
    assert.equal(summaryPayload.summary.currentMedications.length, 1);
    assert.equal(summaryPayload.summary.currentMedications[0].name, "Amlodipine");
    assert.equal(
      summaryPayload.summary.extractionCapabilityNotice.includes("Automated extraction"),
      true,
    );
    assert.equal(
      summaryPayload.summary.missingOrUnclearInformation.some((m: string) =>
        m.toLowerCase().includes("allerg"),
      ),
      true,
    );

    // Section confirmation + patient submit for human review (must NOT self-verify!)
    const confirmRes = await fetch(`${baseUrl}/api/portal/patient/case-file/confirmations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        targetSection: "MEDICATIONS",
        action: "CONFIRMED",
      }),
    });
    assert.equal(confirmRes.status, 201);

    const submitRes = await fetch(`${baseUrl}/api/portal/patient/case-file/submit-for-review`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    assert.equal(submitRes.status, 200);
    const submittedWs = (await submitRes.json()) as any;
    assert.equal(submittedWs.caseFile.headerStatus, "Ready for human review");
    assert.equal(submittedWs.caseFile.humanReviewStatus, "AWAITING_REVIEW");
    assert.equal(submittedWs.caseFile.humanReviewedAt, null);

    // Cross-patient isolation: Patient B cannot edit or delete Patient A's entry
    const crossPatch = await fetch(
      `${baseUrl}/api/portal/patient/case-file/entries/${encodeURIComponent(entryId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieB },
        body: JSON.stringify({ title: "Tampered" }),
      },
    );
    assert.equal(crossPatch.status, 403);

    const crossDelete = await fetch(
      `${baseUrl}/api/portal/patient/case-file/entries/${encodeURIComponent(entryId)}`,
      {
        method: "DELETE",
        headers: { Cookie: cookieB },
      },
    );
    assert.equal(crossDelete.status, 403);

    // Security boundary: Patient CANNOT mark their own case human-verified
    const patientFakeReview = await fetch(
      `${baseUrl}/api/portal/admin/case-files/${encodeURIComponent(submittedWs.caseFile.id)}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({
          reviewerName: "Self Patient",
          qualification: "Patient",
          notes: "Attempting self verification",
        }),
      },
    );
    assert.equal(patientFakeReview.status, 403);

    // Authorised ADMIN reviewer completes verification
    const mfaSecret = generateTotpSecret();
    authStore.createPrivilegedUser({
      fullName: "Dr. Meera Nair",
      email: "reviewer@carego.example",
      role: "ADMIN",
      status: "ACTIVE",
      password: "AdminCaseReview!2026",
      emailVerified: true,
      mfaEnabled: true,
      mfaSecret,
    });
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "reviewer@carego.example",
        password: "AdminCaseReview!2026",
        expectedRole: "ADMIN",
        mfaCode: computeTotpCode(mfaSecret),
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookie = cookieFrom(adminLoginRes);

    const adminReviewRes = await fetch(
      `${baseUrl}/api/portal/admin/case-files/${encodeURIComponent(submittedWs.caseFile.id)}/review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          reviewerName: "Dr. Meera Nair",
          qualification: "Senior CareGo Medical Coordinator (MBBS)",
          notes: "Reviewed angiogram PDF and confirmed medication list alignment.",
        }),
      },
    );
    assert.equal(adminReviewRes.status, 200);

    const verifiedWsRes = await fetch(`${baseUrl}/api/portal/patient/case-file`, {
      headers: { Cookie: cookieA },
    });
    const verifiedWs = (await verifiedWsRes.json()) as any;
    assert.equal(verifiedWs.caseFile.headerStatus, "Verified by authorised reviewer");
    assert.equal(verifiedWs.caseFile.humanReviewStatus, "COMPLETED");
    assert.equal(verifiedWs.caseFile.humanReviewedBy, "Dr. Meera Nair");
    assert.equal(
      verifiedWs.caseFile.humanReviewerQualification,
      "Senior CareGo Medical Coordinator (MBBS)",
    );
    assert.ok(verifiedWs.caseFile.humanReviewedAt);
  });

  it("6-8: consent-based hospital sharing, honest delivery status, revocation, cross-patient block, logout/re-login & cold DB reboot persistence", async () => {
    const cookieA = await registerPatient("share.alpha@example.com", "Lakshmi Pillai");
    const cookieB = await registerPatient("share.beta@example.com", "Samuel Osei");
    const docA = await uploadPdf(cookieA, "discharge-summary.pdf", "Discharge Summaries");

    // Grant sharing consent for exact document + structured summary
    const grantRes = await fetch(`${baseUrl}/api/portal/patient/case-file/sharing-grants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        hospitalId: "hosp-apollo-chennai",
        hospitalName: "Apollo Hospitals, Greams Road",
        hospitalCity: "Chennai",
        includeCaseSummary: true,
        documentIds: [docA.id],
        purpose: "Hospital specialist evaluation and treatment quotation",
        consentVersion: "v1.0-case-sharing",
      }),
    });
    assert.equal(grantRes.status, 201);
    const grantJson = (await grantRes.json()) as { grant: any; workspace: any };
    assert.equal(grantJson.grant.status, "ACTIVE");
    assert.equal(grantJson.grant.deliveryStatus, "CONSENT_RECORDED_AWAITING_EXPORT");
    assert.deepEqual(grantJson.grant.sharedDocumentIds, [docA.id]);
    assert.equal(grantJson.workspace.caseFile.sharingConsentGranted, true);

    // Generate summary and add a timeline entry so full workspace persists across restart
    await fetch(`${baseUrl}/api/portal/patient/case-file/generate-summary`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    await fetch(`${baseUrl}/api/portal/patient/case-file/entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({
        entryKind: "TIMELINE_EVENT",
        eventType: "Hospitalisation / Procedure",
        title: "Prior valve evaluation",
        description: "Baseline discharge note uploaded.",
        entryDate: "2026-01-20",
        sourceDocumentId: docA.id,
        sourcePage: "1",
      }),
    });

    // Cross-patient revoke must fail with 403
    const crossRevoke = await fetch(
      `${baseUrl}/api/portal/patient/case-file/sharing-grants/${encodeURIComponent(grantJson.grant.id)}/revoke`,
      { method: "POST", headers: { Cookie: cookieB } },
    );
    assert.equal(crossRevoke.status, 403);

    // Patient A logout + cold DB reboot + re-login
    await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Cookie: cookieA } });
    await shutdownServer();
    await bootServer();

    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "share.alpha@example.com",
        password: "CasePassword!99",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(relogin.status, 200);
    const reloginCookie = cookieFrom(relogin);

    const persistedRes = await fetch(`${baseUrl}/api/portal/patient/case-file`, {
      headers: { Cookie: reloginCookie },
    });
    assert.equal(persistedRes.status, 200);
    const persisted = (await persistedRes.json()) as any;
    assert.equal(persisted.timeline.length, 1);
    assert.ok(persisted.generatedSummary);
    assert.equal(persisted.sharingGrants.length, 1);
    assert.equal(persisted.sharingGrants[0].status, "ACTIVE");
    assert.equal(persisted.sharingGrants[0].hospitalName, "Apollo Hospitals, Greams Road");

    // Revoke sharing consent & verify ACTIVE grant flips to REVOKED
    const revokeRes = await fetch(
      `${baseUrl}/api/portal/patient/case-file/sharing-grants/${encodeURIComponent(grantJson.grant.id)}/revoke`,
      { method: "POST", headers: { Cookie: reloginCookie } },
    );
    assert.equal(revokeRes.status, 200);
    const revokedWs = (await revokeRes.json()) as any;
    assert.equal(revokedWs.sharingGrants[0].status, "REVOKED");
    assert.ok(revokedWs.sharingGrants[0].revokedAt);
    assert.equal(revokedWs.caseFile.sharingConsentGranted, false);
  });
});
