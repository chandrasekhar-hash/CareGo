import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Compass,
  CreditCard,
  FileText,
  HelpCircle,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserRound,
} from "lucide-react";
import { Button } from "./ui";
import { getTimeGreeting } from "../data/portalNavigation";
import {
  getStageSemanticTone,
  groupStagesIntoPhases,
  type SemanticTone,
} from "../data/patientJourneyPhases";
import type { PatientOverviewData } from "../types/patientOverview";

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMoney(amount: number | null, currency: string): string {
  if (amount === null || !Number.isFinite(amount)) return "On request";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function formatInquiryStatus(status: string): string {
  if (status === "EXPLORED") return "Explored";
  if (status === "INQUIRY_SUBMITTED") return "Inquiry submitted";
  if (status === "AWAITING_HOSPITAL_RESPONSE") return "Awaiting hospital";
  if (status === "RESPONDED") return "Response received";
  if (status === "SELECTED") return "Hospital selected";
  return status;
}

function toneForInquiryStatus(status: string): SemanticTone {
  if (status === "RESPONDED" || status === "SELECTED") return "completed";
  if (status === "INQUIRY_SUBMITTED" || status === "AWAITING_HOSPITAL_RESPONSE") return "progress";
  return "neutral";
}

function getNextStepIcon(actionKey: string | undefined) {
  switch (actionKey) {
    case "complete_profile":
      return UserRound;
    case "upload_records":
    case "complete_missing_doc_info":
      return FileText;
    case "verify_extracted_info":
    case "review_case_file":
    case "approve_case_file":
      return ClipboardCheck;
    case "grant_sharing_consent":
      return ShieldCheck;
    case "explore_hospitals":
    case "review_hospital_response":
      return Building2;
    case "compare_quotations":
      return CreditCard;
    case "confirm_appointment":
      return CalendarDays;
    default:
      return Compass;
  }
}

interface PatientOverviewPageProps {
  overview: PatientOverviewData | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
}

/**
 * Premium, patient-friendly Patient Portal Overview backed strictly by patient-owned SQLite data.
 */
export function PatientOverviewPage({
  overview,
  loading,
  error,
  onRetry,
}: PatientOverviewPageProps) {
  const [showStageDetails, setShowStageDetails] = useState(false);

  if (loading && !overview) {
    return (
      <div className="po-state-card">
        <p>Loading your personalised healthcare dashboard...</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="po-state-card error">
        <AlertCircle aria-hidden="true" />
        <div>
          <h2>Unable to load patient overview</h2>
          <p>{error || "Could not retrieve your patient portal records."}</p>
        </div>
        <Button type="button" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  const {
    user,
    profileCompletion,
    nextAction,
    journeyProgress,
    summaryCards,
    caseFilePreview,
    hospitalActivity,
    treatmentEstimates,
    recentActivity,
    upcomingAppointments,
    messages,
    notifications,
  } = overview;

  const greeting = getTimeGreeting();
  const NextStepIcon = getNextStepIcon(nextAction?.key);
  const { phases, currentPhaseNumber, progressPercent } = groupStagesIntoPhases(
    journeyProgress.stages,
  );
  const currentPhase = phases.find((p) => p.phaseNumber === currentPhaseNumber) ?? phases[0];

  // Semantic tones for summary icon containers
  const docsIconTone: SemanticTone =
    summaryCards.medicalRecords.missingInfoCount > 0
      ? "action"
      : summaryCards.medicalRecords.uploadedCount > 0
        ? "completed"
        : "progress";

  const caseIconTone: SemanticTone =
    summaryCards.caseFile.statusLabel === "Approved"
      ? "completed"
      : summaryCards.caseFile.statusLabel === "Awaiting patient approval"
        ? "action"
        : summaryCards.caseFile.statusLabel === "Not started"
          ? "neutral"
          : "progress";

  const hospitalIconTone: SemanticTone =
    summaryCards.hospitalResponses.responsesReceivedCount > 0
      ? "completed"
      : summaryCards.hospitalResponses.pendingResponsesCount > 0
        ? "progress"
        : "neutral";

  const quoteIconTone: SemanticTone =
    summaryCards.quotations.receivedCount > 0
      ? "action"
      : summaryCards.quotations.pendingCount > 0
        ? "progress"
        : "neutral";

  // Case preview semantic badges
  const prepTone: SemanticTone =
    caseFilePreview.preparationStatus === "Approved"
      ? "completed"
      : caseFilePreview.preparationStatus === "Not started"
        ? "neutral"
        : "progress";

  const aiTone: SemanticTone = caseFilePreview.patientVerifiedExtraction
    ? "completed"
    : caseFilePreview.aiExtractionStatus.startsWith("Extracted")
      ? "action"
      : "neutral";

  const humanTone: SemanticTone =
    caseFilePreview.humanVerificationStatus === "Completed by reviewer"
      ? "completed"
      : caseFilePreview.humanVerificationStatus === "Awaiting CareGo review"
        ? "progress"
        : "neutral";

  const consentTone: SemanticTone = caseFilePreview.sharingConsentGranted
    ? "completed"
    : caseFilePreview.humanVerificationStatus === "Completed by reviewer"
      ? "action"
      : "neutral";

  const nextConfirmedAppointment = upcomingAppointments[0] ?? null;
  const remainingAppointments = upcomingAppointments.slice(1);

  return (
    <div className="po-page">
      {/* 3. WELCOME HEADER (Light mint section) */}
      <section className="po-welcome-banner" aria-labelledby="patient-welcome-heading">
        <div className="po-welcome-copy">
          <span className="po-greeting-eyebrow">{greeting}</span>
          <h1 id="patient-welcome-heading">Welcome back, {user.fullName}!</h1>
          <p>Your medical journey, organised in one place.</p>
        </div>

        <div className="po-welcome-meta">
          <Link to="/patient/profile" className="po-profile-pill">
            <span>Profile completion</span>
            <strong>{profileCompletion.percentage}%</strong>
            <small>
              ({profileCompletion.completedFields}/{profileCompletion.totalFields} fields)
            </small>
          </Link>

          {notifications.length > 0 && (
            <Link to={notifications[0].targetPath} className="po-notif-pill">
              <Bell aria-hidden="true" />
              <span>
                {notifications.length} update{notifications.length === 1 ? "" : "s"}
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* 4. PERSONAL NEXT-ACTION SECTION — MAIN HIGHLIGHT */}
      <section
        className={nextAction ? "po-next-step action-needed" : "po-next-step caught-up"}
        aria-labelledby="next-step-heading"
      >
        <div className="po-next-step-left">
          <div className={nextAction ? "po-next-icon action" : "po-next-icon completed"}>
            {nextAction ? (
              <NextStepIcon aria-hidden="true" />
            ) : (
              <CheckCircle2 aria-hidden="true" />
            )}
          </div>
          <div className="po-next-step-body">
            <span className="po-eyebrow">YOUR NEXT STEP</span>
            {nextAction ? (
              <>
                <h2 id="next-step-heading">{nextAction.title}</h2>
                <p className="po-next-desc">{nextAction.explanation}</p>
                <p className="po-next-why">
                  <strong>Why this matters:</strong> {nextAction.whyNeeded}
                </p>
              </>
            ) : (
              <>
                <h2 id="next-step-heading">All current steps complete</h2>
                <p className="po-next-desc">
                  You're all caught up. We'll let you know when there is an update to your
                  healthcare journey.
                </p>
              </>
            )}
          </div>
        </div>

        {nextAction && (
          <div className="po-next-step-cta">
            <Button to={nextAction.targetPath}>{nextAction.ctaLabel}</Button>
          </div>
        )}
      </section>

      {/* 5. CLICKABLE SUMMARY CARDS */}
      <section className="po-summary-grid" aria-label="Healthcare summary">
        <Link to="/patient/records" className="po-summary-card">
          <div className={`po-card-icon ${docsIconTone}`}>
            <FileText aria-hidden="true" />
          </div>
          <div className="po-card-body">
            <span className="po-card-label">Medical Records</span>
            <strong className="po-card-value">
              {summaryCards.medicalRecords.uploadedCount}{" "}
              <span>
                document{summaryCards.medicalRecords.uploadedCount === 1 ? "" : "s"}
              </span>
            </strong>
            <p className="po-card-sub">
              {summaryCards.medicalRecords.awaitingReviewCount} awaiting organisation or review
            </p>
          </div>
          <span className="po-card-go" aria-hidden="true">
            <ArrowRight />
          </span>
        </Link>

        <Link to="/patient/case-file" className="po-summary-card">
          <div className={`po-card-icon ${caseIconTone}`}>
            <ClipboardCheck aria-hidden="true" />
          </div>
          <div className="po-card-body">
            <span className="po-card-label">Medical Case File</span>
            <strong className="po-card-value">{summaryCards.caseFile.statusLabel}</strong>
            <p className="po-card-sub">
              Human review: {summaryCards.caseFile.humanReviewLabel}
              {summaryCards.caseFile.lastUpdatedAt
                ? ` · ${formatShortDate(summaryCards.caseFile.lastUpdatedAt)}`
                : ""}
            </p>
          </div>
          <span className="po-card-go" aria-hidden="true">
            <ArrowRight />
          </span>
        </Link>

        <Link to="/patient/hospitals" className="po-summary-card">
          <div className={`po-card-icon ${hospitalIconTone}`}>
            <Building2 aria-hidden="true" />
          </div>
          <div className="po-card-body">
            <span className="po-card-label">Hospital Responses</span>
            <strong className="po-card-value">
              {summaryCards.hospitalResponses.responsesReceivedCount} <span>received</span>
            </strong>
            <p className="po-card-sub">
              {summaryCards.hospitalResponses.inquiriesSubmittedCount} submitted ·{" "}
              {summaryCards.hospitalResponses.pendingResponsesCount} pending
            </p>
          </div>
          <span className="po-card-go" aria-hidden="true">
            <ArrowRight />
          </span>
        </Link>

        <Link to="/patient/quotations" className="po-summary-card">
          <div className={`po-card-icon ${quoteIconTone}`}>
            <CreditCard aria-hidden="true" />
          </div>
          <div className="po-card-body">
            <span className="po-card-label">Treatment Quotations</span>
            <strong className="po-card-value">
              {summaryCards.quotations.receivedCount}{" "}
              <span>quotation{summaryCards.quotations.receivedCount === 1 ? "" : "s"}</span>
            </strong>
            <p className="po-card-sub">
              {summaryCards.quotations.pendingCount} pending from hospitals
            </p>
          </div>
          <span className="po-card-go" aria-hidden="true">
            <ArrowRight />
          </span>
        </Link>
      </section>

      {/* 6. REDESIGNED 5-PHASE JOURNEY TRACKER */}
      <section className="po-section-card po-journey-card" aria-labelledby="journey-tracker-heading">
        <div className="po-section-head">
          <div>
            <h2 id="journey-tracker-heading">Your Medical Journey</h2>
            <p>
              Current phase: <strong>Phase {currentPhase.phaseNumber} — {currentPhase.title}</strong> ·{" "}
              {journeyProgress.completedStages} of {journeyProgress.totalStages} stages completed
            </p>
          </div>
          <div className="po-journey-head-actions">
            <button
              type="button"
              className="po-expand-btn"
              onClick={() => setShowStageDetails((prev) => !prev)}
              aria-expanded={showStageDetails}
            >
              <span>{showStageDetails ? "Hide stage details" : "View stage details"}</span>
              {showStageDetails ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            </button>
            <Link to="/patient/journey" className="po-card-link">
              Full journey <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="po-progress-wrap" aria-hidden="true">
          <div className="po-progress-track">
            <div className="po-progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        <ol className="po-phases-row">
          {phases.map((phase) => (
            <li
              key={phase.phaseNumber}
              className={`po-phase-step ${phase.tone} ${phase.isCurrent ? "current" : ""}`}
            >
              <div className="po-phase-node-row">
                <span className={`po-phase-node ${phase.tone}`}>
                  {phase.tone === "completed" ? (
                    <Check aria-hidden="true" />
                  ) : (
                    <span>{phase.phaseNumber}</span>
                  )}
                </span>
                <span className={`po-tone-badge ${phase.tone}`}>{phase.statusLabel}</span>
              </div>
              <div className="po-phase-copy">
                <span className="po-phase-eyebrow">{phase.eyebrow}</span>
                <strong>{phase.title}</strong>
                <small>
                  {phase.completedDate
                    ? `Completed ${formatShortDate(phase.completedDate)}`
                    : `${phase.completedCount} of ${phase.totalCount} stages completed`}
                </small>
              </div>
            </li>
          ))}
        </ol>

        {showStageDetails && (
          <div className="po-stage-details-drawer">
            {phases.map((phase) => (
              <div key={phase.phaseNumber} className="po-phase-detail-group">
                <div className="po-phase-detail-title">
                  <span>{phase.eyebrow}</span>
                  <strong>{phase.title}</strong>
                </div>
                <ul className="po-stage-detail-list">
                  {phase.stages.map((stage) => {
                    const tone = getStageSemanticTone(stage.status);
                    return (
                      <li key={stage.key} className="po-stage-detail-row">
                        <div className="po-stage-detail-left">
                          <span className={`po-dot ${tone}`} aria-hidden="true" />
                          <span>{stage.title}</span>
                        </div>
                        <div className="po-stage-detail-right">
                          {stage.completedAt && (
                            <small>Completed {formatShortDate(stage.completedAt)}</small>
                          )}
                          {!stage.completedAt && stage.pendingAction && (
                            <small className="po-stage-pending-note">{stage.pendingAction}</small>
                          )}
                          <span className={`po-tone-badge ${tone}`}>{stage.status}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 7. MEDICAL CASE FILE SECTION (Distinct subtle mint surface) */}
      <section className="po-case-section" aria-labelledby="case-preview-heading">
        <div className="po-section-head">
          <div>
            <h2 id="case-preview-heading">Your Medical Case File</h2>
            <p>
              CareGo clearly separates AI-assisted document organisation from human clinical
              verification. Automated summaries are never a medical diagnosis.
            </p>
          </div>
          <Button to="/patient/case-file" variant="secondary">
            Open Case File
          </Button>
        </div>

        <div className="po-case-grid">
          <div className="po-case-tile">
            <div className="po-case-tile-top">
              <span className="po-case-label">Case preparation</span>
              <span className={`po-tone-badge ${prepTone}`}>{caseFilePreview.preparationStatus}</span>
            </div>
            <strong>
              {caseFilePreview.organisedDocumentCount} organised document
              {caseFilePreview.organisedDocumentCount === 1 ? "" : "s"}
            </strong>
            <small>
              {caseFilePreview.lastUpdatedAt
                ? `Last updated ${formatDateTime(caseFilePreview.lastUpdatedAt)}`
                : "Upload records to start structuring your case."}
            </small>
          </div>

          <div className="po-case-tile">
            <div className="po-case-tile-top">
              <span className="po-case-label">
                <Sparkles aria-hidden="true" /> AI-assisted extraction
              </span>
              <span className={`po-tone-badge ${aiTone}`}>
                {caseFilePreview.patientVerifiedExtraction
                  ? "Verified"
                  : caseFilePreview.aiExtractionStatus === "Not started"
                    ? "Not started"
                    : "Action needed"}
              </span>
            </div>
            <strong>{caseFilePreview.aiExtractionStatus}</strong>
            <small>Structuring assistance only — does not clinically verify your case.</small>
          </div>

          <div className="po-case-tile">
            <div className="po-case-tile-top">
              <span className="po-case-label">
                <UserCheck aria-hidden="true" /> Human verification
              </span>
              <span className={`po-tone-badge ${humanTone}`}>
                {caseFilePreview.humanVerificationStatus}
              </span>
            </div>
            <strong>{caseFilePreview.humanVerificationStatus}</strong>
            <small>
              {caseFilePreview.humanReviewedAt
                ? `Reviewed ${formatShortDate(caseFilePreview.humanReviewedAt)}`
                : "Human review confirms completeness before hospital sharing."}
            </small>
          </div>

          <div className="po-case-tile">
            <div className="po-case-tile-top">
              <span className="po-case-label">
                <ShieldCheck aria-hidden="true" /> Consent &amp; sharing
              </span>
              <span className={`po-tone-badge ${consentTone}`}>
                {caseFilePreview.sharingConsentGranted ? "Granted" : "Not granted"}
              </span>
            </div>
            <strong>
              {caseFilePreview.sharingConsentGranted
                ? "Authorised for selected hospitals"
                : "Hospital sharing paused"}
            </strong>
            <small>Shared strictly with providers you choose to contact.</small>
          </div>
        </div>
      </section>

      {/* 8. HOSPITAL ACTIVITY AND TREATMENT ESTIMATES */}
      <div className="po-two-col">
        <section className="po-section-card po-hospital-surface" aria-labelledby="hospital-activity-heading">
          <div className="po-section-head">
            <div className="po-head-with-icon">
              <span className="po-mini-icon progress">
                <Building2 aria-hidden="true" />
              </span>
              <div>
                <h2 id="hospital-activity-heading">Hospital Activity</h2>
                <p>
                  {hospitalActivity.exploredCount} explored · {hospitalActivity.inquiriesSubmittedCount}{" "}
                  inquiries · {hospitalActivity.authorizedSharingCount} consented shares
                </p>
              </div>
            </div>
            <Link to="/patient/hospitals" className="po-card-link">
              Explore Hospitals <ArrowRight aria-hidden="true" />
            </Link>
          </div>

          {hospitalActivity.items.length === 0 ? (
            <div className="po-empty-box">
              <p>Your hospital activity will appear here once you start exploring healthcare providers.</p>
              <Button to="/patient/hospitals" variant="secondary">
                Explore Hospitals
              </Button>
            </div>
          ) : (
            <div className="po-list">
              {hospitalActivity.items.map((item) => (
                <div key={item.id} className="po-list-row">
                  <div>
                    <strong>{item.hospitalName}</strong>
                    <small>
                      {item.consentSharedAt
                        ? `Consent shared ${formatShortDate(item.consentSharedAt)}`
                        : `Explored ${formatShortDate(item.exploredAt)}`}
                    </small>
                    {item.responseSummary && <p className="po-row-note">{item.responseSummary}</p>}
                  </div>
                  <span className={`po-tone-badge ${toneForInquiryStatus(item.status)}`}>
                    {formatInquiryStatus(item.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="po-section-card po-estimates-surface" aria-labelledby="estimates-heading">
          <div className="po-section-head">
            <div className="po-head-with-icon">
              <span className="po-mini-icon completed">
                <CreditCard aria-hidden="true" />
              </span>
              <div>
                <h2 id="estimates-heading">Your Treatment Estimates</h2>
                <p>Indicative cost research is clearly separated from confirmed hospital quotations.</p>
              </div>
            </div>
            <Link to="/patient/quotations" className="po-card-link">
              My Quotations <ArrowRight aria-hidden="true" />
            </Link>
          </div>

          <div className="po-estimates-split">
            <div className="po-estimate-subblock indicative">
              <div className="po-subblock-head">
                <h3>A. Indicative Cost Estimate</h3>
                <Link to="/cost-comparison" className="po-card-link">
                  Compare Estimated Treatment Costs <ArrowRight aria-hidden="true" />
                </Link>
              </div>
              {treatmentEstimates.indicativeEstimates.length === 0 ? (
                <p className="po-empty-text">No indicative cost estimate saved yet.</p>
              ) : (
                treatmentEstimates.indicativeEstimates.map((est) => (
                  <div key={est.id} className="po-estimate-item">
                    <div className="po-estimate-top">
                      <strong>{est.treatmentName}</strong>
                      <span>
                        {formatMoney(est.estimatedMin, est.currency)} –{" "}
                        {formatMoney(est.estimatedMax, est.currency)} ({est.currency})
                      </span>
                    </div>
                    <small>
                      Source: {est.sourceLabel} · Date: {formatShortDate(est.estimatedAt)} ·
                      Confidence: {est.confidenceLevel}
                    </small>
                    <p className="po-disclaimer-note">
                      Indicative estimate only — not a hospital quotation.
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="po-estimate-subblock quotation">
              <div className="po-subblock-head">
                <h3>B. Hospital Treatment Quotation</h3>
                <Link to="/patient/quotations" className="po-card-link">
                  My Quotations <ArrowRight aria-hidden="true" />
                </Link>
              </div>
              {treatmentEstimates.hospitalQuotations.length === 0 ? (
                <p className="po-empty-text">No hospital quotations have been received yet.</p>
              ) : (
                treatmentEstimates.hospitalQuotations.map((quote) => (
                  <div key={quote.id} className="po-quote-item">
                    <div className="po-estimate-top">
                      <strong>{quote.hospitalName}</strong>
                      <span className="po-tone-badge action">{quote.status}</span>
                    </div>
                    <div className="po-quote-price">
                      {quote.amountMin !== null && quote.amountMax !== null
                        ? `${formatMoney(quote.amountMin, quote.currency)} – ${formatMoney(quote.amountMax, quote.currency)}`
                        : quote.amountMin !== null
                          ? formatMoney(quote.amountMin, quote.currency)
                          : "Quotation pending"}{" "}
                      ({quote.currency})
                    </div>
                    <small>
                      Quoted {formatShortDate(quote.quotedAt)}
                      {quote.validUntil ? ` · Valid until ${formatShortDate(quote.validUntil)}` : ""}
                    </small>
                    {quote.includedServices.length > 0 && (
                      <small className="po-quote-services">
                        <strong>Included:</strong> {quote.includedServices.join(", ")}
                      </small>
                    )}
                    {quote.excludedServices.length > 0 && (
                      <small className="po-quote-services">
                        <strong>Excluded:</strong> {quote.excludedServices.join(", ")}
                      </small>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 9. RECENT ACTIVITY AND UPCOMING APPOINTMENTS */}
      <div className="po-two-col">
        <section className="po-section-card" aria-labelledby="recent-activity-heading">
          <div className="po-section-head">
            <div>
              <h2 id="recent-activity-heading">Recent Activity</h2>
            </div>
          </div>

          {recentActivity.length === 0 ? (
            <p className="po-empty-text">
              Your CareGo updates will appear here as your journey progresses.
            </p>
          ) : (
            <ol className="po-timeline">
              {recentActivity.map((event) => {
                const tone: SemanticTone =
                  event.statusTone === "orange"
                    ? "action"
                    : event.statusTone === "teal"
                      ? "completed"
                      : "neutral";
                return (
                  <li key={event.id} className="po-timeline-item">
                    <span className={`po-timeline-node ${tone}`} aria-hidden="true">
                      <Activity />
                    </span>
                    <div className="po-timeline-body">
                      <div className="po-timeline-top">
                        <strong>{event.title}</strong>
                        <time>{formatDateTime(event.createdAt)}</time>
                      </div>
                      <p>{event.description}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="po-section-card" aria-labelledby="appointments-heading">
          <div className="po-section-head">
            <div>
              <h2 id="appointments-heading">Upcoming Appointments</h2>
            </div>
            <Link to="/patient/journey" className="po-card-link">
              View schedule <ArrowRight aria-hidden="true" />
            </Link>
          </div>

          {!nextConfirmedAppointment ? (
            <p className="po-empty-text">
              No confirmed appointments scheduled yet. Confirmed hospital consultations and
              coordination calls will appear here.
            </p>
          ) : (
            <div className="po-appointments-stack">
              <div className="po-next-appt-highlight">
                <div className="po-next-appt-top">
                  <span className="po-tone-badge completed">Next confirmed</span>
                  <Link to="/patient/journey" className="po-card-link">
                    Details <ArrowRight aria-hidden="true" />
                  </Link>
                </div>
                <strong>{nextConfirmedAppointment.providerName}</strong>
                <p>
                  {nextConfirmedAppointment.appointmentType} ·{" "}
                  {formatDateTime(nextConfirmedAppointment.scheduledAt)}
                </p>
              </div>

              {remainingAppointments.length > 0 && (
                <div className="po-list">
                  {remainingAppointments.map((appt) => (
                    <div key={appt.id} className="po-list-row">
                      <div className="po-appt-row">
                        <span className="po-appt-icon">
                          <CalendarDays aria-hidden="true" />
                        </span>
                        <div>
                          <strong>{appt.providerName}</strong>
                          <small>
                            {appt.appointmentType} · {formatDateTime(appt.scheduledAt)}
                          </small>
                        </div>
                      </div>
                      <Link to="/patient/journey" className="po-card-link">
                        Details <ArrowRight aria-hidden="true" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 10. MESSAGES AND PATIENT SUPPORT */}
      <div className="po-two-col">
        <section className="po-section-card" aria-labelledby="messages-heading">
          <div className="po-section-head">
            <div>
              <h2 id="messages-heading">Messages</h2>
            </div>
            <Link to="/patient/messages" className="po-card-link">
              Open Messages <ArrowRight aria-hidden="true" />
            </Link>
          </div>

          {!messages.latestConversation ? (
            <p className="po-empty-text">
              No messages yet. Conversations with your CareGo coordinator or approved hospital team
              will appear here.
            </p>
          ) : (
            <Link to="/patient/messages" className="po-message-preview">
              <div className="po-message-top">
                <strong>
                  <MessageSquare aria-hidden="true" /> {messages.latestConversation.senderName}
                </strong>
                <div className="po-message-badges">
                  {messages.unreadCount > 0 && (
                    <span className="po-tone-badge action">{messages.unreadCount} unread</span>
                  )}
                  <small>{formatDateTime(messages.latestConversation.sentAt)}</small>
                </div>
              </div>
              <div className="po-message-subject">
                {messages.latestConversation.conversationSubject}
              </div>
              <p>{messages.latestConversation.bodyPreview}</p>
            </Link>
          )}
        </section>

        <section className="po-support-section" aria-labelledby="support-heading">
          <div className="po-support-inner">
            <div className="po-support-left">
              <span className="po-card-icon completed">
                <HelpCircle aria-hidden="true" />
              </span>
              <div>
                <h2 id="support-heading">Need help with your journey?</h2>
                <p>Have a question about your records, hospital options or coordination process?</p>
              </div>
            </div>
            <Button to="/patient/support" variant="secondary">
              Visit Support
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
