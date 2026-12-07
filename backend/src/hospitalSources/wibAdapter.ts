import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  cleanNullableText,
  normalizeCityKey,
  normalizeCityName,
  normalizeHospitalName,
  normalizeStateKey,
  normalizeStateName,
  type HospitalDatasetResult,
  type HospitalRecord,
} from "./types.ts";

export const WIB_SOURCE_URL = "https://wibest.in/data/json/hospitals.json";

const WIB_CITY_TO_STATE: Record<string, string> = {
  ahmedabad: "Gujarat",
  bengaluru: "Karnataka",
  bhopal: "Madhya Pradesh",
  bhubaneswar: "Odisha",
  chandigarh: "Chandigarh",
  chennai: "Tamil Nadu",
  coimbatore: "Tamil Nadu",
  dehradun: "Uttarakhand",
  delhi: "Delhi",
  faridabad: "Haryana",
  gurugram: "Haryana",
  guwahati: "Assam",
  hyderabad: "Telangana",
  indore: "Madhya Pradesh",
  jaipur: "Rajasthan",
  kochi: "Kerala",
  kolkata: "West Bengal",
  lucknow: "Uttar Pradesh",
  madurai: "Tamil Nadu",
  mangaluru: "Karnataka",
  mumbai: "Maharashtra",
  mysuru: "Karnataka",
  nagpur: "Maharashtra",
  "navi mumbai": "Maharashtra",
  noida: "Uttar Pradesh",
  patna: "Bihar",
  "pimpri-chinchwad": "Maharashtra",
  pune: "Maharashtra",
  raipur: "Chhattisgarh",
  ranchi: "Jharkhand",
  surat: "Gujarat",
  tiruchirappalli: "Tamil Nadu",
  thiruvananthapuram: "Kerala",
  vadodara: "Gujarat",
  vellore: "Tamil Nadu",
  visakhapatnam: "Andhra Pradesh",
};

interface RawWibItem {
  name?: unknown;
  city?: unknown;
  type?: unknown;
  beds?: unknown;
  rating?: unknown;
  specialties?: unknown;
  nabh?: unknown;
  address?: unknown;
}

interface RawWibDocument {
  name?: string;
  version?: string;
  license?: string;
  source?: string;
  data?: RawWibItem[];
}

export function parseWibJsonText(
  jsonText: string,
  syncedAtIso = new Date().toISOString(),
): HospitalDatasetResult {
  const doc = JSON.parse(jsonText) as RawWibDocument;
  const rows = Array.isArray(doc.data) ? doc.data : [];
  const sourceUpdatedAt = doc.version || "2026-05-06";
  const sourceName = `${doc.name || "WIB India Hospitals Dataset"} (${sourceUpdatedAt}, ${doc.license || "CC-BY-4.0"})`;

  const records: HospitalRecord[] = [];
  for (const item of rows) {
    const name = cleanNullableText(typeof item.name === "string" ? item.name : null);
    const rawCity = cleanNullableText(typeof item.city === "string" ? item.city : null);
    if (!name || !rawCity) continue;

    const city = normalizeCityName(rawCity);
    const cityKey = normalizeCityKey(city);
    const mappedState = normalizeStateName(WIB_CITY_TO_STATE[cityKey] || "");
    const address = cleanNullableText(typeof item.address === "string" ? item.address : null);
    const typeStr = cleanNullableText(typeof item.type === "string" ? item.type : null);
    const beds =
      typeof item.beds === "number" && Number.isFinite(item.beds) && item.beds > 0
        ? Math.round(item.beds)
        : null;
    const rating =
      typeof item.rating === "number" && Number.isFinite(item.rating) && item.rating > 0 && item.rating <= 5
        ? Number(item.rating.toFixed(1))
        : null;
    const specialties = Array.isArray(item.specialties)
      ? [...new Set(item.specialties.map((s) => String(s).trim()).filter(Boolean))].slice(0, 25)
      : [];
    const nabhAccred =
      item.nabh === true
        ? "NABH flag listed in WIB dataset (not independently verified by CareGo)"
        : null;

    const stableHash = crypto
      .createHash("sha1")
      .update(`wib|${normalizeHospitalName(name)}|${cityKey}`)
      .digest("hex")
      .slice(0, 14);

    records.push({
      id: `wib-${stableHash}`,
      name,
      normalizedName: normalizeHospitalName(name),
      city,
      normalizedCity: cityKey,
      state: mappedState,
      normalizedState: normalizeStateKey(mappedState),
      country: "India",
      address,
      latitude: null,
      longitude: null,
      phone: null,
      website: null,
      hospitalType: typeStr,
      specialties,
      bedCount: beds,
      rating,
      ratingSource: rating !== null ? "WIB editorial rating" : "Not available",
      reviewCount: null,
      accreditation: nabhAccred,
      sourceName,
      sourceUrl: WIB_SOURCE_URL,
      sourceUpdatedAt,
      lastSyncedAt: syncedAtIso,
      sourcePriority: 1,
    });
  }

  return {
    adapterName: "wib",
    sourceName,
    sourceUrl: WIB_SOURCE_URL,
    sourceUpdatedAt,
    recordsRead: rows.length,
    records,
  };
}

export function loadWibDatasetFromFile(
  jsonPath = path.resolve(import.meta.dirname, "../../data/raw/wib_hospitals.json"),
): HospitalDatasetResult {
  const text = fs.readFileSync(jsonPath, "utf8");
  return parseWibJsonText(text);
}
