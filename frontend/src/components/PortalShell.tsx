import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileText,
  HelpCircle,
  Hospital,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plane,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "./ui";
import {
  PORTAL_SHELL_CONFIG,
  getInitials,
  partitionPortalNavItems,
  resolveActivePortalItem,
  type PortalNavItem,
  type PortalNotificationItem,
  type PortalRole,
} from "../data/portalNavigation";

const NAV_ICONS: Record<PortalNavItem["iconName"], LucideIcon> = {
  LayoutDashboard,
  UserRound,
  FileText,
  ClipboardCheck,
  Hospital,
  CreditCard,
  Plane,
  MessageSquare,
  HelpCircle,
  Settings,
  Inbox,
  CalendarDays,
  Users,
  ShieldCheck,
};

export interface PortalUserProfile {
  fullName: string;
  email: string;
  roleLabel?: string;
}

interface PortalShellProps {
  role: PortalRole;
  user: PortalUserProfile;
  notifications?: readonly PortalNotificationItem[];
  useRealDataBadge?: boolean;
  onLogout: () => void | Promise<void>;
  children: ReactNode;
}

/**
 * Reusable full-width authenticated Top Navigation application shell shared
 * across Patient, Hospital, and Admin & Operations portals.
 */
export function PortalShell({
  role,
  user,
  notifications: notificationsProp,
  useRealDataBadge = false,
  onLogout,
  children,
}: PortalShellProps) {
  const config = PORTAL_SHELL_CONFIG[role];
  const notifications = notificationsProp ?? config.notifications;
  const location = useLocation();
  const navigate = useNavigate();

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280,
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [readNotifications, setReadNotifications] = useState(false);

  const moreRef = useRef<HTMLDivElement | null>(null);
  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const { visibleItems, moreItems } = partitionPortalNavItems(config, viewportWidth);
  const activeItem = resolveActivePortalItem(role, location.pathname);
  const isMoreActive = moreItems.some((item) => item.path === activeItem.path);
  const initials = getInitials(user.fullName || user.email);
  const shortName = (user.fullName || "").trim().split(/\s+/)[0] || config.portalName;

  useEffect(() => {
    function handleResize() {
      setViewportWidth(window.innerWidth);
      if (window.innerWidth > 859) {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
    setNotificationsOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMoreOpen(false);
        setNotificationsOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div className="topnav-shell">
      <header className="topnav-bar">
        <div className="topnav-inner">
          <div className="topnav-left">
            <Logo to={`/${role}/dashboard`} />
            <span className="topnav-brand-divider" aria-hidden="true" />
            <span className="topnav-workspace-badge">{config.workspaceLabel}</span>
          </div>

          <nav className="topnav-center" aria-label={`${config.portalName} navigation`}>
            {visibleItems.map((item) => {
              const Icon = NAV_ICONS[item.iconName];
              return (
                <NavLink
                  key={item.path}
                  to={`/${role}/${item.path}`}
                  className={({ isActive }) =>
                    isActive ? "topnav-link active" : "topnav-link"
                  }
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {moreItems.length > 0 && (
              <div className="app-dropdown-anchor" ref={moreRef}>
                <button
                  type="button"
                  className={isMoreActive || moreOpen ? "topnav-more-btn active" : "topnav-more-btn"}
                  onClick={() => {
                    setMoreOpen((prev) => !prev);
                    setNotificationsOpen(false);
                    setProfileOpen(false);
                  }}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                >
                  <span>More</span>
                  <ChevronDown aria-hidden="true" />
                </button>

                {moreOpen && (
                  <div className="app-popover topnav-more-popover" role="menu">
                    {moreItems.map((item) => {
                      const Icon = NAV_ICONS[item.iconName];
                      return (
                        <NavLink
                          key={item.path}
                          to={`/${role}/${item.path}`}
                          role="menuitem"
                          onClick={() => setMoreOpen(false)}
                          className={({ isActive }) =>
                            isActive ? "app-menu-item active" : "app-menu-item"
                          }
                        >
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>

          <div className="topnav-right">
            <div className="app-dropdown-anchor" ref={notificationsRef}>
              <button
                type="button"
                className="app-notif-btn"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setMoreOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
              >
                <Bell aria-hidden="true" />
                {!readNotifications && notifications.length > 0 && (
                  <span className="app-notif-dot" aria-label="Unread notifications" />
                )}
              </button>

              {notificationsOpen && (
                <div className="app-popover app-notif-popover" role="dialog" aria-label="Notifications">
                  <div className="app-popover-header">
                    <strong>Notifications</strong>
                    {!readNotifications && notifications.length > 0 && (
                      <button
                        type="button"
                        className="app-popover-action"
                        onClick={() => setReadNotifications(true)}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="app-notif-list">
                    {notifications.length === 0 ? (
                      <p className="app-notif-empty">No new portal notifications.</p>
                    ) : (
                      notifications.map((notif) => (
                        <button
                          key={notif.id}
                          type="button"
                          className={readNotifications ? "app-notif-item read" : "app-notif-item"}
                          onClick={() => {
                            setReadNotifications(true);
                            setNotificationsOpen(false);
                            navigate(notif.targetPath);
                          }}
                        >
                          <div className="app-notif-item-top">
                            <strong>{notif.title}</strong>
                            <small>{notif.time}</small>
                          </div>
                          <span>{notif.detail}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="app-dropdown-anchor topnav-profile-desktop" ref={profileRef}>
              <button
                type="button"
                className="app-profile-trigger"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setMoreOpen(false);
                  setNotificationsOpen(false);
                }}
                aria-label="Account menu"
                aria-expanded={profileOpen}
              >
                <span className="app-user-avatar sm" aria-hidden="true">
                  {initials}
                </span>
                <span className="topnav-profile-name">{shortName}</span>
                <ChevronDown aria-hidden="true" className="app-profile-chevron" />
              </button>

              {profileOpen && (
                <div className="app-popover app-profile-popover" role="menu">
                  <div className="app-profile-summary">
                    <strong>{user.fullName}</strong>
                    <small>{user.email}</small>
                  </div>
                  <div className="app-popover-divider" />
                  {config.profilePath && (
                    <Link
                      to={config.profilePath}
                      className="app-menu-item"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                    >
                      <UserRound aria-hidden="true" />
                      <span>{config.profileLabel}</span>
                    </Link>
                  )}
                  <Link
                    to={config.settingsPath}
                    className="app-menu-item"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                  >
                    <Settings aria-hidden="true" />
                    <span>Settings</span>
                  </Link>
                  <div className="app-popover-divider" />
                  <button
                    type="button"
                    className="app-menu-item danger"
                    role="menuitem"
                    onClick={onLogout}
                  >
                    <LogOut aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="topnav-mobile-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="topnav-mobile-drawer" role="dialog" aria-label="Portal mobile navigation">
            <div className="topnav-mobile-user">
              <span className="app-user-avatar sm" aria-hidden="true">
                {initials}
              </span>
              <div className="topnav-mobile-user-meta">
                <strong>{user.fullName}</strong>
                <small>{user.email}</small>
              </div>
            </div>

            <div className="topnav-mobile-links">
              {config.items.map((item) => {
                const Icon = NAV_ICONS[item.iconName];
                return (
                  <NavLink
                    key={item.path}
                    to={`/${role}/${item.path}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      isActive ? "topnav-mobile-link active" : "topnav-mobile-link"
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="topnav-mobile-footer">
              <button
                type="button"
                className="topnav-mobile-logout"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void onLogout();
                }}
              >
                <LogOut aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="topnav-workspace">
        <div className="topnav-context-bar">
          <nav className="app-breadcrumb" aria-label="Breadcrumb">
            <span>{config.portalName}</span>
            <ChevronRight aria-hidden="true" />
            <strong>{activeItem.label}</strong>
          </nav>
          <span className="topnav-preview-tag">
            <ShieldCheck aria-hidden="true" />{" "}
            {useRealDataBadge
              ? "Private patient workspace · Protected record scope"
              : "Preview dataset · Simulated sample data"}
          </span>
        </div>
        {children}
      </main>
    </div>
  );
}
