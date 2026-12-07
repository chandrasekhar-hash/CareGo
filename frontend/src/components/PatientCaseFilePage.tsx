import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  HelpCircle,
  History,
  Info,
  LoaderCircle,
  MessageSquareWarning,
  Pill,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Button } from "./ui";
import { DocumentPreviewModal } from "./DocumentPreviewModal";
import { issueDocumentAccessUrl } from "../lib/medicalDocumentsApi";
import {
  addCaseEntry,
  createHospitalSharingGrant,
  deleteCaseEntry,
  fetchCaseWorkspace,
  generateStructuredCaseSummary,
  revokeHospitalSharingGrant,
  saveCaseTreatmentNotes,
  searchHospitalsForCaseSharing,
  submitCaseConfirmation,
  submitCaseForHumanReview,
  updateCaseEntry,
  type PickerHospitalItem,
} from "../lib/medicalCaseFileApi";
import type { MedicalDocumentItem } from "../types/medicalDocuments";
import type {
  CaseConfirmationItem,
  CaseEntryItem,
  CaseTargetSection,
  PatientCaseWorkspace,
} from "../types/medicalCaseFile";

type CaseTabKey =
  | "overview"
  | "history"
  | "meds_allergies"
  | "reports"
  | "timeline"
  | "review_sharing";

const CASE_TABS: Array<{ key: CaseTabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "history", label: "Medical History" },
  { key: "meds_allergies", label: "Medications & Allergies" },
  { key: "reports", label: "Reports & Investigations" },
  { key: "timeline", label: "Timeline" },
  { key: "review_sharing", label: "Review & Sharing" },
];

function formatDate(iso: string | null): string {
  if (!iso) return "Date not provided";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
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

function statusBadgeClass(status: PatientCaseWorkspace["caseFile"]["headerStatus"]): string {
  if (status === "Verified by authorised reviewer") return "case-status-pill verified";
  if (status === "Ready for human review") return "case-status-pill ready";
  if (status === "Awaiting patient confirmation" || status === "Information being organised") {
    return "case-status-pill organising";
  }
  if (status === "Records available") return "case-status-pill records";
  return "case-status-pill neutral";
}

function SectionConfirmationBar({
  sectionKey,
  latestConfirmation,
  busy,
  onAction,
}: {
  sectionKey: CaseTargetSection;
  latestConfirmation: CaseConfirmationItem | null;
  busy: boolean;
  onAction: (section: CaseTargetSection, action: "CONFIRMED" | "MARKED_INCORRECT" | "CLARIFICATION_REQUESTED", note?: string) => void;
}) {
  const [noteInput, setNoteInput] = useState("");
  const [mode, setMode] = useState<"MARKED_INCORRECT" | "CLARIFICATION_REQUESTED" | null>(null);

  return (
    <div className="case-confirm-bar">
      <div className="case-confirm-status">
        {latestConfirmation ? (
          <span>
            Last patient action:{" "}
            <b>
              {latestConfirmation.action === "CONFIRMED"
                ? "Confirmed by patient (not clinically verified)"
                : latestConfirmation.action === "MARKED_INCORRECT"
                  ? "Marked incorrect — correction requested"
                  : latestConfirmation.action === "CLARIFICATION_REQUESTED"
                    ? "Clarification requested"
                    : "Corrected"}
            </b>{" "}
            · {formatDateTime(latestConfirmation.createdAt)}
            {latestConfirmation.note ? ` — "${latestConfirmation.note}"` : ""}
          </span>
        ) : (
          <span>Not yet reviewed or confirmed by patient.</span>
        )}
      </div>

      <div className="case-confirm-actions">
        <button
          type="button"
          className="case-btn-confirm"
          disabled={busy}
          onClick={() => onAction(sectionKey, "CONFIRMED")}
        >
          <Check size={14} /> Confirm information
        </button>
        <button
          type="button"
          className="icon-text-btn"
          disabled={busy}
          onClick={() => {
            setMode("MARKED_INCORRECT");
            setNoteInput("");
          }}
        >
          <XCircle size={14} /> Mark as incorrect
        </button>
        <button
          type="button"
          className="icon-text-btn"
          disabled={busy}
          onClick={() => {
            setMode("CLARIFICATION_REQUESTED");
            setNoteInput("");
          }}
        >
          <HelpCircle size={14} /> Request clarification
        </button>
      </div>

      {mode && (
        <div className="case-inline-note-box">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={
              mode === "MARKED_INCORRECT"
                ? "Describe what appears incorrect..."
                : "Describe what needs clarification..."
            }
          />
          <button
            type="button"
            className="icon-text-btn"
            disabled={busy}
            onClick={() => {
              onAction(sectionKey, mode, noteInput.trim() || undefined);
              setMode(null);
              setNoteInput("");
            }}
          >
            Submit note
          </button>
          <button type="button" className="icon-text-btn" onClick={() => setMode(null)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

export function PatientCaseFilePage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const [workspace, setWorkspace] = useState<PatientCaseWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<CaseTabKey>("overview");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Preview modal for original uploaded source documents
  const [previewDoc, setPreviewDoc] = useState<MedicalDocumentItem | null>(null);

  // Treatment notes state
  const [prevTreatmentNotes, setPrevTreatmentNotes] = useState("");
  const [questionsNotes, setQuestionsNotes] = useState("");

  // Timeline / Entry creator & editor state
  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryKind, setEntryKind] = useState<"TIMELINE_EVENT" | "MISSING_INFO" | "CONFLICT">("TIMELINE_EVENT");
  const [eventType, setEventType] = useState("Consultation");
  const [entryTitle, setEntryTitle] = useState("");
  const [entryDescription, setEntryDescription] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [sourceDocId, setSourceDocId] = useState("");
  const [sourcePage, setSourcePage] = useState("");
  const [sourceSection, setSourceSection] = useState("");

  // Structured summary preview visibility
  const [showSummaryPreview, setShowSummaryPreview] = useState(false);

  // Consent-based Hospital Sharing state
  const [hospitalSearchCity, setHospitalSearchCity] = useState("Chennai");
  const [hospitalSearchQuery, setHospitalSearchQuery] = useState("");
  const [hospitalResults, setHospitalResults] = useState<PickerHospitalItem[]>([]);
  const [searchingHospitals, setSearchingHospitals] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState<PickerHospitalItem | null>(null);
  const [customHospitalName, setCustomHospitalName] = useState("");
  const [includeCaseSummary, setIncludeCaseSummary] = useState(true);
  const [selectedDocIdsForSharing, setSelectedDocIdsForSharing] = useState<string[]>([]);
  const [sharingPurpose, setSharingPurpose] = useState(
    "Medical evaluation and hospital treatment quotation request",
  );
  const [explicitShareConsentChecked, setExplicitShareConsentChecked] = useState(false);

  function hydrate(data: PatientCaseWorkspace) {
    setWorkspace(data);
    setPrevTreatmentNotes(data.caseFile.previousTreatmentNotes || "");
    setQuestionsNotes(data.caseFile.questionsOrConcerns || "");
    if (data.generatedSummary) {
      setShowSummaryPreview(true);
    }
  }

  async function refresh() {
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchCaseWorkspace();
      hydrate(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to load your Medical Case File.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function applyWorkspaceUpdate(next: PatientCaseWorkspace, msg?: string) {
    hydrate(next);
    onOverviewUpdated();
    if (msg) setFeedback({ ok: true, text: msg });
  }

  async function handleDownloadDocument(docItem: MedicalDocumentItem) {
    try {
      const access = await issueDocumentAccessUrl(docItem.id, "attachment");
      const res = await fetch(access.url, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Unable to download document.");
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = docItem.originalFileName || docItem.documentName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Download failed." });
    }
  }

  function openSourceDocumentById(docId: string | null) {
    if (!docId || !workspace) return;
    const found = workspace.sections.reports.documents.find((d) => d.id === docId);
    if (found) {
      setPreviewDoc(found);
    }
  }

  async function handleSectionConfirm(
    section: CaseTargetSection,
    action: "CONFIRMED" | "MARKED_INCORRECT" | "CLARIFICATION_REQUESTED",
    note?: string,
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await submitCaseConfirmation({
        targetSection: section,
        action,
        note: note || null,
      });
      applyWorkspaceUpdate(
        next,
        action === "CONFIRMED"
          ? "Patient confirmation recorded (not clinical verification)."
          : "Feedback saved for coordinator clarification.",
      );
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Action failed." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTreatmentNotes(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const next = await saveCaseTreatmentNotes({
        previousTreatmentNotes: prevTreatmentNotes.trim() || null,
        questionsOrConcerns: questionsNotes.trim() || null,
      });
      applyWorkspaceUpdate(next, "Treatment context and questions saved.");
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  function openNewEntry(kind: "TIMELINE_EVENT" | "MISSING_INFO" | "CONFLICT" = "TIMELINE_EVENT") {
    setEditingEntryId(null);
    setEntryKind(kind);
    setEventType(
      kind === "MISSING_INFO"
        ? "Missing Information"
        : kind === "CONFLICT"
          ? "Conflicting Information"
          : workspace?.timelineEventTypes?.[0] || "Consultation",
    );
    setEntryTitle("");
    setEntryDescription("");
    setEntryDate("");
    setSourceDocId("");
    setSourcePage("");
    setSourceSection("");
    setEntryFormOpen(true);
  }

  function openEditEntry(entry: CaseEntryItem) {
    setEditingEntryId(entry.id);
    setEntryKind(entry.entryKind === "CLINICAL_FINDING" ? "TIMELINE_EVENT" : entry.entryKind);
    setEventType(entry.eventType);
    setEntryTitle(entry.title);
    setEntryDescription(entry.description);
    setEntryDate(entry.entryDate || "");
    setSourceDocId(entry.sourceDocumentId || "");
    setSourcePage(entry.sourcePage || "");
    setSourceSection(entry.sourceSection || "");
    setEntryFormOpen(true);
  }

  async function handleEntrySubmit(e: FormEvent) {
    e.preventDefault();
    if (entryTitle.trim().length < 2 || entryDescription.trim().length < 2) {
      setFeedback({ ok: false, text: "Enter both a title and a clear description." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const next = editingEntryId
        ? await updateCaseEntry(editingEntryId, {
            eventType: eventType.trim(),
            title: entryTitle.trim(),
            description: entryDescription.trim(),
            entryDate: entryDate.trim() || null,
            sourceDocumentId: sourceDocId || null,
            sourcePage: sourcePage.trim() || null,
            sourceSection: sourceSection.trim() || null,
          })
        : await addCaseEntry({
            entryKind,
            eventType: eventType.trim(),
            title: entryTitle.trim(),
            description: entryDescription.trim(),
            entryDate: entryDate.trim() || null,
            originType: "PATIENT_REPORTED",
            sourceDocumentId: sourceDocId || null,
            sourcePage: sourcePage.trim() || null,
            sourceSection: sourceSection.trim() || null,
          });
      setEntryFormOpen(false);
      applyWorkspaceUpdate(next, editingEntryId ? "Case entry updated." : "Timeline entry added.");
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Unable to save entry." });
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateSummary() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await generateStructuredCaseSummary();
      hydrate(res.workspace);
      setShowSummaryPreview(true);
      onOverviewUpdated();
      setFeedback({
        ok: true,
        text: "Structured organisational summary compiled from your saved records and profile.",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to generate structured summary.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitForHumanReview() {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await submitCaseForHumanReview();
      applyWorkspaceUpdate(
        next,
        "Your case file has been marked Ready for Human Review (awaiting authorised reviewer).",
      );
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to submit case for review.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleHospitalSearch(e?: FormEvent) {
    e?.preventDefault();
    setSearchingHospitals(true);
    try {
      const items = await searchHospitalsForCaseSharing(hospitalSearchCity, hospitalSearchQuery);
      setHospitalResults(items);
    } finally {
      setSearchingHospitals(false);
    }
  }

  async function handleGrantHospitalSharing(e: FormEvent) {
    e.preventDefault();
    const targetName = selectedHospital?.name || customHospitalName.trim();
    if (!targetName) {
      setFeedback({ ok: false, text: "Select a hospital from search results or specify its name." });
      return;
    }
    if (!explicitShareConsentChecked) {
      setFeedback({
        ok: false,
        text: "You must explicitly check the hospital sharing authorisation box.",
      });
      return;
    }
    if (!includeCaseSummary && selectedDocIdsForSharing.length === 0) {
      setFeedback({
        ok: false,
        text: "Select at least one document or include the structured case summary.",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const next = await createHospitalSharingGrant({
        hospitalId: selectedHospital?.id || null,
        hospitalName: targetName,
        hospitalCity: selectedHospital?.city || hospitalSearchCity.trim() || null,
        includeCaseSummary,
        documentIds: selectedDocIdsForSharing,
        purpose: sharingPurpose.trim() || "Hospital case evaluation and treatment estimation",
        consentVersion: "v1.0-2026",
      });
      setExplicitShareConsentChecked(false);
      setSelectedHospital(null);
      setCustomHospitalName("");
      setSelectedDocIdsForSharing([]);
      applyWorkspaceUpdate(next, `Explicit sharing consent recorded for ${targetName}.`);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Unable to grant consent." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeGrant(grantId: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await revokeHospitalSharingGrant(grantId);
      applyWorkspaceUpdate(next, "Hospital sharing permission revoked.");
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Unable to revoke access." });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="portal-guard-card">
        <LoaderCircle className="spin" size={20} />
        <p>Loading your Medical Case File...</p>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="panel">
        <p className="form-error">{loadError || "Unable to load case file."}</p>
        <Button type="button" onClick={() => void refresh()}>
          Retry
        </Button>
      </div>
    );
  }

  const { caseFile, sections, timeline, workflowStages, generatedSummary, sharingGrants } = workspace;
  const docs = sections.reports.documents;

  return (
    <div className="case-centre">
      {/* Page Header */}
      <div className="portal-page-header">
        <div>
          <div className="case-header-badges">
            <span className={statusBadgeClass(caseFile.headerStatus)}>
              {caseFile.headerStatus}
            </span>
            <span className="case-origin-note">
              Patient-owned structured workspace
            </span>
          </div>
          <h1>My Medical Case File</h1>
          <p>
            Review and organise your medical information in one structured file before sharing it
            with healthcare providers.
          </p>
        </div>

        <div className="case-header-actions">
          <Button to="/patient/records" variant="secondary">
            <FilePlus2 size={15} /> Add Medical Records
          </Button>
          <Button
            type="button"
            onClick={() => setActiveTab(workspace.isEmptyCase ? "overview" : "review_sharing")}
          >
            <ClipboardCheck size={15} /> Review My Information
          </Button>
        </div>
      </div>

      {/* Non-diagnostic Clinical & Provenance Boundary Banner */}
      <div className="case-boundary-banner" role="note">
        <ShieldCheck size={18} aria-hidden="true" />
        <div>
          <strong>Organisational case file — not a clinical diagnosis.</strong>{" "}
          <span>
            Patient-confirmed details remain distinct from clinical verification by an authorised
            reviewer. {caseFile.extractionCapabilityNotice}
          </span>
        </div>
      </div>

      {feedback && (
        <p className={feedback.ok ? "inline-success" : "form-error"} role="status">
          {feedback.ok && <CheckCircle2 size={15} />}
          {feedback.text}
        </p>
      )}

      {/* Honest Empty State */}
      {workspace.isEmptyCase ? (
        <div className="panel case-empty-state">
          <span className="empty-state-icon">
            <FolderOpen size={30} aria-hidden="true" />
          </span>
          <h2>Your medical case file starts here.</h2>
          <p>
            Upload your prescriptions, reports and medical documents. CareGo will help organise the
            available information into a structured file for your review.
          </p>
          <div className="case-empty-actions">
            <Button to="/patient/records">Upload Medical Records</Button>
            <Button to="/how-it-works" variant="secondary">
              Learn How It Works <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Section Navigation Tabs */}
          <div className="case-tabs-bar" role="tablist" aria-label="Case file sections">
            {CASE_TABS.map((t) => (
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

          {/* 1. OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="case-tab-stack">
              {/* Structured Summary Generator Card */}
              <div className="panel case-summary-generator">
                <div className="case-summary-gen-head">
                  <div>
                    <h2>
                      <Sparkles size={17} aria-hidden="true" /> Organised Case Summary
                    </h2>
                    <p>
                      Compile your saved background, medications, allergies, uploaded document
                      references, and open clarifications into an organisational overview.
                    </p>
                  </div>
                  <Button type="button" loading={busy} onClick={() => void handleGenerateSummary()}>
                    Generate Structured Case Summary
                  </Button>
                </div>

                {showSummaryPreview && generatedSummary && (
                  <div className="generated-summary-box">
                    <div className="summary-disclaimer-strip">
                      <AlertCircle size={15} aria-hidden="true" />
                      <div>
                        <b>{generatedSummary.nonDiagnosticNotice}</b>
                        <small>{generatedSummary.extractionCapabilityNotice}</small>
                      </div>
                    </div>

                    <div className="summary-grid-two">
                      <div>
                        <h4>Patient Background</h4>
                        <p>
                          {generatedSummary.patientBackground.fullName}
                          {generatedSummary.patientBackground.country
                            ? ` · ${generatedSummary.patientBackground.country}`
                            : ""}
                          {generatedSummary.patientBackground.dateOfBirth
                            ? ` · DOB: ${generatedSummary.patientBackground.dateOfBirth}`
                            : ""}
                        </p>
                      </div>
                      <div>
                        <h4>Stated Medical Concern</h4>
                        {generatedSummary.statedMedicalConcern.length > 0 ? (
                          <ul>
                            {generatedSummary.statedMedicalConcern.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="muted-line">Not provided.</p>
                        )}
                      </div>
                      <div>
                        <h4>Documented History &amp; Previous Procedures</h4>
                        {generatedSummary.documentedMedicalHistory.length > 0 ||
                        generatedSummary.previousProcedures.length > 0 ? (
                          <ul>
                            {[
                              ...generatedSummary.documentedMedicalHistory,
                              ...generatedSummary.previousProcedures,
                            ].map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="muted-line">Not provided.</p>
                        )}
                      </div>
                      <div>
                        <h4>Medications &amp; Allergies (Unverified Self-Reported)</h4>
                        <p>
                          <b>Medications:</b>{" "}
                          {generatedSummary.currentMedications.length > 0
                            ? generatedSummary.currentMedications
                                .map((m) => `${m.name}${m.dosage ? ` (${m.dosage})` : ""}`)
                                .join(", ")
                            : sections.medications.status === "NONE_KNOWN"
                              ? "None reported"
                              : "Not provided"}
                        </p>
                        <p>
                          <b>Allergies:</b>{" "}
                          {generatedSummary.knownAllergies.length > 0
                            ? generatedSummary.knownAllergies.map((a) => a.substance).join(", ")
                            : sections.allergies.status === "NONE_KNOWN"
                              ? "None reported"
                              : "Not provided"}
                        </p>
                      </div>
                      <div>
                        <h4>Investigations &amp; Source References</h4>
                        {generatedSummary.investigationsAndReports.length > 0 ? (
                          <ul>
                            {generatedSummary.investigationsAndReports.map((r) => (
                              <li key={`${r.documentName}-${r.category}`}>
                                {r.documentName} ({r.category} · {formatDate(r.documentDate)}) —{" "}
                                <i>{r.processingLabel}</i>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="muted-line">No uploaded reports linked yet.</p>
                        )}
                      </div>
                      <div>
                        <h4>Missing or Unclear Information Requiring Confirmation</h4>
                        {generatedSummary.missingOrUnclearInformation.length > 0 ? (
                          <ul>
                            {generatedSummary.missingOrUnclearInformation.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="muted-line">No missing flags currently recorded.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* A–F Overview Grid */}
              <div className="case-overview-grid">
                {/* A. Medical Background */}
                <section className="panel case-section-box">
                  <div className="case-box-head">
                    <h3>A. Medical Background</h3>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => setActiveTab("history")}
                    >
                      Manage &amp; Confirm
                    </button>
                  </div>
                  <p className="case-origin-caption">Origin: Provided directly by patient</p>
                  <ul className="case-bullet-list">
                    <li>
                      <b>Reported conditions:</b>{" "}
                      {sections.medicalBackground.conditions.length > 0
                        ? sections.medicalBackground.conditions.map((c) => c.conditionName).join(", ")
                        : "Not provided"}
                    </li>
                    <li>
                      <b>Previous surgeries &amp; history:</b>{" "}
                      {sections.medicalBackground.surgeriesAndHistory.length > 0
                        ? sections.medicalBackground.surgeriesAndHistory
                            .map((h) => `${h.historyType}: ${h.description}`)
                            .join("; ")
                        : "Not provided"}
                    </li>
                    <li>
                      <b>Family history:</b>{" "}
                      {sections.medicalBackground.familyHistory.length > 0
                        ? sections.medicalBackground.familyHistory.map((f) => f.description).join("; ")
                        : "Not provided"}
                    </li>
                  </ul>
                </section>

                {/* B & C. Medications & Allergies */}
                <section className="panel case-section-box">
                  <div className="case-box-head">
                    <h3>B &amp; C. Medications and Allergies</h3>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => setActiveTab("meds_allergies")}
                    >
                      Review Details
                    </button>
                  </div>
                  <p className="case-origin-caption">
                    Origin: Provided directly by patient · Requires clinician verification
                  </p>
                  <ul className="case-bullet-list">
                    <li>
                      <b>Current medications:</b>{" "}
                      {sections.medications.items.length > 0
                        ? sections.medications.items
                            .map((m) => `${m.medicationName}${m.dosage ? ` (${m.dosage})` : ""}`)
                            .join(", ")
                        : sections.medications.status === "NONE_KNOWN"
                          ? "Patient marked None taken"
                          : "Not provided"}
                    </li>
                    <li>
                      <b>Known allergies:</b>{" "}
                      {sections.allergies.items.length > 0
                        ? sections.allergies.items
                            .map((a) => `${a.allergyName}${a.reaction ? ` (${a.reaction})` : ""}`)
                            .join(", ")
                        : sections.allergies.status === "NONE_KNOWN"
                          ? "Patient marked None known"
                          : "Not provided"}
                    </li>
                  </ul>
                </section>

                {/* D. Medical Reports */}
                <section className="panel case-section-box">
                  <div className="case-box-head">
                    <h3>D. Linked Medical Reports ({docs.length})</h3>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => setActiveTab("reports")}
                    >
                      Open Reports
                    </button>
                  </div>
                  {docs.length === 0 ? (
                    <p className="muted-line">
                      No uploaded reports yet.{" "}
                      <Link className="text-link" to="/patient/records">
                        Upload Medical Records
                      </Link>
                    </p>
                  ) : (
                    <ul className="case-doc-links">
                      {docs.slice(0, 5).map((d) => (
                        <li key={d.id}>
                          <span>
                            <FileText size={14} aria-hidden="true" /> {d.documentName}{" "}
                            <small>({d.category})</small>
                          </span>
                          <button
                            type="button"
                            className="icon-text-btn"
                            onClick={() => setPreviewDoc(d)}
                          >
                            <Eye size={13} /> View source
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* E. Treatment Information */}
                <section className="panel case-section-box">
                  <div className="case-box-head">
                    <h3>E. Treatment Information &amp; Concerns</h3>
                    <Link className="text-link" to="/patient/profile">
                      Edit Treatment Interests
                    </Link>
                  </div>
                  {sections.treatmentInfo.interests.length > 0 ? (
                    <ul className="case-bullet-list">
                      {sections.treatmentInfo.interests.map((t) => (
                        <li key={t.id}>
                          <b>{t.department}</b>
                          {t.conditionOrProcedure ? ` — ${t.conditionOrProcedure}` : ""} (Destination:{" "}
                          {t.destinationCountry})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted-line">No treatment interests saved yet.</p>
                  )}

                  <form className="case-treatment-notes-form" onSubmit={handleSaveTreatmentNotes}>
                    <label>
                      Previously received treatment (optional)
                      <input
                        type="text"
                        value={prevTreatmentNotes}
                        onChange={(e) => setPrevTreatmentNotes(e.target.value)}
                        placeholder="Describe any prior therapy or consultations"
                      />
                    </label>
                    <label>
                      Questions or concerns for hospital teams (optional)
                      <input
                        type="text"
                        value={questionsNotes}
                        onChange={(e) => setQuestionsNotes(e.target.value)}
                        placeholder="Key questions you want coordinators or clinicians to address"
                      />
                    </label>
                    <button type="submit" className="icon-text-btn" disabled={busy}>
                      Save treatment notes
                    </button>
                  </form>
                </section>
              </div>

              {/* F. Important Clinical Information / Missing Info / Conflicts */}
              <section className="panel case-section-box">
                <div className="case-box-head">
                  <h3>F. Important Clinical Information &amp; Clarifications</h3>
                  <button
                    type="button"
                    className="icon-text-btn"
                    onClick={() => openNewEntry("MISSING_INFO")}
                  >
                    <Plus size={14} /> Flag missing information
                  </button>
                </div>
                <p className="case-origin-caption">
                  Automated document extraction is currently not implemented; only patient-flagged or
                  coordinator-recorded items appear below.
                </p>
                {sections.clinicalFindings.extractedFindings.length === 0 &&
                sections.clinicalFindings.missingInformation.length === 0 &&
                sections.clinicalFindings.conflictingInformation.length === 0 ? (
                  <div className="profile-empty-note">
                    No extracted clinical findings, missing-info flags, or conflicting records have
                    been recorded yet.
                  </div>
                ) : (
                  <div className="profile-item-list">
                    {[
                      ...sections.clinicalFindings.extractedFindings,
                      ...sections.clinicalFindings.missingInformation,
                      ...sections.clinicalFindings.conflictingInformation,
                    ].map((entry) => (
                      <div key={entry.id} className="profile-item-card">
                        <div className="profile-item-main">
                          <strong>
                            {entry.eventType}: {entry.title}
                          </strong>
                          <span>
                            {entry.description} · Source: {entry.sourceReferenceLabel}
                          </span>
                        </div>
                        <div className="profile-item-actions">
                          {entry.sourceDocumentId && (
                            <button
                              type="button"
                              className="icon-text-btn"
                              onClick={() => openSourceDocumentById(entry.sourceDocumentId)}
                            >
                              <Eye size={13} /> Source
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-text-btn danger"
                            onClick={() =>
                              void deleteCaseEntry(entry.id).then((w) =>
                                applyWorkspaceUpdate(w, "Flag removed."),
                              )
                            }
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 2. MEDICAL HISTORY TAB */}
          {activeTab === "history" && (
            <div className="panel case-section-box">
              <div className="case-box-head">
                <div>
                  <h2>Medical History &amp; Reported Conditions</h2>
                  <p className="section-subcopy">
                    Provided directly by the patient. Edit underlying entries in My CareGo Profile
                    or record corrections/clarifications below.
                  </p>
                </div>
                <Link className="secondary-cancel-btn" to="/patient/profile">
                  <Edit3 size={14} /> Edit patient-provided information
                </Link>
              </div>

              <h3>Reported Medical Conditions</h3>
              {sections.medicalBackground.conditions.length === 0 ? (
                <p className="profile-empty-note">Not provided.</p>
              ) : (
                <div className="profile-item-list">
                  {sections.medicalBackground.conditions.map((c) => (
                    <div key={c.id} className="profile-item-card">
                      <div className="profile-item-main">
                        <strong>{c.conditionName}</strong>
                        <span>
                          Origin: Provided directly by patient · Status:{" "}
                          {c.currentStatus || "Self-reported (unverified)"}
                          {c.diagnosedDate ? ` · Diagnosed: ${c.diagnosedDate}` : ""}
                        </span>
                      </div>
                      <span className="proc-status-pill neutral">Source reference unavailable</span>
                    </div>
                  ))}
                </div>
              )}

              <h3 style={{ marginTop: "20px" }}>Previous Surgeries &amp; History</h3>
              {sections.medicalBackground.surgeriesAndHistory.length === 0 &&
              sections.medicalBackground.familyHistory.length === 0 ? (
                <p className="profile-empty-note">No surgical or historical records added yet.</p>
              ) : (
                <div className="profile-item-list">
                  {[
                    ...sections.medicalBackground.surgeriesAndHistory,
                    ...sections.medicalBackground.familyHistory,
                  ].map((h) => (
                    <div key={h.id} className="profile-item-card">
                      <div className="profile-item-main">
                        <strong>
                          {h.historyType}: {h.description}
                        </strong>
                        <span>
                          Origin: Provided directly by patient ·{" "}
                          {h.eventDate || "Date not provided"}
                          {h.notes ? ` · ${h.notes}` : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <SectionConfirmationBar
                sectionKey="MEDICAL_BACKGROUND"
                latestConfirmation={sections.medicalBackground.confirmation}
                busy={busy}
                onAction={(sec, act, note) => void handleSectionConfirm(sec, act, note)}
              />
            </div>
          )}

          {/* 3. MEDICATIONS & ALLERGIES TAB */}
          {activeTab === "meds_allergies" && (
            <div className="case-tab-stack">
              <div className="panel case-section-box">
                <div className="case-box-head">
                  <div>
                    <h2>
                      <Pill size={17} aria-hidden="true" /> Current Medications
                    </h2>
                    <p className="section-subcopy">
                      Self-reported medication details. Verification requires clinician review against
                      original prescriptions.
                    </p>
                  </div>
                  <Link className="secondary-cancel-btn" to="/patient/profile">
                    <Edit3 size={14} /> Edit Medications
                  </Link>
                </div>

                {sections.medications.items.length === 0 ? (
                  <p className="profile-empty-note">
                    {sections.medications.status === "NONE_KNOWN"
                      ? "Patient indicated: None taken."
                      : "No medications recorded yet."}
                  </p>
                ) : (
                  <div className="profile-item-list">
                    {sections.medications.items.map((m) => (
                      <div key={m.id} className="profile-item-card">
                        <div className="profile-item-main">
                          <strong>{m.medicationName}</strong>
                          <span>
                            Dosage: {m.dosage || "Not provided"} · Frequency:{" "}
                            {m.frequency || "Not provided"} · Source: Patient-reported (Source
                            document reference unavailable)
                          </span>
                        </div>
                        <span className="proc-status-pill pending">
                          Self-reported · Unverified
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <SectionConfirmationBar
                  sectionKey="MEDICATIONS"
                  latestConfirmation={sections.medications.confirmation}
                  busy={busy}
                  onAction={(sec, act, note) => void handleSectionConfirm(sec, act, note)}
                />
              </div>

              <div className="panel case-section-box">
                <div className="case-box-head">
                  <div>
                    <h2>
                      <ShieldAlert size={17} aria-hidden="true" /> Known Allergies
                    </h2>
                    <p className="section-subcopy">
                      Clearly review allergen names and documented reactions before hospital sharing.
                    </p>
                  </div>
                  <Link className="secondary-cancel-btn" to="/patient/profile">
                    <Edit3 size={14} /> Edit Allergies
                  </Link>
                </div>

                {sections.allergies.items.length === 0 ? (
                  <p className="profile-empty-note">
                    {sections.allergies.status === "NONE_KNOWN"
                      ? "Patient indicated: None known."
                      : "No allergies recorded yet."}
                  </p>
                ) : (
                  <div className="profile-item-list">
                    {sections.allergies.items.map((a) => (
                      <div key={a.id} className="profile-item-card">
                        <div className="profile-item-main">
                          <strong>{a.allergyName}</strong>
                          <span>
                            Reaction: {a.reaction || "Not provided"} · Source: Patient-reported
                            (Source reference unavailable)
                          </span>
                        </div>
                        <span className="proc-status-pill pending">
                          Self-reported · Unverified
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <SectionConfirmationBar
                  sectionKey="ALLERGIES"
                  latestConfirmation={sections.allergies.confirmation}
                  busy={busy}
                  onAction={(sec, act, note) => void handleSectionConfirm(sec, act, note)}
                />
              </div>
            </div>
          )}

          {/* 4. REPORTS & INVESTIGATIONS TAB */}
          {activeTab === "reports" && (
            <div className="panel case-section-box">
              <div className="case-box-head">
                <div>
                  <h2>Linked Reports &amp; Investigations ({docs.length})</h2>
                  <p className="section-subcopy">
                    Original uploaded files are preserved unmodified. Click View Source to inspect
                    any PDF or image inside the secure viewer.
                  </p>
                </div>
                <Button to="/patient/records" variant="secondary">
                  <Plus size={14} /> Add Medical Records
                </Button>
              </div>

              {docs.length === 0 ? (
                <p className="profile-empty-note">
                  No uploaded diagnostic reports linked to your case file yet.
                </p>
              ) : (
                <div className="records-list">
                  {docs.map((d) => (
                    <div key={d.id} className="record-list-row">
                      <div className="record-identity">
                        <span className="record-file-badge" aria-hidden="true">
                          <FileText size={18} />
                        </span>
                        <div className="record-text">
                          <strong>{d.documentName}</strong>
                          <div className="record-meta-sub">
                            <span className="record-cat-pill">{d.category}</span>
                            <span>Doc date: {formatDate(d.documentDate)}</span>
                            {d.sourceOrganisation && <span>Source: {d.sourceOrganisation}</span>}
                          </div>
                        </div>
                      </div>
                      <div className="record-right-controls">
                        <span className="proc-status-pill neutral">{d.processingLabel}</span>
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => setPreviewDoc(d)}
                        >
                          <Eye size={14} /> View Original Source
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <SectionConfirmationBar
                sectionKey="REPORTS"
                latestConfirmation={sections.reports.confirmation}
                busy={busy}
                onAction={(sec, act, note) => void handleSectionConfirm(sec, act, note)}
              />
            </div>
          )}

          {/* 5. STRUCTURED TIMELINE TAB */}
          {activeTab === "timeline" && (
            <div className="panel case-section-box">
              <div className="case-box-head">
                <div>
                  <h2>
                    <History size={17} aria-hidden="true" /> Chronological Medical Timeline
                  </h2>
                  <p className="section-subcopy">
                    Record dated medical events linked directly to your uploaded source documents.
                    Original documents are never modified by timeline edits.
                  </p>
                </div>
                <button
                  type="button"
                  className="add-entry-btn"
                  onClick={() => openNewEntry("TIMELINE_EVENT")}
                >
                  <Plus size={15} /> Add Timeline Entry
                </button>
              </div>

              {entryFormOpen && (
                <form className="inline-entry-form" onSubmit={handleEntrySubmit} style={{ marginBottom: "18px" }}>
                  <div className="form-grid">
                    <label>
                      Event type
                      <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value)}
                      >
                        {(workspace.timelineEventTypes || ["Consultation"]).map((et) => (
                          <option key={et} value={et}>
                            {et}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Date or approximate date (optional)
                      <input
                        type="date"
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                      />
                    </label>
                    <label className="span-2">
                      Event title *
                      <input
                        type="text"
                        value={entryTitle}
                        onChange={(e) => setEntryTitle(e.target.value)}
                        placeholder="e.g. Cardiology Consultation, Echocardiogram Scan"
                        required
                      />
                    </label>
                    <label className="span-2">
                      Description *
                      <input
                        type="text"
                        value={entryDescription}
                        onChange={(e) => setEntryDescription(e.target.value)}
                        placeholder="Factual description of event or finding"
                        required
                      />
                    </label>
                    <label>
                      Link source document (optional)
                      <select
                        value={sourceDocId}
                        onChange={(e) => setSourceDocId(e.target.value)}
                      >
                        <option value="">Source reference unavailable</option>
                        {docs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.originalFileName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Source page / section (optional)
                      <input
                        type="text"
                        value={sourcePage}
                        onChange={(e) => setSourcePage(e.target.value)}
                        placeholder="e.g. 2"
                      />
                    </label>
                  </div>
                  <div className="inline-form-actions">
                    <Button type="submit" loading={busy}>
                      {editingEntryId ? "Save Entry Correction" : "Add Entry"}
                    </Button>
                    <button
                      type="button"
                      className="secondary-cancel-btn"
                      onClick={() => setEntryFormOpen(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {timeline.length === 0 ? (
                <p className="profile-empty-note">
                  No structured timeline events recorded yet. Add your first consultation, test, or
                  procedure event above.
                </p>
              ) : (
                <div className="case-timeline-list">
                  {timeline.map((item) => (
                    <article key={item.id} className="case-timeline-item">
                      <div className="timeline-date-col">
                        <Calendar size={14} aria-hidden="true" />
                        <span>{item.entryDate ? formatDate(item.entryDate) : "Date not provided"}</span>
                      </div>
                      <div className="timeline-body-col">
                        <div className="timeline-badges-row">
                          <span className="record-cat-pill">{item.eventType}</span>
                          <span className="meta-pill">{item.originLabel}</span>
                          <span className="proc-status-pill neutral">
                            {item.reviewStatus === "HUMAN_VERIFIED"
                              ? "Verified by authorised reviewer"
                              : item.confirmationStatus === "PATIENT_CONFIRMED"
                                ? "Confirmed by patient (unverified clinically)"
                                : item.confirmationStatus === "MARKED_INCORRECT"
                                  ? "Marked incorrect"
                                  : "Awaiting confirmation"}
                          </span>
                        </div>
                        <strong>{item.title}</strong>
                        <p>{item.description}</p>
                        <div className="timeline-source-row">
                          {item.sourceDocumentId ? (
                            <button
                              type="button"
                              className="text-link"
                              onClick={() => openSourceDocumentById(item.sourceDocumentId)}
                            >
                              <FileText size={13} /> Source: {item.sourceReferenceLabel} (Open)
                            </button>
                          ) : (
                            <small className="muted-line">Source reference unavailable</small>
                          )}

                          <div className="profile-item-actions">
                            <button
                              type="button"
                              className="icon-text-btn"
                              onClick={() =>
                                void submitCaseConfirmation({
                                  targetSection: "TIMELINE",
                                  targetEntryId: item.id,
                                  action: "CONFIRMED",
                                }).then((w) =>
                                  applyWorkspaceUpdate(w, "Timeline entry confirmed."),
                                )
                              }
                            >
                              <Check size={13} /> Confirm
                            </button>
                            <button
                              type="button"
                              className="icon-text-btn"
                              onClick={() => openEditEntry(item)}
                            >
                              <Edit3 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="icon-text-btn danger"
                              onClick={() =>
                                void deleteCaseEntry(item.id).then((w) =>
                                  applyWorkspaceUpdate(w, "Timeline entry removed."),
                                )
                              }
                            >
                              <Trash2 size={13} /> Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. REVIEW & SHARING TAB */}
          {activeTab === "review_sharing" && (
            <div className="case-review-sharing-grid">
              {/* Human Review Workflow + Audit Trail */}
              <div className="case-tab-stack">
                <section className="panel case-section-box">
                  <div className="case-box-head">
                    <div>
                      <h2>
                        <UserCheck size={17} aria-hidden="true" /> Human Review Workflow
                      </h2>
                      <p className="section-subcopy">
                        {caseFile.humanReviewAvailabilityNotice}
                      </p>
                    </div>
                  </div>

                  {caseFile.humanReviewStatus === "COMPLETED" && caseFile.humanReviewedBy ? (
                    <div className="med-unverified-notice" style={{ background: "#e8f7f1", borderColor: "#b8e3d2", color: "#0b6043" }}>
                      <CheckCircle2 size={16} />
                      <span>
                        Reviewed by <b>{caseFile.humanReviewedBy}</b>
                        {caseFile.humanReviewerQualification
                          ? ` (${caseFile.humanReviewerQualification})`
                          : ""}{" "}
                        on {formatDateTime(caseFile.humanReviewedAt)}.
                        {caseFile.humanReviewNotes ? ` Note: ${caseFile.humanReviewNotes}` : ""}
                      </span>
                    </div>
                  ) : (
                    <div className="profile-privacy-note">
                      <Info size={16} aria-hidden="true" />
                      <span>
                        Human review is not yet available or completed for this file. CareGo never
                        simulates clinical verification without an authorised reviewer action.
                      </span>
                    </div>
                  )}

                  <ol className="case-workflow-stepper">
                    {workflowStages.map((s) => (
                      <li
                        key={s.key}
                        className={s.completed ? "completed" : s.active ? "active" : ""}
                      >
                        <span className="wf-dot">
                          {s.completed ? <Check size={13} /> : s.step}
                        </span>
                        <div>
                          <strong>{s.title}</strong>
                          <p>{s.detail}</p>
                          {s.timestamp && (
                            <small>Recorded: {formatDateTime(s.timestamp)}</small>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>

                  {caseFile.humanReviewStatus === "NOT_STARTED" && (
                    <div style={{ marginTop: "14px" }}>
                      <Button
                        type="button"
                        loading={busy}
                        onClick={() => void handleSubmitForHumanReview()}
                      >
                        Confirm Case Ready for Human Review
                      </Button>
                    </div>
                  )}
                </section>

                <section className="panel case-section-box">
                  <h3>Patient Review &amp; Confirmation Audit Log</h3>
                  {workspace.confirmationsHistory.length === 0 ? (
                    <p className="profile-empty-note">
                      No patient confirmation or clarification actions recorded yet.
                    </p>
                  ) : (
                    <ul className="consent-history-list">
                      {workspace.confirmationsHistory.map((c) => (
                        <li key={c.id}>
                          <strong>
                            {c.action} · {c.targetSection}
                          </strong>
                          {c.note && <p>{c.note}</p>}
                          <small className="consent-ts">{formatDateTime(c.createdAt)}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Dedicated Consent-Based Hospital Sharing */}
              <div className="case-tab-stack">
                <section className="panel case-section-box">
                  <h2>
                    <Building2 size={17} aria-hidden="true" /> Consent-Based Hospital Sharing
                  </h2>
                  <p className="section-subcopy">
                    Select a hospital, review the exact documents to include, and record explicit
                    consent. Your records are never automatically shared with hospitals.
                  </p>

                  {/* Hospital Finder */}
                  <div className="sharing-hospital-finder">
                    <div className="sharing-search-row">
                      <input
                        type="text"
                        value={hospitalSearchCity}
                        onChange={(e) => setHospitalSearchCity(e.target.value)}
                        placeholder="City in India (e.g. Chennai)"
                        aria-label="Search hospital city"
                      />
                      <input
                        type="text"
                        value={hospitalSearchQuery}
                        onChange={(e) => setHospitalSearchQuery(e.target.value)}
                        placeholder="Hospital name (optional)"
                        aria-label="Search hospital name"
                      />
                      <button
                        type="button"
                        className="secondary-cancel-btn"
                        disabled={searchingHospitals}
                        onClick={() => void handleHospitalSearch()}
                      >
                        <Search size={14} /> {searchingHospitals ? "Searching..." : "Browse Hospitals"}
                      </button>
                    </div>

                    {hospitalResults.length > 0 && (
                      <div className="sharing-hospital-results">
                        {hospitalResults.map((h) => {
                          const picked = selectedHospital?.id === h.id;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              className={`sharing-hospital-option ${picked ? "active" : ""}`}
                              onClick={() => {
                                setSelectedHospital(h);
                                setCustomHospitalName("");
                              }}
                            >
                              <strong>{h.name}</strong>
                              <small>
                                {h.city}
                                {h.state ? `, ${h.state}` : ""}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <form className="sharing-consent-form" onSubmit={handleGrantHospitalSharing}>
                    <label>
                      Selected hospital *
                      <input
                        type="text"
                        value={selectedHospital ? selectedHospital.name : customHospitalName}
                        onChange={(e) => {
                          setSelectedHospital(null);
                          setCustomHospitalName(e.target.value);
                        }}
                        placeholder="Pick from above or type hospital name"
                        required
                      />
                    </label>

                    <div className="sharing-scope-checklist">
                      <span className="field-label">Exact information &amp; documents to share</span>
                      <label className="consent-option-card">
                        <input
                          type="checkbox"
                          checked={includeCaseSummary}
                          onChange={(e) => setIncludeCaseSummary(e.target.checked)}
                        />
                        <div>
                          <strong>Structured Medical Case Summary</strong>
                          <p>Organisational summary compiled from your confirmed profile &amp; entries.</p>
                        </div>
                      </label>

                      {docs.length > 0 && (
                        <div className="sharing-doc-checkboxes">
                          {docs.map((d) => {
                            const checked = selectedDocIdsForSharing.includes(d.id);
                            return (
                              <label key={d.id} className="sharing-doc-checkbox">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedDocIdsForSharing((prev) =>
                                      checked ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                                    )
                                  }
                                />
                                <span>
                                  {d.documentName} <small>({d.category})</small>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <label>
                      Purpose of sharing *
                      <input
                        type="text"
                        value={sharingPurpose}
                        onChange={(e) => setSharingPurpose(e.target.value)}
                        required
                      />
                    </label>

                    <label className="consent-option-card">
                      <input
                        type="checkbox"
                        checked={explicitShareConsentChecked}
                        onChange={(e) => setExplicitShareConsentChecked(e.target.checked)}
                      />
                      <div>
                        <strong>Explicit Sharing Consent Confirmation *</strong>
                        <p>
                          I authorise CareGo to record sharing permission strictly for the hospital
                          and documents listed above.
                        </p>
                      </div>
                    </label>

                    <div className="section-save-row">
                      <Button type="submit" loading={busy}>
                        Grant Hospital Sharing Consent
                      </Button>
                    </div>
                  </form>
                </section>

                <section className="panel case-section-box">
                  <h3>Authorised Hospital Sharing History</h3>
                  {sharingGrants.length === 0 ? (
                    <p className="profile-empty-note">
                      No hospitals have been authorised yet. Your records remain strictly private.
                    </p>
                  ) : (
                    <ul className="consent-history-list">
                      {sharingGrants.map((g) => (
                        <li key={g.id}>
                          <div className="sharing-grant-head">
                            <strong>
                              {g.hospitalName}
                              {g.hospitalCity ? ` (${g.hospitalCity})` : ""}
                            </strong>
                            <span
                              className={`consent-badge ${
                                g.status === "ACTIVE" ? "granted" : "withdrawn"
                              }`}
                            >
                              {g.status === "ACTIVE" ? "Consent Active" : "Revoked"}
                            </span>
                          </div>
                          <p>
                            Scope: {g.includeCaseSummary ? "Case Summary + " : ""}
                            {g.sharedDocuments.length > 0
                              ? g.sharedDocuments.map((d) => d.documentName).join(", ")
                              : "No separate files attached"}
                          </p>
                          <small className="consent-ts">
                            Delivery status:{" "}
                            {g.deliveryStatus === "CONSENT_RECORDED_AWAITING_EXPORT"
                              ? "Consent recorded — direct electronic hospital delivery not yet connected"
                              : "Transmitted"}{" "}
                            · Granted: {formatDateTime(g.grantedAt)}
                            {g.revokedAt ? ` · Revoked: ${formatDateTime(g.revokedAt)}` : ""}
                          </small>
                          {g.status === "ACTIVE" && (
                            <div style={{ marginTop: "8px" }}>
                              <button
                                type="button"
                                className="icon-text-btn danger"
                                disabled={busy}
                                onClick={() => void handleRevokeGrant(g.id)}
                              >
                                Revoke Access
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}

      {/* Secure Source Document Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onDownload={handleDownloadDocument}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
