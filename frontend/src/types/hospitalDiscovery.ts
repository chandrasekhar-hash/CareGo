export interface HospitalPhotoAttribution {
  name: string;
  widthPx: number | null;
  heightPx: number | null;
  authorName: string | null;
  authorUri: string | null;
}

export interface HospitalDiscoveryRecord {
  id: string;
  placeId?: string | null;
  name: string;
  city: string;
  state: string;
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
  sourceUpdatedAt?: string | null;
  lastSyncedAt?: string;
  dataSource?: "google_places" | "public_directory";
  openNow?: boolean | null;
  weekdayHours?: string[];
  googleMapsUri?: string | null;
  editorialSummary?: string | null;
  photos?: HospitalPhotoAttribution[];
  photoName?: string | null;
  distanceFromCenterKm?: number | null;
  distanceFromUserKm?: number | null;
}

export interface HospitalDirectoryMetaResponse {
  totals: {
    totalHospitals: number;
    totalCities: number;
    totalStates: number;
    withCoordinates: number;
    withRatings: number;
    withAccreditation?: number;
  };
  cities: Array<{
    city: string;
    state: string;
    count: number;
    ratedCount: number;
    withCoordinatesCount: number;
  }>;
  states: Array<{ state: string; count: number }>;
  hospitalTypes: Array<{ name: string; count: number }>;
  specialties: Array<{ name: string; count: number }>;
  specialtiesCatalogue?: string[];
  recentImports: Array<{
    sourceName: string;
    sourceUrl: string;
    sourceUpdatedAt: string | null;
    recordsRead: number;
  }>;
  placesConfigured?: boolean;
  transparencyNotice: string;
  clinicalDisclaimer?: string;
}

export interface HospitalSearchResponse {
  hospitals: HospitalDiscoveryRecord[];
  total: number;
  ratedCount: number;
  unratedCount: number;
  openNowCount?: number;
  page: number;
  limit: number;
  totalPages: number;
  appliedSort: string;
  cityCenter?: { lat: number; lng: number } | null;
  resolvedCity?: string | null;
  dataSource?: "google_places" | "public_directory" | "public_directory_fallback";
  placesError?: { code: string; message: string };
  clinicalDisclaimer?: string;
  transparencyNotice?: string;
  cacheHit?: boolean;
}

export interface PatientShortlistItem {
  id: string;
  patientUserId: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string | null;
  hospitalState: string | null;
  snapshot: HospitalDiscoveryRecord;
  patientNotes: string | null;
  savedAt: string;
  updatedAt: string;
}
