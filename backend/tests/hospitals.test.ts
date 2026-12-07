import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { config } from "../src/config.ts";
import {
  classifyGoogleApiError,
  GooglePlacesService,
  isLegitimateHospitalPlace,
} from "../src/googlePlaces.ts";
import { parseNhpCsvText } from "../src/hospitalSources/nhpAdapter.ts";
import { parseWibJsonText } from "../src/hospitalSources/wibAdapter.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { createApp, HOSPITAL_DIRECTORY_NOTICE } from "../src/server.ts";

const SAMPLE_NHP_CSV = [
  '"Sr_No","Location_Coordinates","Location","Hospital_Name","Hospital_Category","Hospital_Care_Type","Discipline_Systems_of_Medicine","Address_Original_First_Line","State","District","Subdistrict","Pincode","Telephone","Mobile_Number","Emergency_Num","Ambulance_Phone_No","Bloodbank_Phone_No","Foreign_pcare","Tollfree","Helpline","Hospital_Fax","Hospital_Primary_Email_Id","Hospital_Secondary_Email_Id","Website","Specialties","Facilities","Accreditation","Total_Num_Beds"',
  '"1","19.004114, 72.842671","Parel","Tata Memorial Hospital","Private","Hospital","Allopathic","Dr E Borges Road, Parel","Maharashtra","Mumbai","0","400012","022-24177000","0","0","0","0","0","0","0","0","0","0","https://tmc.gov.in","Oncology, Surgical Oncology","0","NABH","700"',
  '"2","NA","Khordha","AIIMS, Bhubaneswar","Public/ Government","Hospital","Allopathic","Sijua, Patrapada, Bhubaneswar","Odisha","Khordha","0","751019","0674-2476789","0","0","0","0","0","0","0","0","0","0","https://aiimsbhubaneswar.nic.in","Cardiology, Neurology","0","0","0"',
  '"3","0","Nalanda","Delhi Hospital","Private","Hospital","Allopathic","Main Road, Nalanda","Bihar","Nalanda","0","803101","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0"',
  '"4","99.99, 12.34","Worli","Bad Coords Hospital","Private","Hospital","Allopathic","Worli Sea Face","Maharashtra","Mumbai","0","400018","0","0","0","0","0","0","0","0","0","0","0","0","Orthopaedics","0","0","0"',
].join("\n");

const SAMPLE_WIB_JSON = JSON.stringify({
  name: "WIB India Hospitals Dataset 2026",
  version: "2026-05-06",
  license: "CC-BY-4.0",
  count: 3,
  data: [
    {
      name: "AIIMS Delhi",
      city: "Delhi",
      type: "Government",
      beds: 2478,
      rating: 4.8,
      specialties: ["Cardiology", "Neurology", "Oncology"],
      nabh: true,
      address: "Sri Aurobindo Marg, Ansari Nagar, New Delhi 110029",
    },
    {
      name: "Tata Memorial Hospital",
      city: "Mumbai",
      type: "Government",
      beds: 720,
      rating: 4.7,
      specialties: ["Oncology", "Radiation Therapy"],
      nabh: true,
      address: "Parel, Mumbai 400012",
    },
    {
      name: "AIIMS Bhubaneswar",
      city: "Bhubaneswar",
      type: "Government",
      beds: 960,
      rating: 4.5,
      specialties: ["Cardiology", "Orthopedics"],
      nabh: true,
      address: "Sijua, Bhubaneswar 751019",
    },
  ],
});

describe("CareGo Free Hospital Discovery Stack (NHP + WIB + SQLite)", () => {
  it("parses NHP & WIB accurately, cleans '0'/'NA' placeholders, validates India bounds, and deduplicates", () => {
    const nhp = parseNhpCsvText(SAMPLE_NHP_CSV, "2026-08-11");
    const wib = parseWibJsonText(SAMPLE_WIB_JSON);

    assert.equal(nhp.records.length, 4);
    // Row 4 invalid coords outside India -> null
    assert.equal(nhp.records[3].latitude, null);
    assert.equal(nhp.records[3].longitude, null);
    assert.equal(nhp.records[2].phone, null);
    assert.equal(nhp.records[2].website, null);
    // Bhubaneswar address in Khordha, Odisha resolves to city="Bhubaneswar"
    assert.equal(nhp.records[1].city, "Bhubaneswar");

    const store = new HospitalStore(":memory:");
    const summary = store.importDatasets([nhp, wib]);

    // 4 NHP + 3 WIB = 7 read; Tata Memorial & AIIMS Bhubaneswar merge -> 5 unique!
    assert.equal(summary.recordsRead, 7);
    assert.equal(summary.mergedDuplicates, 2);
    assert.equal(summary.totalInDatabase, 5);

    // Verify merged Tata Memorial keeps official NHP coords/phone/website AND gets WIB editorial rating
    const mumbai = store.queryHospitals({ city: "Mumbai", sort: "rating" });
    assert.equal(mumbai.total, 2);
    assert.equal(mumbai.ratedCount, 1);
    assert.equal(mumbai.unratedCount, 1);
    const tata = mumbai.hospitals[0];
    assert.equal(tata.name, "Tata Memorial Hospital");
    assert.equal(tata.latitude, 19.004114);
    assert.equal(tata.rating, 4.7);
    assert.equal(tata.ratingSource, "WIB editorial rating");
    assert.ok(tata.specialties.includes("Radiation Therapy"));

    // Guard against older source data overwriting newer record
    const olderNhp = parseNhpCsvText(
      SAMPLE_NHP_CSV.replace("022-24177000", "022-00000000"),
      "2020-01-01",
    );
    const refreshOlder = store.importDatasets([olderNhp]);
    assert.equal(refreshOlder.skippedOlder, 4);
    assert.equal(store.getHospitalById(tata.id)?.phone, "022-24177000");
  });

  it("supports strict city isolation, Delhi/Mumbai/Bhubaneswar search, specialty filter, sorting, and endpoints", async () => {
    const store = new HospitalStore(":memory:");
    store.importDatasets([
      parseNhpCsvText(SAMPLE_NHP_CSV, "2026-08-11"),
      parseWibJsonText(SAMPLE_WIB_JSON),
    ]);

    // Strict city isolation: "Delhi" returns ONLY AIIMS Delhi (NOT "Delhi Hospital" in Nalanda, Bihar!)
    const delhi = store.queryHospitals({ city: "Delhi" });
    assert.equal(delhi.total, 1);
    assert.equal(delhi.hospitals[0].name, "AIIMS Delhi");

    // Empty city returns 0 results without leaking other cities
    const nonexistent = store.queryHospitals({ city: "Zanzibar" });
    assert.equal(nonexistent.total, 0);
    assert.equal(nonexistent.hospitals.length, 0);

    // Specialty filtering & name sorting
    const onco = store.queryHospitals({ specialty: "Oncology", sort: "name" });
    assert.equal(onco.total, 2);
    assert.equal(onco.hospitals[0].name, "AIIMS Delhi");

    // HTTP endpoints check
    const app = createApp({ hospitalStore: store });
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const metaRes = await fetch(`http://127.0.0.1:${port}/api/hospitals/meta`);
      const metaJson = (await metaRes.json()) as {
        totals: { totalHospitals: number };
        transparencyNotice: string;
      };
      assert.equal(metaRes.status, 200);
      assert.equal(metaJson.totals.totalHospitals, 5);
      assert.equal(metaJson.transparencyNotice, HOSPITAL_DIRECTORY_NOTICE);

      const bbsrRes = await fetch(`http://127.0.0.1:${port}/api/hospitals?city=Bhubaneswar`);
      const bbsrJson = (await bbsrRes.json()) as { total: number; hospitals: Array<{ id: string; name: string }> };
      assert.equal(bbsrRes.status, 200);
      assert.equal(bbsrJson.total, 1);
      assert.equal(bbsrJson.hospitals[0].name, "AIIMS, Bhubaneswar");

      const detailRes = await fetch(
        `http://127.0.0.1:${port}/api/hospitals/${encodeURIComponent(bbsrJson.hospitals[0].id)}`,
      );
      assert.equal(detailRes.status, 200);

      const missingRes = await fetch(`http://127.0.0.1:${port}/api/hospitals/nonexistent-id`);
      assert.equal(missingRes.status, 404);
    } finally {
      server.close();
    }
  });
});

describe("CareGo Google Places API Integration, Filtering, Sorting & Error Fallback", () => {
  it("filters out pharmacies, non-India coordinates, and closed hospitals", () => {
    assert.equal(
      isLegitimateHospitalPlace({
        id: "p1",
        displayName: { text: "Apollo Pharmacy Medical Store" },
        location: { latitude: 19.076, longitude: 72.877 },
        primaryType: "pharmacy",
        types: ["pharmacy", "store"],
        businessStatus: "OPERATIONAL",
      }),
      false,
    );

    assert.equal(
      isLegitimateHospitalPlace({
        id: "p2",
        displayName: { text: "Mayo Clinic" },
        location: { latitude: 44.0225, longitude: -92.4669 },
        primaryType: "hospital",
        types: ["hospital"],
        businessStatus: "OPERATIONAL",
      }),
      false,
    );

    assert.equal(
      isLegitimateHospitalPlace({
        id: "p3",
        displayName: { text: "Closed City Hospital" },
        location: { latitude: 28.6139, longitude: 77.209 },
        primaryType: "hospital",
        types: ["hospital"],
        businessStatus: "CLOSED_PERMANENTLY",
      }),
      false,
    );

    assert.equal(
      isLegitimateHospitalPlace({
        id: "p3b",
        displayName: { text: "Dr. P C Rath - Best Cardiologist | Apollo Hospitals" },
        location: { latitude: 20.296, longitude: 85.824 },
        primaryType: "doctor",
        types: ["doctor", "hospital", "health"],
        businessStatus: "OPERATIONAL",
      }, "Cardiology"),
      false,
    );

    assert.equal(
      isLegitimateHospitalPlace({
        id: "p3c",
        displayName: { text: "Divine Health Clinic: Best Cardiologist in Bhubaneswar" },
        location: { latitude: 20.296, longitude: 85.824 },
        primaryType: "doctor",
        types: ["doctor", "health"],
        businessStatus: "OPERATIONAL",
      }, "Cardiology"),
      false,
    );

    assert.equal(
      isLegitimateHospitalPlace({
        id: "p4",
        displayName: { text: "Indraprastha Apollo Hospitals" },
        location: { latitude: 28.5418, longitude: 77.2833 },
        primaryType: "hospital",
        types: ["hospital", "health"],
        businessStatus: "OPERATIONAL",
      }),
      true,
    );
  });

  it("classifies invalid key, billing disabled, and 429 quota errors cleanly and falls back to public directory", async () => {
    const invalidErr = classifyGoogleApiError(
      400,
      JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }),
    );
    assert.equal(invalidErr.code, "invalid_api_key");

    const billingErr = classifyGoogleApiError(
      403,
      JSON.stringify({ error: { message: "You must enable Billing on the Google Cloud Project." } }),
    );
    assert.equal(billingErr.code, "billing_not_enabled");

    const quotaErr = classifyGoogleApiError(
      429,
      JSON.stringify({ error: { message: "Quota exceeded for quota metric" } }),
    );
    assert.equal(quotaErr.code, "quota_exceeded");
    assert.equal(quotaErr.statusCode, 429);

    const store = new HospitalStore(":memory:");
    store.importDatasets([
      parseNhpCsvText(SAMPLE_NHP_CSV, "2026-08-11"),
      parseWibJsonText(SAMPLE_WIB_JSON),
    ]);

    const failingPlacesService = new GooglePlacesService({
      apiKey: "INVALID_KEY_TEST",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
    });

    const app = createApp({ hospitalStore: store, googlePlacesService: failingPlacesService });
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/hospitals/search?city=Mumbai`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        dataSource: string;
        placesError?: { code: string; message: string };
        hospitals: Array<{ name: string }>;
      };
      assert.equal(body.dataSource, "public_directory_fallback");
      assert.equal(body.placesError?.code, "invalid_api_key");
      assert.ok(body.hospitals.some((h) => h.name === "Tata Memorial Hospital"));
    } finally {
      server.close();
    }
  });

  it("verifies real Google Places search across Delhi, Mumbai, Bhubaneswar, Kochi, Cardiology, sorting & details", async () => {
    assert.ok(config.googleMapsConfigured, "GOOGLE_MAPS_SERVER_API_KEY must be configured in backend/.env");

    const store = new HospitalStore(":memory:");
    store.importDatasets([
      parseNhpCsvText(SAMPLE_NHP_CSV, "2026-08-11"),
      parseWibJsonText(SAMPLE_WIB_JSON),
    ]);

    const app = createApp({ hospitalStore: store });
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const base = `http://127.0.0.1:${port}`;

      // 1. Delhi & Mumbai & Bhubaneswar + arbitrary city Kochi
      for (const city of ["Delhi", "Mumbai", "Bhubaneswar", "Kochi"]) {
        const res = await fetch(`${base}/api/hospitals/search?city=${encodeURIComponent(city)}&sort=rating`);
        assert.equal(res.status, 200);
        const json = (await res.json()) as {
          dataSource: string;
          hospitals: Array<{ id: string; name: string; rating: number | null; reviewCount: number | null; city: string; latitude: number | null; longitude: number | null }>;
          clinicalDisclaimer: string;
        };
        assert.equal(json.dataSource, "google_places", `Expected live Google Places results for ${city}`);
        assert.ok(json.hospitals.length > 0, `Expected >= 1 hospital for ${city}`);
        assert.ok(json.clinicalDisclaimer.includes("do not establish clinical quality"));
        // Verify default rating sort monotonic non-increasing across rated hospitals
        const rated = json.hospitals.filter((h) => h.rating !== null);
        for (let i = 1; i < rated.length; i++) {
          assert.ok((rated[i - 1].rating ?? 0) >= (rated[i].rating ?? 0));
        }
      }

      // 2. Specialty search: Cardiology in Chennai + sorting by reviews & distance
      const cardioRes = await fetch(
        `${base}/api/hospitals/search?city=Chennai&specialty=${encodeURIComponent("Cardiology")}&sort=reviews`,
      );
      assert.equal(cardioRes.status, 200);
      const cardioJson = (await cardioRes.json()) as {
        dataSource: string;
        hospitals: Array<{ id: string; reviewCount: number | null }>;
      };
      assert.equal(cardioJson.dataSource, "google_places");
      assert.ok(cardioJson.hospitals.length > 0);

      // 3. Place Details for first returned hospital via /api/hospitals/:id
      const firstId = cardioJson.hospitals[0].id;
      assert.ok(firstId.startsWith("gplace_"));
      const detailRes = await fetch(`${base}/api/hospitals/${encodeURIComponent(firstId)}`);
      assert.equal(detailRes.status, 200);
      const detailJson = (await detailRes.json()) as {
        hospital: { id: string; name: string; dataSource: string; googleMapsUri: string | null };
      };
      assert.equal(detailJson.hospital.id, firstId);
      assert.equal(detailJson.hospital.dataSource, "google_places");
      assert.ok(detailJson.hospital.googleMapsUri);

      // 4. Invalid place ID returns 400 cleanly
      const badPlace = await fetch(`${base}/api/hospitals/places/bad`);
      assert.equal(badPlace.status, 400);
    } finally {
      server.close();
    }
  });
});
