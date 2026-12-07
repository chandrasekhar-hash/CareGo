import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button, Logo } from "./ui";
import { WORLD_COUNTRIES } from "../data/countries";
import {
  authBrandingContent,
  getDashboardPathForRole,
  roleLoginScreenCopy,
  type BackendAuthRole,
} from "../data/authDemoContent";
import {
  evaluatePasswordPolicy,
  validatePasswordWithConfirmation,
} from "../data/passwordPolicy";
import { useAuth } from "../context/AuthContext";

function AuthSplitShell({
  backTo = "/login",
  backLabel = "Back to Portal Selection",
  leftEyebrow = authBrandingContent.eyebrow,
  leftHeading = authBrandingContent.heading,
  leftDescription = authBrandingContent.description,
  children,
}: {
  backTo?: string;
  backLabel?: string;
  leftEyebrow?: string;
  leftHeading?: string;
  leftDescription?: string;
  children: ReactNode;
}) {
  return (
    <div className="auth-page">
      <aside className="auth-story" aria-label="CareGo Portal information">
        <Logo inverse />
        <div className="auth-story-body">
          <span className="eyebrow light">{leftEyebrow}</span>
          <h1>{leftHeading}</h1>
          <p>{leftDescription}</p>
          <ul className="auth-points" aria-label="CareGo platform highlights">
            {authBrandingContent.highlights.map((item) => (
              <li key={item}>
                <Check aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <small className="auth-story-disclaimer">{authBrandingContent.disclaimer}</small>
      </aside>

      <div className="auth-form-wrap">
        <div className="auth-topbar">
          <div className="auth-mobile-brand">
            <Logo />
          </div>
          <Link className="back-link" to={backTo}>
            <ArrowLeft aria-hidden="true" /> {backLabel}
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}

function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  placeholder = "Enter password",
  autoComplete = "current-password",
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label htmlFor={id}>
      {label}
      <div className="auth-password-wrap">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
        />
        <button
          type="button"
          className="auth-password-toggle"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
    </label>
  );
}

/**
 * Shared password + confirm password fields with live strength meter (`Weak`, `Medium`, `Strong`),
 * interactive green requirement checklist, and confirmation match indicator.
 */
function StrongPasswordFields({
  passwordId,
  confirmId,
  passwordName = "password",
  confirmName = "confirmPassword",
  passwordLabel = "Password",
  confirmLabel = "Confirm password",
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmChange,
  minLength = 8,
}: {
  passwordId: string;
  confirmId: string;
  passwordName?: string;
  confirmName?: string;
  passwordLabel?: string;
  confirmLabel?: string;
  password: string;
  confirmPassword: string;
  onPasswordChange: (val: string) => void;
  onConfirmChange: (val: string) => void;
  minLength?: number;
}) {
  const evaluation = evaluatePasswordPolicy(password, minLength);
  const strengthClass = evaluation.strength.toLowerCase();
  const hasConfirm = confirmPassword.length > 0;
  const passwordsMatch = hasConfirm && password === confirmPassword;

  return (
    <div className="auth-strong-password-group">
      <PasswordInput
        id={passwordId}
        name={passwordName}
        label={passwordLabel}
        value={password}
        onChange={onPasswordChange}
        placeholder="Create a strong password"
        autoComplete="new-password"
      />

      <div className="auth-password-meter" aria-live="polite">
        <div className="auth-strength-header">
          <span className="auth-strength-title">Password strength</span>
          {password.length > 0 ? (
            <strong className={`auth-strength-badge ${strengthClass}`}>
              {evaluation.strength}
            </strong>
          ) : (
            <span className="auth-strength-pending">Enter a password</span>
          )}
        </div>
        <div
          className={`auth-strength-track ${password.length > 0 ? strengthClass : ""}`}
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </div>
        <ul className="auth-password-checklist" aria-label="Password requirements">
          {evaluation.checks.map((item) => (
            <li key={item.id} className={item.met ? "met" : ""}>
              {item.met ? (
                <Check aria-hidden="true" className="check-icon" />
              ) : (
                <Circle aria-hidden="true" className="pending-icon" />
              )}
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <PasswordInput
        id={confirmId}
        name={confirmName}
        label={confirmLabel}
        value={confirmPassword}
        onChange={onConfirmChange}
        placeholder="Re-enter password"
        autoComplete="new-password"
      />

      {hasConfirm && (
        <p
          className={passwordsMatch ? "auth-confirm-status match" : "auth-confirm-status mismatch"}
          role="status"
        >
          {passwordsMatch ? (
            <>
              <Check aria-hidden="true" /> Passwords match
            </>
          ) : (
            "Passwords do not match."
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Role-specific authentication page (`/login/patient`, `/login/hospital`, `/login/admin`).
 */
export function RoleLoginPage({ role }: { role: BackendAuthRole }) {
  const copy = roleLoginScreenCopy[role];
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [showMfaField, setShowMfaField] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    setMfaCode("");
    setShowMfaField(false);
  }, [role]);

  if (!authLoading && user && user.role === role) {
    const requestedFrom =
      typeof (location.state as { from?: string } | null)?.from === "string"
        ? (location.state as { from: string }).from
        : null;
    return <Navigate to={requestedFrom || copy.dashboardPath} replace />;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (showMfaField && !/^\d{6}$/.test(mfaCode.trim())) {
      setError("Enter your 6-digit authenticator code.");
      return;
    }

    setError("");
    setSubmitting(true);
    const result = await login({
      email: trimmedEmail,
      password,
      expectedRole: role,
      rememberMe,
      mfaCode: mfaCode.trim() || undefined,
    });
    setSubmitting(false);

    if (!result.ok) {
      if (result.mfaRequired) {
        setShowMfaField(true);
      }
      setError(result.error);
      return;
    }

    const fromPath = (location.state as { from?: string } | null)?.from;
    const expectedPrefix = `/${copy.slug}/`;
    const nextRoute =
      typeof fromPath === "string" && fromPath.startsWith(expectedPrefix)
        ? fromPath
        : result.redirectTo;
    navigate(nextRoute, { replace: true });
  }

  const RoleIcon =
    role === "PATIENT" ? UserRound : role === "HOSPITAL" ? Building2 : ShieldCheck;

  return (
    <AuthSplitShell>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-panel-header">
          <div className="auth-role-pill">
            <RoleIcon aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2>{copy.title}</h2>
          <p className="auth-panel-desc">{copy.subtitle}</p>
        </div>

        <label htmlFor={`login-email-${copy.slug}`}>
          {copy.emailLabel}
          <input
            id={`login-email-${copy.slug}`}
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={copy.emailPlaceholder}
            autoComplete="email"
            required
          />
        </label>

        <PasswordInput
          id={`login-password-${copy.slug}`}
          name="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        {(role === "ADMIN" || showMfaField) && (
          <div className="auth-mfa-box">
            {showMfaField ? (
              <label htmlFor="admin-mfa-code">
                Authenticator code (MFA)
                <input
                  id="admin-mfa-code"
                  name="mfaCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit code"
                  autoComplete="one-time-code"
                />
              </label>
            ) : (
              <button
                type="button"
                className="auth-inline-link"
                onClick={() => setShowMfaField(true)}
              >
                <Lock aria-hidden="true" /> Have an MFA authenticator code? Enter it here
              </button>
            )}
          </div>
        )}

        <div className="auth-meta-row">
          <label className="checkbox auth-remember">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me</span>
          </label>
          <Link className="auth-forgot-link" to={`/forgot-password?role=${role}`}>
            Forgot password?
          </Link>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" loading={submitting}>
          Sign in <ArrowRight aria-hidden="true" />
        </Button>

        {role === "PATIENT" && (
          <p className="switch-auth">
            New to CareGo? <Link to="/register/patient">Create a patient account</Link>
          </p>
        )}

        {role === "HOSPITAL" && (
          <p className="switch-auth">
            Hospital team without credentials?{" "}
            <Link to="/request-hospital-access">Request Hospital Access</Link>
          </p>
        )}

        {role === "ADMIN" && (
          <p className="auth-demo-notice" role="note">
            Administrator access is strictly restricted. Accounts are provisioned by invitation
            only and protected by login rate limiting and optional TOTP multi-factor authentication.
          </p>
        )}

        {user && user.role !== role && (
          <p className="auth-demo-notice" role="note">
            Currently signed in as <strong>{user.role}</strong> ({user.email}). Signing in here
            requires a <strong>{role}</strong> account, or{" "}
            <Link to={getDashboardPathForRole(user.role)}>return to your portal</Link>.
          </p>
        )}
      </form>
    </AuthSplitShell>
  );
}

/**
 * Real Patient registration screen (`/register/patient` and `/register`).
 */
export function PatientRegisterPage() {
  const { setAuthenticatedUser } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setError("Enter your full legal name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!country.trim()) {
      setError("Select your country of residence.");
      return;
    }
    const pwCheck = validatePasswordWithConfirmation(password, confirmPassword, 8);
    if (!pwCheck.valid) {
      setError(pwCheck.error || "Please satisfy all password requirements.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please accept the Terms of Service and Privacy Policy to create an account.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/register/patient", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: trimmedName,
          email: trimmedEmail,
          country: country.trim(),
          phone: phone.trim() || undefined,
          password,
          confirmPassword,
          acceptedTerms: true,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        authenticated?: boolean;
        user?: NonNullable<ReturnType<typeof useAuth>["user"]>;
        redirectTo?: string;
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setError(data.error || "Unable to create your patient account.");
        setSubmitting(false);
        return;
      }

      if (data.authenticated && data.user) {
        setAuthenticatedUser(data.user);
        navigate(data.redirectTo || "/patient/onboarding", { replace: true });
        return;
      }

      setPendingMessage(
        data.message ||
          "Patient account created. Verify your email address before signing in.",
      );
    } catch {
      setError("Unable to reach the CareGo registration service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell backTo="/login/patient" backLabel="Back to Patient Sign In">
      {pendingMessage ? (
        <div className="auth-form auth-confirmation-card">
          <div className="auth-confirm-icon">
            <MailCheck aria-hidden="true" />
          </div>
          <h2>Account created</h2>
          <p className="auth-panel-desc">{pendingMessage}</p>
          <Button to="/login/patient">Continue to Patient Sign In</Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-panel-header">
            <span className="eyebrow">PATIENT PORTAL</span>
            <h2>Create a patient account</h2>
            <p className="auth-panel-desc">
              Organise your medical records, explore hospitals in India, and coordinate care.
            </p>
          </div>

          <label htmlFor="reg-fullname">
            Full legal name
            <input
              id="reg-fullname"
              name="fullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full legal name"
              autoComplete="name"
              required
            />
          </label>

          <label htmlFor="reg-email">
            Email address
            <input
              id="reg-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <div className="form-grid">
            <label htmlFor="reg-country">
              Country of residence
              <select
                id="reg-country"
                name="country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
              >
                <option value="">Select country</option>
                {WORLD_COUNTRIES.map((item) => (
                  <option key={item.cca2} value={item.countryName}>
                    {item.countryName}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="reg-phone">
              Phone number (optional)
              <input
                id="reg-phone"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+44 7700 900000"
                autoComplete="tel"
              />
            </label>
          </div>

          <StrongPasswordFields
            passwordId="reg-password"
            confirmId="reg-confirm-password"
            passwordLabel="Password"
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={setPassword}
            onConfirmChange={setConfirmPassword}
            minLength={8}
          />

          <label className="checkbox">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              required
            />
            <span>
              I agree to the{" "}
              <Link to="/terms" target="_blank" rel="noreferrer">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link to="/privacy" target="_blank" rel="noreferrer">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            loading={submitting}
            disabled={!validatePasswordWithConfirmation(password, confirmPassword, 8).valid}
          >
            Create patient account <ArrowRight aria-hidden="true" />
          </Button>

          <p className="switch-auth">
            Already have an account? <Link to="/login/patient">Sign in to Patient Portal</Link>
          </p>
        </form>
      )}
    </AuthSplitShell>
  );
}

/**
 * Hospital onboarding access request form (`/request-hospital-access`).
 * Does NOT grant Hospital Portal access upon submission; requires CareGo Admin approval.
 */
export function HospitalAccessRequestPage() {
  const [hospitalName, setHospitalName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [designation, setDesignation] = useState("");
  const [hospitalLocation, setHospitalLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedRequest, setSubmittedRequest] = useState<{
    requestId: string;
    message: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      !hospitalName.trim() ||
      !officialEmail.trim().includes("@") ||
      !contactPerson.trim() ||
      !designation.trim() ||
      !hospitalLocation.trim()
    ) {
      setError("Complete all required hospital and contact fields.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/hospital/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospitalName: hospitalName.trim(),
          officialEmail: officialEmail.trim(),
          contactPerson: contactPerson.trim(),
          designation: designation.trim(),
          hospitalLocation: hospitalLocation.trim(),
          website: website.trim() || undefined,
          message: message.trim() || undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        submitted?: boolean;
        requestId?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok || !data.submitted) {
        setError(data.error || "Unable to submit your hospital access request.");
        setSubmitting(false);
        return;
      }
      setSubmittedRequest({
        requestId: data.requestId || "",
        message:
          data.message ||
          "Your request has been recorded for administrator verification.",
      });
    } catch {
      setError("Unable to reach CareGo onboarding services right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell backTo="/login/hospital" backLabel="Back to Hospital Sign In">
      {submittedRequest ? (
        <div className="auth-form auth-confirmation-card">
          <div className="auth-confirm-icon">
            <CheckCircle2 aria-hidden="true" />
          </div>
          <span className="eyebrow">PENDING ADMINISTRATOR REVIEW</span>
          <h2>Hospital Access Request Submitted</h2>
          <p className="auth-panel-desc">{submittedRequest.message}</p>
          {submittedRequest.requestId && (
            <p className="auth-demo-notice">Reference ID: {submittedRequest.requestId}</p>
          )}
          <Button to="/login/hospital">Return to Hospital Login</Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-panel-header">
            <span className="eyebrow">HOSPITAL ONBOARDING</span>
            <h2>Request Hospital Access</h2>
            <p className="auth-panel-desc">
              Hospital accounts require administrator verification and approval before portal access
              is enabled.
            </p>
          </div>

          <label htmlFor="hosp-name">
            Hospital name
            <input
              id="hosp-name"
              type="text"
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              placeholder="e.g. Apollo Speciality Hospital"
              required
            />
          </label>

          <div className="form-grid">
            <label htmlFor="hosp-email">
              Official hospital email
              <input
                id="hosp-email"
                type="email"
                value={officialEmail}
                onChange={(e) => setOfficialEmail(e.target.value)}
                placeholder="international@hospital.org"
                required
              />
            </label>
            <label htmlFor="hosp-location">
              Hospital location
              <input
                id="hosp-location"
                type="text"
                value={hospitalLocation}
                onChange={(e) => setHospitalLocation(e.target.value)}
                placeholder="City, State, India"
                required
              />
            </label>
          </div>

          <div className="form-grid">
            <label htmlFor="hosp-contact">
              Contact person
              <input
                id="hosp-contact"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Full name"
                required
              />
            </label>
            <label htmlFor="hosp-designation">
              Designation
              <input
                id="hosp-designation"
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="International Patient Desk Lead"
                required
              />
            </label>
          </div>

          <label htmlFor="hosp-website">
            Website (optional)
            <input
              id="hosp-website"
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://hospital.example.com"
            />
          </label>

          <label htmlFor="hosp-message">
            Message (optional)
            <textarea
              id="hosp-message"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share key clinical departments or accreditation notes."
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" loading={submitting}>
            Submit Access Request <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      )}
    </AuthSplitShell>
  );
}

/**
 * Forgot password page (`/forgot-password`).
 */
export function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get("role");
  const backPath =
    initialRole === "HOSPITAL"
      ? "/login/hospital"
      : initialRole === "ADMIN"
        ? "/login/admin"
        : initialRole === "PATIENT"
          ? "/login/patient"
          : "/login";

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<{
    emailConfigured: boolean;
    emailSent: boolean;
    message: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim().includes("@")) {
      setError("Enter a valid registered email address.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          ...(initialRole === "PATIENT" || initialRole === "HOSPITAL" || initialRole === "ADMIN"
            ? { role: initialRole }
            : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        emailConfigured?: boolean;
        emailSent?: boolean;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        setError(data.error || "Unable to initiate password recovery.");
        return;
      }
      setOutcome({
        emailConfigured: Boolean(data.emailConfigured),
        emailSent: Boolean(data.emailSent),
        message: data.message || "Password recovery request processed.",
      });
    } catch {
      setError("Unable to reach password recovery service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell backTo={backPath} backLabel="Back to Sign In">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-panel-header">
          <span className="eyebrow">PASSWORD RECOVERY</span>
          <h2>Reset your password</h2>
          <p className="auth-panel-desc">
            Enter your registered email address to initiate password recovery.
          </p>
        </div>

        <label htmlFor="forgot-email">
          Registered email address
          <input
            id="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {outcome && (
          <div className={outcome.emailSent ? "pending-note" : "form-error"} role="status">
            {outcome.message}
          </div>
        )}

        <Button type="submit" loading={submitting}>
          Request password reset <ArrowRight aria-hidden="true" />
        </Button>

        <p className="switch-auth">
          Have a reset token? <Link to="/reset-password">Set a new password</Link>
        </p>
      </form>
    </AuthSplitShell>
  );
}

/**
 * Reset password page (`/reset-password?token=...`).
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(() => searchParams.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token.trim()) {
      setError("Enter the password reset token from your reset link.");
      return;
    }
    const pwCheck = validatePasswordWithConfirmation(newPassword, confirmPassword, 8);
    if (!pwCheck.valid) {
      setError(pwCheck.error || "Please satisfy all password requirements.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.trim(),
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        reset?: boolean;
        error?: string;
      };
      if (!response.ok || !data.reset) {
        setError(data.error || "Unable to reset password with that token.");
        return;
      }
      setDone(true);
    } catch {
      setError("Unable to reach CareGo authentication service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell backTo="/login" backLabel="Back to Portal Selection">
      {done ? (
        <div className="auth-form auth-confirmation-card">
          <div className="auth-confirm-icon">
            <CheckCircle2 aria-hidden="true" />
          </div>
          <h2>Password updated</h2>
          <p className="auth-panel-desc">
            Your password has been changed and previous sessions were invalidated.
          </p>
          <Button to="/login">Sign in to CareGo Portal</Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-panel-header">
            <span className="eyebrow">PASSWORD RECOVERY</span>
            <h2>Set a new password</h2>
            <p className="auth-panel-desc">
              Enter your reset token and choose a new password for your account.
            </p>
          </div>

          <label htmlFor="reset-token">
            Reset token
            <input
              id="reset-token"
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste reset token"
              required
            />
          </label>

          <StrongPasswordFields
            passwordId="reset-new-password"
            confirmId="reset-confirm-password"
            passwordName="newPassword"
            passwordLabel="New password"
            confirmLabel="Confirm new password"
            password={newPassword}
            confirmPassword={confirmPassword}
            onPasswordChange={setNewPassword}
            onConfirmChange={setConfirmPassword}
            minLength={8}
          />

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            loading={submitting}
            disabled={!validatePasswordWithConfirmation(newPassword, confirmPassword, 8).valid}
          >
            Update password <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      )}
    </AuthSplitShell>
  );
}

/**
 * Administrator invitation acceptance screen (`/admin/accept-invite?token=...`).
 */
export function AdminAcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(() => searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activated, setActivated] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token.trim()) {
      setError("Enter a valid administrator invitation token.");
      return;
    }
    const pwCheck = validatePasswordWithConfirmation(password, confirmPassword, 12);
    if (!pwCheck.valid) {
      setError(pwCheck.error || "Please satisfy all administrator password requirements.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/admin/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.trim(),
          password,
          confirmPassword,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        activated?: boolean;
        error?: string;
      };
      if (!response.ok || !data.activated) {
        setError(data.error || "Unable to activate administrator invitation.");
        return;
      }
      setActivated(true);
    } catch {
      setError("Unable to reach CareGo authentication service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell backTo="/login/admin" backLabel="Back to Operations Login">
      {activated ? (
        <div className="auth-form auth-confirmation-card">
          <div className="auth-confirm-icon">
            <ShieldCheck aria-hidden="true" />
          </div>
          <h2>Administrator account activated</h2>
          <p className="auth-panel-desc">
            Sign in through the Operations Portal using your invited email and password.
          </p>
          <Button to="/login/admin">Go to Operations Portal Login</Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-panel-header">
            <span className="eyebrow">ADMINISTRATOR INVITATION</span>
            <h2>Activate administrator access</h2>
            <p className="auth-panel-desc">
              Complete your invited Operations account setup with a strong passphrase.
            </p>
          </div>

          <label htmlFor="admin-invite-token">
            Invitation token
            <input
              id="admin-invite-token"
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste administrator invitation token"
              required
            />
          </label>

          <StrongPasswordFields
            passwordId="admin-invite-password"
            confirmId="admin-invite-confirm"
            passwordLabel="Password (minimum 12 characters)"
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={setPassword}
            onConfirmChange={setConfirmPassword}
            minLength={12}
          />

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            loading={submitting}
            disabled={!validatePasswordWithConfirmation(password, confirmPassword, 12).valid}
          >
            Activate Operations Account <ArrowRight aria-hidden="true" />
          </Button>
        </form>
      )}
    </AuthSplitShell>
  );
}

/**
 * Email verification confirmation screen (`/verify-email?token=...`).
 */
export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get("token") || "";
  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">(
    initialToken ? "verifying" : "idle",
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!initialToken) return;
    let active = true;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: initialToken }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          verified?: boolean;
          message?: string;
          error?: string;
        };
        if (!active) return;
        if (res.ok && data.verified) {
          setStatus("verified");
          setMessage(data.message || "Your email address is verified.");
        } else {
          setStatus("error");
          setMessage(data.error || "Invalid or expired verification link.");
        }
      })
      .catch(() => {
        if (active) {
          setStatus("error");
          setMessage("Unable to verify email right now.");
        }
      });
    return () => {
      active = false;
    };
  }, [initialToken]);

  return (
    <AuthSplitShell backTo="/login" backLabel="Back to Portal Selection">
      <div className="auth-form auth-confirmation-card">
        <div className="auth-confirm-icon">
          <MailCheck aria-hidden="true" />
        </div>
        <h2>Email Verification</h2>
        <p className="auth-panel-desc">
          {status === "verifying"
            ? "Verifying your email address..."
            : status === "verified" || status === "error"
              ? message
              : "Open the verification link from your inbox to verify your email address."}
        </p>
        <Button to="/login/patient">Continue to Sign In</Button>
      </div>
    </AuthSplitShell>
  );
}
