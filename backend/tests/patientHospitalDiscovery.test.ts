import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { GooglePlacesService } from "../src/googlePlaces.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { PatientPortalStore } from "../src/patientPortalStore.ts";
import { PatientProfileStore } from "../src/patientProfileStore.ts";
import { MedicalDocumentStore } from "../src/medicalDocumentStore.ts";
import { MedicalCaseStore } from "../src/medicalCaseStore.ts";
import { PatientShortlistStore } from "../src/patientShortlistStore.ts";
import { LocalPrivateDocumentStorage } from "../src/documentStorage.ts";
import { parseNhpCsvText } from "../src/hospitalSources/nhpAdapter.ts";
import { parseWibJsonText } from "../src/hospitalSources/wibAdapter.ts";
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

const SAMPLE_NHP = [
  '"Sr_No","Location_Coordinates","Location","Hospital_Name","Hospital_Category","Hospital_Care_Type","Discipline_Systems_of_Medicine","Address_Original_First_Line","State","District","Subdistrict","Pincode","Telephone","Mobile_Number","Emergency_Num","Ambulance_Phone_No","Bloodbank_Phone_No","Foreign_pcare","Tollfree","Helpline","Hospital_Fax","Hospital_Primary_Email_Id","Hospital_Secondary_Email_Id","Website","Specialties","Facilities","Accreditation","Total_Num_Beds"',
  '"1","19.004114, 72.842671","Parel","Tata Memorial Hospital","Private","Hospital","Allopathic","Dr E Borges Road, Parel","Maharashtra","Mumbai","0","400012","022-24177000","0","0","0","0","0","0","0","0","0","0","https://tmc.gov.in","Oncology, Surgical Oncology","0","NABH","700"',
  '"2","19.0645, 72.8681","Bandra","Asian Heart Institute","Private","Hospital","Allopathic","G/N Block, Bandra Kurla Complex","Maharashtra","Mumbai","0","400051","0","0","0","0","0","0","0","0","0","0","0","0","Cardiology, Cardiac Surgery","0","0","0"',
  '"3","NA","Patrapada","AIIMS Bhubaneswar","Public/ Government","Hospital","Allopathic","Sijua, Patrapada","Odisha","Khordha","0","751019","0674-2476789","0","0","0","0","0","0","0","0","0","0","https://aiimsbhubaneswar.nic.in","Cardiology, Neurology","0","0","0"',
].join("\n");

const SAMPLE_WIB = JSON.stringify({
  name: "WIB Test",
  version: "2026-05-06",
  count: 1,
  data: [
    {
      name: "Apollo Hospital Chennai",
      city: "Chennai",
      type: "Private",
      beds: 550,
      rating: 4.6,
      specialties: ["Cardiology", "Orthopaedics", "Oncology"],
      nabh: true,
      address: "21 Greams Lane, Thousand Lights, Chennai 600006",
    },
  ],
});

function cookieFrom(res: Response): string {
  return (res.headers.get("set-cookie") || "").split(";")[0].trim();
}

describe("CareGo Patient Hospital Discovery, Search, Shortlist & Consent Isolation", () => {
  let tmpDir: string;
  let authDbPath: string;
  let hospitalDbPath: string;
  let storageDir: string;
  let authStore: AuthStore;
  let hospitalStore: HospitalStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServer(seedDirectory = false) {
    authStore = new AuthStore(authDbPath);
    hospitalStore = new HospitalStore(hospitalDbPath);
    if (seedDirectory) {
      hospitalStore.importDatasets([parseNhpCsvText(SAMPLE_NHP, "2026-08-11"), parseWibJsonText(SAMPLE_WIB)]);
    }
    const db = authStore.getDatabase();
    const portalStore = new PatientPortalStore(db);
    const profileStore = new PatientProfileStore(db, authStore);
    const documentStore = new MedicalDocumentStore(db);
    const caseStore = new MedicalCaseStore(db, profileStore, documentStore);
    const shortlistStore = new PatientShortlistStore(db);

    const app = createApp({
      hospitalStore,
      // No external key in unit test -> forces clean fallback to SQLite public directory
      googlePlacesService: new GooglePlacesService({ apiKey: "" }),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: portalStore,
        patientProfileStore: profileStore,
        medicalDocumentStore: documentStore,
        medicalCaseStore: caseStore,
        patientShortlistStore: shortlistStore,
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
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-patient-hosp-test-"));
    authDbPath = path.join(tmpDir, "auth.sqlite");
    hospitalDbPath = path.join(tmpDir, "hospitals.sqlite");
    storageDir = path.join(tmpDir, "private-docs");
    await bootServer(true);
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
        country: "Nigeria",
        phone: "+234800000111",
        password: "HospitalUser!2026",
        confirmPassword: "HospitalUser!2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(res.status, 201);
    return cookieFrom(res);
  }

  it("1-6 & 13: supports hospital name, city, PIN code, specialty, hospitalType, accreditation search, distance/name sorting, and honest missing fields on detail view", async () => {
    // 1. Metadata exposes real hospitalTypes and accreditation count
    const metaRes = await fetch(`${baseUrl}/api/hospitals/meta`);
    assert.equal(metaRes.status, 200);
    const meta = (await metaRes.json()) as any;
    assert.equal(meta.totals.totalHospitals, 4);
    assert.ok(meta.hospitalTypes.length >= 2);
    assert.ok(meta.totals.withAccreditation >= 2);

    // 2. Search by PIN code (400012 -> Tata Memorial Hospital)
    const pinRes = await fetch(`${baseUrl}/api/hospitals/search?q=400012`);
    assert.equal(pinRes.status, 200);
    const pinJson = (await pinRes.json()) as any;
    assert.equal(pinJson.total, 1);
    assert.equal(pinJson.hospitals[0].name, "Tata Memorial Hospital");

    // 3. Search by city (Mumbai) + sorting name_desc
    const mumbaiDescRes = await fetch(`${baseUrl}/api/hospitals/search?city=Mumbai&sort=name_desc`);
    const mumbaiDesc = (await mumbaiDescRes.json()) as any;
    assert.equal(mumbaiDesc.total, 2);
    assert.equal(mumbaiDesc.hospitals[0].name, "Tata Memorial Hospital");
    assert.equal(mumbaiDesc.hospitals[1].name, "Asian Heart Institute");

    // 4. Filter by specialty Cardiology across All India
    const cardioRes = await fetch(`${baseUrl}/api/hospitals/search?city=All%20India&specialty=Cardiology`);
    const cardio = (await cardioRes.json()) as any;
    assert.equal(cardio.total, 3);

    // 5. Filter by hospitalType Public/ Government & accreditation NABH
    const govRes = await fetch(
      `${baseUrl}/api/hospitals/search?hospitalType=${encodeURIComponent("Public/ Government")}`,
    );
    const gov = (await govRes.json()) as any;
    assert.equal(gov.total, 1);
    assert.equal(gov.hospitals[0].name, "AIIMS Bhubaneswar");

    const nabhRes = await fetch(`${baseUrl}/api/hospitals/search?accreditation=NABH`);
    const nabh = (await nabhRes.json()) as any;
    assert.equal(nabh.total, 2);

    // 6. Distance sorting when user location is provided near Bandra (Asian Heart Institute closer than Tata Memorial)
    const distRes = await fetch(
      `${baseUrl}/api/hospitals/search?city=Mumbai&sort=distance&userLat=19.064&userLng=72.868`,
    );
    const distJson = (await distRes.json()) as any;
    assert.equal(distJson.hospitals[0].name, "Asian Heart Institute");
    assert.ok(typeof distJson.hospitals[0].distanceFromUserKm === "number");

    // 7. Hospital detail preserves missing fields cleanly as null without fabricating
    const asianHeartId = distJson.hospitals[0].id;
    const detailRes = await fetch(`${baseUrl}/api/hospitals/${encodeURIComponent(asianHeartId)}`);
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as any;
    assert.equal(detailJson.hospital.name, "Asian Heart Institute");
    assert.equal(detailJson.hospital.phone, null);
    assert.equal(detailJson.hospital.website, null);
    assert.equal(detailJson.hospital.accreditation, null);
    assert.equal(detailJson.hospital.rating, null);
    assert.equal(detailJson.hospital.bedCount, null);
  });

  it("7-12: shortlist save/duplicate block/notes/remove persist across logout & cold DB restart, isolate patients, and never grant sharing consent without explicit action", async () => {
    const cookieA = await registerPatient("hosp.a@example.com", "Patient Alpha");
    const cookieB = await registerPatient("hosp.b@example.com", "Patient Beta");

    const listRes = await fetch(`${baseUrl}/api/hospitals/search?city=Mumbai&sort=name_asc`);
    const { hospitals } = (await listRes.json()) as { hospitals: any[] };
    const firstHosp = hospitals[0];

    // Save hospital to Patient A's shortlist
    const saveRes = await fetch(`${baseUrl}/api/portal/patient/hospital-shortlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({ hospital: firstHosp, patientNotes: "Ask about angioplasty estimate" }),
    });
    assert.equal(saveRes.status, 201);
    const saveJson = (await saveRes.json()) as { item: any; items: any[] };
    assert.equal(saveJson.items.length, 1);
    const shortlistId = saveJson.item.id;

    // Duplicate save must return 409 Conflict
    const dupRes = await fetch(`${baseUrl}/api/portal/patient/hospital-shortlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({ hospital: firstHosp }),
    });
    assert.equal(dupRes.status, 409);

    // Crucial: saving to shortlist must NEVER create a medical record sharing consent grant
    const caseRes = await fetch(`${baseUrl}/api/portal/patient/case-file`, {
      headers: { Cookie: cookieA },
    });
    const caseWs = (await caseRes.json()) as any;
    assert.equal(caseWs.caseFile.sharingConsentGranted, false);
    assert.equal(caseWs.sharingGrants.length, 0);

    // Update private patient notes
    const noteRes = await fetch(
      `${baseUrl}/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({ patientNotes: "Updated coordinator follow-up note" }),
      },
    );
    assert.equal(noteRes.status, 200);
    const noteJson = (await noteRes.json()) as { item: any };
    assert.equal(noteJson.item.patientNotes, "Updated coordinator follow-up note");

    // Cross-patient isolation: Patient B sees 0 items and gets 403 trying to edit or remove Patient A's item
    const listBRes = await fetch(`${baseUrl}/api/portal/patient/hospital-shortlist`, {
      headers: { Cookie: cookieB },
    });
    const listB = (await listBRes.json()) as { items: any[] };
    assert.equal(listB.items.length, 0);

    const crossPatch = await fetch(
      `${baseUrl}/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieB },
        body: JSON.stringify({ patientNotes: "Tamper" }),
      },
    );
    assert.equal(crossPatch.status, 403);

    const crossDel = await fetch(
      `${baseUrl}/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
      { method: "DELETE", headers: { Cookie: cookieB } },
    );
    assert.equal(crossDel.status, 403);

    // Logout, cold server restart, and re-login persistence
    await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Cookie: cookieA } });
    await shutdown();
    await bootServer(false);

    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hosp.a@example.com",
        password: "HospitalUser!2026",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(relogin.status, 200);
    const cookieARelogin = cookieFrom(relogin);

    const persistedListRes = await fetch(`${baseUrl}/api/portal/patient/hospital-shortlist`, {
      headers: { Cookie: cookieARelogin },
    });
    const persistedList = (await persistedListRes.json()) as { items: any[] };
    assert.equal(persistedList.items.length, 1);
    assert.equal(persistedList.items[0].hospitalName, firstHosp.name);
    assert.equal(persistedList.items[0].patientNotes, "Updated coordinator follow-up note");

    // Patient grants explicit consent via Share My Medical Case endpoint
    const shareRes = await fetch(`${baseUrl}/api/portal/patient/case-file/sharing-grants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieARelogin },
      body: JSON.stringify({
        hospitalId: firstHosp.id,
        hospitalName: firstHosp.name,
        hospitalCity: firstHosp.city,
        includeCaseSummary: true,
        documentIds: [],
        purpose: "Hospital treatment quotation evaluation",
      }),
    });
    assert.equal(shareRes.status, 201);
    const shareJson = (await shareRes.json()) as { grant: any };
    assert.equal(shareJson.grant.deliveryStatus, "CONSENT_RECORDED_AWAITING_EXPORT");

    // Patient A removes saved hospital
    const delRes = await fetch(
      `${baseUrl}/api/portal/patient/hospital-shortlist/${encodeURIComponent(shortlistId)}`,
      { method: "DELETE", headers: { Cookie: cookieARelogin } },
    );
    assert.equal(delRes.status, 200);
    const delJson = (await delRes.json()) as { items: any[] };
    assert.equal(delJson.items.length, 0);
  });
});
