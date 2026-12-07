import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  GitCompareArrows,
  Info,
  LoaderCircle,
  MessageSquarePlus,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "./ui";
import { fetchCaseWorkspace } from "../lib/medicalCaseFileApi";
import { fetchPatientShortlist, searchPatientHospitals } from "../lib/patientHospitalApi";
import {
  createQuotationRequest,
  decideQuotation,
  fetchMedicalDepartments,
  fetchQuotationWorkspace,
  fetchVerifiedExchangeRateApi,
  getQuotationDownloadUrl,
  searchCatalogueTreatments,
  updateQuotationReview,
} from "../lib/patientQuotationsApi";
import type { PatientCaseWorkspace } from "../types/medicalCaseFile";
import type {
  HospitalDiscoveryRecord,
  PatientShortlistItem,
} from "../types/hospitalDiscovery";
import type {
  DepartmentOption,
  HospitalQuotationItem,
  PatientQuotationWorkspace,
  QuotationLineItemCategory,
  QuotationSectionTab,
  TreatmentOption,
  VerifiedExchangeRate,
} from "../types/patientQuotations";

const SECTION_TABS: Array<{ key: QuotationSectionTab; label: string }> = [
  { key: "all", label: "All Quotations" },
  { key: "awaiting", label: "Awaiting Response" },
  { key: "received", label: "Received" },
  { key: "under_review", label: "Under Review" },
  { key: "accepted", label: "Accepted" },
  { key: "expired_declined", label: "Expired or Declined" },
];

const CURRENCY_OPTIONS = ["ORIGINAL", "USD", "INR", "GBP", "EUR", "AED", "SGD"];

function formatMoney(amount: number, currency: string): string {
  try {
    return `${currency.toUpperCase()} ${amount.toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })}`;
  } catch {
    return `${currency} ${amount}`;
  }
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Not provided";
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

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not specified";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function quotationStatusPill(status: HospitalQuotationItem["status"]) {
  if (status === "ACCEPTED") return { cls: "case-status-pill verified", label: "Accepted" };
  if (status === "UNDER_REVIEW") return { cls: "case-status-pill ready", label: "Under Review" };
  if (status === "RECEIVED") return { cls: "case-status-pill organising", label: "Received" };
  if (status === "EXPIRED") return { cls: "case-status-pill neutral", label: "Expired" };
  return { cls: "case-status-pill neutral", label: "Declined" };
}

function categoryAmountForQuotation(
  q: HospitalQuotationItem,
  category: QuotationLineItemCategory,
): { amount: number; currency: string } | null {
  const matches = q.lineItems.filter((li) => li.category === category);
  if (matches.length === 0) return null;
  const total = matches.reduce((s, x) => s + x.amount, 0);
  return { amount: total, currency: matches[0].currency || q.originalCurrency };
}

export function PatientQuotationsPage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const [workspace, setWorkspace] = useState<PatientQuotationWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<QuotationSectionTab>("all");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Comparison state (2+ received quotations)
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareCurrency, setCompareCurrency] = useState<string>("ORIGINAL");
  const [fxMap, setFxMap] = useState<Record<string, VerifiedExchangeRate>>({});
  const [fxError, setFxError] = useState<string>("");
  const [fxLoading, setFxLoading] = useState<boolean>(false);

  // Quotation Detail Modal state
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);
  const [detailNoteDraft, setDetailNoteDraft] = useState("");
  const [clarificationDraft, setClarificationDraft] = useState("");
  const [detailBusy, setDetailBusy] = useState(false);

  // 8-Step Request Hospital Quotation Modal state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardLoading, setWizardLoading] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [treatmentsList, setTreatmentsList] = useState<TreatmentOption[]>([]);
  const [shortlistHospitals, setShortlistHospitals] = useState<PatientShortlistItem[]>([]);
  const [directorySearchResults, setDirectorySearchResults] = useState<HospitalDiscoveryRecord[]>([]);
  const [directorySearching, setDirectorySearching] = useState(false);
  const [hospSearchTerm, setHospSearchTerm] = useState("");
  const [hospSearchCity, setHospSearchCity] = useState("");
  const [caseWorkspace, setCaseWorkspace] = useState<PatientCaseWorkspace | null>(null);

  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [selectedDeptName, setSelectedDeptName] = useState("");
  const [selectedTreatment, setSelectedTreatment] = useState("");
  const [chosenHospitals, setChosenHospitals] = useState<
    Array<{
      hospitalId: string;
      hospitalName: string;
      hospitalCity?: string | null;
      hospitalState?: string | null;
    }>
  >([]);
  const [includeCaseSummary, setIncludeCaseSummary] = useState(true);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [requestPatientNotes, setRequestPatientNotes] = useState("");
  const [explicitConsentGranted, setExplicitConsentGranted] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [wizardError, setWizardError] = useState("");
  const [submittedRequestSuccess, setSubmittedRequestSuccess] = useState<string | null>(null);

  const refreshWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchQuotationWorkspace();
      setWorkspace(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to load quotation records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const selectedQuotation = useMemo(
    () => workspace?.quotations.find((q) => q.id === selectedQuotationId) || null,
    [workspace, selectedQuotationId],
  );

  useEffect(() => {
    if (selectedQuotation) {
      setDetailNoteDraft(selectedQuotation.patientNotes || "");
      setClarificationDraft(selectedQuotation.clarificationRequestNote || "");
    }
  }, [selectedQuotation]);

  // Fetch verified FX rates only when user picks a comparison target currency other than ORIGINAL
  const comparedQuotations = useMemo(
    () => (workspace?.quotations || []).filter((q) => compareIds.includes(q.id)),
    [workspace, compareIds],
  );

  useEffect(() => {
    if (compareCurrency === "ORIGINAL" || comparedQuotations.length === 0) {
      setFxError("");
      return;
    }
    const distinctFromCurrencies = [
      ...new Set(comparedQuotations.map((q) => q.originalCurrency.toUpperCase())),
    ].filter((c) => c !== compareCurrency);

    if (distinctFromCurrencies.length === 0) {
      setFxError("");
      return;
    }

    let cancelled = false;
    setFxLoading(true);
    setFxError("");
    Promise.all(
      distinctFromCurrencies.map(async (from) => {
        const key = `${from}->${compareCurrency}`;
        if (fxMap[key]) return { key, fx: fxMap[key] };
        const fx = await fetchVerifiedExchangeRateApi(from, compareCurrency);
        return { key, fx };
      }),
    )
      .then((results) => {
        if (cancelled) return;
        setFxMap((prev) => {
          const next = { ...prev };
          for (const r of results) next[r.key] = r.fx;
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFxError(
            "Verified exchange rates are temporarily unavailable; showing original quoted currencies only.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setFxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [compareCurrency, comparedQuotations, fxMap]);

  function convertForComparison(amount: number, fromCurrency: string): string | null {
    if (compareCurrency === "ORIGINAL") return null;
    const from = fromCurrency.toUpperCase();
    if (from === compareCurrency) return formatMoney(amount, compareCurrency);
    const fx = fxMap[`${from}->${compareCurrency}`];
    if (!fx) return null;
    return `≈ ${formatMoney(Math.round(amount * fx.rate), compareCurrency)}`;
  }

  async function openRequestWizard() {
    setWizardOpen(true);
    setWizardStep(1);
    setWizardError("");
    setSubmittedRequestSuccess(null);
    setExplicitConsentGranted(false);
    setChosenHospitals([]);
    setRequestPatientNotes("");
    setWizardLoading(true);
    try {
      const [depts, sl, ws] = await Promise.all([
        fetchMedicalDepartments(),
        fetchPatientShortlist(),
        fetchCaseWorkspace(),
      ]);
      setDepartments(depts);
      setShortlistHospitals(sl);
      setCaseWorkspace(ws);
      setSelectedDocIds(ws.sections.reports.documents.slice(0, 5).map((d) => d.id));
      if (depts.length > 0 && !selectedDeptId) {
        setSelectedDeptId(depts[0].departmentId);
        setSelectedDeptName(depts[0].name);
        const tr = await searchCatalogueTreatments(depts[0].departmentId);
        setTreatmentsList(tr);
        if (tr.length > 0 && !selectedTreatment) setSelectedTreatment(tr[0].treatmentName);
      }
    } catch (err) {
      setWizardError(
        err instanceof Error ? err.message : "Unable to load wizard dependencies.",
      );
    } finally {
      setWizardLoading(false);
    }
  }

  async function handleDepartmentChange(nextDeptId: string) {
    setSelectedDeptId(nextDeptId);
    const match = departments.find((d) => d.departmentId === nextDeptId);
    setSelectedDeptName(match?.name || nextDeptId);
    try {
      const tr = await searchCatalogueTreatments(nextDeptId);
      setTreatmentsList(tr);
    } catch {
      // ignore transient error
    }
  }

  async function handleDirectoryHospitalLookup() {
    setDirectorySearching(true);
    try {
      const res = await searchPatientHospitals({
        q: hospSearchTerm,
        city: hospSearchCity,
        limit: 8,
      });
      setDirectorySearchResults(res.hospitals || []);
    } catch {
      setDirectorySearchResults([]);
    } finally {
      setDirectorySearching(false);
    }
  }

  function toggleChosenHospital(h: {
    hospitalId: string;
    hospitalName: string;
    hospitalCity?: string | null;
    hospitalState?: string | null;
  }) {
    setChosenHospitals((prev) =>
      prev.some((x) => x.hospitalId === h.hospitalId)
        ? prev.filter((x) => x.hospitalId !== h.hospitalId)
        : [...prev, h],
    );
  }

  async function handleSubmitQuotationRequest(e: FormEvent) {
    e.preventDefault();
    setWizardError("");
    if (selectedTreatment.trim().length < 2) {
      setWizardError("Step 1: Select or enter the treatment or procedure.");
      setWizardStep(1);
      return;
    }
    if (selectedDeptName.trim().length < 2) {
      setWizardError("Step 2: Select the relevant medical department.");
      setWizardStep(1);
      return;
    }
    if (chosenHospitals.length === 0) {
      setWizardError("Step 3: Select at least one hospital.");
      setWizardStep(2);
      return;
    }
    if (!explicitConsentGranted) {
      setWizardError("Step 6: Grant explicit patient consent before submitting.");
      return;
    }

    setSubmittingRequest(true);
    try {
      const res = await createQuotationRequest({
        treatment: selectedTreatment.trim(),
        departmentId: selectedDeptId || null,
        departmentName: selectedDeptName.trim(),
        hospitals: chosenHospitals,
        includeCaseSummary,
        sharedDocumentIds: selectedDocIds,
        patientNotes: requestPatientNotes.trim() || null,
        consentGranted: true,
      });
      setWorkspace(res.workspace);
      onOverviewUpdated();
      setSubmittedRequestSuccess(
        `Quotation request prepared and consent recorded for ${chosenHospitals.map((h) => h.hospitalName).join(", ")}. Automated transmission to hospital inboxes is not yet connected — your request and consent record are stored and ready for coordination.`,
      );
      setActiveTab("awaiting");
    } catch (err) {
      setWizardError(err instanceof Error ? err.message : "Unable to submit quotation request.");
    } finally {
      setSubmittingRequest(false);
    }
  }

  async function handleOpenQuotationDetail(q: HospitalQuotationItem) {
    setSelectedQuotationId(q.id);
    if (q.status === "RECEIVED") {
      try {
        const res = await updateQuotationReview(q.id, { markUnderReview: true });
        setWorkspace(res.workspace);
        onOverviewUpdated();
      } catch {
        // non-fatal background status mark
      }
    }
  }

  async function handleSaveReviewNotes(e: FormEvent) {
    e.preventDefault();
    if (!selectedQuotation) return;
    setDetailBusy(true);
    setFeedback(null);
    try {
      const res = await updateQuotationReview(selectedQuotation.id, {
        markUnderReview: true,
        patientNotes: detailNoteDraft.trim() || null,
        clarificationRequestNote: clarificationDraft.trim() || null,
      });
      setWorkspace(res.workspace);
      onOverviewUpdated();
      setFeedback({ ok: true, text: "Quotation review notes and clarification log saved." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Unable to save notes." });
    } finally {
      setDetailBusy(false);
    }
  }

  async function handleQuotationDecision(decision: "ACCEPTED" | "DECLINED") {
    if (!selectedQuotation) return;
    setDetailBusy(true);
    setFeedback(null);
    try {
      const res = await decideQuotation(selectedQuotation.id, { decision });
      setWorkspace(res.workspace);
      onOverviewUpdated();
      setFeedback({
        ok: true,
        text:
          decision === "ACCEPTED"
            ? "Quotation marked as Accepted preference (this is not a confirmed hospital admission or appointment)."
            : "Quotation marked as Declined.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to update quotation decision.",
      });
    } finally {
      setDetailBusy(false);
    }
  }

  const visibleQuotations = useMemo(() => {
    const all = workspace?.quotations || [];
    if (activeTab === "all") return all;
    if (activeTab === "received") return all.filter((q) => q.status === "RECEIVED");
    if (activeTab === "under_review") return all.filter((q) => q.status === "UNDER_REVIEW");
    if (activeTab === "accepted") return all.filter((q) => q.status === "ACCEPTED");
    if (activeTab === "expired_declined") {
      return all.filter((q) => q.status === "EXPIRED" || q.status === "DECLINED");
    }
    return [];
  }, [workspace, activeTab]);

  const showRequestsSection = activeTab === "all" || activeTab === "awaiting";
  const scopeDiffers =
    comparedQuotations.length >= 2 &&
    new Set(comparedQuotations.map((q) => q.treatment.trim().toLowerCase())).size > 1;

  if (loading) {
    return (
      <div className="portal-guard-card">
        <LoaderCircle className="spin" size={20} />
        <p>Loading your Treatment Quotations workspace...</p>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="panel">
        <p className="form-error">{loadError || "Unable to load quotation records."}</p>
        <Button type="button" onClick={() => void refreshWorkspace()}>
          Retry
        </Button>
      </div>
    );
  }

  const { summaryCounts, requests, quotations, indicativeEstimates, statusTimeline } = workspace;

  return (
    <div className="quotes-centre">
      {/* Page Header */}
      <div className="portal-page-header">
        <div>
          <h1>My Treatment Quotations</h1>
          <p>
            Review hospital treatment estimates, compare costs and track quotation requests in one
            place.
          </p>
        </div>
        <div className="case-header-actions">
          <Button to="/cost-comparison" variant="secondary">
            <TrendingUp size={15} /> Explore Estimated Treatment Costs
          </Button>
          <Button type="button" onClick={() => void openRequestWizard()}>
            <Plus size={15} /> Request a Hospital Quotation
          </Button>
        </div>
      </div>

      {/* Distinction Banner: Indicative Estimates vs Hospital Quotations */}
      <div className="case-boundary-banner" role="note">
        <ShieldCheck size={18} aria-hidden="true" />
        <div>
          <strong>Hospital-provided quotations vs indicative estimates.</strong>{" "}
          <span>
            Only individualised quotes received from a hospital for your case appear as hospital
            quotations. Published reference ranges are indicative estimates and never fabricated into
            hospital quotes.
          </span>
        </div>
      </div>

      {feedback && (
        <p className={feedback.ok ? "inline-success" : "form-error"} role="status">
          {feedback.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          {feedback.text}
        </p>
      )}

      {/* Compact Real-Data Summary Strip (only when real requests or quotations exist) */}
      {(summaryCounts.totalRequests > 0 || quotations.length > 0) && (
        <div className="quotes-summary-bar" aria-label="Quotation status counts">
          <div className="panel q-stat-tile">
            <small>Total quotation requests</small>
            <strong>{summaryCounts.totalRequests}</strong>
          </div>
          <div className="panel q-stat-tile">
            <small>Awaiting hospital response</small>
            <strong>{summaryCounts.awaitingHospitalResponse}</strong>
          </div>
          <div className="panel q-stat-tile">
            <small>Quotations received</small>
            <strong>{summaryCounts.received}</strong>
          </div>
          <div className="panel q-stat-tile">
            <small>Under review</small>
            <strong>{summaryCounts.underReview}</strong>
          </div>
          <div className="panel q-stat-tile">
            <small>Accepted quotations</small>
            <strong>{summaryCounts.accepted}</strong>
          </div>
        </div>
      )}

      {/* Section Navigation Tabs */}
      <div className="case-tabs-bar" role="tablist" aria-label="Quotation categories">
        {SECTION_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={activeTab === t.key ? "active" : ""}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Received Hospital Quotations Grid / Empty State */}
      {activeTab !== "awaiting" && (
        <>
          {visibleQuotations.length === 0 ? (
            <div className="panel case-empty-state">
              <span className="empty-state-icon">
                <ReceiptText size={28} aria-hidden="true" />
              </span>
              <h2>No hospital quotations yet</h2>
              <p>
                Once you submit a treatment quotation request and a hospital responds, its quotation
                will appear here for you to review and compare.
              </p>
              <div className="case-empty-actions">
                <Button type="button" onClick={() => void openRequestWizard()}>
                  Request a Hospital Quotation
                </Button>
                <Button to="/cost-comparison" variant="secondary">
                  Explore Estimated Treatment Costs
                </Button>
                <Link className="secondary-cancel-btn" to="/patient/hospitals">
                  Find Hospitals
                </Link>
              </div>
              <div className="quotes-how-box">
                <strong>How hospital quotations work</strong>
                <p className="muted-line">
                  1. Prepare your Medical Case File and choose hospitals from your shortlist or the
                  CareGo directory. · 2. Grant explicit consent for only the documents you want to
                  share. · 3. Review hospital-issued cost breakdowns side by side once received.
                </p>
              </div>
            </div>
          ) : (
            <div className="quotes-cards-grid">
              {visibleQuotations.map((q) => {
                const badge = quotationStatusPill(q.status);
                const checked = compareIds.includes(q.id);
                return (
                  <article key={q.id} className="panel quote-real-card">
                    <div className="quote-real-head">
                      <div>
                        <span className="hosp-source-tag">Hospital-provided quotation</span>
                        <h3>{q.hospitalName}</h3>
                        <small className="muted-line">
                          {q.hospitalLocation || "Location not specified"} · Ref:{" "}
                          <b>{q.quotationReference}</b>
                        </small>
                      </div>
                      <span className={badge.cls}>{badge.label}</span>
                    </div>

                    <div className="quote-real-total-box">
                      <div>
                        <small>Treatment / Procedure</small>
                        <strong>{q.treatment}</strong>
                      </div>
                      <div className="quote-money-emphasis">
                        <small>Quoted Total ({q.originalCurrency})</small>
                        <strong>{formatMoney(q.quotedTotal, q.originalCurrency)}</strong>
                      </div>
                    </div>

                    <div className="quote-meta-row">
                      <span>
                        <Calendar size={13} /> Received: {formatDate(q.quotationDate)}
                      </span>
                      {q.validityDate && (
                        <span>
                          <Clock size={13} /> Valid until: {formatDate(q.validityDate)}
                        </span>
                      )}
                      {q.expectedStay && <span>Expected stay: {q.expectedStay}</span>}
                    </div>

                    {q.lineItems.length > 0 && (
                      <div className="quote-breakdown-list">
                        <small className="field-label">Supplied Cost Breakdown</small>
                        {q.lineItems.map((li) => (
                          <div key={li.id} className="money-row">
                            <span>
                              {li.categoryLabel} <small>({li.description})</small>
                            </span>
                            <strong>{formatMoney(li.amount, li.currency)}</strong>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="quote-inc-exc">
                      {q.inclusions.length > 0 && (
                        <div>
                          <small>Included services</small>
                          <p>{q.inclusions.join("; ")}</p>
                        </div>
                      )}
                      {q.exclusions.length > 0 && (
                        <div>
                          <small>Excluded services</small>
                          <p>{q.exclusions.join("; ")}</p>
                        </div>
                      )}
                    </div>

                    <small className="muted-line">
                      Source: {q.sourceLabel}
                      {q.hospitalContact ? ` · Contact: ${q.hospitalContact}` : ""}
                    </small>

                    <div className="quote-card-footer">
                      <label className="shortlist-compare-toggle">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCompareIds((prev) =>
                              checked ? prev.filter((x) => x !== q.id) : [...prev, q.id],
                            )
                          }
                        />
                        <span>Compare</span>
                      </label>

                      <div className="quote-footer-btns">
                        <a
                          className="icon-text-btn"
                          href={getQuotationDownloadUrl(q.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Download size={14} /> Download
                        </a>
                        <button
                          type="button"
                          className="hosp-action-primary"
                          onClick={() => void handleOpenQuotationDetail(q)}
                        >
                          View Full Details
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Side-by-Side Quotation Comparison Table (2+ Selected) */}
      {comparedQuotations.length >= 2 && (
        <section className="panel comparison-section">
          <div className="case-box-head">
            <div>
              <h2>
                <GitCompareArrows size={17} /> Compare Received Hospital Quotations (
                {comparedQuotations.length})
              </h2>
              <p className="section-subcopy">
                Original quoted currencies and amounts are always preserved. Equivalent cost
                categories only compare values supplied by each hospital.
              </p>
            </div>

            <div className="quote-fx-controls">
              <label>
                <span>Compare display currency</span>
                <select
                  value={compareCurrency}
                  onChange={(e) => setCompareCurrency(e.target.value)}
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c === "ORIGINAL" ? "Original currencies only" : `${c} (with original)`}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => setCompareIds([])}
              >
                Clear Compare
              </button>
            </div>
          </div>

          {fxLoading && (
            <p className="muted-line">
              <LoaderCircle className="spin" size={14} /> Fetching verified exchange rate...
            </p>
          )}
          {fxError && <p className="form-error">{fxError}</p>}

          {scopeDiffers && (
            <div className="med-unverified-notice" role="note">
              <Info size={16} />
              <span>
                <strong>Quotation scopes differ:</strong> Selected quotations cover different
                treatments or procedures. Direct savings or a cheapest hospital ranking cannot be
                calculated reliably.
              </span>
            </div>
          )}

          <div className="hosp-compare-table-wrap">
            <table className="hosp-compare-table">
              <thead>
                <tr>
                  <th>Comparison Field</th>
                  {comparedQuotations.map((q) => (
                    <th key={q.id}>{q.hospitalName}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Treatment</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>{q.treatment}</td>
                  ))}
                </tr>
                <tr>
                  <td>Quoted Total</td>
                  {comparedQuotations.map((q) => {
                    const conv = convertForComparison(q.quotedTotal, q.originalCurrency);
                    return (
                      <td key={q.id}>
                        <strong>{formatMoney(q.quotedTotal, q.originalCurrency)}</strong>
                        {conv && <div className="muted-line">{conv}</div>}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td>Original Currency</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>{q.originalCurrency}</td>
                  ))}
                </tr>
                {(
                  [
                    ["Doctor fees", "DOCTOR_SURGEON_FEES"],
                    ["Procedure charges", "HOSPITAL_PROCEDURE_CHARGES"],
                    ["Room charges", "ROOM_CHARGES"],
                    ["Medicines", "MEDICINES"],
                    ["Tests & investigations", "TESTS_INVESTIGATIONS"],
                  ] as Array<[string, QuotationLineItemCategory]>
                ).map(([label, cat]) => (
                  <tr key={cat}>
                    <td>{label}</td>
                    {comparedQuotations.map((q) => {
                      const val = categoryAmountForQuotation(q, cat);
                      if (!val) return <td key={q.id}>Not supplied</td>;
                      const conv = convertForComparison(val.amount, val.currency);
                      return (
                        <td key={q.id}>
                          <span>{formatMoney(val.amount, val.currency)}</span>
                          {conv && <div className="muted-line">{conv}</div>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td>Included Services</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>
                      {q.inclusions.length > 0 ? q.inclusions.join(", ") : "Not specified"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Excluded Services</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>
                      {q.exclusions.length > 0 ? q.exclusions.join(", ") : "Not specified"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Expected Stay</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>{q.expectedStay || "Not specified"}</td>
                  ))}
                </tr>
                <tr>
                  <td>Validity</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>{formatDate(q.validityDate)}</td>
                  ))}
                </tr>
                <tr>
                  <td>Quotation Date</td>
                  {comparedQuotations.map((q) => (
                    <td key={q.id}>{formatDate(q.quotationDate)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Quotation Requests & Response Tracking Section */}
      {showRequestsSection && (
        <section className="panel case-section-box">
          <div className="case-box-head">
            <div>
              <h2>Quotation Requests &amp; Tracking ({requests.length})</h2>
              <p className="section-subcopy">{workspace.communicationNotice}</p>
            </div>
            <button
              type="button"
              className="add-entry-btn"
              onClick={() => void openRequestWizard()}
            >
              <Plus size={14} /> New Request
            </button>
          </div>

          {requests.length === 0 ? (
            <p className="profile-empty-note">
              You have not submitted any quotation requests yet. Use “Request a Hospital Quotation”
              above to prepare one with your Medical Case File.
            </p>
          ) : (
            <div className="quotes-requests-list">
              {requests.map((req) => (
                <article key={req.id} className="quote-request-card">
                  <div className="quote-real-head">
                    <div>
                      <strong>
                        {req.treatment} · <small>{req.departmentName}</small>
                      </strong>
                      <small className="muted-line">
                        Submitted: {formatDateTime(req.submittedAt)} · Shared:{" "}
                        {req.includeCaseSummary ? "Case Summary + " : ""}
                        {req.sharedDocuments.length} document(s)
                      </small>
                    </div>
                    <span className="case-status-pill neutral">{req.status.replace(/_/g, " ")}</span>
                  </div>

                  <div className="req-hosp-rows">
                    {req.hospitals.map((h) => (
                      <div key={h.id} className="req-hosp-pill-row">
                        <div>
                          <strong>{h.hospitalName}</strong>
                          {h.hospitalCity && (
                            <small className="muted-line"> ({h.hospitalCity})</small>
                          )}
                        </div>
                        <span className="meta-pill">{h.transmissionLabel}</span>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}

          {statusTimeline.length > 0 && (
            <div className="quotes-history-subbox">
              <h3>Genuine Request &amp; Response Event Log</h3>
              <ul className="consent-history-list">
                {statusTimeline.slice(0, 12).map((ev) => (
                  <li key={ev.id}>
                    <strong>{ev.newStatus}</strong> — <span>{ev.actor}</span>
                    {ev.note && <p>{ev.note}</p>}
                    <small className="consent-ts">{formatDateTime(ev.timestamp)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Indicative Estimated Treatment Costs (strictly distinct from hospital quotations) */}
      <section className="panel case-section-box">
        <div className="case-box-head">
          <div>
            <h2>Indicative Estimated Treatment Costs</h2>
            <p className="section-subcopy">
              Indicative treatment cost estimate — not a hospital quotation. Derived from published
              healthcare reference ranges rather than hospital-issued quotes.
            </p>
          </div>
          <Link className="text-link" to="/cost-comparison">
            Explore Estimated Treatment Costs <ArrowRight size={14} />
          </Link>
        </div>

        {indicativeEstimates.length === 0 ? (
          <p className="profile-empty-note">
            No saved indicative cost comparisons linked to your account yet. Visit{" "}
            <Link className="text-link" to="/cost-comparison">
              Cost Estimates
            </Link>{" "}
            to research country reference ranges before requesting hospital quotations.
          </p>
        ) : (
          <div className="quotes-indicative-grid">
            {indicativeEstimates.map((est) => (
              <div key={est.id} className="indicative-ref-card">
                <span className="meta-pill">{est.distinctionLabel}</span>
                <strong>{est.treatmentName}</strong>
                <p>
                  {est.destinationCountry}:{" "}
                  <b>
                    {est.currency} {est.estimatedMin.toLocaleString()} –{" "}
                    {est.estimatedMax.toLocaleString()}
                  </b>{" "}
                  (Source: {est.sourceLabel})
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* QUOTATION DETAIL MODAL */}
      {selectedQuotation && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Quotation details from ${selectedQuotation.hospitalName}`}
        >
          <div className="modal hosp-detail-modal">
            <button
              type="button"
              className="modal-close"
              aria-label="Close quotation details"
              onClick={() => setSelectedQuotationId(null)}
            >
              <X size={18} />
            </button>

            <span className="hosp-source-tag">Hospital-provided quotation</span>
            <h2>{selectedQuotation.hospitalName}</h2>
            <p className="muted-line">
              {selectedQuotation.treatment} · Ref: <b>{selectedQuotation.quotationReference}</b> ·
              Source: {selectedQuotation.sourceLabel}
            </p>

            <div className="hosp-detail-facts-grid">
              <div>
                <small>Original Quoted Total</small>
                <strong>
                  {formatMoney(selectedQuotation.quotedTotal, selectedQuotation.originalCurrency)}
                </strong>
              </div>
              <div>
                <small>Date Received &amp; Validity</small>
                <strong>Received: {formatDate(selectedQuotation.quotationDate)}</strong>
                <small>Validity: {formatDate(selectedQuotation.validityDate)}</small>
              </div>
              <div>
                <small>Expected Stay</small>
                <strong>{selectedQuotation.expectedStay || "Not supplied"}</strong>
              </div>
              <div>
                <small>Hospital Contact</small>
                <strong>{selectedQuotation.hospitalContact || "Not supplied"}</strong>
              </div>
            </div>

            {selectedQuotation.lineItems.length > 0 && (
              <div className="quote-breakdown-list" style={{ marginTop: "14px" }}>
                <small className="field-label">Complete Itemised Cost Breakdown</small>
                {selectedQuotation.lineItems.map((li) => (
                  <div key={li.id} className="money-row">
                    <span>
                      {li.categoryLabel} — {li.description}
                    </span>
                    <strong>{formatMoney(li.amount, li.currency)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="hosp-detail-facts-grid" style={{ marginTop: "12px" }}>
              <div>
                <small>Included Services</small>
                <p>
                  {selectedQuotation.inclusions.length > 0
                    ? selectedQuotation.inclusions.join("; ")
                    : "Not specified"}
                </p>
              </div>
              <div>
                <small>Excluded Services</small>
                <p>
                  {selectedQuotation.exclusions.length > 0
                    ? selectedQuotation.exclusions.join("; ")
                    : "Not specified"}
                </p>
              </div>
            </div>

            <form className="sharing-consent-form" onSubmit={handleSaveReviewNotes}>
              <label>
                <span>Private Patient Notes</span>
                <textarea
                  rows={2}
                  value={detailNoteDraft}
                  onChange={(e) => setDetailNoteDraft(e.target.value)}
                  placeholder="Private notes about this quotation (only visible to you)"
                />
              </label>
              <label>
                <span>Clarification Question for Coordinator / Hospital</span>
                <textarea
                  rows={2}
                  value={clarificationDraft}
                  onChange={(e) => setClarificationDraft(e.target.value)}
                  placeholder="e.g. Confirm whether post-discharge physiotherapy is included"
                />
              </label>
              <div className="inline-form-actions">
                <Button type="submit" loading={detailBusy}>
                  <MessageSquarePlus size={14} /> Save Notes &amp; Request Clarification
                </Button>
                <a
                  className="secondary-cancel-btn"
                  href={getQuotationDownloadUrl(selectedQuotation.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download size={14} /> Download Quotation
                </a>
              </div>
            </form>

            {selectedQuotation.statusHistory.length > 0 && (
              <div className="quotes-history-subbox" style={{ marginTop: "16px" }}>
                <strong>Status History</strong>
                <ul className="consent-history-list">
                  {selectedQuotation.statusHistory.map((h) => (
                    <li key={h.id}>
                      <b>{h.newStatus}</b> · {h.actor}
                      {h.note ? ` — ${h.note}` : ""}
                      <small className="consent-ts"> · {formatDateTime(h.timestamp)}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="med-unverified-notice" style={{ marginTop: "14px" }}>
              <Info size={16} />
              <span>
                Accepting a quotation records your preferred estimate only and does not confirm a
                hospital admission, treatment date, or binding appointment.
              </span>
            </div>

            <div className="hosp-detail-footer-actions">
              <Button
                type="button"
                loading={detailBusy}
                onClick={() => void handleQuotationDecision("ACCEPTED")}
              >
                <Check size={14} /> Accept Quotation Preference
              </Button>
              <button
                type="button"
                className="icon-text-btn danger"
                disabled={detailBusy}
                onClick={() => void handleQuotationDecision("DECLINED")}
              >
                <XCircle size={14} /> Decline Quotation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8-STEP REQUEST A HOSPITAL QUOTATION WIZARD MODAL */}
      {wizardOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Request a Hospital Quotation"
        >
          <div className="modal hosp-detail-modal">
            <button
              type="button"
              className="modal-close"
              aria-label="Close quotation request wizard"
              onClick={() => setWizardOpen(false)}
            >
              <X size={18} />
            </button>

            <span className="hosp-source-tag">8-Step Individualised Quotation Request</span>
            <h2>Request a Hospital Quotation</h2>

            {wizardLoading ? (
              <div className="portal-guard-card" style={{ marginTop: "14px" }}>
                <LoaderCircle className="spin" size={18} />
                <p>Loading catalogue, shortlist, and Medical Case File...</p>
              </div>
            ) : submittedRequestSuccess ? (
              <div className="hosp-share-success">
                <CheckCircle2 size={28} />
                <h3>Quotation Request Prepared</h3>
                <p>{submittedRequestSuccess}</p>
                <Button type="button" onClick={() => setWizardOpen(false)}>
                  Done
                </Button>
              </div>
            ) : (
              <form className="sharing-consent-form" onSubmit={handleSubmitQuotationRequest}>
                {/* Stepper indicators */}
                <div className="wizard-step-pills">
                  <button
                    type="button"
                    className={wizardStep === 1 ? "active" : ""}
                    onClick={() => setWizardStep(1)}
                  >
                    1–2. Treatment &amp; Department
                  </button>
                  <button
                    type="button"
                    className={wizardStep === 2 ? "active" : ""}
                    onClick={() => setWizardStep(2)}
                  >
                    3. Select Hospitals ({chosenHospitals.length})
                  </button>
                  <button
                    type="button"
                    className={wizardStep === 3 ? "active" : ""}
                    onClick={() => setWizardStep(3)}
                  >
                    4–8. Case, Consent &amp; Submit
                  </button>
                </div>

                {wizardStep === 1 && (
                  <div className="wizard-pane">
                    <label>
                      <span>Step 1 &amp; 2: Medical Department *</span>
                      <select
                        value={selectedDeptId}
                        onChange={(e) => void handleDepartmentChange(e.target.value)}
                        required
                      >
                        <option value="">Select department</option>
                        {departments.map((d) => (
                          <option key={d.departmentId} value={d.departmentId}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {treatmentsList.length > 0 && (
                      <label>
                        <span>Catalogue Treatment Suggestions</span>
                        <select
                          value={selectedTreatment}
                          onChange={(e) => setSelectedTreatment(e.target.value)}
                        >
                          <option value="">Choose from department catalogue or type below</option>
                          {treatmentsList.map((t) => (
                            <option key={t.treatmentId} value={t.treatmentName}>
                              {t.treatmentName}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <label>
                      <span>Treatment or Procedure Name *</span>
                      <input
                        type="text"
                        value={selectedTreatment}
                        onChange={(e) => setSelectedTreatment(e.target.value)}
                        placeholder="e.g. Coronary Artery Bypass Grafting (CABG)"
                        required
                      />
                    </label>

                    <div className="section-save-row">
                      <Button type="button" onClick={() => setWizardStep(2)}>
                        Next: Select Hospitals <ArrowRight size={14} />
                      </Button>
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="wizard-pane">
                    <strong>Step 3: Select 1 or more hospitals</strong>
                    {shortlistHospitals.length > 0 && (
                      <div className="sharing-doc-checkboxes">
                        <small className="field-label">From Your Saved Shortlist</small>
                        {shortlistHospitals.map((s) => {
                          const picked = chosenHospitals.some((x) => x.hospitalId === s.hospitalId);
                          return (
                            <label key={s.id} className="sharing-doc-checkbox">
                              <input
                                type="checkbox"
                                checked={picked}
                                onChange={() =>
                                  toggleChosenHospital({
                                    hospitalId: s.hospitalId,
                                    hospitalName: s.hospitalName,
                                    hospitalCity: s.hospitalCity,
                                    hospitalState: s.hospitalState,
                                  })
                                }
                              />
                              <span>
                                <Building2 size={13} /> {s.hospitalName}
                                {s.hospitalCity ? ` (${s.hospitalCity})` : ""}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div className="sharing-hospital-finder">
                      <small className="field-label">Or Search Shared CareGo Hospital Directory</small>
                      <div className="sharing-search-row">
                        <input
                          type="text"
                          value={hospSearchCity}
                          onChange={(e) => setHospSearchCity(e.target.value)}
                          placeholder="City (optional)"
                        />
                        <input
                          type="text"
                          value={hospSearchTerm}
                          onChange={(e) => setHospSearchTerm(e.target.value)}
                          placeholder="Hospital name..."
                        />
                        <button
                          type="button"
                          className="secondary-cancel-btn"
                          disabled={directorySearching}
                          onClick={() => void handleDirectoryHospitalLookup()}
                        >
                          <Search size={14} /> {directorySearching ? "Searching..." : "Find"}
                        </button>
                      </div>

                      {directorySearchResults.length > 0 && (
                        <div className="sharing-hospital-results">
                          {directorySearchResults.map((h) => {
                            const picked = chosenHospitals.some((x) => x.hospitalId === h.id);
                            return (
                              <button
                                key={h.id}
                                type="button"
                                className={`sharing-hospital-option ${picked ? "active" : ""}`}
                                onClick={() =>
                                  toggleChosenHospital({
                                    hospitalId: h.id,
                                    hospitalName: h.name,
                                    hospitalCity: h.city,
                                    hospitalState: h.state,
                                  })
                                }
                              >
                                <div>
                                  <strong>{h.name}</strong>
                                  <small>
                                    {h.city}
                                    {h.state ? `, ${h.state}` : ""}
                                  </small>
                                </div>
                                <span>{picked ? "Selected" : "Select"}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="inline-form-actions">
                      <button
                        type="button"
                        className="secondary-cancel-btn"
                        onClick={() => setWizardStep(1)}
                      >
                        Back
                      </button>
                      <Button type="button" onClick={() => setWizardStep(3)}>
                        Next: Case File &amp; Consent <ArrowRight size={14} />
                      </Button>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="wizard-pane">
                    <div className="hosp-share-step">
                      <strong>Step 4: Review Medical Case File</strong>
                      <p className="muted-line">
                        Current status: <b>{caseWorkspace?.caseFile.headerStatus || "Not started"}</b>.{" "}
                        <Link className="text-link" to="/patient/case-file">
                          Review full Case File
                        </Link>
                      </p>
                    </div>

                    <div className="hosp-share-step">
                      <strong>Step 5: Select Information &amp; Documents to Share</strong>
                      <label className="consent-option-card">
                        <input
                          type="checkbox"
                          checked={includeCaseSummary}
                          onChange={(e) => setIncludeCaseSummary(e.target.checked)}
                        />
                        <div>
                          <strong>Structured Medical Case Summary</strong>
                          <p>Share your compiled medical overview with the selected hospitals.</p>
                        </div>
                      </label>

                      {caseWorkspace && caseWorkspace.sections.reports.documents.length > 0 && (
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
                                  <FileText size={13} /> {d.documentName} ({d.category})
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <label>
                      <span>Optional Questions or Room Preferences</span>
                      <textarea
                        rows={2}
                        value={requestPatientNotes}
                        onChange={(e) => setRequestPatientNotes(e.target.value)}
                        placeholder="e.g. Requesting estimate for private room & airport transfer inclusion"
                      />
                    </label>

                    <label className="consent-option-card">
                      <input
                        type="checkbox"
                        checked={explicitConsentGranted}
                        onChange={(e) => setExplicitConsentGranted(e.target.checked)}
                      />
                      <div>
                        <strong>Step 6: Explicit Sharing Consent *</strong>
                        <p>
                          I explicitly authorise sharing the selected Case File items solely with{" "}
                          <b>{chosenHospitals.map((h) => h.hospitalName).join(", ") || "selected hospital(s)"}</b>{" "}
                          to request an individualised quotation. Where hospital inbox automation is
                          not yet connected, this request will be prepared and logged as awaiting
                          transmission.
                        </p>
                      </div>
                    </label>

                    <div className="inline-form-actions">
                      <button
                        type="button"
                        className="secondary-cancel-btn"
                        onClick={() => setWizardStep(2)}
                      >
                        Back
                      </button>
                      <Button type="submit" loading={submittingRequest}>
                        <Send size={14} /> Submit Quotation Request
                      </Button>
                    </div>
                  </div>
                )}

                {wizardError && <p className="form-error">{wizardError}</p>}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
