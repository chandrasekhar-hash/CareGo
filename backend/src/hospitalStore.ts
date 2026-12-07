import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";
import {
  normalizeCityKey,
  normalizeCityName,
  normalizeHospitalName,
  normalizeStateKey,
  type HospitalDatasetResult,
  type HospitalRecord,
} from "./hospitalSources/types.ts";

export interface HospitalQueryParams {
  city?: string;
  state?: string;
  q?: string;
  specialty?: string;
  hospitalType?: string;
  accreditation?: string;
  sort?: "relevance" | "rating" | "name" | "name_asc" | "name_desc" | "beds" | "distance";
  hasRating?: "all" | "rated" | "unrated";
  userLat?: number | null;
  userLng?: number | null;
  page?: number;
  limit?: number;
}

export interface HospitalSearchRecord extends HospitalRecord {
  distanceFromCenterKm?: number | null;
  distanceFromUserKm?: number | null;
}

export interface HospitalSearchResult {
  hospitals: HospitalSearchRecord[];
  total: number;
  ratedCount: number;
  unratedCount: number;
  withCoordinatesCount: number;
  page: number;
  limit: number;
  totalPages: number;
  appliedSort: string;
  cacheHit: boolean;
}

export interface ImportSummary {
  recordsRead: number;
  inserted: number;
  mergedDuplicates: number;
  skippedOlder: number;
  totalInDatabase: number;
  sources: Array<{
    sourceName: string;
    sourceUrl: string;
    sourceUpdatedAt: string | null;
    recordsRead: number;
  }>;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tokenSignature(normalizedName: string): string {
  const stop = new Set(["hospital", "hospitals", "centre", "center", "medical", "clinic", "and", "the", "of"]);
  return normalizedName
    .split(" ")
    .filter((w) => w.length >= 2 && !stop.has(w))
    .slice(0, 4)
    .join(" ");
}

function jaccardSimilarity(a: string, b: string): number {
  const sa = new Set(a.split(" ").filter(Boolean));
  const sb = new Set(b.split(" ").filter(Boolean));
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

function compareIsoDate(a: string | null, b: string | null): number {
  if (!a && !b) return 0;
  if (a && !b) return 1;
  if (!a && b) return -1;
  return String(a).localeCompare(String(b));
}

export function mergeHospitalRecords(
  existing: HospitalRecord,
  incoming: HospitalRecord,
): { merged: HospitalRecord; skippedOlder: boolean } {
  const existingSources = existing.sourceUrl.split(" | ").map((s) => s.trim());
  const sameSource = existingSources.includes(incoming.sourceUrl);
  const dateDiff = compareIsoDate(incoming.sourceUpdatedAt, existing.sourceUpdatedAt);

  // Guard: never overwrite newer information with an older snapshot from the same source
  if (sameSource && dateDiff < 0) {
    return { merged: existing, skippedOlder: true };
  }

  const incomingIsNewerSameSource = sameSource && dateDiff > 0;
  const preferIncomingCore =
    incomingIsNewerSameSource ||
    (incoming.sourcePriority > existing.sourcePriority && dateDiff >= 0);

  const mergedSpecialties = [
    ...new Set([...existing.specialties, ...incoming.specialties]),
  ].slice(0, 35);

  const pickCore = <T>(exVal: T | null, inVal: T | null): T | null => {
    if (preferIncomingCore) return inVal ?? exVal;
    return exVal ?? inVal;
  };

  // Ratings are preserved strictly with their explicit ratingSource (never mixed silently)
  let rating = existing.rating;
  let ratingSource = existing.ratingSource;
  let reviewCount = existing.reviewCount;

  if (incoming.rating !== null) {
    if (rating === null || incomingIsNewerSameSource) {
      rating = incoming.rating;
      ratingSource = incoming.ratingSource;
      reviewCount = incoming.reviewCount ?? reviewCount;
    }
  }

  const sourceNames = [...new Set([...existing.sourceName.split(" + "), incoming.sourceName])].join(
    " + ",
  );
  const sourceUrls = [...new Set([...existing.sourceUrl.split(" | "), incoming.sourceUrl])].join(" | ");
  const newestDate =
    compareIsoDate(incoming.sourceUpdatedAt, existing.sourceUpdatedAt) >= 0
      ? incoming.sourceUpdatedAt
      : existing.sourceUpdatedAt;

  const merged: HospitalRecord = {
    id: existing.id,
    name: preferIncomingCore ? incoming.name : existing.name,
    normalizedName: preferIncomingCore ? incoming.normalizedName : existing.normalizedName,
    city: preferIncomingCore && incoming.city ? incoming.city : existing.city,
    normalizedCity: preferIncomingCore && incoming.normalizedCity ? incoming.normalizedCity : existing.normalizedCity,
    state: (preferIncomingCore ? incoming.state : existing.state) || existing.state || incoming.state,
    normalizedState:
      (preferIncomingCore ? incoming.normalizedState : existing.normalizedState) ||
      existing.normalizedState ||
      incoming.normalizedState,
    country: "India",
    address: pickCore(existing.address, incoming.address),
    latitude: existing.latitude ?? incoming.latitude,
    longitude: existing.longitude ?? incoming.longitude,
    phone: pickCore(existing.phone, incoming.phone),
    website: pickCore(existing.website, incoming.website),
    hospitalType: pickCore(existing.hospitalType, incoming.hospitalType),
    specialties: mergedSpecialties,
    bedCount: incomingIsNewerSameSource
      ? (incoming.bedCount ?? existing.bedCount)
      : (existing.bedCount ?? incoming.bedCount),
    rating,
    ratingSource,
    reviewCount,
    accreditation: pickCore(existing.accreditation, incoming.accreditation),
    sourceName: sourceNames,
    sourceUrl: sourceUrls,
    sourceUpdatedAt: newestDate,
    lastSyncedAt: incoming.lastSyncedAt,
    sourcePriority: Math.max(existing.sourcePriority, incoming.sourcePriority),
  };

  return { merged, skippedOlder: false };
}

export class HospitalStore {
  private db: DatabaseSync;
  private queryCache = new Map<string, { storedAt: number; value: HospitalSearchResult }>();
  private cacheTtlMs = 5 * 60 * 1000;

  constructor(
    dbPath = path.resolve(path.dirname(config.cacheFilePath), "hospitals.db"),
  ) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS hospitals (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        normalizedName TEXT NOT NULL,
        city TEXT NOT NULL,
        normalizedCity TEXT NOT NULL,
        state TEXT NOT NULL,
        normalizedState TEXT NOT NULL,
        country TEXT NOT NULL,
        address TEXT,
        latitude REAL,
        longitude REAL,
        phone TEXT,
        website TEXT,
        hospitalType TEXT,
        specialtiesJson TEXT NOT NULL,
        specialtiesText TEXT NOT NULL,
        bedCount INTEGER,
        rating REAL,
        ratingSource TEXT NOT NULL,
        reviewCount INTEGER,
        accreditation TEXT,
        sourceName TEXT NOT NULL,
        sourceUrl TEXT NOT NULL,
        sourceUpdatedAt TEXT,
        lastSyncedAt TEXT NOT NULL,
        sourcePriority INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX IF NOT EXISTS idx_hospitals_city_state ON hospitals (normalizedCity, normalizedState);
      CREATE INDEX IF NOT EXISTS idx_hospitals_name ON hospitals (normalizedName);
      CREATE INDEX IF NOT EXISTS idx_hospitals_rating ON hospitals (rating);

      CREATE TABLE IF NOT EXISTS import_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sourceName TEXT NOT NULL,
        sourceUrl TEXT NOT NULL,
        sourceUpdatedAt TEXT,
        recordsRead INTEGER NOT NULL,
        inserted INTEGER NOT NULL,
        mergedDuplicates INTEGER NOT NULL,
        importedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS hospital_geocode_cache (
        hospitalId TEXT PRIMARY KEY,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        source TEXT NOT NULL,
        cachedAt TEXT NOT NULL
      );
    `);
  }

  private rowToRecord(row: Record<string, unknown>): HospitalRecord {
    let specialties: string[] = [];
    try {
      specialties = JSON.parse(String(row.specialtiesJson || "[]")) as string[];
    } catch {
      specialties = [];
    }
    return {
      id: String(row.id),
      name: String(row.name),
      normalizedName: String(row.normalizedName),
      city: String(row.city),
      normalizedCity: String(row.normalizedCity),
      state: String(row.state),
      normalizedState: String(row.normalizedState),
      country: String(row.country),
      address: row.address ? String(row.address) : null,
      latitude: typeof row.latitude === "number" ? row.latitude : null,
      longitude: typeof row.longitude === "number" ? row.longitude : null,
      phone: row.phone ? String(row.phone) : null,
      website: row.website ? String(row.website) : null,
      hospitalType: row.hospitalType ? String(row.hospitalType) : null,
      specialties,
      bedCount: typeof row.bedCount === "number" ? row.bedCount : null,
      rating: typeof row.rating === "number" ? row.rating : null,
      ratingSource: String(row.ratingSource || "Not available"),
      reviewCount: typeof row.reviewCount === "number" ? row.reviewCount : null,
      accreditation: row.accreditation ? String(row.accreditation) : null,
      sourceName: String(row.sourceName),
      sourceUrl: String(row.sourceUrl),
      sourceUpdatedAt: row.sourceUpdatedAt ? String(row.sourceUpdatedAt) : null,
      lastSyncedAt: String(row.lastSyncedAt),
      sourcePriority: Number(row.sourcePriority || 1),
    };
  }

  importDatasets(datasets: HospitalDatasetResult[]): ImportSummary {
    const existingRows = this.db.prepare("SELECT * FROM hospitals").all() as Record<string, unknown>[];
    const recordsById = new Map<string, HospitalRecord>();
    const exactKeyToId = new Map<string, string>();
    const cityBuckets = new Map<string, HospitalRecord[]>();

    const indexRecord = (rec: HospitalRecord) => {
      recordsById.set(rec.id, rec);
      exactKeyToId.set(`${rec.normalizedName}|${rec.normalizedCity}`, rec.id);
      const list = cityBuckets.get(rec.normalizedCity) || [];
      const existingIdx = list.findIndex((x) => x.id === rec.id);
      if (existingIdx >= 0) list[existingIdx] = rec;
      else list.push(rec);
      cityBuckets.set(rec.normalizedCity, list);
    };

    for (const r of existingRows) {
      indexRecord(this.rowToRecord(r));
    }

    const findMatch = (incoming: HospitalRecord): HospitalRecord | null => {
      // 1. Exact ID or exact (normalizedName + normalizedCity)
      if (recordsById.has(incoming.id)) return recordsById.get(incoming.id)!;
      const exactId = exactKeyToId.get(`${incoming.normalizedName}|${incoming.normalizedCity}`);
      if (exactId && recordsById.has(exactId)) return recordsById.get(exactId)!;

      // 2. Careful fuzzy/coordinate matching within the SAME city
      const candidates = cityBuckets.get(incoming.normalizedCity) || [];
      const incomingSig = tokenSignature(incoming.normalizedName);
      if (!incomingSig) return null;

      for (const cand of candidates) {
        const candSig = tokenSignature(cand.normalizedName);
        const sim = jaccardSimilarity(incomingSig, candSig);
        const sameSig = incomingSig === candSig && incomingSig.split(" ").length >= 2;
        const closeCoords =
          incoming.latitude !== null &&
          incoming.longitude !== null &&
          cand.latitude !== null &&
          cand.longitude !== null &&
          haversineKm(incoming.latitude, incoming.longitude, cand.latitude, cand.longitude) < 1.0;

        if (sameSig || (sim >= 0.75 && incomingSig.length >= 6) || (closeCoords && sim >= 0.5)) {
          return cand;
        }
      }
      return null;
    };

    let totalRead = 0;
    let totalInserted = 0;
    let totalMerged = 0;
    let totalSkippedOlder = 0;
    const touchedIds = new Set<string>();
    const sourceSummaries: ImportSummary["sources"] = [];

    for (const ds of datasets) {
      totalRead += ds.recordsRead;
      let dsInserted = 0;
      let dsMerged = 0;

      for (const rec of ds.records) {
        const match = findMatch(rec);
        if (!match) {
          indexRecord(rec);
          touchedIds.add(rec.id);
          totalInserted++;
          dsInserted++;
        } else {
          const { merged, skippedOlder } = mergeHospitalRecords(match, rec);
          if (skippedOlder) {
            totalSkippedOlder++;
          } else {
            indexRecord(merged);
            touchedIds.add(merged.id);
            totalMerged++;
            dsMerged++;
          }
        }
      }

      sourceSummaries.push({
        sourceName: ds.sourceName,
        sourceUrl: ds.sourceUrl,
        sourceUpdatedAt: ds.sourceUpdatedAt,
        recordsRead: ds.recordsRead,
      });

      this.db
        .prepare(
          `INSERT INTO import_runs (sourceName, sourceUrl, sourceUpdatedAt, recordsRead, inserted, mergedDuplicates, importedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          ds.sourceName,
          ds.sourceUrl,
          ds.sourceUpdatedAt,
          ds.recordsRead,
          dsInserted,
          dsMerged,
          new Date().toISOString(),
        );
    }

    const upsert = this.db.prepare(`
      INSERT INTO hospitals (
        id, name, normalizedName, city, normalizedCity, state, normalizedState, country,
        address, latitude, longitude, phone, website, hospitalType, specialtiesJson, specialtiesText,
        bedCount, rating, ratingSource, reviewCount, accreditation, sourceName, sourceUrl,
        sourceUpdatedAt, lastSyncedAt, sourcePriority
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        normalizedName = excluded.normalizedName,
        city = excluded.city,
        normalizedCity = excluded.normalizedCity,
        state = excluded.state,
        normalizedState = excluded.normalizedState,
        address = excluded.address,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        phone = excluded.phone,
        website = excluded.website,
        hospitalType = excluded.hospitalType,
        specialtiesJson = excluded.specialtiesJson,
        specialtiesText = excluded.specialtiesText,
        bedCount = excluded.bedCount,
        rating = excluded.rating,
        ratingSource = excluded.ratingSource,
        reviewCount = excluded.reviewCount,
        accreditation = excluded.accreditation,
        sourceName = excluded.sourceName,
        sourceUrl = excluded.sourceUrl,
        sourceUpdatedAt = excluded.sourceUpdatedAt,
        lastSyncedAt = excluded.lastSyncedAt,
        sourcePriority = excluded.sourcePriority
    `);

    this.db.exec("BEGIN TRANSACTION");
    try {
      for (const id of touchedIds) {
        const rec = recordsById.get(id);
        if (!rec) continue;
        upsert.run(
          rec.id,
          rec.name,
          rec.normalizedName,
          rec.city,
          rec.normalizedCity,
          rec.state,
          rec.normalizedState,
          rec.country,
          rec.address,
          rec.latitude,
          rec.longitude,
          rec.phone,
          rec.website,
          rec.hospitalType,
          JSON.stringify(rec.specialties),
          rec.specialties.join(" | ").toLowerCase(),
          rec.bedCount,
          rec.rating,
          rec.ratingSource,
          rec.reviewCount,
          rec.accreditation,
          rec.sourceName,
          rec.sourceUrl,
          rec.sourceUpdatedAt,
          rec.lastSyncedAt,
          rec.sourcePriority,
        );
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    this.queryCache.clear();
    const totalRow = this.db.prepare("SELECT COUNT(*) AS cnt FROM hospitals").get() as { cnt: number };

    return {
      recordsRead: totalRead,
      inserted: totalInserted,
      mergedDuplicates: totalMerged,
      skippedOlder: totalSkippedOlder,
      totalInDatabase: Number(totalRow.cnt || 0),
      sources: sourceSummaries,
    };
  }

  queryHospitals(params: HospitalQueryParams = {}): HospitalSearchResult {
    const cacheKey = JSON.stringify(params);
    const cached = this.queryCache.get(cacheKey);
    if (cached && Date.now() - cached.storedAt <= this.cacheTtlMs) {
      return { ...cached.value, cacheHit: true };
    }

    const whereClauses: string[] = [];
    const bindings: Array<string | number> = [];

    if (params.city && params.city.trim() && !/^all(\s+(cities|india))?$/i.test(params.city.trim())) {
      whereClauses.push("normalizedCity = ?");
      bindings.push(normalizeCityKey(params.city));
    }

    if (params.state && params.state.trim() && !/^all(\s+(states|india))?$/i.test(params.state.trim())) {
      whereClauses.push("normalizedState = ?");
      bindings.push(normalizeStateKey(params.state));
    }

    if (params.q && params.q.trim()) {
      const needle = `%${normalizeHospitalName(params.q)}%`;
      const rawLike = `%${params.q.trim().toLowerCase()}%`;
      whereClauses.push(
        "(normalizedName LIKE ? OR LOWER(COALESCE(address, '')) LIKE ? OR normalizedCity LIKE ? OR normalizedState LIKE ?)",
      );
      bindings.push(needle, rawLike, rawLike, rawLike);
    }

    if (params.specialty && params.specialty.trim() && !/^all/i.test(params.specialty.trim())) {
      whereClauses.push("specialtiesText LIKE ?");
      bindings.push(`%${params.specialty.trim().toLowerCase()}%`);
    }

    if (params.hospitalType && params.hospitalType.trim() && !/^all/i.test(params.hospitalType.trim())) {
      whereClauses.push("LOWER(COALESCE(hospitalType, '')) LIKE ?");
      bindings.push(`%${params.hospitalType.trim().toLowerCase()}%`);
    }

    if (params.accreditation && params.accreditation.trim() && !/^all/i.test(params.accreditation.trim())) {
      const acc = params.accreditation.trim().toLowerCase();
      if (acc === "any" || acc === "listed") {
        whereClauses.push("accreditation IS NOT NULL AND accreditation != ''");
      } else {
        whereClauses.push("LOWER(COALESCE(accreditation, '')) LIKE ?");
        bindings.push(`%${acc}%`);
      }
    }

    if (params.hasRating === "rated") {
      whereClauses.push("rating IS NOT NULL");
    } else if (params.hasRating === "unrated") {
      whereClauses.push("rating IS NULL");
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const stats = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS ratedCount,
           SUM(CASE WHEN rating IS NULL THEN 1 ELSE 0 END) AS unratedCount,
           SUM(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 ELSE 0 END) AS withCoordinatesCount
         FROM hospitals ${whereSql}`,
      )
      .get(...bindings) as {
      total: number;
      ratedCount: number | null;
      unratedCount: number | null;
      withCoordinatesCount: number | null;
    };

    const total = Number(stats.total || 0);
    const limit = Math.min(100, Math.max(1, Number(params.limit || 24)));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(totalPages, Math.max(1, Number(params.page || 1)));
    const offset = (page - 1) * limit;

    const hasUserCoords =
      typeof params.userLat === "number" &&
      Number.isFinite(params.userLat) &&
      Math.abs(params.userLat) <= 90 &&
      typeof params.userLng === "number" &&
      Number.isFinite(params.userLng) &&
      Math.abs(params.userLng) <= 180;

    const sortMode = params.sort || "rating";
    let mappedRows: HospitalSearchRecord[] = [];

    if (sortMode === "distance" && hasUserCoords) {
      const uLat = Number(params.userLat);
      const uLng = Number(params.userLng);
      const allCandidateRows = this.db
        .prepare(`SELECT * FROM hospitals ${whereSql}`)
        .all(...bindings) as Record<string, unknown>[];
      mappedRows = allCandidateRows
        .map((r) => {
          const rec = this.getHospitalWithCachedCoords(this.rowToRecord(r));
          const dist =
            rec.latitude !== null && rec.longitude !== null
              ? Math.round(haversineKm(uLat, uLng, rec.latitude, rec.longitude) * 10) / 10
              : null;
          return {
            ...rec,
            distanceFromUserKm: dist,
            distanceFromCenterKm: dist,
          };
        })
        .sort((a, b) => {
          const da = a.distanceFromUserKm ?? Number.POSITIVE_INFINITY;
          const dbDist = b.distanceFromUserKm ?? Number.POSITIVE_INFINITY;
          if (da !== dbDist) return da - dbDist;
          return a.name.localeCompare(b.name);
        })
        .slice(offset, offset + limit);
    } else {
      let orderBySql =
        "ORDER BY (rating IS NULL) ASC, ratingSource ASC, rating DESC, (latitude IS NULL) ASC, name COLLATE NOCASE ASC";
      let orderBindings: Array<string | number> = [];

      if (sortMode === "name" || sortMode === "name_asc") {
        orderBySql = "ORDER BY name COLLATE NOCASE ASC";
      } else if (sortMode === "name_desc") {
        orderBySql = "ORDER BY name COLLATE NOCASE DESC";
      } else if (sortMode === "beds") {
        orderBySql = "ORDER BY (bedCount IS NULL) ASC, bedCount DESC, name COLLATE NOCASE ASC";
      } else if (sortMode === "relevance") {
        if (params.q && params.q.trim()) {
          const prefixNeedle = `${normalizeHospitalName(params.q)}%`;
          orderBySql =
            "ORDER BY (CASE WHEN normalizedName LIKE ? THEN 0 ELSE 1 END) ASC, (rating IS NULL) ASC, rating DESC, (website IS NULL) ASC, name COLLATE NOCASE ASC";
          orderBindings = [prefixNeedle];
        } else {
          orderBySql =
            "ORDER BY (rating IS NULL) ASC, rating DESC, (accreditation IS NULL) ASC, (latitude IS NULL) ASC, name COLLATE NOCASE ASC";
        }
      }

      const rows = this.db
        .prepare(`SELECT * FROM hospitals ${whereSql} ${orderBySql} LIMIT ? OFFSET ?`)
        .all(...bindings, ...orderBindings, limit, offset) as Record<string, unknown>[];

      mappedRows = rows.map((r) => {
        const rec = this.getHospitalWithCachedCoords(this.rowToRecord(r));
        const dist =
          hasUserCoords && rec.latitude !== null && rec.longitude !== null
            ? Math.round(
                haversineKm(
                  Number(params.userLat),
                  Number(params.userLng),
                  rec.latitude,
                  rec.longitude,
                ) * 10,
              ) / 10
            : null;
        return {
          ...rec,
          distanceFromUserKm: dist,
          distanceFromCenterKm: dist,
        };
      });
    }

    const result: HospitalSearchResult = {
      hospitals: mappedRows,
      total,
      ratedCount: Number(stats.ratedCount || 0),
      unratedCount: Number(stats.unratedCount || 0),
      withCoordinatesCount: Number(stats.withCoordinatesCount || 0),
      page,
      limit,
      totalPages,
      appliedSort: sortMode,
      cacheHit: false,
    };

    this.queryCache.set(cacheKey, { storedAt: Date.now(), value: result });
    if (this.queryCache.size > 150) {
      const oldestKey = this.queryCache.keys().next().value;
      if (oldestKey) this.queryCache.delete(oldestKey);
    }

    return result;
  }

  private getHospitalWithCachedCoords(rec: HospitalRecord): HospitalRecord {
    if (rec.latitude !== null && rec.longitude !== null) return rec;
    const cached = this.db
      .prepare("SELECT latitude, longitude FROM hospital_geocode_cache WHERE hospitalId = ? LIMIT 1")
      .get(rec.id) as { latitude: number; longitude: number } | undefined;
    if (!cached) return rec;
    return {
      ...rec,
      latitude: Number(cached.latitude),
      longitude: Number(cached.longitude),
    };
  }

  saveCachedCoordinates(hospitalId: string, latitude: number, longitude: number, source: string): void {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO hospital_geocode_cache (hospitalId, latitude, longitude, source, cachedAt)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(hospitalId) DO UPDATE SET
           latitude = excluded.latitude,
           longitude = excluded.longitude,
           source = excluded.source,
           cachedAt = excluded.cachedAt`,
      )
      .run(hospitalId, latitude, longitude, source, now);
    this.queryCache.clear();
  }

  getHospitalById(id: string): HospitalRecord | null {
    const row = this.db.prepare("SELECT * FROM hospitals WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.getHospitalWithCachedCoords(this.rowToRecord(row)) : null;
  }

  getDirectoryMeta() {
    const totals = this.db
      .prepare(
        `SELECT
          COUNT(*) AS totalHospitals,
          COUNT(DISTINCT normalizedCity) AS totalCities,
          COUNT(DISTINCT normalizedState) AS totalStates,
          SUM(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 ELSE 0 END) AS withCoordinates,
          SUM(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS withRatings,
          SUM(CASE WHEN accreditation IS NOT NULL AND accreditation != '' THEN 1 ELSE 0 END) AS withAccreditation
         FROM hospitals`,
      )
      .get() as Record<string, number>;

    const cities = this.db
      .prepare(
        `SELECT city, state, COUNT(*) AS count,
                SUM(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS ratedCount,
                SUM(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 ELSE 0 END) AS withCoordinatesCount
         FROM hospitals
         GROUP BY normalizedCity
         ORDER BY count DESC, city ASC
         LIMIT 650`,
      )
      .all() as Array<{
      city: string;
      state: string;
      count: number;
      ratedCount: number;
      withCoordinatesCount: number;
    }>;

    const states = this.db
      .prepare(
        `SELECT state, COUNT(*) AS count
         FROM hospitals
         WHERE state != ''
         GROUP BY normalizedState
         ORDER BY state ASC`,
      )
      .all() as Array<{ state: string; count: number }>;

    const hospitalTypes = this.db
      .prepare(
        `SELECT hospitalType AS name, COUNT(*) AS count
         FROM hospitals
         WHERE hospitalType IS NOT NULL AND hospitalType != ''
         GROUP BY hospitalType
         ORDER BY count DESC, hospitalType ASC
         LIMIT 20`,
      )
      .all() as Array<{ name: string; count: number }>;

    const specRows = this.db
      .prepare("SELECT specialtiesJson FROM hospitals WHERE specialtiesJson != '[]'")
      .all() as Array<{ specialtiesJson: string }>;

    const specCounts = new Map<string, number>();
    for (const r of specRows) {
      try {
        const list = JSON.parse(r.specialtiesJson) as string[];
        for (const sp of list) {
          const clean = normalizeCityName(sp);
          if (clean.length >= 3) {
            specCounts.set(clean, (specCounts.get(clean) || 0) + 1);
          }
        }
      } catch {
        // ignore
      }
    }

    const topSpecialties = [...specCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 60)
      .map(([name, count]) => ({ name, count }));

    const recentImports = this.db
      .prepare(
        `SELECT sourceName, sourceUrl, sourceUpdatedAt, recordsRead, inserted, mergedDuplicates, importedAt
         FROM import_runs
         ORDER BY id DESC
         LIMIT 10`,
      )
      .all() as Array<Record<string, unknown>>;

    return {
      totals: {
        totalHospitals: Number(totals.totalHospitals || 0),
        totalCities: Number(totals.totalCities || 0),
        totalStates: Number(totals.totalStates || 0),
        withCoordinates: Number(totals.withCoordinates || 0),
        withRatings: Number(totals.withRatings || 0),
        withAccreditation: Number(totals.withAccreditation || 0),
      },
      cities,
      states,
      hospitalTypes,
      specialties: topSpecialties,
      recentImports,
    };
  }

  getCityCentroid(cityName: string): { lat: number; lng: number } | null {
    const norm = normalizeCityKey(cityName);
    if (!norm || norm === "all" || norm === "all cities") return null;
    const row = this.db
      .prepare(
        `SELECT AVG(latitude) AS lat, AVG(longitude) AS lng, COUNT(*) AS cnt
         FROM hospitals
         WHERE normalizedCity = ? AND latitude IS NOT NULL AND longitude IS NOT NULL`,
      )
      .get(norm) as { lat: number | null; lng: number | null; cnt: number } | undefined;

    if (!row || !row.cnt || row.lat === null || row.lng === null) return null;
    return { lat: Number(row.lat), lng: Number(row.lng) };
  }
}
