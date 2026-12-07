export const ALLOWED_PORTAL_ROLES = ["patient", "hospital", "admin"] as const;

export type PortalRoleSlug = (typeof ALLOWED_PORTAL_ROLES)[number];

export type BackendAuthRole = "PATIENT" | "HOSPITAL" | "ADMIN";

export interface PortalRoleOption {
  id: PortalRoleSlug;
  backendRole: BackendAuthRole;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  loginPath: string;
  dashboardPath: string;
}

export const authBrandingContent = {
  eyebrow: "CAREGO PORTAL",
  heading: "Your Medical Journey to India, Simplified.",
  description:
    "Explore how CareGo brings patient information, hospital discovery and treatment coordination together.",
  highlights: [
    "Patient medical case workflow",
    "Hospital case review and treatment estimates",
    "Operations and coordination dashboard",
  ],
  disclaimer: "Role-verified portal access · CareGo Healthcare",
} as const;

export const authWorkspaceHeader = {
  eyebrow: "CAREGO PORTAL",
  heading: "Choose a workspace",
  description: "Select your portal to sign in.",
  accessNotice:
    "All portals require valid role-verified account authentication. Patient, Hospital, and Operations sessions are strictly isolated.",
  backLinkLabel: "Back to CareGo website",
} as const;

export const portalRoleOptions: readonly PortalRoleOption[] = [
  {
    id: "patient",
    backendRole: "PATIENT",
    badge: "PATIENT PORTAL",
    title: "Patient Portal",
    description: "Access your medical records, structured case files and treatment journey.",
    ctaLabel: "Continue to Patient Portal",
    loginPath: "/login/patient",
    dashboardPath: "/patient/dashboard",
  },
  {
    id: "hospital",
    backendRole: "HOSPITAL",
    badge: "HOSPITAL PORTAL",
    title: "Hospital Portal",
    description:
      "Manage patient enquiries, review authorised medical cases and prepare treatment quotations.",
    ctaLabel: "Continue to Hospital Portal",
    loginPath: "/login/hospital",
    dashboardPath: "/hospital/dashboard",
  },
  {
    id: "admin",
    backendRole: "ADMIN",
    badge: "ADMIN & OPERATIONS PORTAL",
    title: "Admin & Operations Portal",
    description:
      "Manage patient coordination, hospital information, case workflows and platform operations.",
    ctaLabel: "Continue to Admin Portal",
    loginPath: "/login/admin",
    dashboardPath: "/admin/dashboard",
  },
];

export const roleLoginScreenCopy: Record<
  BackendAuthRole,
  {
    slug: PortalRoleSlug;
    eyebrow: string;
    title: string;
    subtitle: string;
    emailLabel: string;
    emailPlaceholder: string;
    dashboardPath: string;
  }
> = {
  PATIENT: {
    slug: "patient",
    eyebrow: "PATIENT PORTAL",
    title: "Welcome back to CareGo",
    subtitle: "Access your medical journey and patient workspace.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    dashboardPath: "/patient/dashboard",
  },
  HOSPITAL: {
    slug: "hospital",
    eyebrow: "HOSPITAL PORTAL",
    title: "Hospital Portal Login",
    subtitle: "Access patient inquiries, authorised case reviews and quotation workflows.",
    emailLabel: "Official hospital email",
    emailPlaceholder: "coordinator@hospital.org",
    dashboardPath: "/hospital/dashboard",
  },
  ADMIN: {
    slug: "admin",
    eyebrow: "ADMIN & OPERATIONS PORTAL",
    title: "Operations Portal Login",
    subtitle: "Manage CareGo coordination and platform operations.",
    emailLabel: "Administrator email",
    emailPlaceholder: "operations@carego.in",
    dashboardPath: "/admin/dashboard",
  },
};

/** Check whether a value is a supported portal role slug. */
export function isAllowedPortalRole(role: unknown): role is PortalRoleSlug {
  return (
    typeof role === "string" && (ALLOWED_PORTAL_ROLES as readonly string[]).includes(role)
  );
}

/** Resolve configuration for a selected portal card, or null if invalid. */
export function resolvePortalRoleOption(role: unknown): PortalRoleOption | null {
  if (!isAllowedPortalRole(role)) return null;
  return portalRoleOptions.find((option) => option.id === role) ?? null;
}

/** Return the role-specific login route after selecting a portal on Step 2 (never bypasses auth). */
export function resolveLoginStepRoute(
  role: unknown,
): { ok: true; role: PortalRoleSlug; loginPath: string } | { ok: false; error: string } {
  const option = resolvePortalRoleOption(role);
  if (!option) {
    return {
      ok: false,
      error: "Select a valid CareGo portal before continuing.",
    };
  }
  return {
    ok: true,
    role: option.id,
    loginPath: option.loginPath,
  };
}

/** Map a verified backend role to its portal dashboard path. */
export function getDashboardPathForRole(role: BackendAuthRole): string {
  if (role === "PATIENT") return "/patient/dashboard";
  if (role === "HOSPITAL") return "/hospital/dashboard";
  return "/admin/dashboard";
}

/** Map a portal route slug to the required backend role. */
export function getRequiredBackendRole(slug: PortalRoleSlug): BackendAuthRole {
  if (slug === "patient") return "PATIENT";
  if (slug === "hospital") return "HOSPITAL";
  return "ADMIN";
}
