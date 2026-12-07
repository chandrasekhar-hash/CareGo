import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  HeartPulse,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { Button } from "./ui";
import { WORLD_COUNTRIES } from "../data/countries";
import { useAuth } from "../context/AuthContext";
import {
  fetchPatientProfile,
  saveCommunicationPrefs,
  saveContactInfo,
  savePersonalInfo,
  submitConsentDecision,
} from "../lib/patientProfileApi";
import {
  EmergencyContactsEditor,
  MedicalBackgroundEditor,
  MedicalHistoryEditor,
  TreatmentInterestsEditor,
} from "./PatientProfileSections";
import type { PatientProfileWorkspace } from "../types/patientProfile";

const LANGUAGES = ["English", "Arabic", "French", "Hindi", "Bengali", "Swahili", "Russian", "Other"];
const GENDERS = ["", "Prefer not to say", "Female", "Male", "Non-binary", "Self-describe"];
const COMM_METHODS = ["Email", "Phone", "WhatsApp"] as const;
const CONTACT_TIMES = ["", "Morning (08:00–12:00)", "Afternoon (12:00–17:00)", "Evening (17:00–21:00)", "Flexible / Any time"];

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Not yet saved";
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

function AccordionHeader({
  id,
  icon: Icon,
  title,
  subtitle,
  completed,
  dirty,
  expanded,
  onToggle,
}: {
  id: string;
  icon: typeof UserRound;
  title: string;
  subtitle: string;
  completed?: boolean;
  dirty?: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      className="profile-section-toggle"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      <div className="profile-section-toggle-left">
        <span className="profile-section-icon">
          <Icon size={18} aria-hidden="true" />
        </span>
        <div>
          <div className="profile-section-title-row">
            <h2>{title}</h2>
            {dirty ? (
              <span className="section-status-pill unsaved">Unsaved changes</span>
            ) : completed !== undefined ? (
              <span className={`section-status-pill ${completed ? "complete" : "pending"}`}>
                {completed ? "Saved" : "Incomplete"}
              </span>
            ) : null}
          </div>
          <p>{subtitle}</p>
        </div>
      </div>
      <span className="profile-chevron">
        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </span>
    </button>
  );
}

export function PatientProfilePage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const { logout, setAuthenticatedUser } = useAuth();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<PatientProfileWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Section expansion state (all open by default cleanly or collapsible)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    personal: true,
    contact: true,
    communication: true,
    emergency: true,
    medicalBackground: true,
    medicalHistory: true,
    treatmentInterests: true,
    privacy: true,
  });

  // Personal form state
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [country, setCountry] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [city, setCity] = useState("");
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [personalMsg, setPersonalMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Contact form state
  const [phoneNumber, setPhoneNumber] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [contactMsg, setContactMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Communication form state
  const [preferredMethod, setPreferredMethod] = useState("Email");
  const [preferredLanguage, setPreferredLanguage] = useState("English");
  const [preferredContactTime, setPreferredContactTime] = useState("");
  const [savingComm, setSavingComm] = useState(false);
  const [commMsg, setCommMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Consent form state
  const [sharingHospitalName, setSharingHospitalName] = useState("");
  const [sharingScope, setSharingScope] = useState("Organised medical case file only");

  useEffect(() => {
    if (!showLogoutConfirm) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loggingOut) {
        setShowLogoutConfirm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showLogoutConfirm, loggingOut]);

  async function handleConfirmLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setWorkspace(null);
      navigate("/login/patient", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentMsg, setConsentMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function hydrate(data: PatientProfileWorkspace) {
    setWorkspace(data);
    setAuthenticatedUser(data.user);
    setFullName(data.personal.fullName || "");
    setDateOfBirth(data.personal.dateOfBirth || "");
    setGender(data.personal.gender || "");
    setCountry(data.personal.country || "");
    setStateProvince(data.personal.state || "");
    setCity(data.personal.city || "");
    setPhoneNumber(data.contact.phoneNumber || "");
    setPreferredMethod(data.communication.preferredMethod || "");
    setPreferredLanguage(data.communication.preferredLanguage || data.personal.preferredLanguage || "");
    setPreferredContactTime(data.communication.preferredContactTime || "");
    setSharingHospitalName(data.consents.current.hospitalSharing?.recipientHospitalName || "");
    setSharingScope(
      data.consents.current.hospitalSharing?.sharingScope || "Organised medical case file only",
    );
  }

  useEffect(() => {
    setLoading(true);
    fetchPatientProfile()
      .then((data) => hydrate(data))
      .catch((err) =>
        setLoadError(err instanceof Error ? err.message : "Unable to load My CareGo Profile."),
      )
      .finally(() => setLoading(false));
  }, []);

  const dirtyFlags = useMemo(() => {
    if (!workspace) {
      return { personal: false, contact: false, communication: false };
    }
    return {
      personal:
        fullName.trim() !== (workspace.personal.fullName || "") ||
        (dateOfBirth || "") !== (workspace.personal.dateOfBirth || "") ||
        (gender || "") !== (workspace.personal.gender || "") ||
        country.trim() !== (workspace.personal.country || "") ||
        stateProvince.trim() !== (workspace.personal.state || "") ||
        city.trim() !== (workspace.personal.city || ""),
      contact: phoneNumber.trim() !== (workspace.contact.phoneNumber || ""),
      communication:
        (preferredMethod || "") !== (workspace.communication.preferredMethod || "") ||
        (preferredLanguage || "") !== (workspace.communication.preferredLanguage || "") ||
        (preferredContactTime || "") !== (workspace.communication.preferredContactTime || ""),
    };
  }, [
    workspace,
    fullName,
    dateOfBirth,
    gender,
    country,
    stateProvince,
    city,
    phoneNumber,
    preferredMethod,
    preferredLanguage,
    preferredContactTime,
  ]);

  const hasUnsavedChanges =
    dirtyFlags.personal || dirtyFlags.contact || dirtyFlags.communication;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  function applyWorkspaceUpdate(next: PatientProfileWorkspace) {
    hydrate(next);
    onOverviewUpdated();
  }

  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSavePersonal(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2 || !country.trim()) {
      setPersonalMsg({ ok: false, text: "Full legal name and country of residence are required." });
      return;
    }
    setSavingPersonal(true);
    setPersonalMsg(null);
    try {
      const next = await savePersonalInfo({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() || null,
        gender: gender.trim() || null,
        country: country.trim(),
        state: stateProvince.trim() || null,
        city: city.trim() || null,
        phoneNumber: workspace?.contact.phoneNumber || null,
        preferredLanguage: workspace?.communication.preferredLanguage || null,
      });
      applyWorkspaceUpdate(next);
      setPersonalMsg({ ok: true, text: "Personal information saved to your profile." });
    } catch (err) {
      setPersonalMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save personal information.",
      });
    } finally {
      setSavingPersonal(false);
    }
  }

  async function handleSaveContact(e: FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    setContactMsg(null);
    try {
      const next = await saveContactInfo({
        phoneNumber: phoneNumber.trim() || null,
      });
      applyWorkspaceUpdate(next);
      setContactMsg({ ok: true, text: "Contact phone number saved." });
    } catch (err) {
      setContactMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save contact information.",
      });
    } finally {
      setSavingContact(false);
    }
  }

  async function handleSaveComm(e: FormEvent) {
    e.preventDefault();
    setSavingComm(true);
    setCommMsg(null);
    try {
      const next = await saveCommunicationPrefs({
        preferredMethod: preferredMethod || null,
        preferredLanguage: preferredLanguage || null,
        preferredContactTime: preferredContactTime || null,
      });
      applyWorkspaceUpdate(next);
      setCommMsg({ ok: true, text: "Communication preferences updated." });
    } catch (err) {
      setCommMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save communication preferences.",
      });
    } finally {
      setSavingComm(false);
    }
  }

  async function toggleHospitalSharing(grant: boolean) {
    if (grant && !sharingHospitalName.trim()) {
      setConsentMsg({
        ok: false,
        text: "Specify the hospital name you authorise before granting hospital sharing consent.",
      });
      return;
    }
    setSavingConsent(true);
    setConsentMsg(null);
    try {
      const next = await submitConsentDecision({
        consentType: "HOSPITAL_RECORD_SHARING",
        granted: grant,
        purpose: grant
          ? "Explicit patient authorisation to share medical records with selected hospital"
          : "Hospital medical record sharing consent withdrawn by patient",
        recipientHospitalName: grant ? sharingHospitalName.trim() : null,
        sharingScope: grant ? sharingScope.trim() || "Organised medical case file only" : null,
        consentVersion: "v1.0-2026",
      });
      applyWorkspaceUpdate(next);
      setConsentMsg({
        ok: true,
        text: grant
          ? `Recorded hospital sharing consent for ${sharingHospitalName.trim()}.`
          : "Hospital record sharing consent withdrawn cleanly.",
      });
    } catch (err) {
      setConsentMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to record consent decision.",
      });
    } finally {
      setSavingConsent(false);
    }
  }

  async function toggleCommunicationsConsent(grant: boolean) {
    setSavingConsent(true);
    setConsentMsg(null);
    try {
      const next = await submitConsentDecision({
        consentType: "COMMUNICATIONS",
        granted: grant,
        purpose: grant
          ? "Opt-in to CareGo coordination updates and reminders"
          : "Opted out of optional CareGo coordination communications",
        consentVersion: "v1.0-2026",
      });
      applyWorkspaceUpdate(next);
      setConsentMsg({
        ok: true,
        text: grant
          ? "Coordination communication consent granted."
          : "Coordination communication consent withdrawn.",
      });
    } catch (err) {
      setConsentMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to update communication consent.",
      });
    } finally {
      setSavingConsent(false);
    }
  }

  if (loading) {
    return (
      <div className="portal-guard-card">
        <LoaderCircle className="spin" size={20} />
        <p>Loading your CareGo profile...</p>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="panel">
        <p className="form-error">{loadError || "Unable to load profile."}</p>
        <Button type="button" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  const sectionMap = Object.fromEntries(workspace.completion.sections.map((s) => [s.key, s]));
  const hospitalSharingActive = Boolean(workspace.consents.current.hospitalSharing?.granted);
  const communicationsActive = Boolean(workspace.consents.current.communications?.granted);

  return (
    <div className="profile-workspace">
      <div className="portal-page-header">
        <div>
          <h1>My CareGo Profile</h1>
          <p>Manage your personal information, medical background and communication preferences.</p>
        </div>
        <Button to="/patient/onboarding" variant="secondary">
          <Sparkles size={15} />{" "}
          {workspace.onboarding.completedAt ? "Guided Profile Setup" : "Continue Guided Setup"}
        </Button>
      </div>

      {/* Completion & Last Updated Summary Card */}
      <div className="panel profile-completion-card">
        <div className="profile-completion-top">
          <div>
            <span className="completion-eyebrow">PROFILE COMPLETENESS</span>
            <div className="completion-score-line">
              <strong>{workspace.completion.percentage}% Complete</strong>
              <span>
                {workspace.completion.completedSections} of {workspace.completion.totalSections}{" "}
                sections completed
              </span>
            </div>
          </div>
          <div className="completion-updated">
            <small>Last updated</small>
            <span>{formatTimestamp(workspace.lastUpdatedAt)}</span>
          </div>
        </div>

        <div className="onboarding-progress-bar" aria-hidden="true">
          <div style={{ width: `${workspace.completion.percentage}%` }} />
        </div>

        {hasUnsavedChanges && (
          <div className="unsaved-warning-strip" role="status">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>
              You have unsaved changes in{" "}
              {[
                dirtyFlags.personal ? "Personal Information" : null,
                dirtyFlags.contact ? "Contact Information" : null,
                dirtyFlags.communication ? "Communication Preferences" : null,
              ]
                .filter(Boolean)
                .join(", ")}
              . Save each section to persist changes.
            </span>
          </div>
        )}
      </div>

      {/* Quick Anchor Pills */}
      <nav className="profile-section-nav" aria-label="Profile sections">
        <a href="#section-personal">Personal Info</a>
        <a href="#section-contact">Contact Info</a>
        <a href="#section-comm">Communication</a>
        <a href="#section-emergency">Emergency Contact</a>
        <a href="#section-med-bg">Medical Background</a>
        <a href="#section-med-history">Medical History</a>
        <a href="#section-treatments">Treatment Interests</a>
        <a href="#section-privacy">Privacy &amp; Consent</a>
      </nav>

      <div className="profile-sections-stack">
        {/* 1. PERSONAL INFORMATION */}
        <section id="section-personal" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-personal"
            icon={UserRound}
            title="Personal Information"
            subtitle="Legal identity, date of birth, and country/city of residence for care coordination."
            completed={sectionMap.personal?.completed}
            dirty={dirtyFlags.personal}
            expanded={openSections.personal}
            onToggle={() => toggleSection("personal")}
          />
          {openSections.personal && (
            <form className="profile-section-body" onSubmit={handleSavePersonal}>
              <div className="form-grid">
                <label>
                  Full legal name *
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Date of birth
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </label>
                <label>
                  Gender (optional)
                  <select value={gender} onChange={(e) => setGender(e.target.value)}>
                    {GENDERS.map((g) => (
                      <option key={g || "unset"} value={g}>
                        {g || "Not provided"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Country of residence *
                  <select value={country} onChange={(e) => setCountry(e.target.value)} required>
                    <option value="">Select country</option>
                    {WORLD_COUNTRIES.map((c) => (
                      <option key={c.cca2} value={c.countryName}>
                        {c.countryName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  State / province (optional)
                  <input
                    type="text"
                    value={stateProvince}
                    onChange={(e) => setStateProvince(e.target.value)}
                    placeholder="Not provided"
                  />
                </label>
                <label>
                  City (optional)
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Not provided"
                  />
                </label>
              </div>
              {personalMsg && (
                <p className={personalMsg.ok ? "inline-success" : "form-error"} role="status">
                  {personalMsg.ok && <CheckCircle2 size={15} />}
                  {personalMsg.text}
                </p>
              )}
              <div className="section-save-row">
                <Button type="submit" loading={savingPersonal}>
                  Save Personal Information
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* 2. CONTACT INFORMATION */}
        <section id="section-contact" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-contact"
            icon={Mail}
            title="Contact Information"
            subtitle="Verified account email and phone number used for secure coordination updates."
            completed={sectionMap.contact?.completed}
            dirty={dirtyFlags.contact}
            expanded={openSections.contact}
            onToggle={() => toggleSection("contact")}
          />
          {openSections.contact && (
            <form className="profile-section-body" onSubmit={handleSaveContact}>
              <div className="form-grid">
                <label>
                  Account email address
                  <input
                    type="email"
                    value={workspace.contact.email}
                    readOnly
                    aria-readonly="true"
                  />
                  <small className="field-hint">
                    Signed-in account email ({workspace.contact.emailVerified ? "Verified" : "Active account"})
                  </small>
                </label>
                <label>
                  Phone number
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="Not provided."
                  />
                </label>
              </div>
              {contactMsg && (
                <p className={contactMsg.ok ? "inline-success" : "form-error"} role="status">
                  {contactMsg.ok && <CheckCircle2 size={15} />}
                  {contactMsg.text}
                </p>
              )}
              <div className="section-save-row">
                <Button type="submit" loading={savingContact}>
                  Save Contact Information
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* 3. COMMUNICATION PREFERENCES */}
        <section id="section-comm" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-comm"
            icon={MessageSquare}
            title="Communication Preferences"
            subtitle="Set your preferred channel, spoken language, and best time window for contact."
            completed={sectionMap.communication?.completed}
            dirty={dirtyFlags.communication}
            expanded={openSections.communication}
            onToggle={() => toggleSection("communication")}
          />
          {openSections.communication && (
            <form className="profile-section-body" onSubmit={handleSaveComm}>
              <div className="form-grid">
                <div className="span-2">
                  <span className="field-label">Preferred communication channel</span>
                  <div className="comm-method-pills">
                    {COMM_METHODS.map((method) => (
                      <button
                        key={method}
                        type="button"
                        className={preferredMethod === method ? "active" : ""}
                        onClick={() => setPreferredMethod(method)}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  Preferred language
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                  >
                    <option value="">Not provided</option>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Preferred time for contact (optional)
                  <select
                    value={preferredContactTime}
                    onChange={(e) => setPreferredContactTime(e.target.value)}
                  >
                    {CONTACT_TIMES.map((t) => (
                      <option key={t || "none"} value={t}>
                        {t || "Not provided"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {commMsg && (
                <p className={commMsg.ok ? "inline-success" : "form-error"} role="status">
                  {commMsg.ok && <CheckCircle2 size={15} />}
                  {commMsg.text}
                </p>
              )}
              <div className="section-save-row">
                <Button type="submit" loading={savingComm}>
                  Save Communication Preferences
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* 4. EMERGENCY CONTACT */}
        <section id="section-emergency" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-emergency"
            icon={PhoneCall}
            title="Emergency Contact"
            subtitle="Authorised family member or trusted contact for appropriate coordination purposes."
            completed={sectionMap.emergency?.completed}
            expanded={openSections.emergency}
            onToggle={() => toggleSection("emergency")}
          />
          {openSections.emergency && (
            <div className="profile-section-body">
              <EmergencyContactsEditor
                contacts={workspace.emergencyContacts}
                onWorkspaceUpdated={applyWorkspaceUpdate}
              />
            </div>
          )}
        </section>

        {/* 5. MEDICAL BACKGROUND */}
        <section id="section-med-bg" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-med-bg"
            icon={HeartPulse}
            title="Medical Background"
            subtitle="Self-reported allergies, current medications, and existing conditions."
            completed={sectionMap.medical_background?.completed}
            expanded={openSections.medicalBackground}
            onToggle={() => toggleSection("medicalBackground")}
          />
          {openSections.medicalBackground && (
            <div className="profile-section-body">
              <MedicalBackgroundEditor
                workspace={workspace}
                onWorkspaceUpdated={applyWorkspaceUpdate}
              />
            </div>
          )}
        </section>

        {/* 6. MEDICAL HISTORY */}
        <section id="section-med-history" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-med-history"
            icon={ClipboardList}
            title="Medical History"
            subtitle="Structured previous medical history, surgeries, and hospitalisations (optional)."
            completed={sectionMap.medical_history?.completed}
            expanded={openSections.medicalHistory}
            onToggle={() => toggleSection("medicalHistory")}
          />
          {openSections.medicalHistory && (
            <div className="profile-section-body">
              <MedicalHistoryEditor
                items={workspace.medicalHistory}
                onWorkspaceUpdated={applyWorkspaceUpdate}
              />
            </div>
          )}
        </section>

        {/* 7. TREATMENT INTERESTS */}
        <section id="section-treatments" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-treatments"
            icon={Stethoscope}
            title="Treatment Interests"
            subtitle="Specialties, procedures, and destinations linked to CareGo's treatment directory."
            completed={sectionMap.treatment_interests?.completed}
            expanded={openSections.treatmentInterests}
            onToggle={() => toggleSection("treatmentInterests")}
          />
          {openSections.treatmentInterests && (
            <div className="profile-section-body">
              <TreatmentInterestsEditor
                items={workspace.treatmentInterests}
                onWorkspaceUpdated={applyWorkspaceUpdate}
              />
              <div style={{ marginTop: "14px" }}>
                <Link className="text-link" to="/treatments">
                  <Compass size={14} /> Browse full CareGo Treatment Directory{" "}
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* 8. PRIVACY AND CONSENT */}
        <section id="section-privacy" className="panel profile-section-card">
          <AccordionHeader
            id="toggle-privacy"
            icon={ShieldCheck}
            title="Privacy & Consent"
            subtitle="Control privacy permissions, optional hospital record sharing, and consent audit history."
            completed={sectionMap.consents?.completed}
            expanded={openSections.privacy}
            onToggle={() => toggleSection("privacy")}
          />
          {openSections.privacy && (
            <div className="profile-section-body">
              <div className="privacy-explanation-box">
                <div>
                  <strong>CareGo Privacy Principles:</strong> CareGo organises patient records for
                  international care coordination. Medical information is never shared automatically
                  with hospitals upon account creation.
                </div>
              </div>

              <div className="consent-cards-stack">
                <div className="consent-option-card">
                  <div>
                    <strong>A. Privacy Notice &amp; Coordination Data Processing</strong>
                    <p>
                      {workspace.consents.current.privacyProcessing?.granted
                        ? `Granted under version ${workspace.consents.current.privacyProcessing.consentVersion} on ${formatTimestamp(
                            workspace.consents.current.privacyProcessing.grantedAt,
                          )}.`
                        : "Required service processing consent not yet recorded."}
                    </p>
                  </div>
                </div>

                <div className="consent-option-card optional">
                  <div>
                    <strong>B. Optional Consent to Share Medical Records with Selected Hospitals</strong>
                    <p>
                      Current status:{" "}
                      <b>
                        {hospitalSharingActive
                          ? `Authorised for ${workspace.consents.current.hospitalSharing?.recipientHospitalName || "selected hospital"}`
                          : "Not authorised (private to your account)"}
                      </b>
                    </p>
                  </div>
                  <div className="form-grid" style={{ marginTop: "12px" }}>
                    <label>
                      Selected hospital name
                      <input
                        type="text"
                        value={sharingHospitalName}
                        onChange={(e) => setSharingHospitalName(e.target.value)}
                        placeholder="e.g. Apollo Hospitals Chennai"
                      />
                    </label>
                    <label>
                      Sharing scope
                      <input
                        type="text"
                        value={sharingScope}
                        onChange={(e) => setSharingScope(e.target.value)}
                        placeholder="e.g. Organised medical case file only"
                      />
                    </label>
                  </div>
                  <div className="inline-form-actions" style={{ marginTop: "12px" }}>
                    <Button
                      type="button"
                      loading={savingConsent}
                      onClick={() => void toggleHospitalSharing(true)}
                    >
                      Grant Sharing Consent
                    </Button>
                    {hospitalSharingActive && (
                      <button
                        type="button"
                        className="secondary-cancel-btn"
                        disabled={savingConsent}
                        onClick={() => void toggleHospitalSharing(false)}
                      >
                        Withdraw Hospital Sharing
                      </button>
                    )}
                  </div>
                </div>

                <div className="consent-option-card optional">
                  <div>
                    <strong>C. Optional CareGo Coordination Updates</strong>
                    <p>
                      Current status:{" "}
                      <b>{communicationsActive ? "Opted in" : "Not enabled"}</b>
                    </p>
                  </div>
                  <div className="inline-form-actions" style={{ marginTop: "10px" }}>
                    <button
                      type="button"
                      className="add-entry-btn"
                      disabled={savingConsent}
                      onClick={() => void toggleCommunicationsConsent(!communicationsActive)}
                    >
                      {communicationsActive
                        ? "Withdraw Communication Consent"
                        : "Enable Coordination Updates"}
                    </button>
                  </div>
                </div>
              </div>

              {consentMsg && (
                <p className={consentMsg.ok ? "inline-success" : "form-error"} role="status">
                  {consentMsg.ok && <CheckCircle2 size={15} />}
                  {consentMsg.text}
                </p>
              )}

              {/* Consent Audit History */}
              <div className="consent-history-block">
                <h3>Consent Audit History</h3>
                {workspace.consents.history.length === 0 ? (
                  <p className="profile-empty-note">No consent history recorded yet.</p>
                ) : (
                  <ul className="consent-history-list">
                    {workspace.consents.history.map((c) => (
                      <li key={c.id}>
                        <div>
                          <strong>
                            {c.consentType === "PRIVACY_PROCESSING"
                              ? "Privacy & Service Processing"
                              : c.consentType === "HOSPITAL_RECORD_SHARING"
                                ? "Hospital Medical Record Sharing"
                                : "Optional Communications"}
                          </strong>{" "}
                          <span className={`consent-badge ${c.granted ? "granted" : "withdrawn"}`}>
                            {c.granted ? "Granted" : "Withdrawn"}
                          </span>
                          <small> · Version {c.consentVersion}</small>
                        </div>
                        <p>{c.purpose}</p>
                        {(c.recipientHospitalName || c.sharingScope) && (
                          <small>
                            Recipient: {c.recipientHospitalName || "Specified hospital"} · Scope:{" "}
                            {c.sharingScope || "Case file"}
                          </small>
                        )}
                        <small className="consent-ts">
                          Recorded: {formatTimestamp(c.grantedAt || c.withdrawnAt || c.createdAt)}
                        </small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 9. ACCOUNT & SECURITY */}
        <section
          id="section-account-security"
          className="panel profile-security-card"
          aria-labelledby="account-security-heading"
        >
          <div className="profile-security-row">
            <div className="profile-security-meta">
              <span className="profile-section-icon" aria-hidden="true">
                <KeyRound size={18} />
              </span>
              <div>
                <h2 id="account-security-heading">Account &amp; Security</h2>
                <p className="profile-security-desc">Manage your account access and security.</p>
                <p className="profile-security-account-note">
                  Signed in as <strong>{workspace.user.email}</strong>. Logging out ends your active
                  session on this device without deleting your profile, medical records, or case file.
                </p>
              </div>
            </div>
            <button
              type="button"
              id="profile-logout-trigger"
              className="profile-logout-btn"
              onClick={() => setShowLogoutConfirm(true)}
              disabled={loggingOut}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </div>
        </section>
      </div>

      {showLogoutConfirm && (
        <div
          className="profile-confirm-backdrop"
          role="presentation"
          onClick={() => {
            if (!loggingOut) setShowLogoutConfirm(false);
          }}
        >
          <div
            className="profile-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="profile-confirm-header">
              <span className="profile-confirm-warn-icon" aria-hidden="true">
                <LogOut size={18} />
              </span>
              <div>
                <h3 id="logout-confirm-title">Are you sure you want to log out?</h3>
                <p>
                  You will be signed out of your CareGo session and redirected to the sign-in page. Your
                  profile, medical records, and case file remain safely saved.
                </p>
              </div>
            </div>
            <div className="profile-confirm-actions">
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => setShowLogoutConfirm(false)}
                disabled={loggingOut}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="profile-logout-confirm-btn"
                onClick={() => void handleConfirmLogout()}
                disabled={loggingOut}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>{loggingOut ? "Logging out..." : "Log Out"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
