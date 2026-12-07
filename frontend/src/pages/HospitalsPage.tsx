import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  ExternalLink,
  List,
  LoaderCircle,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { EmptyState, PageIntro, Status } from "../components/ui";
import { CityAutocomplete } from "../components/CityAutocomplete";
import { buildDirectionsUrl, HospitalMap } from "../components/HospitalMap";

export interface PublicHospitalRecord {
  id: string;
  placeId?: string;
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
  sourceUpdatedAt: string | null;
  lastSyncedAt: string;
  dataSource?: "google_places" | "public_directory";
  openNow?: boolean | null;
  googleMapsUri?: string | null;
  distanceFromCenterKm?: number | null;
}

interface DirectoryMeta {
  totals: {
    totalHospitals: number;
    totalCities: number;
    totalStates: number;
    withCoordinates: number;
    withRatings: number;
  };
  cities: Array<{
    city: string;
    state: string;
    count: number;
    ratedCount: number;
    withCoordinatesCount: number;
  }>;
  states: Array<{ state: string; count: number }>;
  specialties: Array<{ name: string; count: number }>;
  specialtiesCatalogue?: string[];
  recentImports: Array<{
    sourceName: string;
    sourceUrl: string;
    sourceUpdatedAt: string | null;
    recordsRead: number;
  }>;
  transparencyNotice: string;
  clinicalDisclaimer?: string;
}

const CAREGO_SPECIALTIES = [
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
];

const DEFAULT_NOTICE =
  "Hospital information is compiled from public sources and may change. Please confirm details directly with the hospital. Directory listings do not imply a CareGo partnership, endorsement or verification of clinical quality.";

const DEFAULT_CLINICAL_NOTICE =
  "Ratings and reviews are publicly available user feedback and do not establish clinical quality or treatment outcomes.";

type SortOption = "rating" | "reviews" | "name" | "distance";
type ViewModeOption = "split" | "list" | "map";

function DirectoryHospitalCard({
  hospital,
  selected,
  onFocusOnMap,
}: {
  hospital: PublicHospitalRecord;
  selected: boolean;
  onFocusOnMap: (h: PublicHospitalRecord) => void;
}) {
  const directionsUrl = buildDirectionsUrl(hospital);
  const shownSpecs = hospital.specialties.slice(0, 4);
  const extraSpecs = hospital.specialties.length - shownSpecs.length;
  const isGooglePlaces = hospital.dataSource === "google_places" || hospital.id.startsWith("gplace_");

  return (
    <article
      id={`hospital-card-${hospital.id}`}
      className={`card hospital-card ${selected ? "selected-pin" : ""}`}
    >
      <div className="hospital-top">
        <span className="hospital-icon">
          <Building2 size={20} />
        </span>
        <div>
          <Status tone="grey">
            {isGooglePlaces ? "Google Places · Public Info" : "Public Dataset · Non-Partner"}
          </Status>
          <small>
            <MapPin size={12} /> {hospital.city}
            {hospital.state ? `, ${hospital.state}` : ""}
            {typeof hospital.distanceFromCenterKm === "number"
              ? ` · ${hospital.distanceFromCenterKm.toFixed(1)} km from centre`
              : ""}
          </small>
        </div>
      </div>

      <h3>{hospital.name}</h3>
      <p className="hospital-address-line">
        {hospital.address || `${hospital.city}${hospital.state ? `, ${hospital.state}` : ""}`}
      </p>

      <div className="hospital-meta-badges">
        {hospital.hospitalType && <span className="meta-pill">{hospital.hospitalType}</span>}
        {typeof hospital.openNow === "boolean" && (
          <span className={`meta-pill ${hospital.openNow ? "open-now-pill" : "closed-now-pill"}`}>
            <Clock size={11} /> {hospital.openNow ? "Open now" : "Closed now"}
          </span>
        )}
        {hospital.bedCount !== null && (
          <span className="meta-pill">{hospital.bedCount} beds (dataset)</span>
        )}
      </div>

      <div className="hospital-rating-row">
        {hospital.rating !== null ? (
          <span className="rating-pill">
            <Star size={13} /> <b>{hospital.rating.toFixed(1)}</b>
            {hospital.reviewCount !== null && (
              <span>({hospital.reviewCount.toLocaleString()} reviews)</span>
            )}
            <span>· {hospital.ratingSource}</span>
          </span>
        ) : (
          <span className="rating-pill muted">Rating: Not available</span>
        )}
      </div>

      {shownSpecs.length > 0 && (
        <div className="tag-row">
          {shownSpecs.map((s) => (
            <span key={s}>{s}</span>
          ))}
          {extraSpecs > 0 && <span>+{extraSpecs} more</span>}
        </div>
      )}

      <div className="hospital-contact-lines">
        {hospital.phone && (
          <small>
            <Phone size={12} /> {hospital.phone}
          </small>
        )}
        {hospital.website && (
          <a
            className="text-link"
            href={hospital.website}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official website <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div className="hospital-card-links">
        {hospital.latitude !== null && hospital.longitude !== null && (
          <button
            type="button"
            className="map-focus-btn"
            onClick={() => onFocusOnMap(hospital)}
          >
            <Crosshair size={13} /> View on Map
          </button>
        )}
        <Link className="text-link" to={`/hospitals/${encodeURIComponent(hospital.id)}`}>
          View Details
        </Link>
        <a
          className="inline-source-link"
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation size={13} /> Directions
        </a>
      </div>
    </article>
  );
}

export function HospitalsPage() {
  const navigate = useNavigate();
  const [cityInput, setCityInput] = useState("Mumbai");
  const [searchQuery, setSearchQuery] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("All specialties");
  const [minRatingFilter, setMinRatingFilter] = useState<string>("0");
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("rating");
  const [viewMode, setViewMode] = useState<ViewModeOption>("split");
  const [page, setPage] = useState(1);

  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [focusedHospitalId, setFocusedHospitalId] = useState<string | null>(null);

  const [meta, setMeta] = useState<DirectoryMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [hospitals, setHospitals] = useState<PublicHospitalRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [ratedCount, setRatedCount] = useState(0);
  const [unratedCount, setUnratedCount] = useState(0);
  const [cityCenter, setCityCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [dataSource, setDataSource] = useState<"google_places" | "public_directory_fallback">(
    "google_places",
  );
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [notice, setNotice] = useState(DEFAULT_NOTICE);
  const [clinicalNotice, setClinicalNotice] = useState(DEFAULT_CLINICAL_NOTICE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setMetaLoading(true);
    setMetaError(null);
    fetch("/api/hospitals/meta")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as DirectoryMeta;
      })
      .then((data) => {
        setMeta(data);
        if (data.transparencyNotice) setNotice(data.transparencyNotice);
        if (data.clinicalDisclaimer) setClinicalNotice(data.clinicalDisclaimer);
      })
      .catch(() => {
        setMetaError("Unable to load city suggestions cleanly; you can still type any Indian city.");
      })
      .finally(() => {
        setMetaLoading(false);
      });
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const qs = new URLSearchParams();
        if (cityInput.trim() && !/^all/i.test(cityInput.trim())) {
          qs.set("city", cityInput.trim());
        }
        if (searchQuery.trim()) qs.set("q", searchQuery.trim());
        if (specialtyFilter !== "All specialties") qs.set("specialty", specialtyFilter);
        if (Number(minRatingFilter) > 0) qs.set("minRating", minRatingFilter);
        if (openNowOnly) qs.set("openNow", "true");
        qs.set("sort", sortBy);
        qs.set("page", String(page));
        qs.set("limit", "18");

        const res = await fetch(`/api/hospitals/search?${qs.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          hospitals: PublicHospitalRecord[];
          total: number;
          totalPages: number;
          ratedCount: number;
          unratedCount: number;
          cityCenter?: { lat: number; lng: number } | null;
          dataSource?: "google_places" | "public_directory_fallback";
          placesError?: { code: string; message: string };
          transparencyNotice?: string;
          clinicalDisclaimer?: string;
        };

        setHospitals(data.hospitals || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        setRatedCount(data.ratedCount || 0);
        setUnratedCount(data.unratedCount || 0);
        setCityCenter(data.cityCenter || null);
        setDataSource(data.dataSource || "google_places");
        setFallbackReason(data.placesError?.message || null);
        if (data.transparencyNotice) setNotice(data.transparencyNotice);
        if (data.clinicalDisclaimer) setClinicalNotice(data.clinicalDisclaimer);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError("Unable to load hospital search results right now. Please try again shortly.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [cityInput, searchQuery, specialtyFilter, minRatingFilter, openNowOnly, sortBy, page]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const specialtiesOptions = useMemo(() => {
    const catalogue = meta?.specialtiesCatalogue?.length ? meta.specialtiesCatalogue : CAREGO_SPECIALTIES;
    return catalogue;
  }, [meta]);

  const hasModifiedFilters =
    cityInput !== "Mumbai" ||
    searchQuery.trim().length > 0 ||
    specialtyFilter !== "All specialties" ||
    minRatingFilter !== "0" ||
    openNowOnly ||
    sortBy !== "rating";

  function resetFilters() {
    setCityInput("Mumbai");
    setSearchQuery("");
    setSpecialtyFilter("All specialties");
    setMinRatingFilter("0");
    setOpenNowOnly(false);
    setSortBy("rating");
    setSelectedHospitalId(null);
    setFocusedHospitalId(null);
    setPage(1);
  }

  function handleMarkerHighlight(id: string) {
    setSelectedHospitalId(id);
    const el = document.getElementById(`hospital-card-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function handleFocusOnMap(h: PublicHospitalRecord) {
    setSelectedHospitalId(h.id);
    setFocusedHospitalId(h.id);
    if (viewMode === "list") {
      setViewMode("split");
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Hospital Discovery · Google Maps Platform + Public Data"
        title="Explore hospitals across Indian cities."
        copy="Search real hospitals across any Indian city powered by Google Maps Platform, with CareGo transparency disclaimers and public open-data fallback."
      >
        <div className="hospital-filter-bar enhanced-filter-bar">
          <CityAutocomplete
            value={cityInput}
            cities={meta?.cities || []}
            totalHospitalsCount={meta?.totals.totalHospitals || 0}
            loading={metaLoading}
            error={metaError}
            onChange={(nextVal) => {
              setCityInput(nextVal);
              setFocusedHospitalId(null);
              setPage(1);
            }}
            onSelectCity={(selectedCity) => {
              setCityInput(selectedCity);
              setFocusedHospitalId(null);
              setPage(1);
            }}
          />

          <div className="search-box">
            <Search size={18} aria-hidden="true" />
            <input
              name="hospital-keyword-search"
              autoComplete="off"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setFocusedHospitalId(null);
                setPage(1);
              }}
              placeholder="Search hospital name (e.g. Apollo, AIIMS, Fortis)"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                aria-label="Clear hospital keyword search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <select
            value={specialtyFilter}
            onChange={(e) => {
              setSpecialtyFilter(e.target.value);
              setFocusedHospitalId(null);
              setPage(1);
            }}
            aria-label="Filter by specialty"
          >
            <option>All specialties</option>
            {specialtiesOptions.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            value={minRatingFilter}
            onChange={(e) => {
              setMinRatingFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by minimum rating"
          >
            <option value="0">All ratings</option>
            <option value="4">Rating: 4.0+ stars</option>
            <option value="4.5">Rating: 4.5+ stars</option>
          </select>
        </div>

        <div className="hospital-toolbar-row">
          <div className="hospital-quick-cities">
            {["Delhi", "Mumbai", "Bhubaneswar", "Bengaluru", "Chennai", "Hyderabad", "Kochi", "All cities"].map(
              (c) => (
                <button
                  key={c}
                  type="button"
                  className={cityInput.toLowerCase() === c.toLowerCase() ? "active" : ""}
                  onClick={() => {
                    setCityInput(c);
                    setFocusedHospitalId(null);
                    setPage(1);
                  }}
                >
                  {c}
                </button>
              ),
            )}
          </div>

          <div className="hospital-view-controls">
            <button
              type="button"
              aria-pressed={openNowOnly}
              className={`open-now-chip ${openNowOnly ? "active" : ""}`}
              onClick={() => {
                setOpenNowOnly((prev) => !prev);
                setPage(1);
              }}
            >
              <Clock size={13} /> Open now
            </button>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(1);
              }}
              aria-label="Sort hospitals"
            >
              <option value="rating">Sort: Highest rated</option>
              <option value="reviews">Sort: Most reviewed</option>
              <option value="name">Sort: Name (A to Z)</option>
              <option value="distance">Sort: Nearest to city centre</option>
            </select>

            {hasModifiedFilters && (
              <button
                type="button"
                className="clear-filters-btn"
                onClick={resetFilters}
              >
                <RotateCcw size={13} /> Clear filters
              </button>
            )}

            <div className="view-toggle-group" role="group" aria-label="View mode">
              <button
                type="button"
                className={viewMode === "split" ? "active" : ""}
                onClick={() => setViewMode("split")}
              >
                Map & List
              </button>
              <button
                type="button"
                className={viewMode === "list" ? "active" : ""}
                onClick={() => setViewMode("list")}
              >
                <List size={14} /> List Only
              </button>
              <button
                type="button"
                className={viewMode === "map" ? "active" : ""}
                onClick={() => setViewMode("map")}
              >
                <MapIcon size={14} /> Map Only
              </button>
            </div>
          </div>
        </div>
      </PageIntro>

      <section className="section">
        <div className="container">
          <div className="demo-banner">
            <ShieldCheck />
            <span>
              <strong>Public Information Only — Not CareGo Partners.</strong> {notice}
            </span>
          </div>

          {fallbackReason && (
            <div className="demo-banner fallback-notice" role="status">
              <span>
                <strong>Public Directory Fallback Active:</strong> {fallbackReason} Showing public
                open-data hospital records for your query.
              </span>
            </div>
          )}

          <div className="hospital-summary-strip">
            <span>
              Showing <b>{hospitals.length}</b> of <b>{total.toLocaleString()}</b> matching
              hospitals
              {cityInput.trim() && !/^all/i.test(cityInput.trim()) ? ` in ${cityInput.trim()}` : ""}
              {" · "}
              Source:{" "}
              <b>
                {dataSource === "google_places"
                  ? "Google Places API"
                  : "Public Open Data Fallback"}
              </b>
            </span>
            <span>
              Rated: <b>{ratedCount}</b> · Unrated: <b>{unratedCount}</b>
            </span>
          </div>

          <p className="clinical-rating-disclaimer">{clinicalNotice}</p>

          {error && (
            <div className="demo-banner error-banner" role="alert">
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="demo-banner loading-banner">
              <LoaderCircle className="spin" size={18} />
              <span>Searching hospitals via Google Maps Platform...</span>
            </div>
          ) : hospitals.length === 0 ? (
            <EmptyState
              title="No matching hospitals found"
              copy={
                cityInput.trim() && !/^all/i.test(cityInput.trim())
                  ? `No hospitals matched "${cityInput.trim()}" with the current filters. Try clearing filters or searching another Indian city.`
                  : "Try clearing one of your filters or searching a specific Indian city."
              }
            />
          ) : (
            <div className={`hospital-workspace-grid mode-${viewMode}`}>
              {(viewMode === "split" || viewMode === "list") && (
                <div className="hospital-list-pane">
                  <div className={viewMode === "split" ? "card-grid two" : "card-grid three"}>
                    {hospitals.map((h) => (
                      <DirectoryHospitalCard
                        key={h.id}
                        hospital={h}
                        selected={h.id === selectedHospitalId}
                        onFocusOnMap={handleFocusOnMap}
                      />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="hospital-pagination">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft size={16} /> Previous
                      </button>
                      <span>
                        Page <b>{page}</b> of <b>{totalPages}</b>
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {(viewMode === "split" || viewMode === "map") && (
                <div className="hospital-map-pane">
                  <HospitalMap
                    hospitals={hospitals}
                    height={viewMode === "map" ? 580 : 540}
                    selectedHospitalId={selectedHospitalId}
                    focusedHospitalId={focusedHospitalId}
                    cityCenter={cityCenter}
                    onHighlightHospital={handleMarkerHighlight}
                    onSelectHospital={(id) => navigate(`/hospitals/${encodeURIComponent(id)}`)}
                  />
                </div>
              )}
            </div>
          )}

          {meta && (
            <div className="disclaimer" style={{ marginTop: "28px" }}>
              <strong>Map & Directory Attribution</strong>
              <p>
                Live hospital search, location pins, and review counts are retrieved dynamically from
                Google Places API (Google Maps Platform). Fallback directory records derive from the
                Government of India National Hospital Directory (data.gov.in, GODL) and WIB India
                Hospitals Dataset (CC-BY-4.0). CareGo does not verify clinical quality or endorse
                listed institutions.
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
