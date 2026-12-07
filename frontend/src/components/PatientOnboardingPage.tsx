import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { Button } from "./ui";
import { WORLD_COUNTRIES } from "../data/countries";
import { useAuth } from "../context/AuthContext";
import {
  fetchPatientProfile,
  saveCommunicationPrefs,
  saveOnboardingProgress,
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

const STEPS = [
  { num: 1, label: "Personal Info", icon: UserRound },
  { num: 2, label: "Communication", icon: MessageSquare },
  { num: 3, label: "Emergency Contact", icon: PhoneCall },
  { num: 4, label: "Medical Background", icon: ClipboardList },
  { num: 5, label: "Treatment Interest", icon: Stethoscope },
  { num: 6, label: "Privacy & Consent", icon: ShieldCheck },
] as const;

const LANGUAGES = ["English", "Arabic", "French", "Hindi", "Bengali", "Swahili", "Russian", "Other"];
const GENDERS = ["", "Prefer not to say", "Female", "Male", "Non-binary", "Self-describe"];
const COMM_METHODS = ["Email", "Phone", "WhatsApp"] as const;
const CONTACT_TIMES = ["", "Morning (08:00–12:00)", "Afternoon (12:00–17:00)", "Evening (17:00–21:00)", "Flexible / Any time"];

export function PatientOnboardingPage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const navigate = useNavigate();
  const { setAuthenticatedUser } = useAuth();

  const [workspace, setWorkspace] = useState<PatientProfileWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Step 1 state
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [country, setCountry] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [city, setCity] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("English");

  // Step 2 state
  const [preferredMethod, setPreferredMethod] = useState<string>("Email");
  const [preferredContactTime, setPreferredContactTime] = useState("");

  // Step 6 state (optional consents NEVER preselected)
  const [privacyAck, setPrivacyAck] = useState(false);
  const [hospitalSharingConsent, setHospitalSharingConsent] = useState(false);
  const [recipientHospitalName, setRecipientHospitalName] = useState("");
  const [sharingScope, setSharingScope] = useState("Organised medical case file only");
  const [communicationsConsent, setCommunicationsConsent] = useState(false);

  function hydrateFromWorkspace(data: PatientProfileWorkspace) {
    setWorkspace(data);
    setAuthenticatedUser(data.user);
    setFullName(data.personal.fullName || "");
    setDateOfBirth(data.personal.dateOfBirth || "");
    setGender(data.personal.gender || "");
    setCountry(data.personal.country || "");
    setStateProvince(data.personal.state || "");
    setCity(data.personal.city || "");
    setPhoneNumber(data.contact.phoneNumber || "");
    setPreferredLanguage(data.communication.preferredLanguage || data.personal.preferredLanguage || "English");
    setPreferredMethod(data.communication.preferredMethod || "Email");
    setPreferredContactTime(data.communication.preferredContactTime || "");
    setPrivacyAck(Boolean(data.consents.current.privacyProcessing?.granted));
    // Optional consents remain explicitly false unless explicitly granted by patient in DB
    setHospitalSharingConsent(Boolean(data.consents.current.hospitalSharing?.granted));
    setRecipientHospitalName(data.consents.current.hospitalSharing?.recipientHospitalName || "");
    setSharingScope(
      data.consents.current.hospitalSharing?.sharingScope || "Organised medical case file only",
    );
    setCommunicationsConsent(Boolean(data.consents.current.communications?.granted));
  }

  useEffect(() => {
    setLoading(true);
    fetchPatientProfile()
      .then((data) => {
        hydrateFromWorkspace(data);
        if (!data.onboarding.completedAt && data.onboarding.currentStep >= 1) {
          setStep(data.onboarding.currentStep);
        }
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Unable to load patient profile.");
      })
      .finally(() => setLoading(false));
  }, []);

  function syncWorkspace(next: PatientProfileWorkspace) {
    hydrateFromWorkspace(next);
    onOverviewUpdated();
  }

  async function submitStep1(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2 || !country.trim()) {
      setError("Full name and country of residence are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await savePersonalInfo({
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim() || null,
        gender: gender.trim() || null,
        country: country.trim(),
        state: stateProvince.trim() || null,
        city: city.trim() || null,
        phoneNumber: phoneNumber.trim() || null,
        preferredLanguage: preferredLanguage.trim() || "English",
        onboardingStep: 2,
      });
      syncWorkspace(updated);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save personal details.");
    } finally {
      setSaving(false);
    }
  }

  async function submitStep2(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await saveCommunicationPrefs({
        preferredMethod: preferredMethod || "Email",
        preferredLanguage: preferredLanguage || "English",
        preferredContactTime: preferredContactTime || null,
        onboardingStep: 3,
      });
      syncWorkspace(updated);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save communication preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function advanceStep(nextStep: number) {
    setSaving(true);
    setError("");
    try {
      const updated = await saveOnboardingProgress({ currentStep: nextStep });
      syncWorkspace(updated);
      setStep(nextStep);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save onboarding progress.");
    } finally {
      setSaving(false);
    }
  }

  async function finishOnboarding(e: FormEvent) {
    e.preventDefault();
    if (!privacyAck) {
      setError(
        "Please acknowledge the Privacy Notice and Coordination Processing consent to complete onboarding.",
      );
      return;
    }
    if (hospitalSharingConsent && !recipientHospitalName.trim()) {
      setError(
        "Specify the selected hospital name or uncheck optional hospital record sharing until you choose a hospital.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      await submitConsentDecision({
        consentType: "PRIVACY_PROCESSING",
        granted: true,
        purpose: "Consent to privacy notice and CareGo coordination data processing",
        consentVersion: "v1.0-2026",
      });

      if (hospitalSharingConsent) {
        await submitConsentDecision({
          consentType: "HOSPITAL_RECORD_SHARING",
          granted: true,
          purpose: "Patient-authorised medical record sharing with selected hospital",
          recipientHospitalName: recipientHospitalName.trim(),
          sharingScope: sharingScope.trim() || "Selected hospital medical case review",
          consentVersion: "v1.0-2026",
        });
      } else if (workspace?.consents.current.hospitalSharing?.granted) {
        await submitConsentDecision({
          consentType: "HOSPITAL_RECORD_SHARING",
          granted: false,
          purpose: "Hospital sharing permission withheld or withdrawn by patient",
          consentVersion: "v1.0-2026",
        });
      }

      if (communicationsConsent) {
        await submitConsentDecision({
          consentType: "COMMUNICATIONS",
          granted: true,
          purpose: "Optional CareGo coordination reminders and updates",
          consentVersion: "v1.0-2026",
        });
      } else if (workspace?.consents.current.communications?.granted) {
        await submitConsentDecision({
          consentType: "COMMUNICATIONS",
          granted: false,
          purpose: "Optional CareGo communications declined",
          consentVersion: "v1.0-2026",
        });
      }

      const completed = await saveOnboardingProgress({ currentStep: 6, complete: true });
      syncWorkspace(completed);
      navigate("/patient/profile", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to finalize onboarding.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="portal-guard-card">
        <LoaderCircle className="spin" size={20} />
        <p>Loading your CareGo profile setup...</p>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="panel">
        <p className="form-error">{loadError || "Unable to load profile."}</p>
        <Button to="/patient/dashboard">Return to Dashboard</Button>
      </div>
    );
  }

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="onboarding-shell">
      <div className="portal-page-header">
        <div>
          <h1>Complete Your CareGo Patient Profile</h1>
          <p>
            Save your personal, emergency, medical background, and privacy preferences step by step.
            Optional fields can always be updated later in My Profile.
          </p>
        </div>
        <Link className="text-link" to="/patient/profile">
          Go to My CareGo Profile <ArrowRight size={14} />
        </Link>
      </div>

      {/* Step progress header */}
      <div className="panel onboarding-stepper-panel">
        <div className="onboarding-progress-meta">
          <span>
            Step <b>{step}</b> of <b>{STEPS.length}</b>: {STEPS[step - 1].label}
          </span>
          <span>
            Saved profile completion: <b>{workspace.completion.percentage}%</b>
          </span>
        </div>
        <div className="onboarding-progress-bar" aria-hidden="true">
          <div style={{ width: `${progressPct}%` }} />
        </div>
        <div className="onboarding-step-pills" role="tablist" aria-label="Onboarding steps">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = s.num === step;
            const visited = s.num < step;
            return (
              <button
                key={s.num}
                type="button"
                role="tab"
                aria-selected={active}
                className={`onboarding-step-pill ${active ? "active" : ""} ${visited ? "done" : ""}`}
                onClick={() => {
                  setError("");
                  setStep(s.num);
                }}
              >
                <span className="step-badge">{visited ? <Check size={12} /> : s.num}</span>
                <Icon size={14} aria-hidden="true" />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="demo-banner error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1 — PERSONAL INFORMATION */}
      {step === 1 && (
        <form className="panel onboarding-card" onSubmit={submitStep1}>
          <h2>Step 1 — Personal Information</h2>
          <p className="section-subcopy">
            Provide basic identity and location details so coordinators address you accurately and match
            your timezone and language.
          </p>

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
              Preferred language
              <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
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
                placeholder="State, county, or province"
              />
            </label>
            <label>
              City (optional)
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City or town"
              />
            </label>
            <label>
              Phone number (optional)
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+44 7700 900000"
              />
            </label>
          </div>

          <div className="onboarding-nav-row">
            <span />
            <Button type="submit" loading={saving}>
              Save &amp; Continue <ArrowRight size={15} />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 2 — COMMUNICATION PREFERENCES */}
      {step === 2 && (
        <form className="panel onboarding-card" onSubmit={submitStep2}>
          <h2>Step 2 — Communication Preferences</h2>
          <p className="section-subcopy">
            Choose how and when you prefer CareGo coordinators to reach you about your records and
            inquiries.
          </p>

          <div className="form-grid">
            <div className="span-2">
              <span className="field-label">Preferred communication method</span>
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
              <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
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
                    {t || "No preference"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="onboarding-nav-row">
            <button type="button" className="secondary-cancel-btn" onClick={() => setStep(1)}>
              <ArrowLeft size={14} /> Previous
            </button>
            <Button type="submit" loading={saving}>
              Save &amp; Continue <ArrowRight size={15} />
            </Button>
          </div>
        </form>
      )}

      {/* STEP 3 — EMERGENCY CONTACT */}
      {step === 3 && (
        <div className="panel onboarding-card">
          <h2>Step 3 — Emergency Contact</h2>
          <p className="section-subcopy">
            Add a trusted relative or representative who can assist during international medical travel
            coordination.
          </p>

          <EmergencyContactsEditor
            contacts={workspace.emergencyContacts}
            onWorkspaceUpdated={syncWorkspace}
          />

          <div className="onboarding-nav-row">
            <button type="button" className="secondary-cancel-btn" onClick={() => setStep(2)}>
              <ArrowLeft size={14} /> Previous
            </button>
            <Button type="button" loading={saving} onClick={() => void advanceStep(4)}>
              Save Progress &amp; Continue <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4 — MEDICAL BACKGROUND */}
      {step === 4 && (
        <div className="panel onboarding-card">
          <h2>Step 4 — Medical Background</h2>
          <p className="section-subcopy">
            Record self-reported allergies, current medications, existing conditions, and relevant
            history or previous surgeries. These help hospital desks review your file—no automated
            diagnosis is performed.
          </p>

          <MedicalBackgroundEditor workspace={workspace} onWorkspaceUpdated={syncWorkspace} />

          <hr style={{ margin: "24px 0" }} />
          <h3>Relevant Previous Medical History &amp; Surgeries (optional)</h3>
          <MedicalHistoryEditor items={workspace.medicalHistory} onWorkspaceUpdated={syncWorkspace} />

          <div className="onboarding-nav-row">
            <button type="button" className="secondary-cancel-btn" onClick={() => setStep(3)}>
              <ArrowLeft size={14} /> Previous
            </button>
            <Button type="button" loading={saving} onClick={() => void advanceStep(5)}>
              Save Progress &amp; Continue <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 5 — TREATMENT INTEREST */}
      {step === 5 && (
        <div className="panel onboarding-card">
          <h2>Step 5 — Treatment Interest</h2>
          <p className="section-subcopy">
            Select departments and procedures from CareGo&apos;s verified medical specialty catalogue.
          </p>

          <TreatmentInterestsEditor
            items={workspace.treatmentInterests}
            onWorkspaceUpdated={syncWorkspace}
          />

          <div className="onboarding-nav-row">
            <button type="button" className="secondary-cancel-btn" onClick={() => setStep(4)}>
              <ArrowLeft size={14} /> Previous
            </button>
            <Button type="button" loading={saving} onClick={() => void advanceStep(6)}>
              Continue to Privacy &amp; Consent <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 6 — PRIVACY AND CONSENT */}
      {step === 6 && (
        <form className="panel onboarding-card" onSubmit={finishOnboarding}>
          <h2>Step 6 — Privacy &amp; Consent</h2>
          <p className="section-subcopy">
            CareGo is a patient record organisation and hospital coordination platform—not a hospital or
            medical provider. Review and manage each consent permission explicitly below.
          </p>

          <div className="privacy-explanation-box">
            <div>
              <strong>What CareGo collects &amp; why:</strong> Contact details, optional self-reported
              medical context, and uploaded reports are collected strictly to organise your case file
              and support hospital coordination requests you initiate.
            </div>
            <div>
              <strong>Access &amp; hospital sharing controls:</strong> Account creation never grants
              permission to share your medical records with hospitals. Records are shared only when
              you grant explicit permission naming the recipient hospital and sharing scope.
            </div>
          </div>

          <div className="consent-cards-stack">
            <label className="consent-option-card">
              <input
                type="checkbox"
                checked={privacyAck}
                onChange={(e) => setPrivacyAck(e.target.checked)}
                required
              />
              <div>
                <strong>
                  A. Consent to Privacy Notice &amp; Coordination Service Processing (Required)
                </strong>
                <p>
                  I consent to CareGo processing my submitted profile and medical coordination data
                  under Privacy Notice v1.0-2026 strictly to provide case organisation and requested
                  coordination services.
                </p>
              </div>
            </label>

            <div className="consent-option-card optional">
              <label>
                <input
                  type="checkbox"
                  checked={hospitalSharingConsent}
                  onChange={(e) => setHospitalSharingConsent(e.target.checked)}
                />
                <div>
                  <strong>
                    B. Optional Consent to Share Medical Records with a Selected Hospital
                  </strong>
                  <p>
                    Leave unchecked if you are still browsing. Only check if you wish to authorise
                    sharing with a specific hospital right now.
                  </p>
                </div>
              </label>

              {hospitalSharingConsent && (
                <div className="consent-scope-subform form-grid">
                  <label>
                    Selected recipient hospital *
                    <input
                      type="text"
                      value={recipientHospitalName}
                      onChange={(e) => setRecipientHospitalName(e.target.value)}
                      placeholder="e.g. Apollo Hospitals Chennai"
                      required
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
              )}
            </div>

            <label className="consent-option-card">
              <input
                type="checkbox"
                checked={communicationsConsent}
                onChange={(e) => setCommunicationsConsent(e.target.checked)}
              />
              <div>
                <strong>C. Optional CareGo Coordination Updates &amp; Reminders</strong>
                <p>
                  Receive helpful profile or document status reminders via your preferred contact
                  channel. You can withdraw this at any time.
                </p>
              </div>
            </label>
          </div>

          <div className="onboarding-nav-row">
            <button type="button" className="secondary-cancel-btn" onClick={() => setStep(5)}>
              <ArrowLeft size={14} /> Previous
            </button>
            <Button type="submit" loading={saving}>
              <CheckCircle2 size={15} /> Complete Profile Setup
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
