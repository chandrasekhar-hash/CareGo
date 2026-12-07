import { config } from "./config.ts";
import { normalizeCityKey, normalizeCityName, type HospitalRecord } from "./hospitalSources/types.ts";

export const CAREGO_SPECIALTIES = [
  "Cardiology",
  "Oncology",
  "Orthopaedics",
  "Neurology",
  "Neurosurgery",
  "Organ transplantation",
  "Fertility and IVF",
  "Gastroenterology",
  "Urology",
  "Nephrology",
  "Dental care",
  "Cosmetic and reconstructive surgery",
  "General multispecialty care",
] as const;

export const GOOGLE_PLACES_CLINICAL_NOTICE =
  "Ratings and reviews are publicly available user feedback and do not establish clinical quality or treatment outcomes.";

const PLACES_SEARCH_TEXT_URL = "https://places.googleapis.com/v1/places:searchText";
const PLACES_BASE_URL = "https://places.googleapis.com/v1";

const SEARCH_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.shortFormattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.types",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "places.regularOpeningHours.openNow",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.googleMapsUri",
  "places.addressComponents",
  "places.photos",
].join(",");

const DETAILS_FIELD_MASK = [
  "id",
  "displayName",
  "formattedAddress",
  "shortFormattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "regularOpeningHours",
  "googleMapsUri",
  "types",
  "primaryType",
  "primaryTypeDisplayName",
  "businessStatus",
  "editorialSummary",
  "photos",
  "addressComponents",
].join(",");

const CITY_LOOKUP_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location";

const BLOCKED_PRIMARY_TYPES = new Set([
  "pharmacy",
  "drugstore",
  "veterinary_care",
  "spa",
  "beauty_salon",
  "hair_care",
  "gym",
  "fitness_center",
  "store",
  "shopping_mall",
  "lodging",
  "restaurant",
]);

const SPECIALTY_QUERY_HINTS: Record<string, string> = {
  Cardiology: "Cardiology Heart Hospital",
  Oncology: "Oncology Cancer Hospital",
  Orthopaedics: "Orthopaedic Bone Joint Hospital",
  Neurology: "Neurology Brain Hospital",
  Neurosurgery: "Neurosurgery Spine Hospital",
  "Organ transplantation": "Organ Transplant Multi Specialty Hospital",
  "Fertility and IVF": "Fertility IVF Hospital",
  Gastroenterology: "Gastroenterology Digestive Hospital",
  Urology: "Urology Hospital",
  Nephrology: "Nephrology Kidney Dialysis Hospital",
  "Dental care": "Dental Hospital",
  "Cosmetic and reconstructive surgery": "Plastic Reconstructive Surgery Hospital",
  "General multispecialty care": "Multi Specialty Hospital",
};

const SPECIALTY_KEYWORDS: Array<{ specialty: string; terms: string[] }> = [
  { specialty: "Cardiology", terms: ["cardio", "heart", "cardiac"] },
  { specialty: "Oncology", terms: ["onco", "cancer", "tata memorial", "tumor", "tumour"] },
  { specialty: "Orthopaedics", terms: ["ortho", "bone", "joint", "spine", "fracture"] },
  { specialty: "Neurology", terms: ["neuro", "brain", "stroke"] },
  { specialty: "Neurosurgery", terms: ["neurosurg", "neuro surgery", "cranial", "spine surgery"] },
  { specialty: "Organ transplantation", terms: ["transplant", "liver institute", "kidney transplant"] },
  { specialty: "Fertility and IVF", terms: ["fertility", "ivf", "reproductive", "maternity"] },
  { specialty: "Gastroenterology", terms: ["gastro", "liver", "digestive", "hepat"] },
  { specialty: "Urology", terms: ["urolog", "prostate"] },
  { specialty: "Nephrology", terms: ["nephro", "kidney", "renal", "dialysis"] },
  { specialty: "Dental care", terms: ["dental", "maxillofacial", "oral"] },
  { specialty: "Cosmetic and reconstructive surgery", terms: ["cosmetic", "plastic", "reconstructive", "aesthetic"] },
  { specialty: "General multispecialty care", terms: ["multi", "multispecial", "general", "medical college", "aiims", "apollo", "fortis", "max", "medanta", "manipal", "narayana"] },
];

// Nearby metro cluster equivalences so users searching Delhi/NCR or Mumbai/MMR still see major hospitals cleanly with true address labels
const METRO_ADJACENT_CITIES: Record<string, string[]> = {
  delhi: ["new delhi", "delhi", "gurugram", "gurgaon", "noida", "faridabad", "ghaziabad", "greater noida"],
  mumbai: ["mumbai", "navi mumbai", "thane", "kalyan", "mira bhayandar"],
  bengaluru: ["bengaluru", "bangalore"],
  hyderabad: ["hyderabad", "secunderabad"],
  chennai: ["chennai"],
  kolkata: ["kolkata", "howrah", "salt lake"],
  bhubaneswar: ["bhubaneswar", "khordha", "cuttack"],
  pune: ["pune", "pimpri chinchwad", "pimpri-chinchwad"],
};

export interface GooglePlacePhotoAttribution {
  name: string;
  widthPx: number | null;
  heightPx: number | null;
  authorName: string | null;
  authorUri: string | null;
}

export interface GoogleHospitalListing extends HospitalRecord {
  placeId: string;
  dataSource: "google_places" | "public_directory";
  openNow: boolean | null;
  weekdayHours: string[];
  googleMapsUri: string | null;
  distanceFromCenterKm: number | null;
  distanceFromUserKm?: number | null;
  matchedInCity: boolean;
  editorialSummary: string | null;
  photos: GooglePlacePhotoAttribution[];
  businessStatus: string | null;
}

export type PlacesSearchSort =
  | "relevance"
  | "rating"
  | "reviews"
  | "name"
  | "name_asc"
  | "name_desc"
  | "distance";

export interface PlacesSearchParams {
  city?: string;
  q?: string;
  specialty?: string;
  minRating?: number | null;
  openNow?: boolean;
  sort?: PlacesSearchSort;
  userLat?: number | null;
  userLng?: number | null;
  page?: number;
  limit?: number;
}

export interface PlacesSearchResponse {
  hospitals: GoogleHospitalListing[];
  total: number;
  ratedCount: number;
  unratedCount: number;
  openNowCount: number;
  page: number;
  limit: number;
  totalPages: number;
  appliedSort: PlacesSearchSort;
  cityCenter: { lat: number; lng: number } | null;
  resolvedCity: string | null;
  dataSource: "google_places" | "public_directory_fallback";
  clinicalDisclaimer: string;
  cacheHit: boolean;
}

export class PlacesApiError extends Error {
  readonly code:
    | "missing_api_key"
    | "invalid_api_key"
    | "billing_not_enabled"
    | "api_not_enabled"
    | "request_denied"
    | "quota_exceeded"
    | "invalid_request"
    | "not_found"
    | "timeout"
    | "network_error";
  readonly statusCode: number;

  constructor(
    code: PlacesApiError["code"],
    message: string,
    statusCode = 502,
  ) {
    super(message);
    this.name = "PlacesApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface GooglePlaceAddressComponent {
  longText?: string;
  shortText?: string;
  types?: string[];
}

interface RawGooglePlace {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  types?: string[];
  primaryType?: string;
  primaryTypeDisplayName?: { text?: string };
  businessStatus?: string;
  regularOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
  };
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  googleMapsUri?: string;
  editorialSummary?: { text?: string };
  photos?: Array<{
    name?: string;
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: Array<{ displayName?: string; uri?: string }>;
  }>;
  addressComponents?: GooglePlaceAddressComponent[];
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const SHORT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;

const KNOWN_INDIAN_CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  delhi: { lat: 28.6139, lng: 77.209 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  bhubaneswar: { lat: 20.2961, lng: 85.8245 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  pune: { lat: 18.5204, lng: 73.8567 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  vellore: { lat: 12.9165, lng: 79.1325 },
  gurugram: { lat: 28.4595, lng: 77.0266 },
  noida: { lat: 28.5355, lng: 77.391 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  coimbatore: { lat: 11.0168, lng: 76.9558 },
};

export function isWithinIndiaBounds(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 98;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function extractCityAndState(
  components: GooglePlaceAddressComponent[] | undefined,
  formattedAddress: string,
  fallbackCity: string,
): { city: string; state: string } {
  const list = components || [];
  const findComp = (type: string) =>
    list.find((c) => Array.isArray(c.types) && c.types.includes(type))?.longText?.trim() || "";

  const rawCity =
    findComp("locality") ||
    findComp("administrative_area_level_3") ||
    findComp("sublocality_level_1") ||
    findComp("administrative_area_level_2");
  const rawState = findComp("administrative_area_level_1");

  let city = rawCity ? normalizeCityName(rawCity) : "";
  if (!city && formattedAddress) {
    const parts = formattedAddress
      .split(",")
      .map((s) => s.trim())
      .filter((p) => p && !/^india$/i.test(p) && !/^\d{6}$/.test(p));
    if (parts.length >= 2) {
      city = normalizeCityName(parts[parts.length - 2].replace(/\s+\d{6}$/, "").trim());
    }
  }
  if (!city && fallbackCity && !/^all/i.test(fallbackCity)) {
    city = normalizeCityName(fallbackCity);
  }

  return {
    city: city || "India",
    state: rawState || "",
  };
}

export function isLegitimateHospitalPlace(place: RawGooglePlace, queriedSpecialty?: string): boolean {
  const status = (place.businessStatus || "").toUpperCase();
  if (status === "CLOSED_PERMANENTLY") return false;

  const lat = place.location?.latitude;
  const lon = place.location?.longitude;
  if (typeof lat !== "number" || typeof lon !== "number" || !isWithinIndiaBounds(lat, lon)) {
    return false;
  }

  const name = (place.displayName?.text || "").trim();
  if (!name) return false;
  const lowerName = name.toLowerCase();
  const primaryType = (place.primaryType || "").toLowerCase();
  const types = new Set((place.types || []).map((t) => t.toLowerCase()));

  if (BLOCKED_PRIMARY_TYPES.has(primaryType) && !types.has("hospital")) {
    return false;
  }

  // Exclude retail medical stores, individual doctors, and small clinics rather than hospitals
  if (
    /\b(medical store|chemist|druggist|pharmacy|optical|optician|hearing aid|diagnostic lab|pathology lab)\b/i.test(lowerName) &&
    !/\bhospital\b/i.test(lowerName)
  ) {
    return false;
  }

  // Exclude individual doctor profiles / SEO clinic listings (e.g. "Dr. X - Best Cardiologist | Apollo")
  if (/^(dr\.?|prof\.?)\s+/i.test(name.trim())) {
    return false;
  }
  if (
    (primaryType === "doctor" || primaryType === "physiotherapist" || primaryType === "chiropractor") &&
    !/\bhospitals?\b/i.test(lowerName.split("|")[0].split("-")[0])
  ) {
    return false;
  }

  const hasHospitalType =
    primaryType === "hospital" ||
    (types.has("hospital") && primaryType !== "doctor" && primaryType !== "medical_clinic");
  const primaryTitlePart = lowerName.split("|")[0].split(":")[0];
  const hasHospitalName = /\b(hospital|hospitals|aiims|medical centre|medical center|medical institute|cancer centre|cancer center|heart institute|research centre)\b/i.test(
    primaryTitlePart,
  );

  // Only allow specialty non-hospital primaryType for Fertility/Dental if named as a hospital/institute/centre
  const isSpecialtyFacility =
    (queriedSpecialty === "Dental care" || queriedSpecialty === "Fertility and IVF") &&
    (types.has("hospital") || types.has("medical_clinic") || types.has("dental_clinic")) &&
    /\b(hospital|institute|centre|center)\b/i.test(primaryTitlePart);

  return hasHospitalType || hasHospitalName || isSpecialtyFacility;
}

function inferPlaceSpecialties(name: string, queriedSpecialty?: string): string[] {
  const lower = name.toLowerCase();
  const inferred = new Set<string>();
  for (const item of SPECIALTY_KEYWORDS) {
    if (item.terms.some((term) => lower.includes(term))) {
      inferred.add(item.specialty);
    }
  }
  if (queriedSpecialty && !/^all/i.test(queriedSpecialty)) {
    inferred.add(queriedSpecialty);
  }
  if (inferred.size === 0) {
    inferred.add("General multispecialty care");
  }
  return [...inferred];
}

export function classifyGoogleApiError(statusCode: number, bodyText: string): PlacesApiError {
  let message = "";
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string; status?: string } };
    message = parsed.error?.message || "";
  } catch {
    message = bodyText.slice(0, 240);
  }

  const lower = message.toLowerCase();
  if (lower.includes("api key not valid") || lower.includes("api_key_invalid") || statusCode === 401) {
    return new PlacesApiError(
      "invalid_api_key",
      "The configured Google Maps server API key was rejected by Google Places API.",
      502,
    );
  }
  if (lower.includes("billing") || lower.includes("enable billing")) {
    return new PlacesApiError(
      "billing_not_enabled",
      "Google Cloud billing is not enabled for this Places API project.",
      503,
    );
  }
  if (lower.includes("has not been used in project") || lower.includes("is disabled") || lower.includes("not activated")) {
    return new PlacesApiError(
      "api_not_enabled",
      "Places API (New) is not enabled on the Google Cloud project.",
      503,
    );
  }
  if (statusCode === 429 || lower.includes("quota") || lower.includes("rate limit")) {
    return new PlacesApiError(
      "quota_exceeded",
      "Google Places API quota limit reached. Showing available directory records instead.",
      429,
    );
  }
  if (statusCode === 403 || lower.includes("referer") || lower.includes("ip address") || lower.includes("denied")) {
    return new PlacesApiError(
      "request_denied",
      "Google Places API request was denied due to API key restrictions or permissions.",
      502,
    );
  }
  return new PlacesApiError(
    "network_error",
    "Unable to retrieve live Google Places results at this time.",
    502,
  );
}

export function matchesCityScope(requestedCity: string, resolvedCity: string, formattedAddress: string): boolean {
  const reqNorm = normalizeCityKey(requestedCity);
  if (!reqNorm || reqNorm === "all cities" || reqNorm === "all") return true;

  const resNorm = normalizeCityKey(resolvedCity);
  const addrLower = formattedAddress.toLowerCase();
  if (resNorm === reqNorm || addrLower.includes(reqNorm)) return true;

  const cluster = METRO_ADJACENT_CITIES[reqNorm];
  if (cluster) {
    return cluster.some((alias) => resNorm === alias || addrLower.includes(alias));
  }

  return false;
}

export class GooglePlacesService {
  private readonly apiKeyProvider: () => string;
  private readonly fetchImpl: typeof fetch;
  private readonly searchCache = new Map<string, CacheEntry<{ hospitals: GoogleHospitalListing[]; cityCenter: { lat: number; lng: number } | null }>>();
  private readonly detailsCache = new Map<string, CacheEntry<GoogleHospitalListing>>();
  private readonly cityCenterCache = new Map<string, CacheEntry<{ lat: number; lng: number }>>();

  constructor(options?: { apiKey?: string | (() => string); fetchImpl?: typeof fetch }) {
    if (typeof options?.apiKey === "function") {
      this.apiKeyProvider = options.apiKey;
    } else if (typeof options?.apiKey === "string") {
      const staticKey = options.apiKey;
      this.apiKeyProvider = () => staticKey;
    } else {
      this.apiKeyProvider = () => config.googleMapsServerApiKey;
    }
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  private getKeyOrThrow(): string {
    const key = (this.apiKeyProvider() || "").trim();
    if (!key || /^your_.*here$/i.test(key)) {
      throw new PlacesApiError(
        "missing_api_key",
        "Google Places server API key is not configured.",
        503,
      );
    }
    return key;
  }

  private setCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T) {
    if (map.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
    map.set(key, { expiresAt: Date.now() + SHORT_CACHE_TTL_MS, value });
  }

  private async resolveCityCenter(
    city: string,
    key: string,
    cityCentroidLookup?: (cityName: string) => { lat: number; lng: number } | null,
    signal?: AbortSignal,
  ): Promise<{ lat: number; lng: number } | null> {
    const cleanCity = city.trim();
    if (!cleanCity || /^all/i.test(cleanCity)) return null;

    const norm = normalizeCityKey(cleanCity);
    if (KNOWN_INDIAN_CITY_CENTRES[norm]) {
      return KNOWN_INDIAN_CITY_CENTRES[norm];
    }

    const fromDb = cityCentroidLookup?.(cleanCity);
    if (fromDb && isWithinIndiaBounds(fromDb.lat, fromDb.lng)) {
      return fromDb;
    }

    const cached = this.cityCenterCache.get(norm);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    try {
      const res = await this.fetchImpl(PLACES_SEARCH_TEXT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": CITY_LOOKUP_FIELD_MASK,
        },
        body: JSON.stringify({
          textQuery: `${cleanCity}, India`,
          regionCode: "IN",
          languageCode: "en",
          maxResultCount: 1,
        }),
        signal,
      });
      if (res.ok) {
        const json = (await res.json()) as { places?: RawGooglePlace[] };
        const loc = json.places?.[0]?.location;
        if (typeof loc?.latitude === "number" && typeof loc?.longitude === "number" && isWithinIndiaBounds(loc.latitude, loc.longitude)) {
          const point = { lat: loc.latitude, lng: loc.longitude };
          this.setCache(this.cityCenterCache, norm, point);
          return point;
        }
      }
    } catch {
      // Non-fatal fallback: distance will be computed from result centroid
    }
    return null;
  }

  private mapRawPlaceToListing(
    raw: RawGooglePlace,
    options: {
      requestedCity: string;
      queriedSpecialty?: string;
      cityCenter: { lat: number; lng: number } | null;
      isDetail?: boolean;
    },
  ): GoogleHospitalListing {
    const placeId = String(raw.id || "").trim();
    const name = (raw.displayName?.text || "Unnamed Hospital").trim();
    const formattedAddress = (raw.formattedAddress || raw.shortFormattedAddress || "").trim();
    const { city, state } = extractCityAndState(
      raw.addressComponents,
      formattedAddress,
      options.requestedCity,
    );
    const lat = typeof raw.location?.latitude === "number" ? raw.location.latitude : null;
    const lng = typeof raw.location?.longitude === "number" ? raw.location.longitude : null;
    const distanceFromCenterKm =
      options.cityCenter && lat !== null && lng !== null
        ? haversineKm(options.cityCenter.lat, options.cityCenter.lng, lat, lng)
        : null;

    const rating = typeof raw.rating === "number" && Number.isFinite(raw.rating)
      ? Math.round(raw.rating * 10) / 10
      : null;
    const reviewCount = typeof raw.userRatingCount === "number" && Number.isFinite(raw.userRatingCount)
      ? Math.round(raw.userRatingCount)
      : null;

    const matchedInCity = matchesCityScope(options.requestedCity, city, formattedAddress);
    const photos: GooglePlacePhotoAttribution[] = (raw.photos || [])
      .slice(0, 4)
      .filter((p): p is NonNullable<typeof p> & { name: string } => typeof p.name === "string" && p.name.length > 0)
      .map((p) => ({
        name: p.name,
        widthPx: typeof p.widthPx === "number" ? p.widthPx : null,
        heightPx: typeof p.heightPx === "number" ? p.heightPx : null,
        authorName: p.authorAttributions?.[0]?.displayName || null,
        authorUri: p.authorAttributions?.[0]?.uri || null,
      }));

    return {
      id: `gplace_${placeId}`,
      placeId,
      name,
      normalizedName: name.toLowerCase(),
      city,
      normalizedCity: normalizeCityKey(city),
      state,
      normalizedState: state.toLowerCase(),
      country: "India",
      address: formattedAddress || null,
      latitude: lat,
      longitude: lng,
      phone: raw.nationalPhoneNumber || raw.internationalPhoneNumber || null,
      website: raw.websiteUri || null,
      hospitalType: raw.primaryTypeDisplayName?.text || (raw.types?.includes("hospital") ? "Hospital" : "Healthcare Facility"),
      specialties: inferPlaceSpecialties(name, options.queriedSpecialty),
      bedCount: null,
      rating,
      ratingSource: rating !== null ? "Google Maps user reviews" : "Not available",
      reviewCount,
      accreditation: null,
      sourceName: "Google Places (Public Google Maps listing)",
      sourceUrl: raw.googleMapsUri || `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`,
      sourceUpdatedAt: null,
      lastSyncedAt: new Date().toISOString(),
      sourcePriority: 100,
      dataSource: "google_places",
      openNow: typeof raw.regularOpeningHours?.openNow === "boolean" ? raw.regularOpeningHours.openNow : null,
      weekdayHours: options.isDetail ? raw.regularOpeningHours?.weekdayDescriptions || [] : [],
      googleMapsUri: raw.googleMapsUri || `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`,
      distanceFromCenterKm,
      matchedInCity,
      editorialSummary: raw.editorialSummary?.text || null,
      photos,
      businessStatus: raw.businessStatus || null,
    };
  }

  async searchHospitals(
    params: PlacesSearchParams,
    helpers?: {
      cityCentroidLookup?: (cityName: string) => { lat: number; lng: number } | null;
      signal?: AbortSignal;
    },
  ): Promise<PlacesSearchResponse> {
    const key = this.getKeyOrThrow();
    const city = (params.city || "").trim();
    const q = (params.q || "").trim();
    const specialty = (params.specialty || "").trim();
    const sort: PlacesSearchSort =
      params.sort === "relevance" ||
      params.sort === "reviews" ||
      params.sort === "name" ||
      params.sort === "name_asc" ||
      params.sort === "name_desc" ||
      params.sort === "distance"
        ? params.sort
        : "rating";
    const hasUserCoords =
      typeof params.userLat === "number" &&
      Number.isFinite(params.userLat) &&
      Math.abs(params.userLat) <= 90 &&
      typeof params.userLng === "number" &&
      Number.isFinite(params.userLng) &&
      Math.abs(params.userLng) <= 180;
    const minRating = typeof params.minRating === "number" && params.minRating > 0 ? params.minRating : null;
    const openNowOnly = Boolean(params.openNow);
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(24, Math.max(1, Number(params.limit) || 18));

    const hasSpecialty = Boolean(specialty) && !/^all/i.test(specialty);
    const hasCity = Boolean(city) && !/^all(\s+(cities|india))?$/i.test(city);

    const baseCacheKey = JSON.stringify({
      city: hasCity ? normalizeCityKey(city) : "all",
      q: q.toLowerCase(),
      specialty: hasSpecialty ? specialty.toLowerCase() : "all",
    });

    let baseResult: { hospitals: GoogleHospitalListing[]; cityCenter: { lat: number; lng: number } | null } | null = null;
    let cacheHit = false;

    const cached = this.searchCache.get(baseCacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      baseResult = cached.value;
      cacheHit = true;
    }

    if (!baseResult) {
      const cityCenter = hasCity
        ? await this.resolveCityCenter(city, key, helpers?.cityCentroidLookup, helpers?.signal)
        : null;

      const specialtyTerms = hasSpecialty ? SPECIALTY_QUERY_HINTS[specialty] || `${specialty} hospital` : "";
      const queryParts: string[] = [];
      if (q) queryParts.push(q);
      if (specialtyTerms) queryParts.push(specialtyTerms);
      if (!q && !specialtyTerms) queryParts.push("multispecialty hospitals");
      else if (!/hospital/i.test(queryParts.join(" "))) queryParts.push("hospital");
      if (hasCity) {
        queryParts.push(`in ${city}, India`);
      } else {
        queryParts.push("in India");
      }

      const textQuery = queryParts.join(" ");
      const requestBody: Record<string, unknown> = {
        textQuery,
        regionCode: "IN",
        languageCode: "en",
        includedType: "hospital",
        maxResultCount: 20,
      };
      if (cityCenter) {
        requestBody.locationBias = {
          circle: {
            center: {
              latitude: cityCenter.lat,
              longitude: cityCenter.lng,
            },
            radius: 30000,
          },
        };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), config.googleMapsPlacesTimeoutMs);
      const onExternalAbort = () => controller.abort();
      helpers?.signal?.addEventListener("abort", onExternalAbort, { once: true });

      let res: globalThis.Response;
      try {
        res = await this.fetchImpl(PLACES_SEARCH_TEXT_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask": SEARCH_FIELD_MASK,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          throw new PlacesApiError("timeout", "Google Places search timed out or was cancelled.", 504);
        }
        throw new PlacesApiError("network_error", "Network error while contacting Google Places API.", 502);
      } finally {
        clearTimeout(timeout);
        helpers?.signal?.removeEventListener("abort", onExternalAbort);
      }

      if (!res.ok) {
        const text = await res.text();
        throw classifyGoogleApiError(res.status, text);
      }

      const payload = (await res.json()) as { places?: RawGooglePlace[] };
      const rawPlaces = Array.isArray(payload.places) ? payload.places : [];

      const seenPlaceIds = new Set<string>();
      const validRaw = rawPlaces.filter((p) => {
        const pid = String(p.id || "").trim();
        if (!pid || seenPlaceIds.has(pid)) return false;
        if (!isLegitimateHospitalPlace(p, hasSpecialty ? specialty : undefined)) return false;
        seenPlaceIds.add(pid);
        return true;
      });

      // Fallback centroid if city center lookup wasn't cached or DB-backed
      let resolvedCenter = cityCenter;
      if (!resolvedCenter && hasCity && validRaw.length > 0) {
        const coords = validRaw
          .map((p) => p.location)
          .filter((l): l is { latitude: number; longitude: number } => typeof l?.latitude === "number" && typeof l?.longitude === "number");
        if (coords.length > 0) {
          resolvedCenter = {
            lat: coords.reduce((sum, c) => sum + c.latitude, 0) / coords.length,
            lng: coords.reduce((sum, c) => sum + c.longitude, 0) / coords.length,
          };
        }
      }

      let mapped = validRaw.map((p) =>
        this.mapRawPlaceToListing(p, {
          requestedCity: hasCity ? city : "",
          queriedSpecialty: hasSpecialty ? specialty : undefined,
          cityCenter: resolvedCenter,
        }),
      );

      // Keep strict city/metro scoping when user asked for a specific city and matches exist within that city/metro
      if (hasCity) {
        const strictlyScoped = mapped.filter((m) => m.matchedInCity || (m.distanceFromCenterKm !== null && m.distanceFromCenterKm <= 45));
        if (strictlyScoped.length > 0) {
          mapped = strictlyScoped;
        }
      }

      baseResult = { hospitals: mapped, cityCenter: resolvedCenter };
      this.setCache(this.searchCache, baseCacheKey, baseResult);
    }

    // Apply cheap deterministic in-memory filters & sorting without burning extra API calls
    let filtered = baseResult.hospitals.map((h) => ({
      ...h,
      distanceFromUserKm:
        hasUserCoords && h.latitude !== null && h.longitude !== null
          ? Math.round(haversineKm(Number(params.userLat), Number(params.userLng), h.latitude, h.longitude) * 10) / 10
          : null,
    }));
    if (minRating !== null) {
      filtered = filtered.filter((h) => h.rating !== null && h.rating >= minRating);
    }
    if (openNowOnly) {
      filtered = filtered.filter((h) => h.openNow === true);
    }

    if (sort !== "relevance") {
      filtered.sort((a, b) => {
        if (sort === "name" || sort === "name_asc") {
          return a.name.localeCompare(b.name);
        }
        if (sort === "name_desc") {
          return b.name.localeCompare(a.name);
        }
        if (sort === "reviews") {
          const ra = a.reviewCount ?? -1;
          const rb = b.reviewCount ?? -1;
          if (rb !== ra) return rb - ra;
          const sa = a.rating ?? -1;
          const sb = b.rating ?? -1;
          if (sb !== sa) return sb - sa;
          return a.name.localeCompare(b.name);
        }
        if (sort === "distance") {
          const da = (hasUserCoords ? a.distanceFromUserKm : a.distanceFromCenterKm) ?? Number.POSITIVE_INFINITY;
          const db = (hasUserCoords ? b.distanceFromUserKm : b.distanceFromCenterKm) ?? Number.POSITIVE_INFINITY;
          if (da !== db) return da - db;
          return (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name);
        }
        // Default: highest rated first, then higher review count tie-breaker, then A-Z
        const sa = a.rating ?? -1;
        const sb = b.rating ?? -1;
        if (sb !== sa) return sb - sa;
        const ca = a.reviewCount ?? -1;
        const cb = b.reviewCount ?? -1;
        if (cb !== ca) return cb - ca;
        return a.name.localeCompare(b.name);
      });
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;
    const paged = filtered.slice(offset, offset + limit);

    return {
      hospitals: paged,
      total,
      ratedCount: filtered.filter((h) => h.rating !== null).length,
      unratedCount: filtered.filter((h) => h.rating === null).length,
      openNowCount: filtered.filter((h) => h.openNow === true).length,
      page: safePage,
      limit,
      totalPages,
      appliedSort: sort,
      cityCenter: baseResult.cityCenter,
      resolvedCity: hasCity ? normalizeCityName(city) : null,
      dataSource: "google_places",
      clinicalDisclaimer: GOOGLE_PLACES_CLINICAL_NOTICE,
      cacheHit,
    };
  }

  async getPlaceDetails(placeIdInput: string, signal?: AbortSignal): Promise<GoogleHospitalListing> {
    const key = this.getKeyOrThrow();
    const placeId = placeIdInput.replace(/^gplace_/, "").trim();
    if (!placeId || !/^[A-Za-z0-9_-]{8,140}$/.test(placeId)) {
      throw new PlacesApiError("invalid_request", "Invalid Google Place ID.", 400);
    }

    const cached = this.detailsCache.get(placeId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.googleMapsPlacesTimeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });

    let res: globalThis.Response;
    try {
      res = await this.fetchImpl(`${PLACES_BASE_URL}/places/${encodeURIComponent(placeId)}`, {
        method: "GET",
        headers: {
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": DETAILS_FIELD_MASK,
        },
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        throw new PlacesApiError("timeout", "Place details request timed out.", 504);
      }
      throw new PlacesApiError("network_error", "Network error while loading hospital details from Google Places.", 502);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
    }

    if (res.status === 404) {
      throw new PlacesApiError("not_found", "Hospital listing was not found in Google Places.", 404);
    }
    if (!res.ok) {
      throw classifyGoogleApiError(res.status, await res.text());
    }

    const raw = (await res.json()) as RawGooglePlace;
    const mapped = this.mapRawPlaceToListing(raw, {
      requestedCity: "",
      cityCenter: null,
      isDetail: true,
    });
    this.setCache(this.detailsCache, placeId, mapped);
    return mapped;
  }

  async fetchPlacePhoto(
    photoResourceName: string,
    maxWidthPx = 800,
    signal?: AbortSignal,
  ): Promise<{ contentType: string; buffer: Buffer }> {
    const key = this.getKeyOrThrow();
    const clean = photoResourceName.trim();
    if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(clean)) {
      throw new PlacesApiError("invalid_request", "Invalid photo reference.", 400);
    }

    const safeWidth = Math.min(1200, Math.max(200, Math.round(maxWidthPx || 800)));
    const url = `${PLACES_BASE_URL}/${clean}/media?maxWidthPx=${safeWidth}`;
    const res = await this.fetchImpl(url, {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": key,
      },
      signal,
    });
    if (!res.ok) {
      throw classifyGoogleApiError(res.status, await res.text());
    }
    const contentType = res.headers.get("content-type") || "image/jpeg";
    const arrayBuffer = await res.arrayBuffer();
    return {
      contentType,
      buffer: Buffer.from(arrayBuffer),
    };
  }
}
