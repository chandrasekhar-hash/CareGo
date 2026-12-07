import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Button, Logo } from "./ui";
import {
  authBrandingContent,
  authWorkspaceHeader,
  portalRoleOptions,
  resolveLoginStepRoute,
  resolvePortalRoleOption,
  type PortalRoleSlug,
} from "../data/authDemoContent";

const roleIcons: Record<PortalRoleSlug, LucideIcon> = {
  patient: UserRound,
  hospital: Building2,
  admin: ShieldCheck,
};

/**
 * Step 1-3 Portal Selection Screen (`/login`).
 * Lets users choose Patient, Hospital, or Admin & Operations Portal, then navigates
 * directly to the corresponding role-specific login page (never bypasses authentication).
 */
export function DemoAuthPage({ mode: _mode }: { mode?: "login" | "register" }) {
  const [role, setRole] = useState<PortalRoleSlug>("patient");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const activeOption = resolvePortalRoleOption(role) ?? portalRoleOptions[0];

  function selectRole(nextRole: PortalRoleSlug) {
    if (!resolvePortalRoleOption(nextRole)) return;
    setRole(nextRole);
    setError("");
  }

  function handleContinue() {
    const step = resolveLoginStepRoute(role);
    if (!step.ok) {
      setError(step.error);
      return;
    }
    navigate(step.loginPath);
  }

  return (
    <div className="auth-page">
      <aside className="auth-story" aria-label="CareGo Portal overview">
        <Logo inverse />
        <div className="auth-story-body">
          <span className="eyebrow light">{authBrandingContent.eyebrow}</span>
          <h1>{authBrandingContent.heading}</h1>
          <p>{authBrandingContent.description}</p>
          <ul className="auth-points" aria-label="Included portal workflows">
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
          <Link className="back-link" to="/">
            <ArrowLeft aria-hidden="true" /> Back to website
          </Link>
        </div>

        <section className="auth-form auth-workspace-panel" aria-labelledby="workspace-heading">
          <div className="auth-panel-header">
            <span className="eyebrow">{authWorkspaceHeader.eyebrow}</span>
            <h2 id="workspace-heading">{authWorkspaceHeader.heading}</h2>
            <p className="auth-panel-desc">{authWorkspaceHeader.description}</p>
          </div>

          <div className="auth-role-cards" role="radiogroup" aria-label="Portal workspaces">
            {portalRoleOptions.map((option) => {
              const Icon = roleIcons[option.id];
              const isSelected = option.id === activeOption.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={isSelected ? "auth-role-card active" : "auth-role-card"}
                  onClick={() => selectRole(option.id)}
                >
                  <span className="auth-role-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="auth-role-body">
                    <span className="auth-role-top">
                      <strong>{option.badge}</strong>
                      <span className="auth-role-check" aria-hidden="true">
                        {isSelected && <Check />}
                      </span>
                    </span>
                    <span className="auth-role-desc">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="auth-action-stack">
            <Button type="button" onClick={handleContinue}>
              {activeOption.ctaLabel} <ArrowRight aria-hidden="true" />
            </Button>
            <p className="auth-demo-notice" role="note">
              <span>{authWorkspaceHeader.accessNotice}</span>
            </p>
          </div>

          <p className="switch-auth">
            <Link to="/">{authWorkspaceHeader.backLinkLabel}</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
