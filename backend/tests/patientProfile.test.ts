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

function cookieHeaderFrom(res: Response): string {
  return (res.headers.get("set-cookie") || "").split(";")[0].trim();
}

describe("CareGo Real Patient Profile, Onboarding, Consents & Persistence", () => {
  let tmpDir: string;
  let dbPath: string;
  let authStore: AuthStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServerOnDiskDb() {
    authStore = new AuthStore(dbPath);
    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: new PatientPortalStore(authStore.getDatabase()),
        patientProfileStore: new PatientProfileStore(authStore.getDatabase(), authStore),
        emailService: new StubDisabledEmailService(),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-profile-test-"));
    dbPath = path.join(tmpDir, "auth.sqlite");
    await bootServerOnDiskDb();
  });

  afterEach(async () => {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("handles registration, empty initial state, multi-step onboarding, CRUD, explicit hospital sharing & full DB persistence across restart + re-login", async () => {
    // 1. Weak password rejected, valid registration succeeds with zero synthetic defaults
    const weakRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Nadia Mensah",
        email: "nadia@example.com",
        country: "Ghana",
        password: "weak",
        confirmPassword: "weak",
        acceptedTerms: true,
      }),
    });
    assert.equal(weakRes.status, 400);

    const regRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Nadia Mensah",
        email: "nadia@example.com",
        country: "Ghana",
        phone: "+233201234567",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as { redirectTo: string; user: Record<string, unknown> };
    assert.equal(regJson.redirectTo, "/patient/onboarding");
    assert.equal("passwordHash" in regJson.user, false);

    // Duplicate email rejected
    const dupRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Nadia Mensah",
        email: "nadia@example.com",
        country: "Ghana",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(dupRes.status, 409);

    const cookie1 = cookieHeaderFrom(regRes);

    // 2. Empty initial profile state — NO synthetic records, hospital sharing NOT granted
    const initRes = await fetch(`${baseUrl}/api/portal/patient/profile`, {
      headers: { Cookie: cookie1 },
    });
    assert.equal(initRes.status, 200);
    const initProfile = (await initRes.json()) as any;
    assert.equal(initProfile.personal.fullName, "Nadia Mensah");
    assert.equal(initProfile.emergencyContacts.length, 0);
    assert.equal(initProfile.medicalBackground.allergies.length, 0);
    assert.equal(initProfile.medicalBackground.medications.length, 0);
    assert.equal(initProfile.medicalBackground.conditions.length, 0);
    assert.equal(initProfile.medicalBackground.allergiesStatus, "UNSET");
    assert.equal(initProfile.consents.current.hospitalSharing, null);
    assert.equal(initProfile.consents.current.privacyProcessing.granted, true);
    assert.equal(initProfile.onboarding.completedAt, null);

    // 3. Step 1 & 2: Personal + Communication Preferences
    let res = await fetch(`${baseUrl}/api/portal/patient/profile/personal`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        fullName: "Nadia K. Mensah",
        dateOfBirth: "1986-05-14",
        gender: "Female",
        country: "Ghana",
        state: "Greater Accra",
        city: "Accra",
        phoneNumber: "+233201234567",
        preferredLanguage: "English",
        onboardingStep: 2,
      }),
    });
    assert.equal(res.status, 200);

    res = await fetch(`${baseUrl}/api/portal/patient/profile/communication`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        preferredMethod: "WhatsApp",
        preferredLanguage: "English",
        preferredContactTime: "Morning (08:00–12:00)",
        onboardingStep: 3,
      }),
    });
    assert.equal(res.status, 200);

    // 4. Step 3: Emergency Contact CRUD
    res = await fetch(`${baseUrl}/api/portal/patient/emergency-contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        fullName: "Kwame Mensah",
        relationship: "Spouse",
        countryCode: "+233",
        phoneNumber: "244987654",
        email: "kwame@example.com",
      }),
    });
    assert.equal(res.status, 201);
    const contactId = ((await res.json()) as { record: { id: string } }).record.id;

    // 5. Step 4: Allergies, Medications ("NONE_KNOWN"), Conditions, History + Previous Surgery
    res = await fetch(`${baseUrl}/api/portal/patient/allergies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({ allergyName: "Sulfa drugs", reaction: "Hives" }),
    });
    assert.equal(res.status, 201);

    res = await fetch(`${baseUrl}/api/portal/patient/profile/medical-status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({ medicationsStatus: "NONE_KNOWN" }),
    });
    assert.equal(res.status, 200);

    res = await fetch(`${baseUrl}/api/portal/patient/conditions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        conditionName: "Mitral valve regurgitation",
        diagnosedDate: "2023",
        currentStatus: "Active / ongoing",
      }),
    });
    assert.equal(res.status, 201);

    res = await fetch(`${baseUrl}/api/portal/patient/medical-history`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        historyType: "Previous Surgery",
        description: "Appendectomy",
        eventDate: "2014",
      }),
    });
    assert.equal(res.status, 201);

    // 6. Step 5 & 6: Treatment Interest + Explicit Consent + Complete Onboarding
    res = await fetch(`${baseUrl}/api/portal/patient/treatment-interests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        department: "Cardiology and Cardiac Surgery",
        conditionOrProcedure: "Mitral Valve Repair or Replacement",
        destinationCountry: "India",
      }),
    });
    assert.equal(res.status, 201);

    res = await fetch(`${baseUrl}/api/portal/patient/consents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({
        consentType: "HOSPITAL_RECORD_SHARING",
        granted: true,
        purpose: "Patient-authorised sharing with selected cardiac unit",
        recipientHospitalName: "Apollo Hospitals Chennai",
        sharingScope: "Organised medical case file only",
        consentVersion: "v1.0-2026",
      }),
    });
    assert.equal(res.status, 201);

    res = await fetch(`${baseUrl}/api/portal/patient/onboarding`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie1 },
      body: JSON.stringify({ currentStep: 6, complete: true }),
    });
    assert.equal(res.status, 200);
    const doneProfile = (await res.json()) as any;
    assert.ok(doneProfile.onboarding.completedAt);
    assert.ok(doneProfile.completion.percentage >= 85);

    // 7. Logout + Restart SQLite + Re-login -> verify full persistence from disk SQLite!
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookie1 },
    });

    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    authStore.close();

    // Cold reboot against same disk auth.sqlite file
    await bootServerOnDiskDb();

    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "nadia@example.com",
        password: "CareGoUser#2026",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(reloginRes.status, 200);
    const reloginJson = (await reloginRes.json()) as { redirectTo: string; onboardingRequired: boolean };
    assert.equal(reloginJson.onboardingRequired, false);
    assert.equal(reloginJson.redirectTo, "/patient/dashboard");

    const cookie2 = cookieHeaderFrom(reloginRes);
    const persistedRes = await fetch(`${baseUrl}/api/portal/patient/profile`, {
      headers: { Cookie: cookie2 },
    });
    assert.equal(persistedRes.status, 200);
    const persisted = (await persistedRes.json()) as any;
    assert.equal(persisted.personal.fullName, "Nadia K. Mensah");
    assert.equal(persisted.personal.city, "Accra");
    assert.equal(persisted.communication.preferredMethod, "WhatsApp");
    assert.equal(persisted.emergencyContacts[0].fullName, "Kwame Mensah");
    assert.equal(persisted.medicalBackground.allergies[0].allergyName, "Sulfa drugs");
    assert.equal(persisted.medicalBackground.medicationsStatus, "NONE_KNOWN");
    assert.equal(persisted.medicalBackground.conditions[0].conditionName, "Mitral valve regurgitation");
    assert.equal(persisted.medicalHistory[0].description, "Appendectomy");
    assert.equal(persisted.treatmentInterests[0].department, "Cardiology and Cardiac Surgery");
    assert.equal(persisted.consents.current.hospitalSharing.granted, true);
    assert.equal(persisted.consents.current.hospitalSharing.recipientHospitalName, "Apollo Hospitals Chennai");

    // 8. Second patient cannot modify or delete Patient 1's records + CSRF cross-origin block
    const reg2Res = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Second Patient",
        email: "second@example.com",
        country: "Kenya",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(reg2Res.status, 201);
    const p2Cookie = cookieHeaderFrom(reg2Res);

    const crossDeleteRes = await fetch(`${baseUrl}/api/portal/patient/emergency-contacts/${contactId}`, {
      method: "DELETE",
      headers: { Cookie: p2Cookie },
    });
    assert.equal(crossDeleteRes.status, 403);

    const csrfRes = await fetch(`${baseUrl}/api/portal/patient/profile/contact`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie2,
        Origin: "https://malicious.example",
      },
      body: JSON.stringify({ phoneNumber: "+1000000" }),
    });
    assert.equal(csrfRes.status, 403);
  });
});
