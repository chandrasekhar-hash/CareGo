export interface HospitalRecord {
  id: string;
  name: string;
  normalizedName: string;
  city: string;
  normalizedCity: string;
  state: string;
  normalizedState: string;
  country: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  hospitalType: string | null;
  specialties: string[];
  bedCount: number | null;
  rating: number | null;
  ratingSource: string;
  reviewCount: number | null;
  accreditation: string | null;
  sourceName: string;
  sourceUrl: string;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
  sourcePriority: number;
}

export interface HospitalDatasetResult {
  adapterName: string;
  sourceName: string;
  sourceUrl: string;
  sourceUpdatedAt: string | null;
  recordsRead: number;
  records: HospitalRecord[];
}

const CITY_CANONICAL_MAP: Record<string, string> = {
  "new delhi": "Delhi",
  delhi: "Delhi",
  "north delhi": "Delhi",
  "south delhi": "Delhi",
  "east delhi": "Delhi",
  "west delhi": "Delhi",
  "central delhi": "Delhi",
  "north west delhi": "Delhi",
  "north east delhi": "Delhi",
  "south west delhi": "Delhi",
  "south east delhi": "Delhi",
  shahdara: "Delhi",
  "mumbai suburban": "Mumbai",
  "mumbai city": "Mumbai",
  bombay: "Mumbai",
  mumbai: "Mumbai",
  bangalore: "Bengaluru",
  bengaluru: "Bengaluru",
  "bengaluru urban": "Bengaluru",
  gurgaon: "Gurugram",
  gurugram: "Gurugram",
  calcutta: "Kolkata",
  kolkata: "Kolkata",
  madras: "Chennai",
  chennai: "Chennai",
  trivandrum: "Thiruvananthapuram",
  thiruvananthapuram: "Thiruvananthapuram",
  cochin: "Kochi",
  kochi: "Kochi",
  ernakulam: "Kochi",
  pondicherry: "Puducherry",
  puducherry: "Puducherry",
  mysore: "Mysuru",
  mysuru: "Mysuru",
  mangalore: "Mangaluru",
  mangaluru: "Mangaluru",
  trichy: "Tiruchirappalli",
  tiruchirappalli: "Tiruchirappalli",
  bhubaneswar: "Bhubaneswar",
  bhubaneshwar: "Bhubaneswar",
  "pimpri chinchwad": "Pimpri-Chinchwad",
  "pimpri-chinchwad": "Pimpri-Chinchwad",
  "navi mumbai": "Navi Mumbai",
};

const STATE_CANONICAL_MAP: Record<string, string> = {
  orissa: "Odisha",
  odisha: "Odisha",
  pondicherry: "Puducherry",
  puducherry: "Puducherry",
  uttaranchal: "Uttarakhand",
  uttarakhand: "Uttarakhand",
  "nct of delhi": "Delhi",
  delhi: "Delhi",
  "jammu & kashmir": "Jammu and Kashmir",
  "andaman & nicobar islands": "Andaman and Nicobar Islands",
  "dadra & nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
};

export function cleanNullableText(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw)
    .replace(/\\[nr]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !trimmed ||
    trimmed === "0" ||
    trimmed === "00" ||
    trimmed === "-" ||
    /^n\/?a$/i.test(trimmed) ||
    /^null$/i.test(trimmed) ||
    /^none$/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

export function normalizeHospitalName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,'"()\[\]/\\-]/g, " ")
    .replace(/\bhosp\b/g, "hospital")
    .replace(/\bgovt\b/g, "government")
    .replace(/\binst\b/g, "institute")
    .replace(/\bpvt\b/g, "private")
    .replace(/\bltd\b/g, "limited")
    .replace(/\bsuper\s*speciality\b/g, "superspecialty")
    .replace(/\bsuper\s*specialty\b/g, "superspecialty")
    .replace(/\bmulti\s*speciality\b/g, "multispecialty")
    .replace(/\bmulti\s*specialty\b/g, "multispecialty")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeCityName(rawCity: string): string {
  const cleaned = rawCity
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const key = cleaned.toLowerCase();
  if (CITY_CANONICAL_MAP[key]) return CITY_CANONICAL_MAP[key];
  return cleaned;
}

export function normalizeCityKey(rawCity: string): string {
  return normalizeCityName(rawCity).toLowerCase();
}

export function normalizeStateName(rawState: string): string {
  const cleaned = rawState
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const key = cleaned.toLowerCase();
  return STATE_CANONICAL_MAP[key] || cleaned;
}

export function normalizeStateKey(rawState: string): string {
  return normalizeStateName(rawState).toLowerCase();
}

export function normalizeWebsiteUrl(rawUrl: string | null | undefined): string | null {
  const cleaned = cleanNullableText(rawUrl);
  if (!cleaned) return null;
  const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname.includes(".")) {
      return parsed.href;
    }
  } catch {
    // ignore malformed URLs
  }
  return null;
}

export function normalizePhoneNumber(rawPhone: string | null | undefined): string | null {
  const cleaned = cleanNullableText(rawPhone);
  if (!cleaned) return null;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 6) return null;
  return cleaned.slice(0, 60);
}
