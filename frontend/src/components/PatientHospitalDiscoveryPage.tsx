import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  ExternalLink,
  FileText,
  FolderOpen,
  GitCompareArrows,
  Info,
  List,
  LoaderCircle,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "./ui";
import { CityAutocomplete } from "./CityAutocomplete";
import { buildDirectionsUrl, HospitalMap } from "./HospitalMap";
import { fetchCaseWorkspace, createHospitalSharingGrant } from "../lib/medicalCaseFileApi";
import {
  fetchHospitalDetails,
  fetchHospitalDirectoryMeta,
  fetchPatientShortlist,
  removeHospitalFromShortlist,
  saveHospitalToShortlist,
  searchPatientHospitals,
  updateShortlistNotes,
} from "../lib/patientHospitalApi";
import type { PatientCaseWorkspace } from "../types/medicalCaseFile";
import type {
  HospitalDirectoryMetaResponse,
  HospitalDiscoveryRecord,
  PatientShortlistItem,
} from "../types/hospitalDiscovery";

type WorkspaceTab = "discover" | "shortlist";
type ViewMode = "split" | "list" | "map";

const FALLBACK_SPECIALTIES = [
  "Cardiology",
  "Oncology",
  "Orthopaedics",
  "Neurology",
  "Neurosurgery",
  "Organ transplantation",
  "Fertility and IVF",
  "Gastroenterology",
  "Nephrology",
  "Urology",
  "Cosmetic and reconstructive surgery",
  "General multispecialty care",
  "Dental care",
];

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Information unavailable";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPhotoSrc(h: HospitalDiscoveryRecord): string | null {
  const photoRef = h.photos?.[0]?.name || h.photoName;
  if (!photoRef) return null;
  return `/api/hospitals/place-photo?name=${encodeURIComponent(photoRef)}&maxWidth=520`;
}

function ShortlistNoteEditor({
  item,
  busy,
  onSave,
}: {
  item: PatientShortlistItem;
  busy: boolean;
  onSave: (shortlistId: string, notes: string) => void;
}) {
  const [draft, setDraft] = useState(item.patientNotes || "");
  useEffect(() => {
    setDraft(item.patientNotes || "");
  }, [item.patientNotes]);

  return (
    <div className="shortlist-note-editor">
      <label>
        <span>Private patient notes</span>
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add private questions, doctor names, or travel notes (only visible to you)"
        />
      </label>
      <div className="shortlist-note-actions">
        <button
          type="button"
          className="icon-text-btn"
          disabled={busy || draft.trim() === (item.patientNotes || "")}
          onClick={() => onSave(item.id, draft)}
        >
          Save Note
        </button>
      </div>
    </div>
  );
}

export function PatientHospitalDiscoveryPage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("discover");

  // Search & filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [cityInput, setCityInput] = useState("All India");
  const [specialtyFilter, setSpecialtyFilter] = useState("All specialties");
  const [hospitalTypeFilter, setHospitalTypeFilter] = useState("All types");
  const [accreditationFilter, setAccreditationFilter] = useState("All");
  const [stateFilter, setStateFilter] = useState("All states");
  const [sortBy, setSortBy] = useState<string>("relevance");
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [page, setPage] = useState(1);

  // User geolocation permission state (distance sort only enabled when granted)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"idle" | "requesting" | "granted" | "denied">("idle");
  const [geoError, setGeoError] = useState<string>("");

  // Directory metadata & live search state
  const [meta, setMeta] = useState<HospitalDirectoryMetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [hospitals, setHospitals] = useState<HospitalDiscoveryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [ratedCount, setRatedCount] = useState(0);
  const [cityCenter, setCityCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [dataSource, setDataSource] = useState<string>("public_directory");
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  // Map highlight/focus state
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [focusedHospitalId, setFocusedHospitalId] = useState<string | null>(null);

  // Shortlist & compare state
  const [shortlist, setShortlist] = useState<PatientShortlistItem[]>([]);
  const [shortlistLoading, setShortlistLoading] = useState(true);
  const [shortlistBusy, setShortlistBusy] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Detail modal state
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailHospital, setDetailHospital] = useState<HospitalDiscoveryRecord | null>(null);
  const [detailNotice, setDetailNotice] = useState<string>("");

  // Consent-based Share My Medical Case modal state
  const [shareTarget, setShareTarget] = useState<HospitalDiscoveryRecord | null>(null);
  const [caseWorkspace, setCaseWorkspace] = useState<PatientCaseWorkspace | null>(null);
  const [caseLoading, setCaseLoading] = useState(false);
  const [includeCaseSummary, setIncludeCaseSummary] = useState(true);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [sharePurpose, setSharePurpose] = useState(
    "Medical evaluation and treatment quotation inquiry",
  );
  const [shareConsentChecked, setShareConsentChecked] = useState(false);
  const [shareSubmitting, setShareSubmitting] = useState(false);
  const [shareResult, setShareResult] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  const loadShortlist = useCallback(async () => {
    setShortlistLoading(true);
    try {
      const items = await fetchPatientShortlist();
      setShortlist(items);
    } catch {
      // keep silent if transiently unavailable
    } finally {
      setShortlistLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShortlist();
  }, [loadShortlist]);

  useEffect(() => {
    setMetaLoading(true);
    setMetaError(null);
    fetchHospitalDirectoryMeta()
      .then((d) => setMeta(d))
      .catch(() => {
        setMetaError("Unable to load city and filter index cleanly; you can still search below.");
      })
      .finally(() => setMetaLoading(false));
  }, []);

  // Ensure unavailable sort options automatically fall back cleanly
  useEffect(() => {
    if (sortBy === "rating" && ratedCount === 0 && !loading) {
      setSortBy("relevance");
    }
    if (sortBy === "distance" && !userLocation) {
      setSortBy("relevance");
    }
  }, [ratedCount, loading, sortBy, userLocation]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setSearchError(null);

      try {
        const res = await searchPatientHospitals(
          {
            city: cityInput,
            state: stateFilter,
            q: searchQuery,
            specialty: specialtyFilter,
            hospitalType: hospitalTypeFilter,
            accreditation: accreditationFilter,
            sort: sortBy,
            userLat: userLocation?.lat ?? null,
            userLng: userLocation?.lng ?? null,
            page,
            limit: 18,
          },
          controller.signal,
        );

        setHospitals(res.hospitals || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
        setRatedCount(res.ratedCount || 0);
        setCityCenter(res.cityCenter || null);
        setDataSource(res.dataSource || "public_directory");
        setFallbackNotice(res.placesError?.message || null);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setSearchError("Unable to load hospital listings right now. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [
    searchQuery,
    cityInput,
    stateFilter,
    specialtyFilter,
    hospitalTypeFilter,
    accreditationFilter,
    sortBy,
    userLocation,
    page,
    retryCounter,
  ]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const savedHospitalIdMap = useMemo(() => {
    const map = new Map<string, PatientShortlistItem>();
    for (const item of shortlist) {
      map.set(item.hospitalId, item);
    }
    return map;
  }, [shortlist]);

  const specialtiesOptions = useMemo(() => {
    return meta?.specialtiesCatalogue?.length ? meta.specialtiesCatalogue : FALLBACK_SPECIALTIES;
  }, [meta]);

  const hasModifiedFilters =
    searchQuery.trim() !== "" ||
    !/^all(\s+(cities|india))?$/i.test(cityInput.trim()) ||
    specialtyFilter !== "All specialties" ||
    hospitalTypeFilter !== "All types" ||
    accreditationFilter !== "All" ||
    stateFilter !== "All states" ||
    sortBy !== "relevance";

  function clearAllFilters() {
    setSearchQuery("");
    setCityInput("All India");
    setSpecialtyFilter("All specialties");
    setHospitalTypeFilter("All types");
    setAccreditationFilter("All");
    setStateFilter("All states");
    setSortBy("relevance");
    setPage(1);
    setSelectedHospitalId(null);
    setFocusedHospitalId(null);
  }

  function handleRequestUserLocation() {
    if (!navigator.geolocation) {
      setGeoState("denied");
      setGeoError("Location services are not available in this browser.");
      return;
    }
    setGeoState("requesting");
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGeoState("granted");
        setSortBy("distance");
        setPage(1);
      },
      () => {
        setGeoState("denied");
        setGeoError("Location permission was declined. Distance sorting remains hidden.");
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  async function handleOpenDetails(hospital: HospitalDiscoveryRecord) {
    setDetailHospital(hospital);
    setDetailLoading(true);
    setDetailNotice("");
    try {
      const res = await fetchHospitalDetails(hospital.id);
      setDetailHospital(res.hospital);
      if (res.transparencyNotice) setDetailNotice(res.transparencyNotice);
    } catch {
      // Retain retrieved summary snapshot cleanly if live details fetch fails transiently
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveHospital(hospital: HospitalDiscoveryRecord) {
    if (savedHospitalIdMap.has(hospital.id)) return;
    setShortlistBusy(true);
    setFeedback(null);
    try {
      const updated = await saveHospitalToShortlist(hospital);
      setShortlist(updated);
      setFeedback({
        ok: true,
        text: `${hospital.name} saved to My Shortlist. No medical records have been shared.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save hospital.",
      });
    } finally {
      setShortlistBusy(false);
    }
  }

  async function handleSaveShortlistNote(shortlistId: string, notes: string) {
    setShortlistBusy(true);
    setFeedback(null);
    try {
      const updated = await updateShortlistNotes(shortlistId, notes.trim() || null);
      setShortlist(updated);
      setFeedback({ ok: true, text: "Private hospital note saved." });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save note.",
      });
    } finally {
      setShortlistBusy(false);
    }
  }

  async function handleRemoveShortlist(shortlistId: string, hospitalId: string) {
    setShortlistBusy(true);
    setFeedback(null);
    try {
      const updated = await removeHospitalFromShortlist(shortlistId);
      setShortlist(updated);
      setCompareIds((prev) => prev.filter((id) => id !== hospitalId));
      setFeedback({ ok: true, text: "Hospital removed from your shortlist." });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to remove hospital.",
      });
    } finally {
      setShortlistBusy(false);
    }
  }

  function handleFocusOnMap(hospital: HospitalDiscoveryRecord) {
    setSelectedHospitalId(hospital.id);
    setFocusedHospitalId(hospital.id);
    if (viewMode === "list") {
      setViewMode("split");
    }
  }

  function handleHighlightFromMap(hospitalId: string) {
    setSelectedHospitalId(hospitalId);
    const el = document.getElementById(`patient-hospital-card-${hospitalId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function openShareCaseModal(hospital: HospitalDiscoveryRecord) {
    setShareTarget(hospital);
    setShareResult(null);
    setShareError(null);
    setShareConsentChecked(false);
    setIncludeCaseSummary(true);
    setCaseLoading(true);
    try {
      const ws = await fetchCaseWorkspace();
      setCaseWorkspace(ws);
      setSelectedDocIds(ws.sections.reports.documents.slice(0, 5).map((d) => d.id));
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Unable to load your Medical Case File.");
    } finally {
      setCaseLoading(false);
    }
  }

  async function handleSubmitCaseSharing(e: FormEvent) {
    e.preventDefault();
    if (!shareTarget) return;
    if (!shareConsentChecked) {
      setShareError("Please confirm explicit consent before recording sharing permission.");
      return;
    }
    if (!includeCaseSummary && selectedDocIds.length === 0) {
      setShareError("Select at least your structured case summary or one uploaded document.");
      return;
    }
    if (sharePurpose.trim().length < 4) {
      setShareError("Please state a brief purpose for sharing.");
      return;
    }

    setShareSubmitting(true);
    setShareError(null);
    try {
      await createHospitalSharingGrant({
        hospitalId: shareTarget.id,
        hospitalName: shareTarget.name,
        hospitalCity: shareTarget.city || null,
        includeCaseSummary,
        documentIds: selectedDocIds,
        purpose: sharePurpose.trim(),
        consentVersion: "v1.0-hospital-discovery-sharing",
      });
      onOverviewUpdated();
      setShareResult(
        `Consent recorded for ${shareTarget.name}. CareGo has prepared your sharing request and consent audit log, though direct automated transmission to hospitals is not yet connected.`,
      );
    } catch (err) {
      setShareError(err instanceof Error ? err.message : "Unable to record sharing consent.");
    } finally {
      setShareSubmitting(false);
    }
  }

  const comparedItems = useMemo(
    () => shortlist.filter((s) => compareIds.includes(s.hospitalId)),
    [shortlist, compareIds],
  );

  const isMapRendered = viewMode === "split" || viewMode === "map";
  const isListRendered = viewMode === "split" || viewMode === "list";

  return (
    <div className="patient-hosp-centre">
      {/* Header */}
      <div className="portal-page-header" ref={resultsTopRef}>
        <div>
          <h1>Find the Right Hospital</h1>
          <p>
            Explore healthcare providers across India, compare available information and shortlist
            hospitals for your treatment journey.
          </p>
          <div className="hosp-privacy-pill-row">
            <span className="hosp-privacy-pill">
              <ShieldCheck size={14} aria-hidden="true" />
              Your medical records are private until you explicitly authorise sharing.
            </span>
          </div>
        </div>

        <div className="hosp-workspace-switch" role="tablist" aria-label="Hospital workspace sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "discover"}
            className={activeTab === "discover" ? "active" : ""}
            onClick={() => setActiveTab("discover")}
          >
            <Search size={15} /> Discover Hospitals
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "shortlist"}
            className={activeTab === "shortlist" ? "active" : ""}
            onClick={() => setActiveTab("shortlist")}
          >
            <Bookmark size={15} /> My Shortlist ({shortlist.length})
          </button>
        </div>
      </div>

      {feedback && (
        <p className={feedback.ok ? "inline-success" : "form-error"} role="status">
          {feedback.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          {feedback.text}
        </p>
      )}

      {activeTab === "discover" ? (
        <>
          {/* Search & Filters Card */}
          <div className="panel hosp-filter-shell">
            <div className="hosp-primary-search-row">
              <div className="search-box">
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search hospital name, city, state, or 6-digit PIN code..."
                  aria-label="Search hospitals by name, city, state, or PIN code"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => {
                      setSearchQuery("");
                      setPage(1);
                    }}
                    aria-label="Clear keyword search"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <div className="hosp-city-picker-wrap">
                <CityAutocomplete
                  value={cityInput}
                  cities={meta?.cities || []}
                  totalHospitalsCount={meta?.totals.totalHospitals || 0}
                  allOptionLabel="All India"
                  loading={metaLoading}
                  error={metaError}
                  onChange={(val) => {
                    setCityInput(val);
                    setPage(1);
                  }}
                  onSelectCity={(cityName) => {
                    setCityInput(cityName);
                    setPage(1);
                  }}
                />
              </div>

              <button
                type="button"
                className={`hosp-loc-btn ${geoState === "granted" ? "active" : ""}`}
                onClick={handleRequestUserLocation}
                disabled={geoState === "requesting"}
              >
                {geoState === "requesting" ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <LocateFixed size={15} />
                )}
                <span>{geoState === "granted" ? "Location active" : "Use my location"}</span>
              </button>
            </div>

            {geoError && <p className="hosp-geo-note">{geoError}</p>}

            <div className="hosp-secondary-filters">
              <label>
                <span>Specialty</span>
                <select
                  value={specialtyFilter}
                  onChange={(e) => {
                    setSpecialtyFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="All specialties">All specialties</option>
                  {specialtiesOptions.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </label>

              {meta?.hospitalTypes && meta.hospitalTypes.length > 0 && (
                <label>
                  <span>Hospital type</span>
                  <select
                    value={hospitalTypeFilter}
                    onChange={(e) => {
                      setHospitalTypeFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="All types">All hospital types</option>
                    {meta.hospitalTypes.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(meta?.totals.withAccreditation ?? 0) > 0 && (
                <label>
                  <span>Accreditation (dataset)</span>
                  <select
                    value={accreditationFilter}
                    onChange={(e) => {
                      setAccreditationFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="All">All records</option>
                    <option value="NABH">NABH flag listed (WIB dataset)</option>
                  </select>
                </label>
              )}

              {meta?.states && meta.states.length > 0 && (
                <label>
                  <span>State / Region</span>
                  <select
                    value={stateFilter}
                    onChange={(e) => {
                      setStateFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="All states">All states &amp; territories</option>
                    {meta.states.map((st) => (
                      <option key={st.state} value={st.state}>
                        {st.state}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                <span>Sort by</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="relevance">Relevance</option>
                  <option value="name_asc">Hospital name (A–Z)</option>
                  <option value="name_desc">Hospital name (Z–A)</option>
                  {userLocation && <option value="distance">Distance (nearest first)</option>}
                  {ratedCount > 0 && <option value="rating">Public rating (highest first)</option>}
                </select>
              </label>

              <div className="hosp-toolbar-end">
                <div className="view-toggle" role="group" aria-label="Layout toggle">
                  <button
                    type="button"
                    className={viewMode === "split" ? "active" : ""}
                    onClick={() => setViewMode("split")}
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    className={viewMode === "list" ? "active" : ""}
                    onClick={() => setViewMode("list")}
                  >
                    <List size={14} /> List
                  </button>
                  <button
                    type="button"
                    className={viewMode === "map" ? "active" : ""}
                    onClick={() => setViewMode("map")}
                  >
                    <MapIcon size={14} /> Map
                  </button>
                </div>

                {hasModifiedFilters && (
                  <button type="button" className="reset-filters-btn" onClick={clearAllFilters}>
                    <RotateCcw size={14} /> Clear filters
                  </button>
                )}
              </div>
            </div>

            <div className="hosp-active-summary-strip">
              <span>
                <strong>Selected city:</strong> {cityInput.trim() || "All India"}
              </span>
              {!loading && !searchError && (
                <span>
                  {total > 0
                    ? `Showing ${hospitals.length} of ${total.toLocaleString()} public directory matches`
                    : "0 matches in current filter scope"}
                </span>
              )}
              <span className="hosp-source-chip">
                Source:{" "}
                {dataSource === "google_places"
                  ? "Google Places + CareGo directory metadata"
                  : "Public NIHFW / WIB hospital dataset"}
              </span>
            </div>
          </div>

          {/* Public Non-Partner Notice & Optional Fallback Explanation */}
          <div className="case-boundary-banner" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <strong>Public directory information.</strong>{" "}
              <span>
                CareGo has not necessarily established a formal partnership with listed hospitals.
                {fallbackNotice ? ` (${fallbackNotice})` : ""}
              </span>
            </div>
          </div>

          {searchError ? (
            <div className="panel hosp-error-panel">
              <AlertCircle size={22} />
              <div>
                <strong>Unable to complete search</strong>
                <p>{searchError}</p>
              </div>
              <Button type="button" onClick={() => setRetryCounter((c) => c + 1)}>
                Retry Search
              </Button>
            </div>
          ) : loading ? (
            <div className="hosp-skeleton-grid">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="panel hosp-skeleton-card" aria-hidden="true">
                  <div className="skel-line short" />
                  <div className="skel-line title" />
                  <div className="skel-line" />
                  <div className="skel-line medium" />
                </div>
              ))}
            </div>
          ) : hospitals.length === 0 ? (
            <div className="panel case-empty-state">
              <span className="empty-state-icon">
                <Building2 size={28} aria-hidden="true" />
              </span>
              <h2>No hospitals found for this search.</h2>
              <p>Try another city or remove some filters.</p>
              <div className="case-empty-actions">
                <Button type="button" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`discovery-layout ${
                  viewMode === "list"
                    ? "list-only"
                    : viewMode === "map"
                      ? "map-only"
                      : "split-view"
                }`}
              >
                {isListRendered && (
                  <div className="discovery-results-col">
                    <div className="card-grid two-col">
                      {hospitals.map((h) => {
                        const savedEntry = savedHospitalIdMap.get(h.id);
                        const photoSrc = getPhotoSrc(h);
                        const isSelected = selectedHospitalId === h.id;
                        const shownSpecs = h.specialties.slice(0, 4);
                        const extraSpecs = h.specialties.length - shownSpecs.length;
                        return (
                          <article
                            key={h.id}
                            id={`patient-hospital-card-${h.id}`}
                            className={`card hospital-card patient-hosp-card ${
                              isSelected ? "selected-pin" : ""
                            }`}
                          >
                            <div className="hosp-card-media-row">
                              {photoSrc ? (
                                <img
                                  src={photoSrc}
                                  alt={h.name}
                                  className="hosp-verified-thumb"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="hosp-neutral-thumb" aria-hidden="true">
                                  <Building2 size={20} />
                                </div>
                              )}
                              <div className="hosp-card-header-text">
                                <span className="hosp-source-tag">
                                  {h.dataSource === "google_places"
                                    ? "Public Listing · Google Places"
                                    : "Public Dataset · Non-Partner"}
                                </span>
                                <small className="hosp-location-sub">
                                  <MapPin size={12} /> {h.city || "India"}
                                  {h.state ? `, ${h.state}` : ""}
                                  {typeof h.distanceFromUserKm === "number"
                                    ? ` · ${h.distanceFromUserKm.toFixed(1)} km away`
                                    : ""}
                                </small>
                              </div>
                            </div>

                            <h3>{h.name}</h3>
                            <p className="hospital-address-line">
                              {h.address ||
                                `${h.city}${h.state ? `, ${h.state}` : ""}`}
                            </p>

                            <div className="hospital-meta-badges">
                              {h.hospitalType && <span className="meta-pill">{h.hospitalType}</span>}
                              {h.accreditation && (
                                <span className="meta-pill hosp-acc-pill">
                                  {h.accreditation}
                                </span>
                              )}
                              {typeof h.openNow === "boolean" && (
                                <span
                                  className={`meta-pill ${
                                    h.openNow ? "open-now-pill" : "closed-now-pill"
                                  }`}
                                >
                                  <Clock size={11} /> {h.openNow ? "Open now" : "Closed now"}
                                </span>
                              )}
                            </div>

                            {h.rating !== null && (
                              <div className="hospital-rating-row">
                                <span className="rating-pill">
                                  <Star size={13} /> <b>{h.rating.toFixed(1)}</b>
                                  {h.reviewCount !== null && (
                                    <span>({h.reviewCount.toLocaleString()} reviews)</span>
                                  )}
                                  <span>· {h.ratingSource}</span>
                                </span>
                              </div>
                            )}

                            {shownSpecs.length > 0 && (
                              <div className="tag-row">
                                {shownSpecs.map((s) => (
                                  <span key={s}>{s}</span>
                                ))}
                                {extraSpecs > 0 && <span>+{extraSpecs} more</span>}
                              </div>
                            )}

                            <div className="hospital-contact-lines">
                              {h.phone && (
                                <small>
                                  <Phone size={12} /> {h.phone}
                                </small>
                              )}
                              {h.website && (
                                <a
                                  className="text-link"
                                  href={h.website}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Official website <ExternalLink size={12} />
                                </a>
                              )}
                            </div>

                            <div className="hosp-card-actions-bar">
                              <button
                                type="button"
                                className="hosp-action-primary"
                                onClick={() => void handleOpenDetails(h)}
                              >
                                View Hospital Details
                              </button>

                              {savedEntry ? (
                                <button
                                  type="button"
                                  className="hosp-save-btn saved"
                                  disabled={shortlistBusy}
                                  onClick={() => void handleRemoveShortlist(savedEntry.id, h.id)}
                                >
                                  <BookmarkCheck size={14} /> Saved
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="hosp-save-btn"
                                  disabled={shortlistBusy}
                                  onClick={() => void handleSaveHospital(h)}
                                >
                                  <Bookmark size={14} /> Save Hospital
                                </button>
                              )}

                              {h.latitude !== null && h.longitude !== null && (
                                <button
                                  type="button"
                                  className="map-focus-btn"
                                  onClick={() => handleFocusOnMap(h)}
                                >
                                  <Crosshair size={13} /> View on Map
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {totalPages > 1 && (
                      <div className="pagination-bar">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => {
                            setPage((p) => Math.max(1, p - 1));
                            resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                          }}
                        >
                          <ChevronLeft size={16} /> Previous
                        </button>
                        <span>
                          Page <b>{page}</b> of <b>{totalPages}</b>
                        </span>
                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() => {
                            setPage((p) => Math.min(totalPages, p + 1));
                            resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                          }}
                        >
                          Next <ChevronRight size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isMapRendered && (
                  <aside className="discovery-map-col">
                    <HospitalMap
                      hospitals={hospitals}
                      height={viewMode === "map" ? 560 : 520}
                      selectedHospitalId={selectedHospitalId}
                      focusedHospitalId={focusedHospitalId}
                      cityCenter={userLocation || cityCenter}
                      onHighlightHospital={handleHighlightFromMap}
                      onSelectHospital={handleHighlightFromMap}
                    />
                  </aside>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        /* MY SHORTLIST & COMPARE TAB */
        <div className="shortlist-workspace">
          {shortlistLoading ? (
            <div className="portal-guard-card">
              <LoaderCircle className="spin" size={20} />
              <p>Loading your saved hospitals...</p>
            </div>
          ) : shortlist.length === 0 ? (
            <div className="panel case-empty-state">
              <span className="empty-state-icon">
                <Bookmark size={28} aria-hidden="true" />
              </span>
              <h2>Your shortlist is empty.</h2>
              <p>Save hospitals that interest you to compare them later.</p>
              <div className="case-empty-actions">
                <Button type="button" onClick={() => setActiveTab("discover")}>
                  Browse Hospitals
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="panel shortlist-header-bar">
                <div>
                  <h2>Saved Hospitals ({shortlist.length})</h2>
                  <p className="section-subcopy">
                    Select two or more saved hospitals to compare verified directory details side by
                    side. Saving a hospital never shares your medical records.
                  </p>
                </div>
                {compareIds.length > 0 && (
                  <button
                    type="button"
                    className="secondary-cancel-btn"
                    onClick={() => setCompareIds([])}
                  >
                    Clear Compare Selection ({compareIds.length})
                  </button>
                )}
              </div>

              <div className="shortlist-cards-grid">
                {shortlist.map((item) => {
                  const h = item.snapshot;
                  const checked = compareIds.includes(item.hospitalId);
                  return (
                    <article key={item.id} className="panel shortlist-card">
                      <div className="shortlist-card-top">
                        <div>
                          <h3>{item.hospitalName}</h3>
                          <small className="muted-line">
                            <MapPin size={12} /> {item.hospitalCity || h.city || "India"}
                            {item.hospitalState || h.state ? `, ${item.hospitalState || h.state}` : ""}
                            {" · "}Saved on {formatDateTime(item.savedAt)}
                          </small>
                        </div>

                        <label className="shortlist-compare-toggle">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCompareIds((prev) =>
                                checked
                                  ? prev.filter((x) => x !== item.hospitalId)
                                  : [...prev, item.hospitalId],
                              )
                            }
                          />
                          <span>Compare</span>
                        </label>
                      </div>

                      <p className="hospital-address-line">
                        {h.address || "Address unavailable in source record"}
                      </p>

                      <div className="hospital-meta-badges">
                        <span className="meta-pill">
                          {h.hospitalType || "Type: Information unavailable"}
                        </span>
                        <span className="meta-pill">
                          {h.accreditation || "Accreditation: Information unavailable"}
                        </span>
                      </div>

                      <ShortlistNoteEditor
                        item={item}
                        busy={shortlistBusy}
                        onSave={(id, note) => void handleSaveShortlistNote(id, note)}
                      />

                      <div className="shortlist-card-actions">
                        <button
                          type="button"
                          className="hosp-action-primary"
                          onClick={() => void handleOpenDetails(h)}
                        >
                          Open Profile
                        </button>
                        <Button type="button" onClick={() => void openShareCaseModal(h)}>
                          <Send size={14} /> Share My Medical Case
                        </Button>
                        <button
                          type="button"
                          className="icon-text-btn danger"
                          disabled={shortlistBusy}
                          onClick={() => void handleRemoveShortlist(item.id, item.hospitalId)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {comparedItems.length >= 2 && (
                <section className="panel comparison-section">
                  <div className="case-box-head">
                    <div>
                      <h2>
                        <GitCompareArrows size={17} /> Side-by-Side Hospital Comparison (
                        {comparedItems.length})
                      </h2>
                      <p className="section-subcopy">
                        Comparison displays source-verified fields only. Unavailable information is
                        marked honestly without synthetic scores or rankings.
                      </p>
                    </div>
                  </div>

                  <div className="hosp-compare-table-wrap">
                    <table className="hosp-compare-table">
                      <thead>
                        <tr>
                          <th>Comparison Attribute</th>
                          {comparedItems.map((c) => (
                            <th key={c.id}>{c.hospitalName}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>City &amp; Address</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              <strong>
                                {c.snapshot.city || "—"}
                                {c.snapshot.state ? `, ${c.snapshot.state}` : ""}
                              </strong>
                              <div>{c.snapshot.address || "Information unavailable"}</div>
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td>Specialties</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              {c.snapshot.specialties.length > 0
                                ? c.snapshot.specialties.join(", ")
                                : "Information unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td>Accreditation Information</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              {c.snapshot.accreditation || "Information unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td>Facilities &amp; Capacity</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              {[
                                c.snapshot.hospitalType
                                  ? `Type: ${c.snapshot.hospitalType}`
                                  : null,
                                c.snapshot.bedCount !== null
                                  ? `${c.snapshot.bedCount} beds (dataset)`
                                  : null,
                                c.snapshot.weekdayHours?.length
                                  ? `Hours listed (${c.snapshot.weekdayHours.length} days)`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Information unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td>Contact Information</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>{c.snapshot.phone || "Information unavailable"}</td>
                          ))}
                        </tr>
                        <tr>
                          <td>Official Website</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              {c.snapshot.website ? (
                                <a
                                  className="text-link"
                                  href={c.snapshot.website}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Visit website <ExternalLink size={12} />
                                </a>
                              ) : (
                                "Information unavailable"
                              )}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td>Verified Treatment &amp; Listing Info</td>
                          {comparedItems.map((c) => (
                            <td key={c.id}>
                              <div>
                                {c.snapshot.editorialSummary ||
                                  (c.snapshot.specialties.length > 0
                                    ? `Listed departments: ${c.snapshot.specialties.slice(0, 4).join(", ")}`
                                    : "Information unavailable")}
                              </div>
                              <small className="muted-line">
                                Source: {c.snapshot.sourceName || "Public directory"}
                              </small>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* HOSPITAL DETAIL MODAL */}
      {detailHospital && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={detailHospital.name}>
          <div className="modal hosp-detail-modal">
            <button
              type="button"
              className="modal-close"
              aria-label="Close hospital profile"
              onClick={() => setDetailHospital(null)}
            >
              <X size={18} />
            </button>

            <div className="hosp-detail-head">
              <span className="hosp-source-tag">Public Directory Profile</span>
              <h2>{detailHospital.name}</h2>
              <p className="muted-line">
                {detailHospital.address ||
                  `${detailHospital.city}${detailHospital.state ? `, ${detailHospital.state}` : ""}, India`}
              </p>
            </div>

            <div className="case-boundary-banner" role="note" style={{ marginTop: "12px" }}>
              <ShieldCheck size={17} aria-hidden="true" />
              <span>
                Public directory information. CareGo has not necessarily established a formal
                partnership with this hospital. Missing fields are never fabricated.
              </span>
            </div>

            {detailLoading && (
              <p className="muted-line" style={{ marginTop: "10px" }}>
                <LoaderCircle className="spin" size={14} /> Refreshing source-backed details...
              </p>
            )}

            <div className="hosp-detail-facts-grid">
              <div>
                <small>Hospital Overview &amp; Type</small>
                <strong>{detailHospital.hospitalType || "Information unavailable"}</strong>
                {detailHospital.editorialSummary && <p>{detailHospital.editorialSummary}</p>}
              </div>
              <div>
                <small>Contact Phone</small>
                <strong>{detailHospital.phone || "Information unavailable"}</strong>
              </div>
              <div>
                <small>Official Website</small>
                {detailHospital.website ? (
                  <a
                    className="text-link"
                    href={detailHospital.website}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {detailHospital.website} <ExternalLink size={12} />
                  </a>
                ) : (
                  <strong>Information unavailable</strong>
                )}
              </div>
              <div>
                <small>Accreditation &amp; Source</small>
                <strong>{detailHospital.accreditation || "Information unavailable"}</strong>
                <small>Source: {detailHospital.sourceName || "Public directory"}</small>
              </div>
              <div>
                <small>Verified Facilities / Beds</small>
                <strong>
                  {detailHospital.bedCount !== null
                    ? `${detailHospital.bedCount} beds (public dataset)`
                    : "Information unavailable"}
                </strong>
              </div>
              <div>
                <small>Public Rating</small>
                <strong>
                  {detailHospital.rating !== null
                    ? `${detailHospital.rating.toFixed(1)} / 5 (${detailHospital.reviewCount?.toLocaleString() || 0} reviews · ${detailHospital.ratingSource})`
                    : "Information unavailable"}
                </strong>
              </div>
            </div>

            {detailHospital.specialties.length > 0 && (
              <div style={{ marginTop: "14px" }}>
                <small className="field-label">Listed Specialties &amp; Departments</small>
                <div className="tag-row" style={{ marginTop: "6px" }}>
                  {detailHospital.specialties.map((sp) => (
                    <span key={sp}>{sp}</span>
                  ))}
                </div>
              </div>
            )}

            {detailHospital.photos && detailHospital.photos.length > 0 && (
              <div className="hosp-detail-photos">
                {detailHospital.photos.slice(0, 3).map((p) => (
                  <img
                    key={p.name}
                    src={`/api/hospitals/place-photo?name=${encodeURIComponent(p.name)}&maxWidth=600`}
                    alt={detailHospital.name}
                    loading="lazy"
                  />
                ))}
              </div>
            )}

            <div style={{ marginTop: "16px" }}>
              <small className="field-label">Location &amp; Directions</small>
              {detailHospital.latitude !== null && detailHospital.longitude !== null ? (
                <div style={{ marginTop: "8px" }}>
                  <HospitalMap hospitals={[detailHospital]} height={240} />
                </div>
              ) : (
                <p className="profile-empty-note" style={{ marginTop: "8px" }}>
                  Map coordinates are unavailable for this listing in the source dataset. Address:{" "}
                  {detailHospital.address || `${detailHospital.city}, ${detailHospital.state}`}
                </p>
              )}
            </div>

            {detailNotice && <p className="muted-line" style={{ marginTop: "10px" }}>{detailNotice}</p>}

            <div className="hosp-detail-footer-actions">
              <a
                className="secondary-cancel-btn"
                href={buildDirectionsUrl(detailHospital)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Navigation size={14} /> Directions in Google Maps
              </a>

              {savedHospitalIdMap.has(detailHospital.id) ? (
                <button
                  type="button"
                  className="hosp-save-btn saved"
                  disabled={shortlistBusy}
                  onClick={() =>
                    void handleRemoveShortlist(
                      savedHospitalIdMap.get(detailHospital.id)!.id,
                      detailHospital.id,
                    )
                  }
                >
                  <BookmarkCheck size={14} /> Saved in Shortlist
                </button>
              ) : (
                <button
                  type="button"
                  className="hosp-save-btn"
                  disabled={shortlistBusy}
                  onClick={() => void handleSaveHospital(detailHospital)}
                >
                  <Bookmark size={14} /> Save Hospital
                </button>
              )}

              <Button
                type="button"
                onClick={() => {
                  const target = detailHospital;
                  setDetailHospital(null);
                  void openShareCaseModal(target);
                }}
              >
                <Send size={14} /> Share My Medical Case
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* CONSENT-BASED SHARE MY MEDICAL CASE MODAL */}
      {shareTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Share medical case with ${shareTarget.name}`}
        >
          <div className="modal hosp-share-modal">
            <button
              type="button"
              className="modal-close"
              aria-label="Close sharing modal"
              onClick={() => setShareTarget(null)}
            >
              <X size={18} />
            </button>

            <span className="hosp-source-tag">Explicit Patient Consent Required</span>
            <h2>Share My Medical Case</h2>
            <p className="muted-line">
              Recipient hospital: <strong>{shareTarget.name}</strong>
              {shareTarget.city ? ` (${shareTarget.city})` : ""}
            </p>

            {caseLoading ? (
              <div className="portal-guard-card" style={{ marginTop: "14px" }}>
                <LoaderCircle className="spin" size={18} />
                <p>Loading your Medical Case File and documents...</p>
              </div>
            ) : shareResult ? (
              <div className="hosp-share-success">
                <CheckCircle2 size={28} />
                <h3>Sharing Consent Recorded</h3>
                <p>{shareResult}</p>
                <div className="case-empty-actions">
                  <Link className="secondary-cancel-btn" to="/patient/case-file">
                    View Consent Audit in Case File
                  </Link>
                  <Button type="button" onClick={() => setShareTarget(null)}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form className="sharing-consent-form" onSubmit={handleSubmitCaseSharing}>
                {/* Step 1: Case File Summary Review */}
                <div className="hosp-share-step">
                  <strong>1. Review Medical Case File</strong>
                  <p className="muted-line">
                    Current Case File status:{" "}
                    <b>{caseWorkspace?.caseFile.headerStatus || "Not started"}</b>.{" "}
                    {caseWorkspace?.isEmptyCase ? (
                      <>
                        Your case file currently has no uploaded records.{" "}
                        <Link className="text-link" to="/patient/records">
                          Upload Medical Records
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link className="text-link" to="/patient/case-file">
                          Open full Medical Case File
                        </Link>
                      </>
                    )}
                  </p>
                </div>

                {/* Step 2 & 3: Select exact summary & documents */}
                <div className="hosp-share-step">
                  <strong>2. Select Information &amp; Documents to Share</strong>
                  <label className="consent-option-card">
                    <input
                      type="checkbox"
                      checked={includeCaseSummary}
                      onChange={(e) => setIncludeCaseSummary(e.target.checked)}
                    />
                    <div>
                      <strong>Include Structured Case File Summary</strong>
                      <p>Organisational summary compiled from your confirmed profile &amp; entries.</p>
                    </div>
                  </label>

                  {caseWorkspace && caseWorkspace.sections.reports.documents.length > 0 ? (
                    <div className="sharing-doc-checkboxes">
                      {caseWorkspace.sections.reports.documents.map((d) => {
                        const checked = selectedDocIds.includes(d.id);
                        return (
                          <label key={d.id} className="sharing-doc-checkbox">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedDocIds((prev) =>
                                  checked ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                                )
                              }
                            />
                            <span>
                              <FileText size={13} /> {d.documentName} <small>({d.category})</small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="profile-empty-note" style={{ marginTop: "6px" }}>
                      <FolderOpen size={14} /> No uploaded medical documents attached yet.
                    </p>
                  )}
                </div>

                <label>
                  <span>3. Sharing Purpose *</span>
                  <input
                    type="text"
                    value={sharePurpose}
                    onChange={(e) => setSharePurpose(e.target.value)}
                    required
                  />
                </label>

                <label className="consent-option-card">
                  <input
                    type="checkbox"
                    checked={shareConsentChecked}
                    onChange={(e) => setShareConsentChecked(e.target.checked)}
                  />
                  <div>
                    <strong>4. Grant Explicit Consent *</strong>
                    <p>
                      I explicitly authorise CareGo to record sharing consent solely for{" "}
                      <b>{shareTarget.name}</b> covering only the items checked above. Automated
                      hospital delivery is not yet active; CareGo prepares this request for review
                      and manual coordination.
                    </p>
                  </div>
                </label>

                {shareError && <p className="form-error">{shareError}</p>}

                <div className="inline-form-actions">
                  <Button type="submit" loading={shareSubmitting}>
                    Submit Sharing Request &amp; Consent
                  </Button>
                  <button
                    type="button"
                    className="secondary-cancel-btn"
                    onClick={() => setShareTarget(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
