import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  cleanNullableText,
  normalizeCityKey,
  normalizeCityName,
  normalizeHospitalName,
  normalizePhoneNumber,
  normalizeStateKey,
  normalizeStateName,
  normalizeWebsiteUrl,
  type HospitalDatasetResult,
  type HospitalRecord,
} from "./types.ts";

export const NHP_SOURCE_NAME = "National Hospital Directory (NIHFW / data.gov.in)";
export const NHP_SOURCE_URL =
  "https://data.gov.in/catalog/hospital-directory-national-health-portal";
export const NHP_SOURCE_UPDATED_AT = "2026-08-11";

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      row.push(cur);
      cur = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      if (row.length > 1 || (row.length === 1 && row[0].trim() !== "")) {
        rows.push(row);
      }
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }

  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function parseIndiaCoordinates(raw: string | null | undefined): { lat: number | null; lng: number | null } {
  const cleaned = cleanNullableText(raw);
  if (!cleaned) return { lat: null, lng: null };
  const parts = cleaned.split(",").map((p) => p.trim());
  if (parts.length !== 2) return { lat: null, lng: null };
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  // Valid geographic bounds for India
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < 6 ||
    lat > 38 ||
    lng < 68 ||
    lng > 98
  ) {
    return { lat: null, lng: null };
  }
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function parseSpecialtiesList(raw: string | null | undefined): string[] {
  const cleaned = cleanNullableText(raw);
  if (!cleaned) return [];
  const normalized = cleaned.replace(/\\n/g, "\n").replace(/\band\b/gi, ",");
  const parts = normalized
    .split(/[\n,;\/|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s !== "0" && !/^others?$/i.test(s));
  return [...new Set(parts)].slice(0, 30);
}

function resolveNhpCity(
  town: string | null,
  district: string | null,
  state: string,
  address: string | null,
  location: string | null,
): string {
  if (state === "Delhi") return "Delhi";
  const districtClean = district ? normalizeCityName(district) : "";
  const combinedText = `${town || ""} ${location || ""} ${address || ""}`;

  // Handle Khordha District / Bhubaneswar explicitly when Odisha address mentions Bhubaneswar
  if (state === "Odisha" && /bhubanesh?war/i.test(combinedText)) {
    return "Bhubaneswar";
  }
  if (town) return normalizeCityName(town);
  if (districtClean) return districtClean;
  return state;
}

export function parseNhpCsvText(
  csvText: string,
  sourceUpdatedAt = NHP_SOURCE_UPDATED_AT,
  syncedAtIso = new Date().toISOString(),
): HospitalDatasetResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      adapterName: "nhp",
      sourceName: NHP_SOURCE_NAME,
      sourceUrl: NHP_SOURCE_URL,
      sourceUpdatedAt,
      recordsRead: 0,
      records: [],
    };
  }

  const header = rows[0].map((h) => h.trim());
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  const getCol = (row: string[], col: string) =>
    idx[col] !== undefined && row[idx[col]] !== undefined ? row[idx[col]] : "";

  const records: HospitalRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const name = cleanNullableText(getCol(row, "Hospital_Name"));
    const rawState = cleanNullableText(getCol(row, "State"));
    if (!name || !rawState) continue;

    const state = normalizeStateName(rawState);
    const town = cleanNullableText(getCol(row, "Town"));
    const district = cleanNullableText(getCol(row, "District"));
    const location = cleanNullableText(getCol(row, "Location"));
    const firstLine = cleanNullableText(getCol(row, "Address_Original_First_Line"));
    const pincode = cleanNullableText(getCol(row, "Pincode"));

    const city = resolveNhpCity(town, district, state, firstLine, location);

    const addrParts = [firstLine];
    if (location && (!firstLine || !firstLine.toLowerCase().includes(location.toLowerCase()))) {
      addrParts.push(location);
    }
    if (district && !city.toLowerCase().includes(district.toLowerCase())) {
      addrParts.push(district);
    }
    addrParts.push(state);
    if (pincode && /^\d{6}$/.test(pincode)) addrParts.push(pincode);
    const fullAddress = addrParts.filter(Boolean).join(", ") || null;

    const { lat, lng } = parseIndiaCoordinates(getCol(row, "Location_Coordinates"));

    const phone =
      normalizePhoneNumber(getCol(row, "Telephone")) ||
      normalizePhoneNumber(getCol(row, "Mobile_Number")) ||
      normalizePhoneNumber(getCol(row, "Emergency_Num")) ||
      normalizePhoneNumber(getCol(row, "Helpline"));

    const website = normalizeWebsiteUrl(getCol(row, "Website"));
    const category = cleanNullableText(getCol(row, "Hospital_Category"));
    const careType = cleanNullableText(getCol(row, "Hospital_Care_Type"));
    const system = cleanNullableText(getCol(row, "Discipline_Systems_of_Medicine"));
    const typeParts = [category, careType && careType !== "Hospital" ? careType : null, system].filter(
      Boolean,
    );
    const hospitalType = typeParts.length > 0 ? [...new Set(typeParts)].join(" · ") : null;

    const specialties = parseSpecialtiesList(getCol(row, "Specialties"));
    const bedsRaw = cleanNullableText(getCol(row, "Total_Num_Beds"));
    const bedNum = bedsRaw && /^\d+$/.test(bedsRaw) ? Number(bedsRaw) : null;
    const bedCount = bedNum && bedNum > 0 && bedNum < 25000 ? bedNum : null;

    const accred = cleanNullableText(getCol(row, "Accreditation"));
    const srNo = cleanNullableText(getCol(row, "Sr_No")) || String(i);
    const stableHash = crypto
      .createHash("sha1")
      .update(`nhp|${srNo}|${normalizeHospitalName(name)}|${normalizeCityKey(city)}`)
      .digest("hex")
      .slice(0, 14);

    records.push({
      id: `nhp-${stableHash}`,
      name,
      normalizedName: normalizeHospitalName(name),
      city,
      normalizedCity: normalizeCityKey(city),
      state,
      normalizedState: normalizeStateKey(state),
      country: "India",
      address: fullAddress,
      latitude: lat,
      longitude: lng,
      phone,
      website,
      hospitalType,
      specialties,
      bedCount,
      rating: null,
      ratingSource: "Not available",
      reviewCount: null,
      accreditation: accred,
      sourceName: NHP_SOURCE_NAME,
      sourceUrl: NHP_SOURCE_URL,
      sourceUpdatedAt,
      lastSyncedAt: syncedAtIso,
      sourcePriority: 2,
    });
  }

  return {
    adapterName: "nhp",
    sourceName: NHP_SOURCE_NAME,
    sourceUrl: NHP_SOURCE_URL,
    sourceUpdatedAt,
    recordsRead: rows.length - 1,
    records,
  };
}

export function loadNhpDatasetFromFile(
  csvPath = path.resolve(import.meta.dirname, "../../data/raw/nhp_hospital_directory.csv"),
): HospitalDatasetResult {
  const csvText = fs.readFileSync(csvPath, "utf8");
  return parseNhpCsvText(csvText);
}
