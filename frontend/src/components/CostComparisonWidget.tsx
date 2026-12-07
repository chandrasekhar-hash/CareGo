import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  ExternalLink,
  Globe,
  Info,
  LoaderCircle,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Button, Status } from "./ui";
import { DepartmentIcon } from "./DepartmentIcon";
import { SearchCombobox, type ComboboxOption } from "./SearchCombobox";
import {
  WORLD_COUNTRIES,
  ALL_ISO_CURRENCIES,
  findCountry,
  mergeCountries,
  type CountryDirectoryItem,
} from "../data/countries";
import {
  COST_ESTIMATE_ACTION_LABEL,
  COST_ESTIMATE_DISCLAIMER,
  COST_ESTIMATE_VISIBLE_NOTICE,
  CUSTOM_TREATMENT_HELPER_MESSAGE,
  CUSTOM_TREATMENT_LISTBOX_MESSAGE,
  DEPARTMENT_DISCOVERY_INTRO,
  DEPARTMENT_DISCOVERY_PROMPT,
  EMPTY_COMPARISON_BODY,
  EMPTY_COMPARISON_HEADING,
  INDICATIVE_RANGE_LABEL,
  POTENTIAL_DIFFERENCE_LABEL,
  TREATMENT_SEARCH_PLACEHOLDER,
  doesResultMatchSelection,
  resolveInitialComparisonState,
  validateTreatmentQuery,
  type SavedComparisonSnapshot,
} from "../data/comparisonState";
import { SEED_DEPARTMENTS, SEED_TREATMENTS } from "../data/catalogueBootstrap";
import {
  findCrossDepartmentMatch,
  findDepartmentByInput,
  resolveSelectedCatalogueEntry,
  searchCatalogueEntries,
  type MedicalDepartment,
  type TreatmentCatalogueEntry,
} from "../data/treatmentCatalogue";
import {
  comparisonTreatmentOptions,
  getCostEntry,
  type CostBenchmarkEntry,
} from "../data/pricing";

interface LiveSource {
  sourceName: string;
  hospitalOrPublisher: string;
  country: string;
  city: string | null;
  treatmentName: string;
  url: string;
  priceMinimum: number | null;
  priceMaximum: number | null;
  currency: string | null;
  pricingType: string;
  sourceTier: string;
  evidenceQuality: string;
  isCurrent: boolean;
  verificationStatus: "evidence_backed" | "unverified";
  publicationDate: string | null;
  dateAccessed: string;
  inclusions: string[];
  exclusions: string[];
  notes: string | null;
}

interface LiveCountrySide {
  country: string;
  countryCode: string;
  currency: string | null;
  minimum: number | null;
  maximum: number | null;
  status: "estimated" | "unavailable";
  estimateLabel:
    | "Indicative estimate"
    | "Limited evidence"
    | "Broad market estimate"
    | "Insufficient information";
  confidence: "high" | "medium" | "low" | "none";
  usefulSourcesCount: number;
  outliersFlagged: number;
  estimationNotes: string[];
  unavailableReason: string | null;
  pricingScope: string;
  sources: LiveSource[];
  convertedToHomeCurrency?: {
    currency: string;
    minimum: number;
    maximum: number;
    fxRate: number;
    fxSourceName: string;
    fxSourceUrl: string;
    fxAsOfDate: string;
  } | null;
}

interface TreatmentPathwayItem {
  pathwayName: string;
  clinicalScope: string;
  homeCountryRange: string | null;
  destinationCountryRange: string | null;
  notes: string | null;
}

interface LiveResearchResponse {
  status: "success" | "partial" | "no_pricing_found" | "clarification_required";
  countries: {
    home: { countryCode: string; countryName: string; currencyCode: string };
    destination: { countryCode: string; countryName: string; currencyCode: string };
  };
  treatment: {
    name: string;
    submittedQuery?: string;
    condition: string;
    specialty: string;
    entryKind: "procedure" | "condition" | "ambiguous";
    clarificationNeeded: boolean;
    clarificationNote: string | null;
    clarificationOptions: string[];
    pathways: TreatmentPathwayItem[];
  };
  comparison: {
    homeCountry: LiveCountrySide;
    destinationCountry: LiveCountrySide;
  };
  comparability: {
    status: "comparable" | "partially_comparable" | "not_comparable" | "insufficient_evidence";
    notes: string[];
  };
  potentialDifference: {
    currency: string;
    minDifference: number;
    maxDifference: number;
    fxConversion: {
      fromCurrency: string;
      toCurrency: string;
      rate: number;
      sourceName: string;
      sourceUrl: string;
      asOfDate: string;
    } | null;
  } | null;
  potentialSavingsPercentage: {
    minPercent: number;
    maxPercent: number;
  } | null;
  costFactors: string[];
  disclaimer: string;
  researchDate: string;
  cacheInfo?: {
    cached: boolean;
    cacheKey: string;
    ttlHours: number;
  };
}

type UiState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "results"; data: LiveResearchResponse }
  | { kind: "invalid"; message: string }
  | { kind: "rate_limited"; message: string }
  | { kind: "not_configured"; message: string }
  | { kind: "api_error"; message: string };

const SECTION9_DISCLAIMER = COST_ESTIMATE_DISCLAIMER;

const INSUFFICIENT_EVIDENCE_MESSAGE =
  "Reliable published pricing information is currently insufficient to estimate this treatment and country.";

const PROGRESS_STAGES = [
  "Normalising treatment query and resolving country currencies...",
  "Searching published hospital reference tariffs and healthcare cost sources...",
  "Preparing indicative estimated ranges, FX conversion, and evidence confidence...",
];

function formatMoney(amount: number, currency: string) {
  if (currency === "INR") return `₹${amount.toLocaleString("en-IN")}`;
  const symbols: Record<string, string> = {
    USD: "$",
    GBP: "£",
    EUR: "€",
    CAD: "C$",
    AUD: "A$",
    SGD: "S$",
  };
  return `${symbols[currency] || `${currency} `}${amount.toLocaleString("en-US")}`;
}

function getConfidenceText(confidence: LiveCountrySide["confidence"]) {
  if (confidence === "high" || confidence === "medium") {
    return { label: "Good evidence", tone: "teal" as const, detail: "multiple relevant sources" };
  }
  if (confidence === "low") {
    return {
      label: "Limited evidence",
      tone: "orange" as const,
      detail: "only a small amount of relevant published pricing",
    };
  }
  return {
    label: "Insufficient data",
    tone: "grey" as const,
    detail: "cannot responsibly produce an estimate",
  };
}

interface BreakdownBuckets {
  surgeonFees: string[];
  hospitalRoom: string[];
  procedureCharges: string[];
  implantsConsumables: string[];
  diagnostics: string[];
  medicines: string[];
  otherInclusions: string[];
  exclusions: string[];
}

function extractObservedBreakdown(sources: LiveSource[]): BreakdownBuckets | null {
  const buckets: BreakdownBuckets = {
    surgeonFees: [],
    hospitalRoom: [],
    procedureCharges: [],
    implantsConsumables: [],
    diagnostics: [],
    medicines: [],
    otherInclusions: [],
    exclusions: [],
  };

  for (const s of sources) {
    for (const rawInc of s.inclusions || []) {
      const text = `${rawInc} (${s.country})`;
      const low = rawInc.toLowerCase();
      if (/surgeon|doctor|physician|consultant|anaesthe|anesthe|specialist/.test(low)) {
        buckets.surgeonFees.push(text);
      } else if (/room|ward|icu|stay|bed|nursing|hospital charge|facility/.test(low)) {
        buckets.hospitalRoom.push(text);
      } else if (/surgery|procedure|theatre|ot|operation|transfer|retrieval|graft|cycle/.test(low)) {
        buckets.procedureCharges.push(text);
      } else if (/implant|prosthes|stent|device|consumable|graft/.test(low)) {
        buckets.implantsConsumables.push(text);
      } else if (/test|lab|scan|x-ray|mri|imaging|diagnostic|patholog/.test(low)) {
        buckets.diagnostics.push(text);
      } else if (/medicin|drug|pharma|injection/.test(low)) {
        buckets.medicines.push(text);
      } else {
        buckets.otherInclusions.push(text);
      }
    }
    for (const rawExc of s.exclusions || []) {
      buckets.exclusions.push(`${rawExc} (${s.country})`);
    }
  }

  const dedupe = (arr: string[]) => [...new Set(arr)].slice(0, 5);
  buckets.surgeonFees = dedupe(buckets.surgeonFees);
  buckets.hospitalRoom = dedupe(buckets.hospitalRoom);
  buckets.procedureCharges = dedupe(buckets.procedureCharges);
  buckets.implantsConsumables = dedupe(buckets.implantsConsumables);
  buckets.diagnostics = dedupe(buckets.diagnostics);
  buckets.medicines = dedupe(buckets.medicines);
  buckets.otherInclusions = dedupe(buckets.otherInclusions);
  buckets.exclusions = dedupe(buckets.exclusions);

  const hasAny = Object.values(buckets).some((arr) => arr.length > 0);
  return hasAny ? buckets : null;
}

function StaticComparisonPanel({
  heading,
  entry,
  treatmentLabel,
  registerUrl,
  isDestination = false,
}: {
  heading: string;
  entry: CostBenchmarkEntry;
  treatmentLabel: string;
  registerUrl: string;
  isDestination?: boolean;
}) {
  const hasBenchmark =
    entry.verificationStatus === "Verified Public Source" &&
    entry.minPrice !== null &&
    entry.maxPrice !== null &&
    entry.currency !== null;

  return (
    <div className={`compare-card cost-panel ${isDestination ? "india" : ""}`}>
      <div className="compare-card-top">
        <small>{heading}</small>
        <Status tone={hasBenchmark ? "orange" : "grey"}>
          {hasBenchmark ? "Limited evidence" : "Insufficient data"}
        </Status>
      </div>
      <h3>{entry.country}</h3>
      <span className="live-treatment-label">{treatmentLabel}</span>

      {hasBenchmark ? (
        <>
          <span className="estimated-range-label">{INDICATIVE_RANGE_LABEL}</span>
          <strong>
            {formatMoney(entry.minPrice!, entry.currency!)}–
            {formatMoney(entry.maxPrice!, entry.currency!)}
          </strong>
          <span>
            Currency: {entry.currency} · Limited evidence (1 reference source) · Last updated{" "}
            {entry.dateAccessed}
          </span>
          <div className="bar">
            <i style={{ width: "100%" }} />
          </div>
          <div className="benchmark-details">
            <p>
              <b>Scope & inclusions:</b> {entry.pricingScope} — {entry.inclusionNotes}
            </p>
            <p>
              <b>Exclusions:</b> {entry.exclusionNotes}
            </p>
            <p>
              <b>Reference source (not a guaranteed hospital quotation):</b>{" "}
              {entry.sourceUrl ? (
                <a href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {entry.sourceName} <ExternalLink size={12} />
                </a>
              ) : (
                entry.sourceName
              )}
            </p>
          </div>
        </>
      ) : (
        <div className="unavailable-box">
          <strong>{INSUFFICIENT_EVIDENCE_MESSAGE}</strong>
          <p>{entry.inclusionNotes}</p>
          <small>
            <b>Scope checked:</b> {entry.pricingScope}
          </small>
          <div className="unavailable-cta">
            <Button to={registerUrl} variant="secondary">
              Request a Personalised Estimate
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LiveCountryPanel({
  heading,
  side,
  treatmentName,
  researchDate,
  registerUrl,
  isDestination = false,
}: {
  heading: string;
  side: LiveCountrySide;
  treatmentName: string;
  researchDate: string;
  registerUrl: string;
  isDestination?: boolean;
}) {
  const hasEstimate =
    side.status === "estimated" &&
    side.minimum !== null &&
    side.currency !== null &&
    side.usefulSourcesCount > 0;
  const conf = getConfidenceText(side.confidence);
  const allInclusions = [...new Set(side.sources.flatMap((s) => s.inclusions || []))].slice(0, 6);

  const isSingleReferenceValue =
    side.maximum === null || side.maximum === side.minimum;
  const maxForDisplay = side.maximum ?? side.minimum;

  return (
    <div className={`compare-card cost-panel ${isDestination ? "india" : ""}`}>
      <div className="compare-card-top">
        <small>{heading}</small>
        <Status tone={conf.tone}>{conf.label}</Status>
      </div>
      <h3>{side.country}</h3>
      <span className="live-treatment-label">{treatmentName}</span>

      {hasEstimate ? (
        <>
          <span className="estimated-range-label">{INDICATIVE_RANGE_LABEL}</span>
          <strong>
            {formatMoney(side.minimum!, side.currency!)}
            {maxForDisplay !== null && maxForDisplay !== side.minimum
              ? `–${formatMoney(maxForDisplay, side.currency!)}`
              : ""}
          </strong>
          <span>
            Currency: {side.currency} · {conf.label} ({side.usefulSourcesCount}{" "}
            {side.usefulSourcesCount === 1 ? "source" : "sources"}) · Last updated:{" "}
            {researchDate.slice(0, 10)}
          </span>
          {isSingleReferenceValue && (
            <div className="source-exact-clarifier">
              Published reference figure used for this estimate — not a guaranteed amount payable
              by the patient.
            </div>
          )}
          {side.convertedToHomeCurrency ? (
            <div className="fx-converted-line">
              Converted estimate:{" "}
              <b>
                {formatMoney(
                  side.convertedToHomeCurrency.minimum,
                  side.convertedToHomeCurrency.currency,
                )}
                {side.convertedToHomeCurrency.maximum !== side.convertedToHomeCurrency.minimum
                  ? `–${formatMoney(side.convertedToHomeCurrency.maximum, side.convertedToHomeCurrency.currency)}`
                  : ""}{" "}
                {side.convertedToHomeCurrency.currency}
              </b>{" "}
              <small>
                (FX {side.convertedToHomeCurrency.fxRate.toFixed(4)} via{" "}
                {side.convertedToHomeCurrency.fxSourceName},{" "}
                {side.convertedToHomeCurrency.fxAsOfDate})
              </small>
            </div>
          ) : (
            isDestination && (
              <div className="fx-converted-line muted">
                Displayed in original published reference currency ({side.currency}). Verified
                currency conversion unavailable or not needed.
              </div>
            )
          )}
          <div className="bar">
            <i style={{ width: "100%" }} />
          </div>
          <div className="benchmark-details">
            <p>
              <b>Scope:</b> {side.pricingScope}
            </p>
            {allInclusions.length > 0 && (
              <p>
                <b>Inclusions noted:</b> {allInclusions.join("; ")}
              </p>
            )}
            <p>
              <b>Evidence confidence:</b> {conf.label} — {conf.detail}.
              {side.estimationNotes[0] ? ` ${side.estimationNotes[0]}` : ""}
            </p>
            <p>
              <b>Source links ({side.sources.length}):</b>{" "}
              {side.sources.map((s, idx) => (
                <span key={s.url + idx}>
                  {idx > 0 ? ", " : ""}
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.sourceName} <ExternalLink size={12} />
                  </a>
                </span>
              ))}
            </p>
          </div>
        </>
      ) : (
        <div className="unavailable-box">
          <strong>{INSUFFICIENT_EVIDENCE_MESSAGE}</strong>
          <p>{side.unavailableReason || "No credible published reference sources were found."}</p>
          <small>
            <b>Evidence status:</b> {conf.label} ({conf.detail}). Last updated:{" "}
            {researchDate.slice(0, 10)}.
          </small>
          <div className="unavailable-cta">
            <Button to={registerUrl} variant="secondary">
              Request a Personalised Estimate
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CostComparisonWidget({
  defaultTreatmentId,
  defaultTreatmentName,
  conditionName = "",
  heading = "Compare Estimated Treatment Costs Across Countries",
  showPageIntroCopy = false,
}: {
  defaultTreatmentId?: string;
  defaultTreatmentName?: string;
  conditionName?: string;
  heading?: string;
  showPageIntroCopy?: boolean;
}) {
  const isStandaloneComparisonPage =
    showPageIntroCopy && !defaultTreatmentName && !defaultTreatmentId;

  const initialComparison = useMemo(() => {
    const matchedLabel = defaultTreatmentId
      ? comparisonTreatmentOptions.find((t) => t.id === defaultTreatmentId)?.label
      : undefined;
    const browserSearch =
      isStandaloneComparisonPage && typeof window !== "undefined" ? window.location.search : "";
    const browserSnapshot =
      isStandaloneComparisonPage && typeof window !== "undefined"
        ? ((window.history.state as {
            caregoComparison?: SavedComparisonSnapshot<LiveResearchResponse>;
          } | null)?.caregoComparison ?? null)
        : null;

    return resolveInitialComparisonState<LiveResearchResponse>({
      defaultTreatmentName,
      defaultTreatmentLabel: matchedLabel,
      search: browserSearch,
      historySnapshot: browserSnapshot,
    });
  }, [defaultTreatmentId, defaultTreatmentName, isStandaloneComparisonPage]);

  const [countries, setCountries] = useState<CountryDirectoryItem[]>(WORLD_COUNTRIES);
  const [countriesLoading, setCountriesLoading] = useState<boolean>(false);
  const [countriesError, setCountriesError] = useState<string | null>(null);

  const [departments, setDepartments] = useState<MedicalDepartment[]>(SEED_DEPARTMENTS);
  const [catalogueEntries, setCatalogueEntries] =
    useState<TreatmentCatalogueEntry[]>(SEED_TREATMENTS);
  const [catalogueLoading, setCatalogueLoading] = useState<boolean>(false);

  const initialMatchedDept = findDepartmentByInput(
    SEED_DEPARTMENTS,
    initialComparison.departmentId || initialComparison.departmentName,
  );
  const [departmentInput, setDepartmentInput] = useState<string>(initialMatchedDept?.name || "");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>(
    initialMatchedDept?.departmentId || initialComparison.departmentId || "",
  );
  const [universalSearchMode, setUniversalSearchMode] = useState<boolean>(
    Boolean(initialComparison.treatmentQuery && !initialMatchedDept),
  );

  const [homeCountry, setHomeCountry] = useState<string>(initialComparison.homeCountry);
  const [destinationCountry, setDestinationCountry] = useState<string>(
    initialComparison.destinationCountry,
  );
  const [currencyOverride, setCurrencyOverride] = useState<string>(initialComparison.currency);
  const [treatmentQuery, setTreatmentQuery] = useState<string>(initialComparison.treatmentQuery);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uiState, setUiState] = useState<UiState>(() =>
    initialComparison.restoredResults
      ? { kind: "results", data: initialComparison.restoredResults }
      : { kind: "idle" },
  );
  const [loadingStageIndex, setLoadingStageIndex] = useState<number>(0);
  const prevHomeCodeRef = useRef<string>(
    findCountry(WORLD_COUNTRIES, initialComparison.homeCountry)?.cca2 || "GB",
  );
  const isExplicitTreatmentPage = Boolean(defaultTreatmentName || defaultTreatmentId);

  useEffect(() => {
    if (!isStandaloneComparisonPage || typeof window === "undefined") return;
    const handlePopState = () => {
      const next = resolveInitialComparisonState<LiveResearchResponse>({
        search: window.location.search,
        historySnapshot:
          (window.history.state as {
            caregoComparison?: SavedComparisonSnapshot<LiveResearchResponse>;
          } | null)?.caregoComparison ?? null,
      });
      const resolvedHome = findCountry(countries, next.homeCountry);
      const resolvedDept = findDepartmentByInput(
        departments,
        next.departmentId || next.departmentName,
      );
      if (resolvedHome) prevHomeCodeRef.current = resolvedHome.cca2;
      setHomeCountry(next.homeCountry);
      setDestinationCountry(next.destinationCountry);
      setCurrencyOverride(next.currency);
      setSelectedDepartmentId(resolvedDept?.departmentId || next.departmentId || "");
      setDepartmentInput(resolvedDept?.name || "");
      setTreatmentQuery(next.treatmentQuery);
      setUniversalSearchMode(Boolean(next.treatmentQuery && !resolvedDept));
      setValidationError(null);
      setUiState(
        next.restoredResults ? { kind: "results", data: next.restoredResults } : { kind: "idle" },
      );
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [countries, departments, isStandaloneComparisonPage]);

  useEffect(() => {
    let active = true;
    setCountriesLoading(true);
    setCountriesError(null);
    fetch("/api/countries")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { countries?: Array<Partial<CountryDirectoryItem>> } | null) => {
        if (!active) return;
        if (data?.countries && data.countries.length > 0) {
          setCountries(mergeCountries(WORLD_COUNTRIES, data.countries));
        }
      })
      .catch(() => {
        if (active && WORLD_COUNTRIES.length === 0) {
          setCountriesError("Unable to load countries.");
        }
      })
      .finally(() => {
        if (active) setCountriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setCatalogueLoading(true);
    Promise.all([
      fetch("/api/departments").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/treatment-catalogue?limit=500").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([deptData, catData]) => {
        if (!active) return;
        const remoteDepts = (deptData as { departments?: MedicalDepartment[] } | null)?.departments;
        const remoteEntries = (catData as { entries?: TreatmentCatalogueEntry[] } | null)?.entries;
        if (remoteDepts && remoteDepts.length > 0) {
          setDepartments(remoteDepts);
        }
        if (remoteEntries && remoteEntries.length > 0) {
          setCatalogueEntries(remoteEntries);
        }
      })
      .catch(() => {
        // Seeded catalogue remains available
      })
      .finally(() => {
        if (active) setCatalogueLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!defaultTreatmentName && !defaultTreatmentId) return;
    const matched = comparisonTreatmentOptions.find((t) => t.id === defaultTreatmentId);
    setTreatmentQuery(defaultTreatmentName || matched?.label || "");
    setValidationError(null);
    setUiState({ kind: "idle" });
  }, [defaultTreatmentId, defaultTreatmentName]);

  useEffect(() => {
    if (uiState.kind !== "loading") {
      setLoadingStageIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStageIndex((prev) => (prev + 1) % PROGRESS_STAGES.length);
    }, 2800);
    return () => clearInterval(timer);
  }, [uiState.kind]);

  const matchedHome = useMemo(() => findCountry(countries, homeCountry), [countries, homeCountry]);
  const matchedDestination = useMemo(
    () => findCountry(countries, destinationCountry),
    [countries, destinationCountry],
  );
  const selectedDepartment = useMemo(
    () =>
      departments.find((d) => d.departmentId === selectedDepartmentId) ||
      findDepartmentByInput(departments, departmentInput) ||
      null,
    [departments, selectedDepartmentId, departmentInput],
  );

  useEffect(() => {
    if (matchedHome && matchedHome.cca2 !== prevHomeCodeRef.current) {
      prevHomeCodeRef.current = matchedHome.cca2;
      setCurrencyOverride(matchedHome.currencyCode);
    }
  }, [matchedHome]);

  const countryOptions: ComboboxOption[] = useMemo(
    () =>
      countries.map((c) => ({
        value: c.countryName,
        prefix: c.flag,
        subtitle: `${c.cca2} · ${c.cca3}`,
        badge: c.currencyCode,
        aliases: c.aliases,
      })),
    [countries],
  );

  const departmentOptions: ComboboxOption[] = useMemo(
    () =>
      departments.map((d) => ({
        value: d.name,
        prefixNode: <DepartmentIcon iconName={d.iconName} size={16} />,
        subtitle: d.shortDescription,
        badge:
          typeof d.treatmentCount === "number" && d.treatmentCount > 0
            ? `${d.treatmentCount}`
            : undefined,
        aliases: [d.departmentId, d.shortDescription],
      })),
    [departments],
  );

  const scopedCatalogueEntries = useMemo(
    () =>
      searchCatalogueEntries(catalogueEntries, {
        departmentId: selectedDepartment?.departmentId || undefined,
        limit: 250,
      }),
    [catalogueEntries, selectedDepartment],
  );

  const treatmentOptions: ComboboxOption[] = useMemo(
    () =>
      scopedCatalogueEntries.map((entry) => ({
        value: entry.treatmentName,
        subtitle: entry.description,
        badge: entry.category,
        aliases: [
          ...entry.synonyms,
          entry.category,
          entry.procedureType || "",
          entry.departmentName || "",
        ].filter(Boolean),
      })),
    [scopedCatalogueEntries],
  );

  const matchedCatalogueEntry = useMemo(
    () =>
      resolveSelectedCatalogueEntry(
        catalogueEntries,
        treatmentQuery,
        selectedDepartment?.departmentId,
      ),
    [catalogueEntries, treatmentQuery, selectedDepartment],
  );

  const liveFilteredCatalogueMatches = useMemo(() => {
    if (!treatmentQuery.trim()) return scopedCatalogueEntries;
    return searchCatalogueEntries(catalogueEntries, {
      departmentId: selectedDepartment?.departmentId || undefined,
      query: treatmentQuery,
      limit: 20,
    });
  }, [catalogueEntries, selectedDepartment, scopedCatalogueEntries, treatmentQuery]);

  const crossDepartmentMatch = useMemo(
    () =>
      findCrossDepartmentMatch(
        catalogueEntries,
        treatmentQuery,
        selectedDepartment?.departmentId,
      ),
    [catalogueEntries, treatmentQuery, selectedDepartment],
  );

  const isCustomTreatmentQuery =
    treatmentQuery.trim().length > 0 && !matchedCatalogueEntry;

  const currencyOptions: ComboboxOption[] = useMemo(() => {
    const map = new Map<string, ComboboxOption>();
    ALL_ISO_CURRENCIES.forEach((c) => {
      map.set(c.code, {
        value: c.code,
        subtitle: c.countriesLabel ? `${c.name} (${c.countriesLabel})` : c.name,
        badge: c.code,
      });
    });
    countries.forEach((c) => {
      if (c.currencyCode && !map.has(c.currencyCode)) {
        map.set(c.currencyCode, {
          value: c.currencyCode,
          subtitle: `${c.currencyName || c.countryName} currency`,
          badge: c.currencyCode,
        });
      }
    });
    return [...map.values()];
  }, [countries]);

  const matchedOption = comparisonTreatmentOptions.find(
    (opt) => opt.label.toLowerCase() === treatmentQuery.trim().toLowerCase(),
  );
  const staticHome = getCostEntry(
    matchedHome?.countryName || homeCountry,
    matchedOption?.id || defaultTreatmentId || "",
  );
  const staticDest = getCostEntry(
    matchedDestination?.countryName || destinationCountry.trim() || "India",
    matchedOption?.id || defaultTreatmentId || "",
  );

  const registerUrl = `/register?treatment=${encodeURIComponent(
    treatmentQuery.trim() || "Treatment Consultation",
  )}&home=${encodeURIComponent(matchedHome?.countryName || homeCountry)}&destination=${encodeURIComponent(
    matchedDestination?.countryName || destinationCountry.trim() || "India",
  )}`;

  function handleResetComparison() {
    setSelectedDepartmentId("");
    setDepartmentInput("");
    setUniversalSearchMode(false);
    setTreatmentQuery("");
    setValidationError(null);
    setUiState({ kind: "idle" });
    if (isStandaloneComparisonPage && typeof window !== "undefined") {
      const nextState = { ...(window.history.state || {}) };
      delete (nextState as Record<string, unknown>).caregoComparison;
      window.history.replaceState(nextState, "", window.location.pathname);
    }
  }

  async function runLiveResearch(
    forceRefresh = false,
    overrideTreatment?: string,
    overrideSelection?: {
      homeCountry?: string;
      homeCountryCode?: string;
      destinationCountry?: string;
      destinationCountryCode?: string;
      currency?: string;
    },
  ) {
    const rawTreatment = overrideTreatment ?? treatmentQuery;
    const treatmentValidationErr = validateTreatmentQuery(rawTreatment);
    if (treatmentValidationErr) {
      setValidationError(treatmentValidationErr);
      return;
    }
    setValidationError(null);

    const queryTreatment = rawTreatment.trim();
    if (overrideTreatment) {
      setTreatmentQuery(overrideTreatment);
    }

    const activeHomeName = (overrideSelection?.homeCountry ?? matchedHome?.countryName ?? homeCountry).trim();
    const activeHomeCode = overrideSelection?.homeCountryCode ?? matchedHome?.cca2;
    const activeDestName = (
      overrideSelection?.destinationCountry ??
      matchedDestination?.countryName ??
      (destinationCountry.trim() || "India")
    ).trim();
    const activeDestCode = overrideSelection?.destinationCountryCode ?? matchedDestination?.cca2;
    const cleanCurrency = (overrideSelection?.currency ?? currencyOverride).trim().toUpperCase();
    const matchedEntry = resolveSelectedCatalogueEntry(
      catalogueEntries,
      queryTreatment,
      selectedDepartment?.departmentId,
    );

    if (!activeHomeName) {
      setUiState({
        kind: "invalid",
        message: "Please select a home country before comparing treatment costs.",
      });
      return;
    }

    setUiState({ kind: "loading" });

    try {
      const response = await fetch("/api/cost-comparison/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          treatment: queryTreatment,
          condition: conditionName,
          ...(selectedDepartment
            ? {
                departmentId: selectedDepartment.departmentId,
                departmentName: selectedDepartment.name,
              }
            : {}),
          ...(matchedEntry ? { treatmentId: matchedEntry.treatmentId } : {}),
          isCustomQuery: !matchedEntry,
          homeCountry: activeHomeName,
          ...(activeHomeCode ? { homeCountryCode: activeHomeCode } : {}),
          destinationCountry: activeDestName,
          ...(activeDestCode ? { destinationCountryCode: activeDestCode } : {}),
          ...(cleanCurrency.length >= 3 ? { currency: cleanCurrency } : {}),
          forceRefresh,
        }),
      });

      const payload = (await response.json()) as Record<string, unknown>;

      if (response.status === 400) {
        setUiState({
          kind: "invalid",
          message: String(payload.error || "Please check your country, currency, or treatment entry."),
        });
        return;
      }
      if (response.status === 429) {
        setUiState({
          kind: "rate_limited",
          message: "Our cost estimation service is temporarily busy. Please try again shortly.",
        });
        return;
      }
      if (!response.ok) {
        setUiState({
          kind:
            payload.code === "groq_not_configured" || response.status === 503
              ? "not_configured"
              : "api_error",
          message: "Live cost estimation is temporarily unavailable.",
        });
        return;
      }

      const data = payload as unknown as LiveResearchResponse;
      setUiState({
        kind: "results",
        data,
      });

      if (isStandaloneComparisonPage && typeof window !== "undefined") {
        const params = new URLSearchParams();
        if (selectedDepartment) params.set("dept", selectedDepartment.departmentId);
        params.set("treatment", queryTreatment);
        params.set("home", activeHomeName);
        params.set("dest", activeDestName);
        if (cleanCurrency) params.set("currency", cleanCurrency);
        const nextUrl = `${window.location.pathname}?${params.toString()}`;
        const snapshot: SavedComparisonSnapshot<LiveResearchResponse> = {
          departmentId: selectedDepartment?.departmentId || "",
          departmentName: selectedDepartment?.name || "",
          treatmentQuery: queryTreatment,
          homeCountry: activeHomeName,
          destinationCountry: activeDestName,
          currency: cleanCurrency || data.comparison.homeCountry.currency || currencyOverride,
          results: data,
          savedAt: new Date().toISOString(),
        };
        const nextHistoryState = {
          ...(window.history.state || {}),
          caregoComparison: snapshot,
        };
        if (window.location.search === `?${params.toString()}`) {
          window.history.replaceState(nextHistoryState, "", nextUrl);
        } else {
          window.history.pushState(nextHistoryState, "", nextUrl);
        }
      }
    } catch {
      setUiState({
        kind: "api_error",
        message: "Live cost estimation is temporarily unavailable.",
      });
    }
  }

  const hasMatchingResults =
    uiState.kind === "results" &&
    doesResultMatchSelection(
      {
        submittedQuery: uiState.data.treatment.submittedQuery,
        normalizedName: uiState.data.treatment.name,
        homeCountry: uiState.data.comparison.homeCountry.country,
        destinationCountry: uiState.data.comparison.destinationCountry.country,
        homeCurrency: uiState.data.comparison.homeCountry.currency || currencyOverride,
      },
      {
        treatmentQuery,
        homeCountry: matchedHome?.countryName || homeCountry,
        destinationCountry: matchedDestination?.countryName || destinationCountry || "India",
        currency: currencyOverride,
      },
    );

  const allLiveSources =
    hasMatchingResults && uiState.kind === "results"
      ? [
          ...uiState.data.comparison.homeCountry.sources,
          ...uiState.data.comparison.destinationCountry.sources,
        ]
      : [];

  const observedBreakdown =
    hasMatchingResults && uiState.kind === "results"
      ? extractObservedBreakdown(allLiveSources)
      : null;

  return (
    <div id="cost-comparison" className="cost-widget">
      {!showPageIntroCopy && (
        <div className="section-title">
          <span className="eyebrow">Indicative cost comparison</span>
          <h2>{heading}</h2>
          <p>
            Search any disease, condition, or procedure across any two countries to view indicative
            cost estimates, published sources, and scope comparability.
          </p>
        </div>
      )}

      <div className="cost-form-surface">
        <div className="comparison-controls three-cols">
          <SearchCombobox
            id="cost-home-country"
            name="cost-home-country-lookup"
            label="Home country"
            value={homeCountry}
            placeholder="Search any country (e.g. India, UK, US, UAE, Japan)"
            options={countryOptions}
            icon={<Globe size={17} />}
            selectedPrefix={matchedHome?.flag}
            allowFreeText={false}
            loading={countriesLoading}
            loadingText="Loading worldwide countries..."
            error={countriesError}
            clearLabel="Clear home country"
            onChange={(val) => {
              setHomeCountry(val);
              setUiState({ kind: "idle" });
            }}
            onSelect={(val) => {
              const selected = findCountry(countries, val);
              const nextHome = selected?.countryName || val;
              const nextCurrency = selected?.currencyCode || currencyOverride;
              const hadResults = uiState.kind === "results";
              if (selected) {
                prevHomeCodeRef.current = selected.cca2;
                setCurrencyOverride(selected.currencyCode);
              }
              setHomeCountry(nextHome);
              setUiState({ kind: "idle" });
              if (hadResults && treatmentQuery.trim()) {
                void runLiveResearch(false, undefined, {
                  homeCountry: nextHome,
                  homeCountryCode: selected?.cca2,
                  currency: nextCurrency,
                });
              }
            }}
          />

          <SearchCombobox
            id="cost-destination-country"
            name="cost-destination-country-lookup"
            label="Destination country (default: India)"
            value={destinationCountry}
            placeholder="India (default) or search any country"
            options={countryOptions}
            icon={<MapPin size={17} />}
            selectedPrefix={matchedDestination?.flag}
            allowFreeText={false}
            loading={countriesLoading}
            loadingText="Loading worldwide countries..."
            error={countriesError}
            clearLabel="Clear destination country"
            onChange={(val) => {
              setDestinationCountry(val);
              setUiState({ kind: "idle" });
            }}
            onSelect={(val) => {
              const selected = findCountry(countries, val);
              const nextDest = selected?.countryName || val;
              const hadResults = uiState.kind === "results";
              setDestinationCountry(nextDest);
              setUiState({ kind: "idle" });
              if (hadResults && treatmentQuery.trim()) {
                void runLiveResearch(false, undefined, {
                  destinationCountry: nextDest,
                  destinationCountryCode: selected?.cca2,
                });
              }
            }}
          />

          <SearchCombobox
            id="cost-preferred-currency"
            name="cost-currency-lookup"
            label="Preferred currency"
            value={currencyOverride}
            placeholder={matchedHome?.currencyCode || "USD"}
            options={currencyOptions}
            icon={<Coins size={17} />}
            allowFreeText
            clearLabel="Clear currency"
            onChange={(val) => {
              setCurrencyOverride(val.toUpperCase().slice(0, 6));
              setUiState({ kind: "idle" });
            }}
            onSelect={(val) => {
              setCurrencyOverride(val);
              setUiState({ kind: "idle" });
            }}
          />
        </div>

        <div className="discovery-step-panel">
          {!selectedDepartment && !universalSearchMode && !isExplicitTreatmentPage && (
            <div className="discovery-prompt-banner">
              <div>
                <strong>{DEPARTMENT_DISCOVERY_PROMPT}</strong>
                <p>{DEPARTMENT_DISCOVERY_INTRO}</p>
              </div>
            </div>
          )}

          <div
            className={`discovery-selectors ${
              selectedDepartment || universalSearchMode || treatmentQuery.trim() || isExplicitTreatmentPage
                ? "two-step-active"
                : ""
            }`}
          >
            <SearchCombobox
              id="cost-medical-department"
              name="cost-department-lookup"
              label="Step 1: Select Medical Department"
              value={departmentInput}
              placeholder="Search 24 medical departments (e.g. Cardiology, Orthopaedics, Fertility)..."
              options={departmentOptions}
              icon={<Stethoscope size={17} />}
              selectedPrefixNode={
                selectedDepartment ? (
                  <DepartmentIcon iconName={selectedDepartment.iconName} size={16} />
                ) : undefined
              }
              allowFreeText={false}
              loading={catalogueLoading}
              loadingText="Loading medical departments..."
              clearLabel="Clear medical department"
              onChange={(val) => {
                setDepartmentInput(val);
                const exactDept = findDepartmentByInput(departments, val);
                setSelectedDepartmentId(exactDept?.departmentId || "");
                setValidationError(null);
                setUiState({ kind: "idle" });
              }}
              onSelect={(val) => {
                const selectedDept = findDepartmentByInput(departments, val);
                setDepartmentInput(selectedDept?.name || val);
                setSelectedDepartmentId(selectedDept?.departmentId || "");
                setUniversalSearchMode(false);
                setValidationError(null);
                setUiState({ kind: "idle" });
              }}
            />

            {(selectedDepartment ||
              universalSearchMode ||
              treatmentQuery.trim() ||
              isExplicitTreatmentPage) && (
              <SearchCombobox
                id="cost-treatment-query"
                name="cost-treatment-lookup"
                label={
                  selectedDepartment
                    ? `Step 2: Treatment, Condition, or Procedure (${selectedDepartment.name})`
                    : "Step 2: Treatment, Condition, or Procedure (All Specialties)"
                }
                value={treatmentQuery}
                placeholder={TREATMENT_SEARCH_PLACEHOLDER}
                options={treatmentOptions}
                icon={<Search size={17} />}
                allowFreeText
                loading={catalogueLoading}
                loadingText="Loading treatment catalogue..."
                emptyText={CUSTOM_TREATMENT_LISTBOX_MESSAGE}
                clearLabel="Clear treatment query"
                onChange={(val) => {
                  setTreatmentQuery(val);
                  setValidationError(null);
                  setUiState({ kind: "idle" });
                }}
                onSelect={(val) => {
                  setTreatmentQuery(val);
                  setValidationError(null);
                  setUiState({ kind: "idle" });
                }}
              />
            )}
          </div>

          {!selectedDepartment && !universalSearchMode && !treatmentQuery.trim() && (
            <div className="dept-quick-picks" aria-label="Popular medical departments">
              <span className="popular-searches-label">Common specialties</span>
              {[
                "cardiology-cardiac-surgery",
                "orthopaedics",
                "oncology",
                "neurology-neurosurgery",
                "fertility-reproductive-medicine",
                "dentistry",
                "other-not-sure",
              ]
                .map((id) => departments.find((d) => d.departmentId === id))
                .filter((d): d is MedicalDepartment => Boolean(d))
                .map((dept) => (
                  <button
                    key={dept.departmentId}
                    type="button"
                    className="popular-search-chip dept-chip"
                    onClick={() => {
                      setSelectedDepartmentId(dept.departmentId);
                      setDepartmentInput(dept.name);
                      setUniversalSearchMode(false);
                      setValidationError(null);
                      setUiState({ kind: "idle" });
                    }}
                  >
                    <DepartmentIcon iconName={dept.iconName} size={13} />
                    <span>{dept.name}</span>
                  </button>
                ))}
              <button
                type="button"
                className="universal-search-link"
                onClick={() => {
                  setUniversalSearchMode(true);
                  setValidationError(null);
                }}
              >
                Or search any condition or treatment directly
              </button>
            </div>
          )}

          {(selectedDepartment || universalSearchMode) && (
            <div className="popular-searches-row" aria-label="Suggested treatments for selected department">
              <span className="popular-searches-label">
                {selectedDepartment
                  ? `${selectedDepartment.name} suggestions`
                  : "Suggested treatments"}
              </span>
              {scopedCatalogueEntries.slice(0, 6).map((entry) => {
                const isActive =
                  treatmentQuery.trim().toLowerCase() === entry.treatmentName.toLowerCase();
                return (
                  <button
                    key={entry.treatmentId}
                    type="button"
                    className={`popular-search-chip ${isActive ? "active" : ""}`}
                    onClick={() => {
                      setTreatmentQuery(entry.treatmentName);
                      setValidationError(null);
                      setUiState({ kind: "idle" });
                    }}
                  >
                    {entry.treatmentName}
                  </button>
                );
              })}
            </div>
          )}

          {crossDepartmentMatch && selectedDepartment && (
            <div className="cost-info-hint" role="status">
              <Info size={15} />
              <span>
                <b>{crossDepartmentMatch.treatmentName}</b> is listed under{" "}
                <b>{crossDepartmentMatch.departmentName}</b>. You can review that department or
                continue searching your entry as-is.
              </span>
              <button
                type="button"
                className="popular-search-chip active"
                onClick={() => {
                  const targetDept = departments.find(
                    (d) => d.departmentId === crossDepartmentMatch.departmentId,
                  );
                  if (targetDept) {
                    setSelectedDepartmentId(targetDept.departmentId);
                    setDepartmentInput(targetDept.name);
                    setUiState({ kind: "idle" });
                  }
                }}
              >
                Switch to {crossDepartmentMatch.departmentName}
              </button>
            </div>
          )}

          {!crossDepartmentMatch &&
            isCustomTreatmentQuery &&
            liveFilteredCatalogueMatches.length === 0 && (
              <div className="cost-info-hint" role="status">
                <Info size={15} />
                <span>{CUSTOM_TREATMENT_HELPER_MESSAGE}</span>
              </div>
            )}

          {validationError && (
            <div className="cost-validation-message" role="alert">
              <AlertCircle size={16} />
              <span>{validationError}</span>
            </div>
          )}
        </div>

        <div className="research-action-bar">
          <div className="research-action-copy">
            <strong>Indicative Cost Estimation</strong>
            <small>
              {treatmentQuery.trim() ? (
                <>
                  {selectedDepartment ? (
                    <>
                      Department: <b>{selectedDepartment.name}</b> ·{" "}
                    </>
                  ) : null}
                  Query: <b>{treatmentQuery.trim()}</b> (
                  {matchedHome
                    ? `${matchedHome.flag} ${matchedHome.countryName}`
                    : homeCountry || "Select home country"}{" "}
                  →{" "}
                  {matchedDestination
                    ? `${matchedDestination.flag} ${matchedDestination.countryName}`
                    : destinationCountry.trim() || "India"}
                  ). Currency conversion reflects exchange rates only, not confirmed hospital charges.
                </>
              ) : (
                <>
                  {selectedDepartment
                    ? `Exploring ${selectedDepartment.name} · `
                    : "Step 1: Select a department or use universal search · "}
                  Countries:{" "}
                  {matchedHome
                    ? `${matchedHome.flag} ${matchedHome.countryName}`
                    : homeCountry || "Select home country"}{" "}
                  →{" "}
                  {matchedDestination
                    ? `${matchedDestination.flag} ${matchedDestination.countryName}`
                    : destinationCountry.trim() || "India"}
                  . Currency conversion reflects exchange rates only, not confirmed hospital charges.
                </>
              )}
            </small>
          </div>
          <div className="research-action-buttons">
            <Button
              onClick={() => runLiveResearch(false)}
              loading={uiState.kind === "loading"}
              disabled={uiState.kind === "loading"}
            >
              <Search size={16} />
              {uiState.kind === "loading"
                ? "Estimating treatment costs..."
                : COST_ESTIMATE_ACTION_LABEL}
            </Button>
            {hasMatchingResults && (
              <Button variant="secondary" onClick={() => runLiveResearch(true)}>
                <RefreshCw size={15} /> Refresh Estimate
              </Button>
            )}
            {(selectedDepartment ||
              departmentInput.trim() ||
              treatmentQuery.trim() ||
              universalSearchMode ||
              uiState.kind !== "idle" ||
              validationError) && (
              <Button variant="secondary" onClick={handleResetComparison}>
                <RotateCcw size={15} /> Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="cost-estimate-notice" role="note" aria-label="Estimate notice">
        <ShieldCheck size={17} />
        <span>{COST_ESTIMATE_VISIBLE_NOTICE}</span>
      </div>

      {uiState.kind === "loading" && (
        <div className="demo-banner loading-banner" role="status" aria-live="polite">
          <LoaderCircle className="spin" size={18} />
          <span>
            <strong>Preparing indicative cost estimates...</strong>{" "}
            {PROGRESS_STAGES[loadingStageIndex]}
          </span>
        </div>
      )}

      {(uiState.kind === "invalid" ||
        uiState.kind === "rate_limited" ||
        uiState.kind === "not_configured" ||
        uiState.kind === "api_error") && (
        <div className="demo-banner error-banner" role="alert">
          <AlertCircle size={18} />
          <span>{uiState.message}</span>
        </div>
      )}

      {hasMatchingResults && uiState.kind === "results" ? (
        <>
          <div className="demo-banner">
            <ShieldCheck />
            <span>
              <strong>
                {uiState.data.status === "success"
                  ? "Indicative Cost Estimate Ready"
                  : uiState.data.status === "clarification_required"
                    ? "Procedure Clarification Recommended"
                    : uiState.data.status === "partial"
                      ? "Partial Estimate — Published Reference Data Found for One Country Only"
                      : INSUFFICIENT_EVIDENCE_MESSAGE}
              </strong>{" "}
              · Query preserved: “{uiState.data.treatment.submittedQuery || uiState.data.treatment.name}” ·
              Last updated: {uiState.data.researchDate.slice(0, 10)}
              {uiState.data.cacheInfo?.cached ? " · Cached (24h)" : " · Live reference sources"}
            </span>
          </div>

          {uiState.data.treatment.clarificationNeeded &&
            uiState.data.treatment.clarificationNote && (
              <div className="notice" style={{ marginBottom: "18px" }}>
                <ShieldCheck />
                <div>
                  <p>
                    <strong>Treatment Guidance</strong> — {uiState.data.treatment.clarificationNote}
                  </p>
                  {uiState.data.treatment.clarificationOptions.length > 0 && (
                    <div className="example-chips" style={{ marginTop: "8px" }}>
                      <span>Select a specific procedure:</span>
                      {uiState.data.treatment.clarificationOptions.map((opt) => (
                        <button key={opt} type="button" onClick={() => runLiveResearch(false, opt)}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

          {uiState.data.treatment.pathways.length > 0 && (
            <div className="panel" style={{ marginBottom: "18px" }}>
              <h3>Clinical Treatment Pathways (Estimated Separately)</h3>
              <div className="sources-list">
                {uiState.data.treatment.pathways.map((p) => (
                  <div className="source-row-card" key={p.pathwayName}>
                    <h4>{p.pathwayName}</h4>
                    <small>{p.clinicalScope}</small>
                    {p.homeCountryRange && (
                      <p className="source-meta-line">
                        <b>{uiState.data.comparison.homeCountry.country}:</b> {p.homeCountryRange}
                      </p>
                    )}
                    {p.destinationCountryRange && (
                      <p className="source-meta-line">
                        <b>{uiState.data.comparison.destinationCountry.country}:</b>{" "}
                        {p.destinationCountryRange}
                      </p>
                    )}
                    {p.notes && <p className="source-meta-line">{p.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="compare-grid compare-two-col">
            <LiveCountryPanel
              heading="Estimated Cost in Home Country"
              side={uiState.data.comparison.homeCountry}
              treatmentName={uiState.data.treatment.submittedQuery || uiState.data.treatment.name}
              researchDate={uiState.data.researchDate}
              registerUrl={registerUrl}
            />
            <LiveCountryPanel
              heading={`Estimated Cost in ${uiState.data.comparison.destinationCountry.country}`}
              side={uiState.data.comparison.destinationCountry}
              treatmentName={uiState.data.treatment.submittedQuery || uiState.data.treatment.name}
              researchDate={uiState.data.researchDate}
              registerUrl={registerUrl}
              isDestination
            />
          </div>

          <div className="compare-card savings comparability-summary-panel">
            <div className="comparability-summary-head">
              <div>
                <small>COMPARISON & SCOPE ASSESSMENT</small>
                <h3>
                  {uiState.data.comparability.status === "comparable"
                    ? "Comparable Treatment Scope"
                    : uiState.data.comparability.status === "partially_comparable"
                      ? "Partially Comparable Scope"
                      : uiState.data.comparability.status === "not_comparable"
                        ? "Not Directly Comparable"
                        : "Insufficient Data for Comparison"}
                </h3>
              </div>
              {uiState.data.potentialDifference && uiState.data.potentialSavingsPercentage && (
                <div className="indicative-diff-pill">
                  <span>{POTENTIAL_DIFFERENCE_LABEL}</span>
                  <strong>
                    {formatMoney(
                      uiState.data.potentialDifference.minDifference,
                      uiState.data.potentialDifference.currency,
                    )}
                    –
                    {formatMoney(
                      uiState.data.potentialDifference.maxDifference,
                      uiState.data.potentialDifference.currency,
                    )}{" "}
                    ({uiState.data.potentialSavingsPercentage.minPercent}–
                    {uiState.data.potentialSavingsPercentage.maxPercent}%)
                  </strong>
                  <small>Indicative estimate only, not a guaranteed saving</small>
                </div>
              )}
            </div>

            {!uiState.data.potentialDifference && (
              <p>
                Indicative difference and savings percentages are withheld because both country
                estimates must be available, comparable in scope, and verified in converted
                currencies.
              </p>
            )}
            {uiState.data.potentialDifference?.fxConversion && (
              <p>
                Converted at FX rate {uiState.data.potentialDifference.fxConversion.rate.toFixed(4)}{" "}
                ({uiState.data.potentialDifference.fxConversion.fromCurrency}→
                {uiState.data.potentialDifference.fxConversion.toCurrency}) via{" "}
                {uiState.data.potentialDifference.fxConversion.sourceName} (
                {uiState.data.potentialDifference.fxConversion.asOfDate}).
              </p>
            )}
            <ul className="comparability-notes-list">
              {uiState.data.comparability.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>

          <div className="panel" style={{ marginTop: "20px" }}>
            <h3>Cost Breakdown (Source-Backed Items Only)</h3>
            {observedBreakdown ? (
              <div className="observed-breakdown-grid">
                {observedBreakdown.surgeonFees.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Surgeon & specialist fees</b>
                    <p>{observedBreakdown.surgeonFees.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.hospitalRoom.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Hospital & room charges</b>
                    <p>{observedBreakdown.hospitalRoom.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.procedureCharges.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Procedure charges</b>
                    <p>{observedBreakdown.procedureCharges.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.implantsConsumables.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Implants & consumables</b>
                    <p>{observedBreakdown.implantsConsumables.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.diagnostics.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Diagnostic tests</b>
                    <p>{observedBreakdown.diagnostics.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.medicines.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Medicines</b>
                    <p>{observedBreakdown.medicines.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.otherInclusions.length > 0 && (
                  <div className="breakdown-item-card">
                    <b>Other inclusions</b>
                    <p>{observedBreakdown.otherInclusions.join("; ")}</p>
                  </div>
                )}
                {observedBreakdown.exclusions.length > 0 && (
                  <div className="breakdown-item-card exclusions">
                    <b>Common exclusions noted</b>
                    <p>{observedBreakdown.exclusions.join("; ")}</p>
                  </div>
                )}
              </div>
            ) : (
              <p>
                Published sources for this search reported overall totals without itemised cost
                components. Request a personalised hospital estimate for an itemised breakdown.
              </p>
            )}

            {uiState.data.costFactors.length > 0 && (
              <div style={{ marginTop: "16px" }}>
                <b style={{ fontSize: "13px", color: "var(--ink)" }}>
                  Factors driving final quotation variation:
                </b>
                <ul className="check-list" style={{ marginTop: "8px" }}>
                  {uiState.data.costFactors.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="panel sources-section" style={{ marginTop: "20px" }}>
            <h3>Published Source References ({allLiveSources.length})</h3>
            {allLiveSources.length > 0 ? (
              <div className="sources-list">
                {allLiveSources.map((src, i) => (
                  <div className="source-row-card" key={src.url + i}>
                    <div className="source-row-head">
                      <div>
                        <Status
                          tone={
                            src.country === uiState.data.comparison.destinationCountry.country
                              ? "teal"
                              : "orange"
                          }
                        >
                          {src.country} · {src.sourceTier} · {src.pricingType}
                        </Status>
                        <h4>{src.sourceName}</h4>
                        <small>
                          {src.hospitalOrPublisher}
                          {src.city ? ` · ${src.city}` : ""} · Retrieved {src.dateAccessed}
                          {src.publicationDate ? ` · Published ${src.publicationDate}` : ""}
                        </small>
                      </div>
                      <a
                        className="text-link"
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open source <ExternalLink size={14} />
                      </a>
                    </div>
                    {src.priceMinimum !== null && src.currency && (
                      <p className="source-price-line">
                        <b>
                          {src.priceMaximum !== null && src.priceMaximum !== src.priceMinimum
                            ? "Published reference price range (not a guaranteed patient quote):"
                            : "Published reference price (not a guaranteed patient quote):"}
                        </b>{" "}
                        {formatMoney(src.priceMinimum, src.currency)}
                        {src.priceMaximum !== null && src.priceMaximum !== src.priceMinimum
                          ? `–${formatMoney(src.priceMaximum, src.currency)}`
                          : ""}{" "}
                        {src.currency}
                      </p>
                    )}
                    {src.inclusions.length > 0 && (
                      <p className="source-meta-line">
                        <b>Inclusions:</b> {src.inclusions.join("; ")}
                      </p>
                    )}
                    {src.exclusions.length > 0 && (
                      <p className="source-meta-line">
                        <b>Exclusions:</b> {src.exclusions.join("; ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p>{INSUFFICIENT_EVIDENCE_MESSAGE}</p>
            )}
          </div>
        </>
      ) : uiState.kind === "idle" ? (
        isExplicitTreatmentPage ? (
          <>
            <div className="demo-banner">
              <ShieldCheck />
              <span>
                <strong>Indicative Reference Overview:</strong> Public reference benchmarks are shown
                where reviewed; click <b>{COST_ESTIMATE_ACTION_LABEL}</b> above to search published
                reference information for any country and treatment.
              </span>
            </div>

            <div className="compare-grid compare-two-col">
              <StaticComparisonPanel
                heading="Estimated Cost in Home Country"
                entry={staticHome}
                treatmentLabel={treatmentQuery.trim() || "Selected Treatment"}
                registerUrl={registerUrl}
              />
              <StaticComparisonPanel
                heading={`Estimated Cost in ${matchedDestination?.countryName || destinationCountry.trim() || "India"}`}
                entry={staticDest}
                treatmentLabel={treatmentQuery.trim() || "Selected Treatment"}
                registerUrl={registerUrl}
                isDestination
              />
            </div>
          </>
        ) : (
          <div className="cost-empty-state" role="region" aria-label="Treatment comparison empty state">
            <div className="cost-empty-visual" aria-hidden="true">
              <Search size={26} />
            </div>
            <h3>{EMPTY_COMPARISON_HEADING}</h3>
            <p>{EMPTY_COMPARISON_BODY}</p>
            <p className="cost-empty-context">
              Comparing{" "}
              {matchedHome
                ? `${matchedHome.flag} ${matchedHome.countryName}`
                : homeCountry || "Select home country"}{" "}
              vs{" "}
              {matchedDestination
                ? `${matchedDestination.flag} ${matchedDestination.countryName}`
                : destinationCountry.trim() || "India"}{" "}
              · Display currency: {currencyOverride || matchedHome?.currencyCode || "GBP"}
            </p>
          </div>
        )
      ) : null}

      <div className="panel cost-cta-panel">
        <div className="cost-cta-copy">
          <span className="eyebrow">Personalised quotation request</span>
          <h3>Need a case-specific estimate for {treatmentQuery.trim() || "your treatment"}?</h3>
          <p>
            Online published benchmarks cannot guarantee an exact hospital quotation. More accurate
            hospital-reviewed estimates typically require:
          </p>
          <ul className="cost-cta-checklist">
            <li>
              <CheckCircle2 size={15} /> Specific treatment or surgical procedure details
            </li>
            <li>
              <CheckCircle2 size={15} /> Relevant medical records, imaging, or clinician reports
            </li>
            <li>
              <CheckCircle2 size={15} /> Preferred hospital or Indian city
            </li>
            <li>
              <CheckCircle2 size={15} /> Travel dates, companion, and accommodation needs
            </li>
          </ul>
        </div>
        <div className="cost-cta-action">
          <Button to={registerUrl}>Request a Personalised Estimate</Button>
          <small>
            Final clinical eligibility and quotations must always be confirmed directly with the
            treating hospital.
          </small>
        </div>
      </div>

      <div className="disclaimer">
        <strong>Important estimate disclaimer</strong>
        <p>{SECTION9_DISCLAIMER}</p>
      </div>
    </div>
  );
}
