import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Info,
  Plane,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import {
  addJourneyFollowUpUpdate,
  fetchPatientJourney,
  requestJourneyConsultation,
  saveJourneyTravelCoordination,
  submitJourneyEnquiry,
} from "../lib/patientJourneyApi";
import type {
  FollowUpEventKind,
  JourneyMilestoneItem,
  JourneyMilestoneStatus,
  PatientJourneyWorkspacePayload,
  VisaStatus,
} from "../types/patientJourney";

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "Not yet";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadgeClass(status: JourneyMilestoneStatus): string {
  switch (status) {
    case "COMPLETED":
      return "journey-status-pill is-completed";
    case "IN_PROGRESS":
      return "journey-status-pill is-progress";
    case "WAITING_PATIENT":
      return "journey-status-pill is-waiting-patient";
    case "WAITING_HOSPITAL":
      return "journey-status-pill is-waiting-hospital";
    case "BLOCKED":
      return "journey-status-pill is-blocked";
    default:
      return "journey-status-pill is-not-started";
  }
}

export function PatientJourneyPage({
  onOverviewUpdated,
}: {
  onOverviewUpdated?: () => void;
}) {
  const [workspace, setWorkspace] = useState<PatientJourneyWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});
  const [showEnquiryForm, setShowEnquiryForm] = useState(false);
  const [showConsultForm, setShowConsultForm] = useState(false);
  const [showTravelForm, setShowTravelForm] = useState(false);
  const [showFollowUpForm, setShowFollowUpForm] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Initial Enquiry form state
  const [enquiryTreatment, setEnquiryTreatment] = useState("");
  const [enquiryHomeCountry, setEnquiryHomeCountry] = useState("");
  const [enquiryNotes, setEnquiryNotes] = useState("");

  // Consultation request form state
  const [consultProvider, setConsultProvider] = useState("");
  const [consultType, setConsultType] = useState("Pre-treatment specialist consultation");
  const [consultDateTime, setConsultDateTime] = useState("");

  // Travel & visa form state
  const [visaStatus, setVisaStatus] = useState<VisaStatus>("NOT_STARTED");
  const [visaNotes, setVisaNotes] = useState("");
  const [flightDetails, setFlightDetails] = useState("");
  const [accommodationDetails, setAccommodationDetails] = useState("");
  const [admissionDate, setAdmissionDate] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [coordinatorNote, setCoordinatorNote] = useState("");

  // Treatment & follow-up form state
  const [followUpKind, setFollowUpKind] = useState<FollowUpEventKind>("FOLLOW_UP_NOTE");
  const [followUpTitle, setFollowUpTitle] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [followUpDocumentId, setFollowUpDocumentId] = useState("");

  const syncFormDefaults = useCallback((data: PatientJourneyWorkspacePayload) => {
    setEnquiryTreatment(data.journey.currentTreatment || "");
    setEnquiryHomeCountry(data.journey.homeCountry || "");

    if (data.travelCoordination) {
      setVisaStatus(data.travelCoordination.visaStatus);
      setVisaNotes(data.travelCoordination.visaNotes || "");
      setFlightDetails(data.travelCoordination.flightDetails || "");
      setAccommodationDetails(data.travelCoordination.accommodationDetails || "");
      setAdmissionDate(data.travelCoordination.admissionDate || "");
      setHospitalName(data.travelCoordination.hospitalName || "");
      setCoordinatorNote(data.travelCoordination.coordinatorNote || "");
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPatientJourney();
      setWorkspace(data);
      syncFormDefaults(data);
      setExpandedStages((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        return { [data.journey.currentStageKey]: true };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load treatment journey.");
    } finally {
      setLoading(false);
    }
  }, [syncFormDefaults]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const uploadedDocs = useMemo(() => {
    const recordsStage = workspace?.milestones.find((m) => m.stageKey === "medical_records");
    return recordsStage?.relatedDocuments || [];
  }, [workspace]);

  const toggleStage = (stageKey: string) => {
    setExpandedStages((prev) => ({
      ...prev,
      [stageKey]: !prev[stageKey],
    }));
  };

  const jumpToStage = (stageKey: string) => {
    setExpandedStages((prev) => ({ ...prev, [stageKey]: true }));
    const el = document.getElementById(`journey-stage-${stageKey}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleEnquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!enquiryTreatment.trim()) return;
    setBusyAction("enquiry");
    setBannerMessage(null);
    try {
      const updated = await submitJourneyEnquiry({
        treatmentName: enquiryTreatment.trim(),
        homeCountry: enquiryHomeCountry.trim() || null,
        destinationCountry: "India",
        notes: enquiryNotes.trim() || null,
      });
      setWorkspace(updated);
      syncFormDefaults(updated);
      setShowEnquiryForm(false);
      setEnquiryNotes("");
      setBannerMessage({
        tone: "success",
        text: "Initial treatment enquiry recorded in your journey log.",
      });
      onOverviewUpdated?.();
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save enquiry.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConsultationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!consultProvider.trim() || !consultDateTime.trim()) return;
    setBusyAction("consultation");
    setBannerMessage(null);
    try {
      const res = await requestJourneyConsultation({
        providerName: consultProvider.trim(),
        appointmentType: consultType.trim(),
        scheduledAt: consultDateTime.trim(),
      });
      setWorkspace(res.workspace);
      syncFormDefaults(res.workspace);
      setShowConsultForm(false);
      setConsultProvider("");
      setConsultDateTime("");
      setBannerMessage({
        tone: "success",
        text: "Consultation request recorded as Requested. It remains pending until confirmed by the hospital or CareGo coordinator.",
      });
      onOverviewUpdated?.();
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not record consultation request.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTravelSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction("travel");
    setBannerMessage(null);
    try {
      const updated = await saveJourneyTravelCoordination({
        visaStatus,
        visaNotes: visaNotes.trim() || null,
        flightDetails: flightDetails.trim() || null,
        accommodationDetails: accommodationDetails.trim() || null,
        admissionDate: admissionDate.trim() || null,
        hospitalName: hospitalName.trim() || null,
        coordinatorNote: coordinatorNote.trim() || null,
      });
      setWorkspace(updated);
      syncFormDefaults(updated);
      setShowTravelForm(false);
      setBannerMessage({
        tone: "success",
        text: "Travel and admission coordination details saved.",
      });
      onOverviewUpdated?.();
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save travel details.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleFollowUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!followUpTitle.trim()) return;
    setBusyAction("followup");
    setBannerMessage(null);
    try {
      const res = await addJourneyFollowUpUpdate({
        eventKind: followUpKind,
        title: followUpTitle.trim(),
        eventDate: followUpDate.trim() || null,
        notes: followUpNotes.trim() || null,
        documentId: followUpDocumentId || null,
      });
      setWorkspace(res.workspace);
      syncFormDefaults(res.workspace);
      setShowFollowUpForm(false);
      setFollowUpTitle("");
      setFollowUpDate("");
      setFollowUpNotes("");
      setFollowUpDocumentId("");
      setBannerMessage({
        tone: "success",
        text: "Treatment and follow-up update added to your timeline.",
      });
      onOverviewUpdated?.();
    } catch (err) {
      setBannerMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not record follow-up update.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !workspace) {
    return (
      <section className="portal-section journey-centre">
        <div className="journey-loading-card">
          <RefreshCw size={20} className="spin" aria-hidden="true" />
          <div>
            <h2>Loading your treatment journey…</h2>
            <p>Retrieving your profile, records, case file review, consent, and hospital progress.</p>
          </div>
        </div>
      </section>
    );
  }

  if (error || !workspace) {
    return (
      <section className="portal-section journey-centre">
        <div className="journey-error-card">
          <AlertCircle size={22} aria-hidden="true" />
          <div>
            <h2>Unable to load treatment journey</h2>
            <p>{error || "An unexpected error occurred while reading your treatment progress."}</p>
            <button type="button" className="btn-primary" onClick={() => void loadWorkspace()}>
              Try Again
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { journey, nextAction, milestones, appointments, travelCoordination, followUpUpdates, activities, notifications } =
    workspace;

  return (
    <section className="portal-section journey-centre">
      {/* Page Header */}
      <header className="journey-page-header">
        <div>
          <span className="eyebrow">Patient Care Coordination</span>
          <h1>My Treatment Journey</h1>
          <p className="journey-subtitle">
            Follow your treatment coordination journey, review important updates and see what needs your attention.
          </p>
        </div>
        <div className="journey-header-actions">
          <button
            type="button"
            className="btn-outline"
            onClick={() => void loadWorkspace()}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "spin" : ""} aria-hidden="true" />
            Refresh Status
          </button>
          {nextAction.targetPath === "#consultation" ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setShowConsultForm(true);
                jumpToStage("hospital_consultation");
              }}
            >
              {nextAction.ctaLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <Link to={nextAction.targetPath} className="btn-primary">
              {nextAction.ctaLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

      {bannerMessage && (
        <div
          className={`journey-banner ${bannerMessage.tone === "error" ? "is-error" : "is-success"}`}
          role="status"
        >
          <span>{bannerMessage.text}</span>
          <button type="button" onClick={() => setBannerMessage(null)} aria-label="Dismiss notification">
            Dismiss
          </button>
        </div>
      )}

      {/* Real Notifications Strip (never fabricated) */}
      {notifications.length > 0 && (
        <div className="journey-notifications-strip" aria-label="Important updates">
          <div className="journey-notifications-head">
            <Bell size={16} aria-hidden="true" />
            <strong>Important updates ({notifications.length})</strong>
          </div>
          <div className="journey-notifications-grid">
            {notifications.map((notif) => (
              <Link key={notif.id} to={notif.targetPath} className="journey-notif-item">
                <div>
                  <span className="journey-notif-title">{notif.title}</span>
                  <p>{notif.detail}</p>
                </div>
                <span className="journey-notif-time">{formatShortDate(notif.timestamp)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Summary Overview Strip */}
      <div className="journey-overview-metrics" aria-label="Journey summary">
        <div className="journey-metric-card">
          <span className="journey-metric-label">Current stage</span>
          <strong className="journey-metric-value">
            Stage {journey.currentStageNumber}: {journey.currentStageTitle}
          </strong>
          <span className={statusBadgeClass(journey.status)}>
            {milestones.find((m) => m.stageKey === journey.currentStageKey)?.statusLabel || journey.status}
          </span>
        </div>

        <div className="journey-metric-card">
          <span className="journey-metric-label">Completed milestones</span>
          <strong className="journey-metric-value">
            {journey.completedCount} of {journey.totalStages} stages completed
          </strong>
          <div className="journey-progress-bar" aria-hidden="true">
            <div
              className="journey-progress-fill"
              style={{ width: `${Math.max(4, journey.overallProgressPercent)}%` }}
            />
          </div>
        </div>

        <div className="journey-metric-card">
          <span className="journey-metric-label">Selected treatment</span>
          <strong className="journey-metric-value">
            {journey.currentTreatment || "Not selected yet"}
          </strong>
          <span className="journey-metric-sub">
            {journey.homeCountry ? `Home country: ${journey.homeCountry}` : "Update in Patient Profile or Initial Enquiry"}
          </span>
        </div>

        <div className="journey-metric-card">
          <span className="journey-metric-label">Last updated</span>
          <strong className="journey-metric-value">
            {journey.lastUpdatedAt ? formatShortDate(journey.lastUpdatedAt) : "No recorded activity yet"}
          </strong>
          <span className="journey-metric-sub">Updates derive strictly from saved records</span>
        </div>
      </div>

      {/* Empty State for Newly Registered Patients */}
      {workspace.isNewEmptyJourney && (
        <div className="journey-empty-hero">
          <div className="journey-empty-icon" aria-hidden="true">
            <ShieldCheck size={28} />
          </div>
          <div className="journey-empty-copy">
            <h2>Your treatment journey starts here</h2>
            <p>
              Complete your profile and share your medical information to begin organising your healthcare journey with CareGo.
            </p>
            <div className="journey-empty-actions">
              <Link to="/patient/profile" className="btn-primary">
                Complete My Profile
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className="btn-outline">
                Explore How CareGo Works
              </Link>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setShowEnquiryForm((prev) => !prev)}
              >
                {showEnquiryForm ? "Close Enquiry Form" : "Record Treatment Interest"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Horizontal 10-Stage Stepper Indicator */}
      <div className="journey-stepper-card">
        <div className="journey-stepper-head">
          <h2>10-Stage Care Coordination Path</h2>
          <span className="journey-stepper-hint">Select any stage below to inspect status, records, and next steps</span>
        </div>
        <div className="journey-stepper-track" role="list">
          {milestones.map((m) => (
            <button
              key={m.stageKey}
              type="button"
              role="listitem"
              onClick={() => jumpToStage(m.stageKey)}
              className={`journey-stepper-node is-${m.status.toLowerCase()} ${
                journey.currentStageKey === m.stageKey ? "is-current" : ""
              }`}
            >
              <span className="journey-step-num">{m.stageNumber}</span>
              <span className="journey-step-title">{m.title}</span>
              <span className="journey-step-state">{m.statusLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Responsive Two-Column Workspace */}
      <div className="journey-main-grid">
        {/* Primary Column: 10-Stage Detailed Timeline */}
        <div className="journey-timeline-col">
          {milestones.map((stage: JourneyMilestoneItem) => {
            const isExpanded = Boolean(expandedStages[stage.stageKey]);
            return (
              <article
                key={stage.id}
                id={`journey-stage-${stage.stageKey}`}
                className={`milestone-card is-${stage.status.toLowerCase()} ${
                  journey.currentStageKey === stage.stageKey ? "is-active-stage" : ""
                }`}
              >
                <button
                  type="button"
                  className="milestone-card-header"
                  onClick={() => toggleStage(stage.stageKey)}
                  aria-expanded={isExpanded}
                >
                  <div className="milestone-header-left">
                    <span className={`milestone-stage-circle is-${stage.status.toLowerCase()}`}>
                      {stage.status === "COMPLETED" ? <CheckCircle2 size={16} /> : stage.stageNumber}
                    </span>
                    <div>
                      <div className="milestone-title-row">
                        <h3>
                          {stage.stageNumber}. {stage.title}
                        </h3>
                        <span className={statusBadgeClass(stage.status)}>{stage.statusLabel}</span>
                      </div>
                      <p className="milestone-short-desc">{stage.description}</p>
                    </div>
                  </div>
                  <div className="milestone-header-right">
                    <span className="milestone-date-meta">
                      {stage.completedAt
                        ? `Completed ${formatShortDate(stage.completedAt)}`
                        : `Updated ${formatShortDate(stage.updatedAt)}`}
                    </span>
                    {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="milestone-card-body">
                    <div className="milestone-meta-grid">
                      <div>
                        <span className="milestone-meta-label">What this stage means</span>
                        <p>{stage.meaning}</p>
                      </div>
                      <div>
                        <span className="milestone-meta-label">Responsible party</span>
                        <p>
                          <strong>{stage.responsibleParty}</strong>
                        </p>
                      </div>
                    </div>

                    {stage.blockerReason && (
                      <div className="milestone-blocker-box" role="alert">
                        <AlertCircle size={16} aria-hidden="true" />
                        <span>{stage.blockerReason}</span>
                      </div>
                    )}

                    {/* Verified DB Facts Summary */}
                    <div className="milestone-facts-box">
                      <span className="milestone-meta-label">Recorded facts in CareGo</span>
                      <ul>
                        {stage.factsSummary.map((fact, idx) => (
                          <li key={idx}>{fact}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Linked Medical Documents */}
                    {stage.relatedDocuments.length > 0 && (
                      <div className="milestone-docs-list">
                        <span className="milestone-meta-label">Linked records</span>
                        <div className="milestone-doc-chips">
                          {stage.relatedDocuments.map((doc) => (
                            <Link key={doc.id} to="/patient/records" className="milestone-doc-chip">
                              <FileText size={14} aria-hidden="true" />
                              <span>{doc.documentName}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Stage 1 Action Drawer: Initial Enquiry */}
                    {stage.stageKey === "initial_enquiry" && (
                      <div className="milestone-subpanel">
                        <div className="milestone-subpanel-actions">
                          <button
                            type="button"
                            className="btn-outline btn-sm"
                            onClick={() => setShowEnquiryForm((prev) => !prev)}
                          >
                            {showEnquiryForm ? "Cancel" : stage.status === "COMPLETED" ? "Update Treatment Interest" : "Record Initial Enquiry"}
                          </button>
                        </div>

                        {showEnquiryForm && (
                          <form className="journey-inline-form" onSubmit={(e) => void handleEnquirySubmit(e)}>
                            <div className="journey-form-row">
                              <label>
                                Treatment or procedure interest
                                <input
                                  type="text"
                                  required
                                  placeholder="e.g., Total Knee Replacement"
                                  value={enquiryTreatment}
                                  onChange={(e) => setEnquiryTreatment(e.target.value)}
                                />
                              </label>
                              <label>
                                Home country
                                <input
                                  type="text"
                                  placeholder="e.g., Kenya"
                                  value={enquiryHomeCountry}
                                  onChange={(e) => setEnquiryHomeCountry(e.target.value)}
                                />
                              </label>
                            </div>
                            <label>
                              Patient notes (optional)
                              <textarea
                                rows={2}
                                placeholder="Preferred timeframe, city preference in India, or questions"
                                value={enquiryNotes}
                                onChange={(e) => setEnquiryNotes(e.target.value)}
                              />
                            </label>
                            <div className="journey-form-submit">
                              <button type="submit" className="btn-primary btn-sm" disabled={busyAction === "enquiry"}>
                                {busyAction === "enquiry" ? "Saving…" : "Save Treatment Enquiry"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Stage 8 Subpanel: Hospital Selection & Consultation Appointments */}
                    {stage.stageKey === "hospital_consultation" && (
                      <div className="milestone-subpanel">
                        <div className="milestone-subpanel-head">
                          <div className="milestone-subpanel-title">
                            <Stethoscope size={16} aria-hidden="true" />
                            <strong>Consultation requests & confirmed appointments</strong>
                          </div>
                          <button
                            type="button"
                            className="btn-outline btn-sm"
                            onClick={() => setShowConsultForm((prev) => !prev)}
                          >
                            {showConsultForm ? "Close Form" : "Request Consultation"}
                          </button>
                        </div>

                        {appointments.length === 0 ? (
                          <p className="journey-muted-note">
                            No consultation requested or confirmed yet. Requesting a consultation records your preferred time and awaits hospital or coordinator confirmation.
                          </p>
                        ) : (
                          <ul className="journey-appt-list">
                            {appointments.map((appt) => (
                              <li key={appt.id} className="journey-appt-item">
                                <div>
                                  <strong>{appt.providerName}</strong>
                                  <span>
                                    {appt.appointmentType} · Preferred / Scheduled: {appt.scheduledAt}
                                  </span>
                                </div>
                                <span
                                  className={`journey-appt-badge ${
                                    appt.status === "CONFIRMED" || appt.status === "COMPLETED"
                                      ? "is-confirmed"
                                      : appt.status === "CANCELLED"
                                        ? "is-cancelled"
                                        : "is-requested"
                                  }`}
                                >
                                  {appt.status === "CONFIRMED"
                                    ? "Confirmed"
                                    : appt.status === "COMPLETED"
                                      ? "Completed"
                                      : appt.status === "CANCELLED"
                                        ? "Cancelled"
                                        : "Requested — Awaiting Confirmation"}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {showConsultForm && (
                          <form className="journey-inline-form" onSubmit={(e) => void handleConsultationSubmit(e)}>
                            <div className="journey-form-row">
                              <label>
                                Selected hospital or doctor
                                <input
                                  type="text"
                                  required
                                  placeholder="e.g., Apollo Hospitals Chennai"
                                  value={consultProvider}
                                  onChange={(e) => setConsultProvider(e.target.value)}
                                />
                              </label>
                              <label>
                                Consultation type
                                <input
                                  type="text"
                                  required
                                  value={consultType}
                                  onChange={(e) => setConsultType(e.target.value)}
                                />
                              </label>
                            </div>
                            <label>
                              Preferred date and time (e.g., 2027-02-15 10:30 IST)
                              <input
                                type="text"
                                required
                                placeholder="YYYY-MM-DD HH:MM timezone"
                                value={consultDateTime}
                                onChange={(e) => setConsultDateTime(e.target.value)}
                              />
                            </label>
                            <div className="journey-form-submit">
                              <button type="submit" className="btn-primary btn-sm" disabled={busyAction === "consultation"}>
                                {busyAction === "consultation" ? "Submitting…" : "Submit Consultation Request"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Stage 9 Subpanel: Travel, Visa & Admission Coordination */}
                    {stage.stageKey === "travel_coordination" && (
                      <div className="milestone-subpanel">
                        <div className="milestone-subpanel-head">
                          <div className="milestone-subpanel-title">
                            <Plane size={16} aria-hidden="true" />
                            <strong>Visa, Travel & Admission Readiness</strong>
                          </div>
                          <button
                            type="button"
                            className="btn-outline btn-sm"
                            onClick={() => setShowTravelForm((prev) => !prev)}
                          >
                            {showTravelForm ? "Close Editor" : "Update Travel & Visa Notes"}
                          </button>
                        </div>

                        <div className="journey-honesty-note">
                          <Info size={16} aria-hidden="true" />
                          <span>
                            <strong>Medical Visa Notice:</strong>{" "}
                            {travelCoordination?.visaDisclaimer || "CareGo does not guarantee visa approval."} Embassy rules and documentation requirements remain the responsibility of the applicant and issuing authority.
                          </span>
                        </div>

                        {showTravelForm && (
                          <form className="journey-inline-form" onSubmit={(e) => void handleTravelSubmit(e)}>
                            <div className="journey-form-row">
                              <label>
                                Medical visa status
                                <select
                                  value={visaStatus}
                                  onChange={(e) => setVisaStatus(e.target.value as VisaStatus)}
                                >
                                  <option value="NOT_STARTED">Not started</option>
                                  <option value="IN_PREPARATION">In preparation</option>
                                  <option value="APPLIED">Visa application submitted</option>
                                  <option value="APPROVED">Visa approved</option>
                                  <option value="NOT_NEEDED">Not needed</option>
                                </select>
                              </label>
                              <label>
                                Target admission date (if confirmed/planned)
                                <input
                                  type="date"
                                  value={admissionDate}
                                  onChange={(e) => setAdmissionDate(e.target.value)}
                                />
                              </label>
                            </div>
                            <div className="journey-form-row">
                              <label>
                                Coordinating hospital
                                <input
                                  type="text"
                                  placeholder="Hospital name"
                                  value={hospitalName}
                                  onChange={(e) => setHospitalName(e.target.value)}
                                />
                              </label>
                              <label>
                                Flight arrival / itinerary note
                                <input
                                  type="text"
                                  placeholder="Flight number or planned arrival window"
                                  value={flightDetails}
                                  onChange={(e) => setFlightDetails(e.target.value)}
                                />
                              </label>
                            </div>
                            <div className="journey-form-row">
                              <label>
                                Accommodation / companion note
                                <input
                                  type="text"
                                  placeholder="Hotel or hospital guest house"
                                  value={accommodationDetails}
                                  onChange={(e) => setAccommodationDetails(e.target.value)}
                                />
                              </label>
                              <label>
                                Visa invitation / FRRO notes
                                <input
                                  type="text"
                                  placeholder="Invitation letter reference or embassy notes"
                                  value={visaNotes}
                                  onChange={(e) => setVisaNotes(e.target.value)}
                                />
                              </label>
                            </div>
                            <label>
                              Coordinator coordination note (optional)
                              <textarea
                                rows={2}
                                value={coordinatorNote}
                                onChange={(e) => setCoordinatorNote(e.target.value)}
                              />
                            </label>
                            <div className="journey-form-submit">
                              <button type="submit" className="btn-primary btn-sm" disabled={busyAction === "travel"}>
                                {busyAction === "travel" ? "Saving…" : "Save Travel Coordination"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Stage 10 Subpanel: Treatment & Follow-Up */}
                    {stage.stageKey === "treatment_followup" && (
                      <div className="milestone-subpanel">
                        <div className="milestone-subpanel-head">
                          <div className="milestone-subpanel-title">
                            <CalendarCheck size={16} aria-hidden="true" />
                            <strong>Treatment, Discharge & Post-Care Follow-Ups</strong>
                          </div>
                          <button
                            type="button"
                            className="btn-outline btn-sm"
                            onClick={() => setShowFollowUpForm((prev) => !prev)}
                          >
                            {showFollowUpForm ? "Close Form" : "Add Treatment / Follow-Up Update"}
                          </button>
                        </div>

                        {followUpUpdates.length === 0 ? (
                          <p className="journey-muted-note">
                            No treatment completion, discharge summary, or follow-up updates recorded yet.
                          </p>
                        ) : (
                          <ul className="journey-followup-list">
                            {followUpUpdates.map((upd) => (
                              <li key={upd.id} className="journey-followup-item">
                                <div>
                                  <strong>{upd.title}</strong>
                                  <span>
                                    {upd.eventKind.replace(/_/g, " ")}
                                    {upd.eventDate ? ` · ${upd.eventDate}` : ""}
                                    {upd.documentName ? ` · Linked file: ${upd.documentName}` : ""}
                                  </span>
                                  {upd.notes && <p>{upd.notes}</p>}
                                </div>
                                <span className="journey-actor-tag">{upd.actorType}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {showFollowUpForm && (
                          <form className="journey-inline-form" onSubmit={(e) => void handleFollowUpSubmit(e)}>
                            <div className="journey-form-row">
                              <label>
                                Update type
                                <select
                                  value={followUpKind}
                                  onChange={(e) => setFollowUpKind(e.target.value as FollowUpEventKind)}
                                >
                                  <option value="FOLLOW_UP_NOTE">Post-treatment note</option>
                                  <option value="ADMISSION_CONFIRMED">Hospital admission confirmed</option>
                                  <option value="DISCHARGE_SUMMARY_ADDED">Discharge summary attached</option>
                                  <option value="TREATMENT_COMPLETED">Treatment completed</option>
                                  <option value="FOLLOW_UP_SCHEDULED">Follow-up consultation scheduled</option>
                                </select>
                              </label>
                              <label>
                                Event date (optional)
                                <input
                                  type="date"
                                  value={followUpDate}
                                  onChange={(e) => setFollowUpDate(e.target.value)}
                                />
                              </label>
                            </div>
                            <label>
                              Update title
                              <input
                                type="text"
                                required
                                placeholder="e.g., Post-discharge physiotherapy check-in"
                                value={followUpTitle}
                                onChange={(e) => setFollowUpTitle(e.target.value)}
                              />
                            </label>
                            {uploadedDocs.length > 0 && (
                              <label>
                                Link discharge or follow-up document from Medical Records (optional)
                                <select
                                  value={followUpDocumentId}
                                  onChange={(e) => setFollowUpDocumentId(e.target.value)}
                                >
                                  <option value="">None selected</option>
                                  {uploadedDocs.map((doc) => (
                                    <option key={doc.id} value={doc.id}>
                                      {doc.documentName} ({doc.category})
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <label>
                              Details / notes
                              <textarea
                                rows={2}
                                placeholder="Summary of discharge instructions or follow-up plan"
                                value={followUpNotes}
                                onChange={(e) => setFollowUpNotes(e.target.value)}
                              />
                            </label>
                            <div className="journey-form-submit">
                              <button type="submit" className="btn-primary btn-sm" disabled={busyAction === "followup"}>
                                {busyAction === "followup" ? "Saving…" : "Save Follow-Up Update"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {/* Stage CTA Footer */}
                    {stage.actionLabel && stage.actionPath && stage.actionPath !== "/patient/journey" && (
                      <div className="milestone-footer-cta">
                        <Link to={stage.actionPath} className="btn-outline btn-sm">
                          {stage.actionLabel}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* Secondary Column: Next Required Action + Real Activity Log */}
        <aside className="journey-sidebar-col">
          {/* Dynamic Next Step Card (Zero fake Simulate completion button) */}
          <div className="journey-next-panel">
            <span className="journey-next-eyebrow">Your Next Step</span>
            <h2>{nextAction.title}</h2>
            <p>{nextAction.description}</p>
            {nextAction.targetPath === "#consultation" ? (
              <button
                type="button"
                className="btn-primary journey-full-btn"
                onClick={() => {
                  setShowConsultForm(true);
                  jumpToStage("hospital_consultation");
                }}
              >
                {nextAction.ctaLabel}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <Link to={nextAction.targetPath} className="btn-primary journey-full-btn">
                {nextAction.ctaLabel}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>

          {/* Timestamped Activity Log */}
          <div className="journey-activity-panel">
            <div className="journey-activity-head">
              <div>
                <h2>Activity Log</h2>
                <p>Chronological record of actions across your CareGo workspace</p>
              </div>
              <Clock size={18} aria-hidden="true" />
            </div>

            {activities.length === 0 ? (
              <div className="journey-activity-empty">
                <p>
                  No journey events have been recorded yet. Updates appear here automatically as you update your profile, upload records, grant hospital consent, or receive hospital responses.
                </p>
              </div>
            ) : (
              <ol className="journey-activity-list">
                {activities.map((item) => (
                  <li key={item.id} className={`journey-activity-item tone-${item.statusTone}`}>
                    <div className="journey-activity-top">
                      <strong>{item.title}</strong>
                      <span className="journey-actor-tag">{item.actorType}</span>
                    </div>
                    <p>{item.description}</p>
                    <div className="journey-activity-meta">
                      <span>{item.sourceLabel}</span>
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Transparency & Trust Box */}
          <div className="journey-trust-card">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Real Status Verification</strong>
              <p>
                Every stage above reflects verified entries in your CareGo account. Hospital quotations, case reviews, and appointments only show confirmed when recorded by the relevant hospital or CareGo coordinator.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
