import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Compass,
  ExternalLink,
  FileCheck2,
  FileText,
  FolderKanban,
  Lock,
  Plane,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { Button, Reveal, Status } from "./ui";
import {
  howItWorksBottomCta,
  howItWorksGettingStarted,
  howItWorksHero,
  howItWorksPhases,
  howItWorksTransparencyNotice,
  type JourneyPhase,
  type WorkflowStatus,
} from "../data/howItWorksContent";

function statusTone(status: WorkflowStatus): "teal" | "orange" | "grey" {
  if (status === "Available") return "teal";
  if (status === "In Development") return "orange";
  return "grey";
}

function PhaseIcon({ iconName }: { iconName: JourneyPhase["iconName"] }) {
  switch (iconName) {
    case "ClipboardList":
      return <ClipboardList size={22} aria-hidden="true" />;
    case "FolderKanban":
      return <FolderKanban size={22} aria-hidden="true" />;
    case "Building2":
      return <Building2 size={22} aria-hidden="true" />;
    case "Compass":
      return <Compass size={22} aria-hidden="true" />;
  }
}

function CaseFileVisual() {
  return (
    <div className="hiw-story-card" aria-label="Medical Case File organisation workflow diagram">
      <div className="hiw-story-header">
        <div>
          <span className="hiw-story-eyebrow">PRIORITY WORKFLOW ILLUSTRATION</span>
          <h4>How uploaded records become a Structured Medical Case File</h4>
        </div>
        <Status tone="orange">Steps 03–04 · In Development</Status>
      </div>

      <div className="hiw-casefile-flow">
        <div className="hiw-casefile-col">
          <div className="hiw-col-label">
            <UploadCloud size={15} aria-hidden="true" />
            <span>1. Patient Uploaded Files</span>
          </div>
          <div className="hiw-doc-stack">
            <div className="hiw-doc-item">
              <FileText size={16} aria-hidden="true" />
              <div>
                <strong>Consultation_Notes.pdf</strong>
                <small>Home specialist summary</small>
              </div>
            </div>
            <div className="hiw-doc-item">
              <FileText size={16} aria-hidden="true" />
              <div>
                <strong>Blood_Panel_CBC.pdf</strong>
                <small>Recent lab biomarkers</small>
              </div>
            </div>
            <div className="hiw-doc-item">
              <FileText size={16} aria-hidden="true" />
              <div>
                <strong>MRI_Imaging_Report.pdf</strong>
                <small>Radiology report & scan notes</small>
              </div>
            </div>
            <div className="hiw-doc-item">
              <FileText size={16} aria-hidden="true" />
              <div>
                <strong>Current_Prescriptions.pdf</strong>
                <small>Dosage & active medications</small>
              </div>
            </div>
          </div>
        </div>

        <div className="hiw-flow-connector" aria-hidden="true">
          <div className="hiw-connector-badge">
            <FileCheck2 size={18} />
            <span>Organised + Human Verified</span>
          </div>
          <ArrowRight size={20} />
        </div>

        <div className="hiw-casefile-col hiw-casefile-output">
          <div className="hiw-col-label">
            <FolderKanban size={15} aria-hidden="true" />
            <span>2. Verified Structured Case File</span>
          </div>
          <div className="hiw-structured-list">
            <div className="hiw-structured-row">
              <div>
                <small>Primary Treatment Interest</small>
                <strong>Orthopaedic Assessment · Knee Pain</strong>
              </div>
              <span className="hiw-source-pill">
                Source: Consultation_Notes.pdf <ExternalLink size={11} aria-hidden="true" />
              </span>
            </div>
            <div className="hiw-structured-row">
              <div>
                <small>Medications & Lab Markers</small>
                <strong>Allergies none reported · Hb / Renal panel noted</strong>
              </div>
              <span className="hiw-source-pill">
                Source: Blood_Panel_CBC.pdf <ExternalLink size={11} aria-hidden="true" />
              </span>
            </div>
            <div className="hiw-structured-row">
              <div>
                <small>Imaging Summary</small>
                <strong>Medial compartment wear documented on MRI</strong>
              </div>
              <span className="hiw-source-pill">
                Source: MRI_Imaging_Report.pdf <ExternalLink size={11} aria-hidden="true" />
              </span>
            </div>
          </div>
          <div className="hiw-review-footer">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>Patient reviews and confirms extracted details before hospital sharing</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function GettingStartedStorySection() {
  return (
    <div className="hiw-getting-started">
      <div className="hiw-getting-started-head">
        <span className="hiw-story-eyebrow">{howItWorksGettingStarted.eyebrow}</span>
        <h3>{howItWorksGettingStarted.heading}</h3>
        <p>{howItWorksGettingStarted.description}</p>
      </div>

      <div className="hiw-getting-started-grid">
        {howItWorksGettingStarted.blocks.map((block) => (
          <article key={block.id} className="hiw-getting-started-block">
            <div className="hiw-getting-started-media">
              <img src={block.imageSrc} alt={block.imageAlt} loading="lazy" />
            </div>
            <div className="hiw-getting-started-copy">
              <span className="hiw-block-step">Step {block.number}</span>
              <h4>{block.title}</h4>
              <p>{block.description}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="hiw-getting-started-trust" role="note" aria-label="Information privacy notice">
        <span className="hiw-trust-icon" aria-hidden="true">
          <ShieldCheck size={19} />
        </span>
        <div className="hiw-trust-text">
          <strong>{howItWorksGettingStarted.trustMessage.title}</strong>
          <span>{howItWorksGettingStarted.trustMessage.description}</span>
        </div>
      </div>
    </div>
  );
}

function PhaseVisualPanel({ phaseId }: { phaseId: string }) {
  if (phaseId === "phase-01") {
    return <GettingStartedStorySection />;
  }

  if (phaseId === "phase-02") {
    return <CaseFileVisual />;
  }

  if (phaseId === "phase-03") {
    return (
      <div className="hiw-compact-story">
        <div className="hiw-story-mini-head">
          <span className="hiw-story-eyebrow">CONSENT GATE & SIDE-BY-SIDE ESTIMATE CLARITY</span>
          <Status tone="orange">Consent Required</Status>
        </div>
        <div className="hiw-options-visual">
          <div className="hiw-consent-preview">
            <div className="hiw-consent-title">
              <Lock size={15} aria-hidden="true" />
              <strong>Explicit Patient Consent Controls (Step 06)</strong>
            </div>
            <p>
              Records are shared only with hospitals you explicitly approve — never automatically
              broadcast. Consent remains revocable.
            </p>
            <div className="hiw-consent-rows">
              <div className="hiw-consent-chip granted">
                <span>Selected Hospital A</span>
                <b>Sharing Authorised ✓</b>
              </div>
              <div className="hiw-consent-chip withheld">
                <span>Other Hospitals in Directory</span>
                <b>Not Shared</b>
              </div>
            </div>
          </div>

          <div className="hiw-estimate-scope-preview">
            <strong>Estimate Scope Comparison (Step 08)</strong>
            <p>
              Published CareGo figures are indicative benchmarks; case-specific hospital quotations
              must be confirmed directly with each hospital.
            </p>
            <div className="hiw-scope-tags">
              <span>Surgeon & OT fees</span>
              <span>Hospital room stay</span>
              <span>Implants / prosthetics</span>
              <span>Diagnostic exclusions</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hiw-compact-story hiw-phase4-story">
      <div className="hiw-phase4-visual-grid">
        <div className="hiw-phase4-image-wrap">
          <img
            src="/assets/carego-doctor.png"
            alt="Doctor in a bright modern hospital corridor supporting international care coordination"
            loading="lazy"
          />
        </div>
        <div className="hiw-phase4-milestones">
          <div className="hiw-story-mini-head">
            <span className="hiw-story-eyebrow">COORDINATED TIMELINE VIEW</span>
            <Status tone="grey">Planned Rollout</Status>
          </div>
          <p>
            Once you select a preferred hospital, CareGo aims to track pre-travel steps and
            post-treatment communication in one timeline — travel booking services are planned, not
            yet operational.
          </p>
          <div className="hiw-milestone-pills">
            <span>
              <Building2 size={14} aria-hidden="true" /> Hospital Decision
            </span>
            <span>
              <CalendarCheck size={14} aria-hidden="true" /> Appointment Window
            </span>
            <span>
              <Plane size={14} aria-hidden="true" /> Travel Notes
            </span>
            <span>
              <CheckCircle2 size={14} aria-hidden="true" /> Follow-Up Check-Ins
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <div className="how-it-works-page">
      <section className="hiw-hero">
        <div className="hiw-container hiw-hero-grid">
          <div className="hiw-hero-copy">
            <span className="eyebrow light">{howItWorksHero.eyebrow}</span>
            <h1>{howItWorksHero.title}</h1>
            <p>{howItWorksHero.description}</p>

            <div className="hero-actions">
              <Button to="/register">{howItWorksHero.primaryCta}</Button>
              <Button to="/treatments" variant="secondary">
                {howItWorksHero.secondaryCta}
              </Button>
            </div>

            <nav className="hiw-phase-nav" aria-label="Journey phases">
              {howItWorksPhases.map((phase) => (
                <a key={phase.id} href={`#${phase.id}`} className="hiw-phase-pill">
                  <b>{phase.phaseNumber}</b>
                  <span>{phase.title}</span>
                </a>
              ))}
            </nav>
          </div>

          <div className="hiw-hero-visual">
            <div className="hiw-hero-card">
              <div className="hiw-hero-image-frame">
                <img
                  src="/assets/carego-doctor.png"
                  alt="Healthcare clinician coordinating international patient care"
                />
              </div>
              <div className="hiw-hero-summary">
                <div className="hiw-hero-stat">
                  <strong>4</strong>
                  <span>Guided Phases</span>
                </div>
                <div className="hiw-hero-stat">
                  <strong>10</strong>
                  <span>Transparent Steps</span>
                </div>
                <div className="hiw-hero-stat">
                  <strong>100%</strong>
                  <span>Patient Consent First</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="hiw-transparency-strip">
        <div className="hiw-container">
          <div className="hiw-transparency-box" role="note" aria-label="Platform scope notice">
            <div className="hiw-transparency-copy">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <strong>{howItWorksTransparencyNotice.title}</strong>
                <p>{howItWorksTransparencyNotice.body}</p>
              </div>
            </div>
            <div className="hiw-status-legend">
              <Status tone="teal">Available</Status>
              <Status tone="orange">In Development</Status>
              <Status tone="grey">Planned</Status>
            </div>
          </div>
        </div>
      </section>

      {howItWorksPhases.map((phase, phaseIndex) => {
        const isAlternateBand = phaseIndex % 2 === 1;
        return (
          <section
            key={phase.id}
            id={phase.id}
            className={`hiw-phase-section ${isAlternateBand ? "tinted" : ""}`}
          >
            <div className="hiw-container">
              <Reveal className="hiw-phase-header">
                <div className="hiw-phase-badge-row">
                  <span className="hiw-phase-icon">
                    <PhaseIcon iconName={phase.iconName} />
                  </span>
                  <span className="hiw-phase-kicker">{phase.phaseLabel}</span>
                </div>
                <div className="hiw-phase-heading-grid">
                  <h2>{phase.title}</h2>
                  <p>{phase.subtitle}</p>
                </div>
              </Reveal>

              <div className="hiw-steps-grid">
                {phase.steps.map((step) => (
                  <Reveal key={step.number} className="hiw-step-card">
                    <div className="hiw-step-rail" aria-hidden="true">
                      <span className="hiw-step-num">{step.number}</span>
                      <span className="hiw-step-line" />
                    </div>
                    <div className="hiw-step-body">
                      <div className="hiw-step-meta">
                        <small>{step.label}</small>
                        <Status tone={statusTone(step.status)}>{step.status}</Status>
                      </div>
                      <h3>{step.title}</h3>
                      <p>{step.description}</p>
                    </div>
                  </Reveal>
                ))}
              </div>

              <Reveal className="hiw-phase-visual-wrap">
                <PhaseVisualPanel phaseId={phase.id} />
              </Reveal>
            </div>
          </section>
        );
      })}

      <section className="final-cta hiw-bottom-cta">
        <div className="hiw-container hiw-cta-inner">
          <div>
            <span className="eyebrow light">{howItWorksBottomCta.eyebrow}</span>
            <h2>{howItWorksBottomCta.heading}</h2>
            <p>{howItWorksBottomCta.description}</p>
          </div>
          <div className="hiw-cta-actions">
            <Button to={howItWorksBottomCta.primaryHref}>
              {howItWorksBottomCta.primaryButton}
            </Button>
            <Link to={howItWorksBottomCta.secondaryHref} className="hiw-secondary-cta-link">
              {howItWorksBottomCta.secondaryLink} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
