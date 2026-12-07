import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FileText,
  Globe2,
  HeartHandshake,
  HelpCircle,
  Hospital,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plane,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Upload,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button, EmptyState, Logo, PageIntro, Reveal, SectionTitle, Status } from "./components/ui";
import { CostComparisonWidget } from "./components/CostComparisonWidget";
import { HowItWorksPage } from "./components/HowItWorksPage";
import { AboutCareGoPage } from "./components/AboutCareGoPage";
import { ContactCareGoPage } from "./components/ContactCareGoPage";
import { DemoAuthPage } from "./components/DemoAuthPage";
import {
  AdminAcceptInvitePage,
  ForgotPasswordPage,
  HospitalAccessRequestPage,
  PatientRegisterPage,
  ResetPasswordPage,
  RoleLoginPage,
  VerifyEmailPage,
} from "./components/PortalAuthPages";
import { PortalShell } from "./components/PortalShell";
import { PatientOverviewPage } from "./components/PatientOverviewPage";
import { PatientOnboardingPage } from "./components/PatientOnboardingPage";
import { PatientProfilePage } from "./components/PatientProfilePage";
import { PatientRecordsPage } from "./components/PatientRecordsPage";
import { PatientCaseFilePage } from "./components/PatientCaseFilePage";
import { PatientHospitalDiscoveryPage } from "./components/PatientHospitalDiscoveryPage";
import { PatientQuotationsPage } from "./components/PatientQuotationsPage";
import { PatientJourneyPage } from "./components/PatientJourneyPage";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { getDashboardPathForRole, getRequiredBackendRole } from "./data/authDemoContent";
import { PORTAL_SHELL_CONFIG } from "./data/portalNavigation";
import type { PatientOverviewData } from "./types/patientOverview";
import { TreatmentsPage } from "./pages/TreatmentsPage";
import { TreatmentDetailPage } from "./pages/TreatmentDetailPage";
import { HospitalsPage } from "./pages/HospitalsPage";
import { HospitalDetailPage } from "./pages/HospitalDetailPage";
import {
  brandIdentity,
  homepageContent,
  type DevelopmentStatus,
} from "./data/siteContent";
import { treatments, type TreatmentItem } from "./data/treatments";
import { hospitals, type HospitalListing } from "./data/hospitals";
import {
  demoCases,
  demoMessages,
} from "./data/demoPatients";
import { demoAdminMetrics, demoHospitalMetrics } from "./data/demoQuotations";
import { legalDocuments } from "./content/legal";

const publicLinks = [
  ["Home", "/"],
  ["Treatments", "/treatments"],
  ["Hospitals", "/hospitals"],
  ["Cost Estimates", "/cost-comparison"],
  ["How It Works", "/how-it-works"],
  ["About Us", "/about"],
  ["Contact", "/contact"],
];

function statusTone(status: DevelopmentStatus): "teal" | "orange" | "grey" {
  if (status === "Available") return "teal";
  if (status === "In Development") return "orange";
  return "grey";
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollTop />
        <AnimatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
      >
        <Routes location={location}>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/treatments" element={<TreatmentsPage />} />
            <Route path="/treatments/:slug" element={<TreatmentDetailPage />} />
            <Route path="/hospitals" element={<HospitalsPage />} />
            <Route path="/hospitals/:id" element={<HospitalDetailPage />} />
            <Route path="/cost-comparison" element={<CostComparison />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<LegalPage docKey="privacy" />} />
            <Route path="/terms" element={<LegalPage docKey="terms" />} />
            <Route path="/disclaimer" element={<LegalPage docKey="disclaimer" />} />
          </Route>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/login/patient" element={<RoleLoginPage role="PATIENT" />} />
          <Route path="/login/hospital" element={<RoleLoginPage role="HOSPITAL" />} />
          <Route path="/login/admin" element={<RoleLoginPage role="ADMIN" />} />
          <Route path="/register" element={<PatientRegisterPage />} />
          <Route path="/register/patient" element={<PatientRegisterPage />} />
          <Route path="/request-hospital-access" element={<HospitalAccessRequestPage />} />
          <Route path="/admin/accept-invite" element={<AdminAcceptInvitePage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/patient/*" element={<ProtectedPortal role="patient" />} />
          <Route path="/hospital/*" element={<ProtectedPortal role="hospital" />} />
          <Route path="/admin/*" element={<ProtectedPortal role="admin" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function PublicLayout() {
  return (
    <>
      <PublicNav />
      <main>
        <Outlet />
      </main>
      <Footer />
    </>
  );
}

function PublicNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className={`public-nav ${scrolled ? "scrolled" : ""}`}>
      <div className="nav-inner">
        <Logo />
        <nav className={open ? "nav-links open" : "nav-links"}>
          {publicLinks.map(([label, path]) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              {label}
            </NavLink>
          ))}
          <div className="nav-mobile-actions">
            <Button to="/login" variant="secondary">
              Login
            </Button>
            <Button to="/register">Start Your Journey</Button>
          </div>
        </nav>
        <div className="nav-actions">
          <Link to="/login">Login</Link>
          <Button to="/register">Start Your Journey</Button>
        </div>
        <button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu">
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer>
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo inverse />
          <p>{brandIdentity.tagline}</p>
          <span>Coordination platform in development · Demo workspace</span>
        </div>
        <div>
          <h4>Explore</h4>
          <Link to="/about">About CareGo</Link>
          <Link to="/treatments">Treatments</Link>
          <Link to="/hospitals">Hospitals</Link>
          <Link to="/cost-comparison">Cost estimates</Link>
        </div>
        <div>
          <h4>Support</h4>
          <Link to="/contact">Contact</Link>
          <Link to="/how-it-works">How it works</Link>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms & conditions</Link>
        </div>
        <div>
          <h4>Important</h4>
          <Link to="/disclaimer">Medical & pricing disclaimer</Link>
          <p>{brandIdentity.roleNotice}</p>
        </div>
      </div>
      <div className="container footer-bottom">
        © 2026 CareGo · Prototype & Informational Website (No registered entity details published yet)
        <span>Informational & prototype environment</span>
      </div>
    </footer>
  );
}

function HomePage() {
  const valueIcons: LucideIcon[] = [FileCheck2, Building2, CreditCard, HeartHandshake];
  const featuredTreatments = treatments.filter((t) => t.featuredOnHome).slice(0, 6);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <motion.span
              className="eyebrow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1 }}
            >
              {homepageContent.hero.eyebrow}
            </motion.span>
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.6 }}
            >
              Your Medical Journey to India, <em>Simplified.</em>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              {homepageContent.hero.supportingText}
            </motion.p>
            <motion.div
              className="button-row"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.42 }}
            >
              <Button to="/register">{homepageContent.hero.primaryCta}</Button>
              <Button to="/treatments" variant="secondary">
                {homepageContent.hero.secondaryCta}
              </Button>
            </motion.div>
            <div className="hero-note">
              <ShieldCheck size={18} />
              <span>{homepageContent.hero.consentNote}</span>
            </div>
          </div>
          <motion.div
            className="hero-visual"
            initial={{ opacity: 0, scale: 0.96, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.7 }}
          >
            <img src="/assets/carego-doctor.png" alt={homepageContent.hero.visualAlt} />
          </motion.div>
        </div>
      </section>

      <section className="trust-strip">
        <div className="container trust-grid">
          {homepageContent.valuePropositions.map((item, i) => {
            const Icon = valueIcons[i % valueIcons.length];
            return (
              <div key={item.title}>
                <Icon />
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.copy}</small>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow={homepageContent.workflowOverview.eyebrow}
            title={homepageContent.workflowOverview.title}
            copy={homepageContent.workflowOverview.copy}
            align="center"
          />
          <div className="steps-grid">
            {homepageContent.workflowOverview.steps.map((step, i) => (
              <Reveal key={step.title} className="step-card">
                <span>0{i + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.copy}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section tinted">
        <div className="container">
          <SectionTitle
            eyebrow="Treatment specialties"
            title="Explore care pathways by specialty"
            copy="CareGo is a coordination platform and does not perform medical procedures or recommend treatments. Browse general specialty information below."
          />
          <div className="card-grid three">
            {featuredTreatments.map((t, i) => (
              <TreatmentCard key={t.slug} treatment={t} index={i} />
            ))}
          </div>
          <div className="section-action">
            <Button to="/treatments" variant="secondary">
              View all treatments
            </Button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container split-feature">
          <Reveal>
            <span className="eyebrow">{homepageContent.casePreview.eyebrow}</span>
            <h2>{homepageContent.casePreview.title}</h2>
            <p>{homepageContent.casePreview.copy}</p>
            <div className="feature-list">
              {homepageContent.casePreview.points.map((point) => (
                <div key={point}>
                  <CheckCircle2 />
                  {point}
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal className="case-preview">
            <div className="preview-top">
              <span>{homepageContent.casePreview.cardHeaderId}</span>
              <Status tone="orange">{homepageContent.casePreview.cardStatus}</Status>
            </div>
            <h3>{homepageContent.casePreview.cardTitle}</h3>
            <p>{homepageContent.casePreview.cardSubtitle}</p>
            {homepageContent.casePreview.rows.map((row) => (
              <div className="preview-row" key={row.label}>
                <span>
                  <FileCheck2 />
                  {row.label}
                </span>
                <strong>{row.status}</strong>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      <CostPreview />

      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="Hospital discovery"
            title="Explore hospitals and healthcare providers in India."
            copy="Publicly available hospital information compiled for discovery. CareGo does not currently have signed hospital partnerships."
          />
          <div className="card-grid three">
            {hospitals.slice(0, 3).map((h) => (
              <HospitalCard key={h.id} hospital={h} />
            ))}
          </div>
          <div className="section-action">
            <Button to="/hospitals" variant="secondary">
              Explore all listed hospitals
            </Button>
          </div>
        </div>
      </section>

      <section className="section tinted">
        <div className="container">
          <SectionTitle
            eyebrow="The coordination journey"
            title="One structured workflow from enquiry to follow-up"
            align="center"
          />
          <div className="journey-line">
            {homepageContent.journeyStages.map((stage, i) => (
              <div key={stage.title}>
                <span>{i + 1}</span>
                <strong>{stage.title}</strong>
                <small>{stage.subtitle}</small>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container quote-faq">
          <div>
            <SectionTitle
              eyebrow={homepageContent.developmentInsight.eyebrow}
              title={homepageContent.developmentInsight.title}
            />
            <blockquote>
              “{homepageContent.developmentInsight.quote}”
              <footer>{homepageContent.developmentInsight.attribution}</footer>
            </blockquote>
          </div>
          <div>
            <SectionTitle eyebrow="Frequently asked" title="Answers before you begin." />
            <FAQ />
          </div>
        </div>
      </section>

      <FinalCTA />
    </>
  );
}

function TreatmentCard({ treatment: t, index = 0 }: { treatment: TreatmentItem; index?: number }) {
  const icons = [Activity, Stethoscope, HeartHandshake];
  const Icon = icons[index % icons.length];
  return (
    <Reveal className="content-card treatment-card">
      <span className="card-icon">
        <Icon />
      </span>
      <small>{t.specialty}</small>
      <h3>{t.name}</h3>
      <p>{t.summary}</p>
      <Link to={`/treatments/${t.slug}`}>
        View pathway overview <ArrowRight />
      </Link>
    </Reveal>
  );
}

function HospitalCard({
  hospital: h,
  selectable,
  selected,
  onSelect,
}: {
  hospital: HospitalListing;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  return (
    <article className={`content-card hospital-card ${selected ? "selected" : ""}`}>
      <div className="hospital-image">
        <Building2 />
        <span>Public info · Not a CareGo partner</span>
      </div>
      <small>
        {h.city}, {h.state}
      </small>
      <h3>{h.name}</h3>
      <div className="tag-row">
        {h.specialties.slice(0, 3).map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      <p>
        {h.accreditation}{" "}
        <a
          className="inline-source-link"
          href={h.accreditationSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          ({h.accreditationSourceName} <ExternalLink size={12} />)
        </a>
      </p>
      {selectable ? (
        <Button variant={selected ? "secondary" : "primary"} onClick={onSelect}>
          {selected ? "Selected (Demo)" : "Add to demo shortlist"}
        </Button>
      ) : (
        <div className="hospital-card-links">
          <Link className="text-link" to={`/hospitals/${h.id}`}>
            View public details <ArrowRight />
          </Link>
          <a
            className="text-link"
            href={h.officialWebsite}
            target="_blank"
            rel="noopener noreferrer"
          >
            Official website <ExternalLink />
          </a>
        </div>
      )}
    </article>
  );
}

function CostPreview() {
  const { costPreview } = homepageContent;

  return (
    <section className="section dark-section">
      <div className="container cost-preview">
        <div>
          <span className="eyebrow light">{costPreview.eyebrow}</span>
          <h2>{costPreview.title}</h2>
          <p>{costPreview.copy}</p>
          <Button to="/cost-comparison">Compare treatment costs</Button>
        </div>
        <div className="mini-compare">
          <span>
            {costPreview.treatmentScope} · Checked {costPreview.accessDate}
          </span>
          {costPreview.entries.map((entry) => (
            <div key={entry.country} className="mini-compare-item">
              <small>
                {entry.country}
                <em>
                  <a href={entry.referenceUrl} target="_blank" rel="noopener noreferrer">
                    {entry.referenceName} <ExternalLink size={11} />
                  </a>
                </em>
              </small>
              <strong>{entry.statusText}</strong>
              <p className="mini-compare-note">{entry.note}</p>
            </div>
          ))}
          <p>{costPreview.footerNote}</p>
        </div>
      </div>
    </section>
  );
}

function FAQ() {
  const [open, setOpen] = useState(0);
  const items = homepageContent.faq;
  return (
    <div className="faq">
      {items.map((item, i) => (
        <button key={item.question} onClick={() => setOpen(open === i ? -1 : i)}>
          <span>
            {item.question}
            <ChevronDown className={open === i ? "rotate" : ""} />
          </span>
          {open === i && <p>{item.answer}</p>}
        </button>
      ))}
    </div>
  );
}

function CostComparison() {
  return (
    <div className="cost-comparison-page">
      <PageIntro
        eyebrow="Indicative treatment cost estimates"
        title="Compare Estimated Treatment Costs Across Countries"
        copy="Explore indicative treatment cost estimates, original and converted currencies, evidence confidence levels, and published reference links for any condition or procedure."
      />
      <section className="section comparison-section">
        <div className="container">
          <CostComparisonWidget showPageIntroCopy />
        </div>
      </section>
    </div>
  );
}

function HowItWorks() {
  return <HowItWorksPage />;
}

function AboutPage() {
  return <AboutCareGoPage />;
}

function ContactPage() {
  return <ContactCareGoPage />;
}

function Field({
  name,
  label,
  type = "text",
  error,
  defaultValue,
}: {
  name: string;
  label: string;
  type?: string;
  error?: string;
  defaultValue?: string;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} defaultValue={defaultValue} />
      {error && <small className="error">{error}</small>}
    </label>
  );
}

function AuthPage({ mode }: { mode: "login" | "register" }) {
  return <DemoAuthPage mode={mode} />;
}

function ProtectedPortal({ role }: { role: "patient" | "hospital" | "admin" }) {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const requiredRole = getRequiredBackendRole(role);
  const [serverStatus, setServerStatus] = useState<
    "checking" | "authorized" | "unauthenticated" | "forbidden"
  >("checking");
  const hasVerifiedSessionRef = useRef(false);
  const [patientOverview, setPatientOverview] = useState<PatientOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState("");

  const fetchPortalOverview = useCallback(async () => {
    if (loading) return;
    if (!user) {
      hasVerifiedSessionRef.current = false;
      setServerStatus("unauthenticated");
      setPatientOverview(null);
      return;
    }
    if (user.role !== requiredRole) {
      hasVerifiedSessionRef.current = false;
      setServerStatus("forbidden");
      setPatientOverview(null);
      return;
    }

    if (!hasVerifiedSessionRef.current) {
      setServerStatus("checking");
    }
    setOverviewLoading(true);
    setOverviewError("");

    try {
      const res = await fetch(`/api/portal/${role}/overview`, {
        method: "GET",
        credentials: "same-origin",
      });
      if (res.status === 401) {
        hasVerifiedSessionRef.current = false;
        setServerStatus("unauthenticated");
        setPatientOverview(null);
        return;
      }
      if (res.status === 403 || !res.ok) {
        hasVerifiedSessionRef.current = false;
        setServerStatus("forbidden");
        setPatientOverview(null);
        return;
      }
      if (role === "patient") {
        const data = (await res.json()) as PatientOverviewData;
        setPatientOverview(data);
      }
      hasVerifiedSessionRef.current = true;
      setServerStatus("authorized");
    } catch {
      setOverviewError("Unable to reach CareGo portal services.");
      if (!hasVerifiedSessionRef.current) {
        setServerStatus("unauthenticated");
      }
    } finally {
      setOverviewLoading(false);
    }
  }, [loading, user, requiredRole, role]);

  useEffect(() => {
    void fetchPortalOverview();
  }, [fetchPortalOverview]);

  if (loading || serverStatus === "checking") {
    return (
      <div className="portal-guard-shell">
        <div className="portal-guard-card">
          <Logo />
          <p>Verifying portal session...</p>
        </div>
      </div>
    );
  }

  if (serverStatus === "unauthenticated" || !user) {
    return <Navigate to={`/login/${role}`} state={{ from: location.pathname }} replace />;
  }

  if (serverStatus === "forbidden" || user.role !== requiredRole) {
    return (
      <div className="portal-guard-shell">
        <div className="portal-guard-card">
          <Logo />
          <span className="eyebrow">ACCESS RESTRICTED</span>
          <h2>Role permission required</h2>
          <p>
            You are currently signed in as <strong>{user.email}</strong> ({user.role}), which does
            not have permission to open the <strong>{role}</strong> workspace.
          </p>
          <div className="portal-guard-actions">
            <Button to={getDashboardPathForRole(user.role)}>Return to my portal</Button>
            <Button
              variant="secondary"
              type="button"
              onClick={async () => {
                await logout();
                navigate(`/login/${role}`, { replace: true });
              }}
            >
              Sign out &amp; switch account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Portal
      role={role}
      patientOverview={patientOverview}
      overviewLoading={overviewLoading}
      overviewError={overviewError}
      onReloadOverview={() => void fetchPortalOverview()}
    />
  );
}

function Portal({
  role,
  patientOverview,
  overviewLoading,
  overviewError,
  onReloadOverview,
}: {
  role: "patient" | "hospital" | "admin";
  patientOverview: PatientOverviewData | null;
  overviewLoading: boolean;
  overviewError: string;
  onReloadOverview: () => void;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const config = PORTAL_SHELL_CONFIG[role];

  const accountTitle =
    user?.fullName ||
    (role === "patient"
      ? "Patient Workspace"
      : role === "hospital"
        ? "Hospital Workspace"
        : "CareGo Operations");

  const accountEmail =
    user?.email ||
    (role === "patient"
      ? "patient@carego.in"
      : role === "hospital"
        ? "hospital@carego.in"
        : "operations@carego.in");

  async function handleLogout() {
    await logout();
    navigate(`/login/${role}`, { replace: true });
  }

  return (
    <PortalShell
      role={role}
      user={{ fullName: accountTitle, email: accountEmail }}
      notifications={role === "patient" ? patientOverview?.notifications ?? [] : undefined}
      useRealDataBadge={role === "patient"}
      onLogout={handleLogout}
    >
      <Routes>
        {config.items.map((item) => (
          <Route
            key={item.path}
            path={item.path}
            element={
              <PortalPage
                role={role}
                page={item.path}
                patientOverview={patientOverview}
                overviewLoading={overviewLoading}
                overviewError={overviewError}
                onReloadOverview={onReloadOverview}
              />
            }
          />
        ))}
        {role === "patient" && (
          <Route
            path="onboarding"
            element={
              <PortalPage
                role="patient"
                page="onboarding"
                patientOverview={patientOverview}
                overviewLoading={overviewLoading}
                overviewError={overviewError}
                onReloadOverview={onReloadOverview}
              />
            }
          />
        )}
        <Route
          path="*"
          element={
            <PortalPage
              role={role}
              page="dashboard"
              patientOverview={patientOverview}
              overviewLoading={overviewLoading}
              overviewError={overviewError}
              onReloadOverview={onReloadOverview}
            />
          }
        />
      </Routes>
    </PortalShell>
  );
}

function PortalPage({
  role,
  page,
  patientOverview,
  overviewLoading,
  overviewError,
  onReloadOverview,
}: {
  role: "patient" | "hospital" | "admin";
  page: string;
  patientOverview: PatientOverviewData | null;
  overviewLoading: boolean;
  overviewError: string;
  onReloadOverview: () => void;
}) {
  if (role === "patient") {
    return (
      <PatientPage
        page={page}
        overview={patientOverview}
        overviewLoading={overviewLoading}
        overviewError={overviewError}
        onReloadOverview={onReloadOverview}
      />
    );
  }
  if (role === "hospital") return <HospitalPage page={page} />;
  return <AdminPage page={page} />;
}

const PageHeader = ({
  title,
  copy,
  action,
}: {
  title: string;
  copy: string;
  action?: ReactNode;
}) => (
  <div className="portal-page-header">
    <div>
      <h1>{title}</h1>
      <p>{copy}</p>
    </div>
    {action}
  </div>
);

function Metric({
  label,
  value,
  note,
  Icon = Activity,
}: {
  label: string;
  value: string;
  note: string;
  Icon?: LucideIcon;
}) {
  return (
    <div className="metric-card">
      <span>
        <Icon />
      </span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </div>
  );
}

function PatientPage({
  page,
  overview,
  overviewLoading,
  overviewError,
  onReloadOverview,
}: {
  page: string;
  overview: PatientOverviewData | null;
  overviewLoading: boolean;
  overviewError: string;
  onReloadOverview: () => void;
}) {
  if (page === "dashboard") {
    return (
      <PatientOverviewPage
        overview={overview}
        loading={overviewLoading}
        error={overviewError}
        onRetry={onReloadOverview}
      />
    );
  }
  if (page === "profile") return <PatientProfilePage onOverviewUpdated={onReloadOverview} />;
  if (page === "onboarding") return <PatientOnboardingPage onOverviewUpdated={onReloadOverview} />;
  if (page === "records") return <PatientRecordsPage onOverviewUpdated={onReloadOverview} />;
  if (page === "case-file") return <PatientCaseFilePage onOverviewUpdated={onReloadOverview} />;
  if (page === "hospitals") return <PatientHospitalDiscoveryPage onOverviewUpdated={onReloadOverview} />;
  if (page === "quotations") return <PatientQuotationsPage onOverviewUpdated={onReloadOverview} />;
  if (page === "journey") return <PatientJourneyPage onOverviewUpdated={onReloadOverview} />;
  if (page === "messages") return <MessagesPage />;
  if (page === "support") return <SupportPage />;
  return <SettingsPage role="patient" />;
}

function PanelHead({ title, link }: { title: string; link?: string }) {
  return (
    <div className="panel-head">
      <h3>{title}</h3>
      {link && (
        <Link to={link}>
          View all <ArrowRight />
        </Link>
      )}
    </div>
  );
}

function Task({ label, checked }: { label: string; checked?: boolean }) {
  return (
    <div className="task">
      <span className={checked ? "checked" : ""}>{checked && <Check />}</span>
      <p>{label}</p>
      <ArrowRight />
    </div>
  );
}

function CaseField({
  label,
  value,
  source,
  uncertain,
}: {
  label: string;
  value: string;
  source: string;
  uncertain?: boolean;
}) {
  return (
    <div className="case-field">
      <small>{label}</small>
      <strong>
        {value} {uncertain && <Status tone="orange">Human review required</Status>}
      </strong>
      <a href="#source" onClick={(e) => e.preventDefault()}>
        <FileText /> Source reference: {source}
      </a>
    </div>
  );
}

function MessagesPage() {
  const [active, setActive] = useState(0);
  const [sent, setSent] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  return (
    <>
      <PageHeader
        title="Messages (Demo)"
        copy="Illustrative coordination inbox. Messages stay in this browser session."
      />
      <div className="messages-shell">
        <div className="conversation-list">
          {demoMessages.map((m, i) => (
            <button
              className={active === i ? "active" : ""}
              onClick={() => setActive(i)}
              key={m.from}
            >
              <span className="avatar">{m.from[0]}</span>
              <div>
                <strong>{m.from}</strong>
                <p>{m.preview}</p>
              </div>
              <small>{m.time}</small>
              {m.unread && <i />}
            </button>
          ))}
        </div>
        <div className="message-panel">
          <div className="message-head">
            <div className="avatar">{demoMessages[active].from[0]}</div>
            <div>
              <strong>{demoMessages[active].from}</strong>
              <small>Illustrative demo thread</small>
            </div>
          </div>
          <div className="message-body">
            <div className="bubble incoming">
              <p>{demoMessages[active].preview}</p>
              <small>{demoMessages[active].time}</small>
            </div>
            {sent.map((x, i) => (
              <div className="bubble outgoing" key={i}>
                <p>{x}</p>
                <small>Demo message · Local session</small>
              </div>
            ))}
          </div>
          <form
            className="message-compose"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) {
                setSent([...sent, draft]);
                setDraft("");
              }
            }}
          >
            <button type="button" aria-label="Attachment placeholder">
              <Plus />
            </button>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a demo message..."
            />
            <Button type="submit">Send</Button>
          </form>
        </div>
      </div>
    </>
  );
}

function SupportPage() {
  const [ticketCreated, setTicketCreated] = useState(false);
  return (
    <>
      <PageHeader
        title="Support centre (Demo)"
        copy="Browse coordination answers or test creating a non-urgent demo support request."
      />
      <div className="card-grid three">
        <div className="content-card">
          <HelpCircle />
          <h3>Coordination guides</h3>
          <p>Overview of records, consent-based sharing, and estimate comparisons.</p>
          <Button to="/how-it-works" variant="secondary">
            View How It Works
          </Button>
        </div>
        <div className="content-card">
          <MessageSquare />
          <h3>Demo support ticket</h3>
          <p>Simulate opening a non-urgent coordination enquiry in this session.</p>
          <Button variant="secondary" onClick={() => setTicketCreated(true)}>
            {ticketCreated ? "Demo ticket created" : "Create demo ticket"}
          </Button>
        </div>
        <div className="content-card">
          <Clock3 />
          <h3>Live support status</h3>
          <p>Live support desk is not active in this prototype build.</p>
          <Button to="/contact" variant="secondary">
            Open contact page
          </Button>
        </div>
      </div>
      {ticketCreated && (
        <p className="inline-success" style={{ marginTop: "16px" }}>
          <CheckCircle2 /> Demo support ticket recorded locally (not sent to a live team).
        </p>
      )}
      <div className="panel faq-panel">
        <SectionTitle title="Frequently asked questions" />
        <FAQ />
      </div>
    </>
  );
}

function SettingsPage({ role }: { role: string }) {
  const [saved, setSaved] = useState(false);
  const [revoked, setRevoked] = useState(false);
  return (
    <>
      <PageHeader
        title="Settings (Demo)"
        copy={`Manage ${role} prototype preferences and simulated consent controls.`}
      />
      <div className="settings-grid">
        <div className="panel">
          <h3>Notification preferences (Demo)</h3>
          {["Case status updates", "New messages", "Estimate updates", "Journey reminders"].map(
            (x) => (
              <label className="toggle-row" key={x}>
                <span>
                  {x}
                  <small>Simulated notification toggle</small>
                </span>
                <input type="checkbox" defaultChecked />
              </label>
            ),
          )}
        </div>
        <div className="panel">
          <h3>Privacy & consent simulation</h3>
          <p>Example showing how a patient can revoke demo access to a hospital slot.</p>
          <div className="permission">
            <Building2 />
            <span>
              <strong>Demo Hospital A (Illustrative)</strong>
              <small>{revoked ? "Demo access revoked" : "Simulated consent active"}</small>
            </span>
            <button type="button" onClick={() => setRevoked(!revoked)}>
              {revoked ? "Restore demo" : "Revoke"}
            </button>
          </div>
        </div>
        <div className="panel span-2">
          <h3>Account preferences</h3>
          <div className="form-grid">
            <label>
              Language
              <select>
                <option>English</option>
              </select>
            </label>
            <label>
              Time zone
              <select>
                <option>UTC +0 (Demo default)</option>
                <option>UTC +5:30 · India Standard Time</option>
              </select>
            </label>
          </div>
          {saved && (
            <p className="inline-success">
              <Check />
              Demo preferences saved locally
            </p>
          )}
          <Button onClick={() => setSaved(true)}>Save preferences</Button>
        </div>
      </div>
    </>
  );
}

function HospitalPage({ page }: { page: string }) {
  const [profileSaved, setProfileSaved] = useState(false);

  if (page === "dashboard")
    return (
      <>
        <PageHeader
          title="Hospital portal overview (Demo)"
          copy="Illustrative hospital coordinator workspace demonstrating consent-shared case review and sample estimate creation."
        />
        <div className="metrics">
          {[Inbox, ClipboardCheck, CreditCard, CalendarDays].map((Icon, i) => {
            const m = demoHospitalMetrics[i];
            return <Metric key={m.label} label={m.label} value={m.value} note={m.note} Icon={Icon} />;
          })}
        </div>
        <div className="dashboard-grid">
          <div className="panel span-2">
            <PanelHead title="Illustrative patient inquiries (Demo)" />
            <CasesTable hospital />
          </div>
          <div className="panel">
            <PanelHead title="Sample review tasks" />
            <Task label="Review CG-DEMO-01 summary" />
            <Task label="Draft sample treatment estimate" />
            <Task label="Confirm illustrative call slot" />
          </div>
        </div>
      </>
    );
  if (page === "quotations") return <HospitalQuotationForm />;
  if (page === "case-review" || page === "cases")
    return (
      <>
        <PageHeader
          title={page === "cases" ? "Sample patient cases (Demo)" : "Sample case review (Demo)"}
          copy="Only synthetic cases marked as consent-shared in this demonstration are shown."
        />
        <div className="case-layout">
          <div className="panel">
            <Status>Demo consent active</Status>
            <h2>CG-DEMO-01 · Cardiac evaluation (Illustrative)</h2>
            <p>Patient: Amara Okafor (Demo) · Nigeria · Preferred language: English</p>
            <CaseField
              label="Primary medical concern (Synthetic)"
              value="Documented coronary artery disease — sample demo entry"
              source="Sample_Cardiology_Summary.pdf · p. 2"
            />
            <CaseField
              label="Human review note"
              value="Updated echocardiogram would be requested in a live review"
              source="Demo coordinator note"
              uncertain
            />
          </div>
          <aside className="panel next-action">
            <h3>Demo review actions</h3>
            <Button to="/hospital/quotations">Draft sample estimate</Button>
            <Button to="/hospital/messages" variant="secondary">
              Open demo messages
            </Button>
            <label>
              Assign clinician slot (Demo)
              <select>
                <option>Unassigned (Demo)</option>
                <option>Sample Clinician Slot A (Illustrative)</option>
              </select>
            </label>
            <label>
              Review status
              <select>
                <option>Under review (Demo)</option>
                <option>More records needed</option>
                <option>Ready for sample estimate</option>
              </select>
            </label>
          </aside>
        </div>
      </>
    );
  if (page === "inquiries")
    return (
      <>
        <PageHeader
          title="Illustrative patient inquiries (Demo)"
          copy="Synthetic examples of inquiries shared through simulated patient consent."
        />
        <div className="panel">
          <CasesTable hospital />
        </div>
      </>
    );
  if (page === "appointments")
    return (
      <GenericWorkspace
        title="Sample appointments (Demo)"
        copy="Illustrative consultation and pre-arrival coordination schedule."
        rows={[
          "Illustrative video consultation · CG-DEMO-01 · Demo slot 1",
          "Illustrative pre-arrival review · CG-DEMO-03 · Demo slot 2",
          "Illustrative admission planning · CG-DEMO-04 · Demo slot 3",
        ]}
        action="Add demo slot"
      />
    );
  if (page === "messages") return <MessagesPage />;
  if (page === "profile")
    return (
      <>
        <PageHeader
          title="Demo hospital profile"
          copy="Illustrative hospital account template. No real hospital or accreditation is claimed here."
        />
        <form
          className="panel profile-form"
          onSubmit={(e) => {
            e.preventDefault();
            setProfileSaved(true);
          }}
        >
          <div className="form-grid">
            <Field
              name="name"
              label="Hospital display label"
              defaultValue="Demo Hospital Account (Illustrative)"
            />
            <Field name="city" label="City" defaultValue="City placeholder, India" />
            <Field
              name="contact"
              label="International desk contact"
              defaultValue="Not configured (Demo)"
            />
            <label>
              Verification status
              <select>
                <option>Demo account — Not a verified partner</option>
              </select>
            </label>
          </div>
          <label>
            Specialties (Illustrative)
            <textarea rows={3} defaultValue="Cardiology, Orthopaedics, Oncology, Neurology" />
          </label>
          <label>
            Facilities (Illustrative)
            <textarea
              rows={3}
              defaultValue="International patient desk (example), Diagnostic imaging (example)"
            />
          </label>
          {profileSaved && (
            <p className="inline-success">
              <CheckCircle2 /> Demo profile updated locally in browser.
            </p>
          )}
          <Button type="submit">Save demo profile</Button>
        </form>
      </>
    );
  return <SettingsPage role="hospital" />;
}

function CasesTable({ hospital = false }: { hospital?: boolean }) {
  return (
    <div className="responsive-table">
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Patient (Demo)</th>
            <th>Treatment</th>
            <th>Status</th>
            <th>{hospital ? "Scope" : "Coordinator"}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {demoCases.slice(0, hospital ? 3 : 4).map((c, i) => (
            <tr key={c.id}>
              <td>
                <strong>{c.id}</strong>
              </td>
              <td>{c.patient}</td>
              <td>{c.treatment}</td>
              <td>
                <Status tone={i === 1 ? "orange" : "teal"}>{c.status}</Status>
              </td>
              <td>{hospital ? "Sample inquiry" : c.owner}</td>
              <td>
                <Link
                  to={hospital ? "/hospital/case-review" : "/admin/cases"}
                  className="icon-button"
                  aria-label={`Inspect ${c.id}`}
                >
                  <ArrowRight />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HospitalQuotationForm() {
  const [values, setValues] = useState({
    doctor: 1800,
    hospital: 3100,
    room: 1100,
    icu: 0,
    medicines: 800,
    tests: 600,
    implants: 800,
  });
  const [sent, setSent] = useState(false);
  const total = Object.values(values).reduce((a, b) => a + Number(b), 0);
  return (
    <>
      <PageHeader
        title="Draft sample estimate (Demo)"
        copy="Prototype form showing how a hospital could itemise inclusions, exclusions, and conditions."
      />
      <div className="quote-form-layout">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
        >
          <div className="form-grid">
            <label>
              Demo patient case
              <select>
                <option>CG-DEMO-01 · Cardiac evaluation</option>
                <option>CG-DEMO-02 · Knee replacement</option>
              </select>
            </label>
            <label>
              Treatment
              <select>
                <option>Coronary Artery Bypass (CABG)</option>
                <option>Coronary Angioplasty (PCI)</option>
              </select>
            </label>
            {Object.entries(values).map(([k, v]) => (
              <label key={k}>
                {k[0].toUpperCase() + k.slice(1)} fee (USD demo)
                <input
                  type="number"
                  value={v}
                  onChange={(e) => setValues({ ...values, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <Field name="stay" label="Expected stay" defaultValue="6–8 days (illustrative)" />
          </div>
          <label>
            Included services
            <textarea rows={3} defaultValue="Procedure, standard room, routine inpatient tests" />
          </label>
          <label>
            Excluded services
            <textarea rows={3} defaultValue="Flights, visa, companion stay, unforeseen complications" />
          </label>
          <div className="form-grid">
            <Field name="validity" label="Validity period" defaultValue="30 days (sample)" />
            <Field
              name="conditions"
              label="Additional conditions"
              defaultValue="Subject to in-person clinical evaluation"
            />
          </div>
          <Button type="submit">Save sample estimate (Demo)</Button>
          {sent && (
            <p className="inline-success">
              <Check /> Sample estimate preview generated in this browser session
            </p>
          )}
        </form>
        <aside className="panel quote-preview">
          <small>SAMPLE ESTIMATE PREVIEW</small>
          <h3>Demo Hospital Account</h3>
          <span>Illustrative total</span>
          <strong>${total.toLocaleString()}</strong>
          <p>USD · Synthetic demo estimate only</p>
          {Object.entries(values).map(([k, v]) => (
            <div className="money-row" key={k}>
              <span>{k}</span>
              <b>${v.toLocaleString()}</b>
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}

function AdminPage({ page }: { page: string }) {
  if (page === "dashboard")
    return (
      <>
        <PageHeader
          title="Operations overview (Demo)"
          copy="Demonstration dashboard using synthetic sample counts. Does not represent live CareGo patient volume or signed hospital partners."
        />
        <div className="metrics">
          {[Users, Hospital, CreditCard, Stethoscope].map((Icon, i) => {
            const m = demoAdminMetrics[i];
            return <Metric key={m.label} label={m.label} value={m.value} note={m.note} Icon={Icon} />;
          })}
        </div>
        <div className="dashboard-grid">
          <div className="panel span-2 chart-panel">
            <PanelHead title="Sample demo items by workflow stage (Synthetic)" />
            <ResponsiveContainer width="100%" height={250}>
              <BarChart
                data={[
                  { n: "Enquiry", v: 4 },
                  { n: "Records", v: 3 },
                  { n: "Review", v: 2 },
                  { n: "Estimate", v: 2 },
                  { n: "Planned", v: 1 },
                ]}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="n" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="v" fill="#087F7D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="panel">
            <PanelHead title="Development & demo queue" />
            <Task label="6 public hospitals in research list" />
            <Task label="1 demo case file awaiting review" />
            <Task label="Medical Case File MVP in development" />
          </div>
          <div className="panel span-3">
            <PanelHead title="Synthetic demo cases" />
            <CasesTable />
          </div>
        </div>
      </>
    );
  if (page === "patients")
    return (
      <GenericWorkspace
        title="Synthetic patient list (Demo)"
        copy="Sample patient entries for interface testing. Zero real patient identities are stored."
        rows={demoCases.map((c) => `${c.patient} · ${c.id} · ${c.status}`)}
        action="Export demo CSV"
      />
    );
  if (page === "hospitals") return <AdminHospitals />;
  if (page === "cases")
    return (
      <>
        <PageHeader
          title="Demo medical cases"
          copy="Track synthetic review states, missing records, and coordinator assignments."
        />
        <div className="panel">
          <CasesTable />
        </div>
      </>
    );
  if (page === "quotations")
    return (
      <GenericWorkspace
        title="Sample estimates queue (Demo)"
        copy="Illustrative quotation workflow states using demo hospital labels."
        rows={[
          "CG-DEMO-01 · Demo Hospital A · Sample estimate drafted",
          "CG-DEMO-01 · Demo Hospital B · Sample estimate drafted",
          "CG-DEMO-03 · Illustrative slot · Awaiting clinical input",
        ]}
        action="Filter demo queue"
      />
    );
  if (page === "coordination")
    return (
      <GenericWorkspace
        title="Journey coordination (Planned / Demo)"
        copy="Illustrative view of planned travel, appointment, and post-treatment follow-up tasks."
        rows={[
          "CG-DEMO-01 · Visa checklist template · Planned",
          "CG-DEMO-02 · Pre-travel record confirmation · Demo",
          "CG-DEMO-03 · Post-discharge follow-up schedule · Planned",
        ]}
        action="Add demo task"
      />
    );
  if (page === "communications") return <MessagesPage />;
  if (page === "support")
    return (
      <GenericWorkspace
        title="Support queue (Demo)"
        copy="Sample support entries demonstrating internal triage."
        rows={[
          "DEMO-SUP-01 · Sample document upload question · Open (Demo)",
          "DEMO-SUP-02 · Sample estimate exclusion question · In progress (Demo)",
        ]}
        action="Add demo note"
      />
    );
  if (page === "audit-logs")
    return (
      <GenericWorkspace
        title="Consent & audit log (Demo)"
        copy="Illustrative log demonstrating how record access and consent revocation would be audited."
        rows={[
          "Demo log · Case CG-DEMO-01 summary viewed in simulator",
          "Demo log · Patient simulated consent revocation for Demo Hospital B",
          "Demo log · Sample document category updated during human review",
        ]}
        action="Export demo logs"
      />
    );
  return <SettingsPage role="admin" />;
}

function GenericWorkspace({
  title,
  copy,
  rows,
  action,
}: {
  title: string;
  copy: string;
  rows: string[];
  action: string;
}) {
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  return (
    <>
      <PageHeader
        title={title}
        copy={copy}
        action={
          <Button onClick={() => setNotice(`${action} simulated in demo mode`)}>{action}</Button>
        }
      />
      {notice && (
        <p className="inline-success">
          <Check />
          {notice}
        </p>
      )}
      <div className="panel">
        <div className="table-tools">
          <div className="search-box">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter demo entries"
            />
          </div>
          <select>
            <option>All demo items</option>
            <option>In review</option>
            <option>Planned</option>
          </select>
        </div>
        <div className="activity-rows">
          {rows
            .filter((x) => x.toLowerCase().includes(query.toLowerCase()))
            .map((x) => (
              <div key={x}>
                <span>
                  <FileText />
                </span>
                <p>
                  <strong>{x}</strong>
                  <small>Synthetic demonstration record</small>
                </p>
                <button className="icon-button" aria-label="View demo entry">
                  <ArrowRight />
                </button>
              </div>
            ))}
        </div>
      </div>
    </>
  );
}

function AdminHospitals() {
  const [states, setStates] = useState(
    hospitals.map((h) => ({ id: h.id, status: h.verificationStatus as string })),
  );
  return (
    <>
      <PageHeader
        title="Hospital research directory (Demo)"
        copy="Public hospital listings compiled during research and outreach. No hospital is marked as a signed partner."
      />
      <div className="panel">
        {hospitals.map((h) => {
          const state = states.find((x) => x.id === h.id)!;
          return (
            <div className="admin-hospital" key={h.id}>
              <span className="card-icon">
                <Building2 />
              </span>
              <div>
                <h3>{h.name}</h3>
                <p>
                  {h.city}, {h.state} · {h.specialties.join(", ")}
                </p>
              </div>
              <Status tone={state.status.includes("Demo Preview") ? "teal" : "grey"}>
                {state.status}
              </Status>
              <div>
                <button
                  onClick={() =>
                    setStates(
                      states.map((x) =>
                        x.id === h.id ? { ...x, status: "Demo Preview Enabled (Not Partnered)" } : x,
                      ),
                    )
                  }
                >
                  Toggle demo preview
                </button>
                <button
                  onClick={() =>
                    setStates(
                      states.map((x) =>
                        x.id === h.id ? { ...x, status: h.verificationStatus } : x,
                      ),
                    )
                  }
                >
                  Reset status
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function FinalCTA() {
  return (
    <section className="final-cta">
      <div className="container">
        <div>
          <span className="eyebrow light">{homepageContent.finalCta.eyebrow}</span>
          <h2>{homepageContent.finalCta.title}</h2>
          <p>{homepageContent.finalCta.copy}</p>
        </div>
        <Button to="/register">{homepageContent.finalCta.buttonText}</Button>
      </div>
    </section>
  );
}

function LegalPage({ docKey }: { docKey: "privacy" | "terms" | "disclaimer" }) {
  const doc = legalDocuments[docKey];
  return (
    <>
      <PageIntro eyebrow={doc.eyebrow} title={doc.title} copy={doc.intro} />
      <section className="section">
        <div className="container legal">
          {doc.sections.map((section) => (
            <div key={section.heading}>
              <h2>{section.heading}</h2>
              <p>{section.body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function NotFound() {
  return (
    <div className="not-found">
      <Logo />
      <span>404</span>
      <h1>That page is not part of this journey.</h1>
      <p>Return to the CareGo homepage or explore treatment and hospital information.</p>
      <Button to="/">Back to home</Button>
    </div>
  );
}

export default App;
