export type PortalRole = "patient" | "hospital" | "admin";

export interface PortalNavItem {
  label: string;
  path: string;
  iconName:
    | "LayoutDashboard"
    | "UserRound"
    | "FileText"
    | "ClipboardCheck"
    | "Hospital"
    | "CreditCard"
    | "Plane"
    | "MessageSquare"
    | "HelpCircle"
    | "Settings"
    | "Inbox"
    | "CalendarDays"
    | "Users"
    | "ShieldCheck";
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  targetPath: string;
}

export interface PortalShellConfig {
  role: PortalRole;
  portalName: string;
  workspaceLabel: string;
  profilePath: string | null;
  profileLabel: string;
  settingsPath: string;
  primaryItems: readonly PortalNavItem[];
  moreItems: readonly PortalNavItem[];
  items: readonly PortalNavItem[];
  notifications: readonly PortalNotificationItem[];
}

const patientPrimaryItems: readonly PortalNavItem[] = [
  { label: "Overview", path: "dashboard", iconName: "LayoutDashboard" },
  { label: "My Profile", path: "profile", iconName: "UserRound" },
  { label: "Medical Records", path: "records", iconName: "FileText" },
  { label: "My Case File", path: "case-file", iconName: "ClipboardCheck" },
  { label: "Find Hospitals", path: "hospitals", iconName: "Hospital" },
  { label: "My Quotations", path: "quotations", iconName: "CreditCard" },
  { label: "My Journey", path: "journey", iconName: "Plane" },
];

const patientMoreItems: readonly PortalNavItem[] = [
  { label: "Messages", path: "messages", iconName: "MessageSquare" },
  { label: "Support", path: "support", iconName: "HelpCircle" },
  { label: "Settings", path: "settings", iconName: "Settings" },
];

const hospitalPrimaryItems: readonly PortalNavItem[] = [
  { label: "Overview", path: "dashboard", iconName: "LayoutDashboard" },
  { label: "Inquiries", path: "inquiries", iconName: "Inbox" },
  { label: "Patient Cases", path: "cases", iconName: "FileText" },
  { label: "Case Review", path: "case-review", iconName: "ClipboardCheck" },
  { label: "Quotations", path: "quotations", iconName: "CreditCard" },
  { label: "Appointments", path: "appointments", iconName: "CalendarDays" },
  { label: "Messages", path: "messages", iconName: "MessageSquare" },
];

const hospitalMoreItems: readonly PortalNavItem[] = [
  { label: "Hospital Profile", path: "profile", iconName: "Hospital" },
  { label: "Settings", path: "settings", iconName: "Settings" },
];

const adminPrimaryItems: readonly PortalNavItem[] = [
  { label: "Overview", path: "dashboard", iconName: "LayoutDashboard" },
  { label: "Patients", path: "patients", iconName: "Users" },
  { label: "Hospitals", path: "hospitals", iconName: "Hospital" },
  { label: "Medical Cases", path: "cases", iconName: "ClipboardCheck" },
  { label: "Quotations", path: "quotations", iconName: "CreditCard" },
  { label: "Coordination", path: "coordination", iconName: "Plane" },
  { label: "Communications", path: "communications", iconName: "MessageSquare" },
];

const adminMoreItems: readonly PortalNavItem[] = [
  { label: "Support", path: "support", iconName: "HelpCircle" },
  { label: "Audit Logs", path: "audit-logs", iconName: "ShieldCheck" },
  { label: "Settings", path: "settings", iconName: "Settings" },
];

export const PORTAL_SHELL_CONFIG: Record<PortalRole, PortalShellConfig> = {
  patient: {
    role: "patient",
    portalName: "Patient Portal",
    workspaceLabel: "Patient Portal",
    profilePath: "/patient/profile",
    profileLabel: "My Profile",
    settingsPath: "/patient/settings",
    primaryItems: patientPrimaryItems,
    moreItems: patientMoreItems,
    items: [...patientPrimaryItems, ...patientMoreItems],
    notifications: [
      {
        id: "p-1",
        title: "Case file organisation ready",
        detail: "Structured clinical summary is prepared for review.",
        time: "2h ago",
        targetPath: "/patient/case-file",
      },
      {
        id: "p-2",
        title: "Sample quotation available",
        detail: "View hospital estimate breakdown in My Quotations.",
        time: "1d ago",
        targetPath: "/patient/quotations",
      },
    ],
  },
  hospital: {
    role: "hospital",
    portalName: "Hospital Portal",
    workspaceLabel: "Hospital Portal",
    profilePath: "/hospital/profile",
    profileLabel: "Hospital Profile",
    settingsPath: "/hospital/settings",
    primaryItems: hospitalPrimaryItems,
    moreItems: hospitalMoreItems,
    items: [...hospitalPrimaryItems, ...hospitalMoreItems],
    notifications: [
      {
        id: "h-1",
        title: "New authorised case inquiry",
        detail: "Patient inquiry queued for hospital team review.",
        time: "1h ago",
        targetPath: "/hospital/inquiries",
      },
      {
        id: "h-2",
        title: "Quotation draft reminder",
        detail: "Complete pending itemised treatment quotation.",
        time: "5h ago",
        targetPath: "/hospital/quotations",
      },
    ],
  },
  admin: {
    role: "admin",
    portalName: "Admin & Operations",
    workspaceLabel: "Admin & Operations",
    profilePath: null,
    profileLabel: "Account Settings",
    settingsPath: "/admin/settings",
    primaryItems: adminPrimaryItems,
    moreItems: adminMoreItems,
    items: [...adminPrimaryItems, ...adminMoreItems],
    notifications: [
      {
        id: "a-1",
        title: "Operations queue status",
        detail: "Review pending hospital requests and coordination cases.",
        time: "Just now",
        targetPath: "/admin/hospitals",
      },
      {
        id: "a-2",
        title: "Security audit log active",
        detail: "Recent authentication events recorded cleanly.",
        time: "3h ago",
        targetPath: "/admin/audit-logs",
      },
    ],
  },
};

/**
 * Dynamically partition horizontal navigation items vs `More` overflow based on viewport width
 * so top-bar links never collide with brand identity or account actions.
 */
export function partitionPortalNavItems(
  config: PortalShellConfig,
  viewportWidth: number,
): { visibleItems: PortalNavItem[]; moreItems: PortalNavItem[] } {
  const maxVisible =
    viewportWidth >= 1260 ? config.primaryItems.length : viewportWidth >= 1060 ? 5 : 4;

  const visibleItems = config.primaryItems.slice(0, maxVisible);
  const overflowFromPrimary = config.primaryItems.slice(maxVisible);
  return {
    visibleItems,
    moreItems: [...overflowFromPrimary, ...config.moreItems],
  };
}

/** Resolve the active navigation item for the current portal pathname. */
export function resolveActivePortalItem(role: PortalRole, pathname: string): PortalNavItem {
  const config = PORTAL_SHELL_CONFIG[role];
  const prefix = `/${role}/`;
  const relative = pathname.startsWith(prefix)
    ? pathname.slice(prefix.length).split("/")[0] || "dashboard"
    : "dashboard";
  return config.items.find((item) => item.path === relative) ?? config.items[0];
}

/** Return a clean time-of-day greeting for portal pages. */
export function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Extract short initials from a full name or email. */
export function getInitials(nameOrEmail: string): string {
  const clean = nameOrEmail.trim();
  if (!clean) return "CG";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}
