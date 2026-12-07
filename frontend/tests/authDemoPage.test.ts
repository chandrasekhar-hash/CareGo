import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  authBrandingContent,
  authWorkspaceHeader,
  getDashboardPathForRole,
  getRequiredBackendRole,
  isAllowedPortalRole,
  portalRoleOptions,
  resolveLoginStepRoute,
  resolvePortalRoleOption,
  roleLoginScreenCopy,
} from "../src/data/authDemoContent.ts";
import {
  evaluatePasswordPolicy,
  validatePasswordWithConfirmation,
} from "../src/data/passwordPolicy.ts";

describe("CareGo Portal Access & Role Login Routing", () => {
  it("provides clean branding copy and transparent access notice without fake auto-entry", () => {
    assert.equal(authBrandingContent.eyebrow, "CAREGO PORTAL");
    assert.equal(authBrandingContent.heading, "Your Medical Journey to India, Simplified.");
    assert.equal(authWorkspaceHeader.eyebrow, "CAREGO PORTAL");
    assert.equal(authWorkspaceHeader.heading, "Choose a workspace");
    assert.equal(authWorkspaceHeader.backLinkLabel, "Back to CareGo website");
    assert.equal(portalRoleOptions.length, 3);
  });

  it("routes Step 3 Continue clicks to role-specific login pages instead of dashboards", () => {
    const patientStep = resolveLoginStepRoute("patient");
    assert.deepEqual(patientStep, {
      ok: true,
      role: "patient",
      loginPath: "/login/patient",
    });

    const hospitalStep = resolveLoginStepRoute("hospital");
    assert.deepEqual(hospitalStep, {
      ok: true,
      role: "hospital",
      loginPath: "/login/hospital",
    });

    const adminStep = resolveLoginStepRoute("admin");
    assert.deepEqual(adminStep, {
      ok: true,
      role: "admin",
      loginPath: "/login/admin",
    });
  });

  it("rejects invalid role selection cleanly", () => {
    for (const invalidRole of ["superuser", "root", "", null, undefined, 42]) {
      assert.equal(isAllowedPortalRole(invalidRole), false);
      assert.equal(resolvePortalRoleOption(invalidRole), null);
      const res = resolveLoginStepRoute(invalidRole);
      assert.equal(res.ok, false);
    }
  });

  it("exposes exact role-specific login titles, subtitles, and dashboard role mappings", () => {
    assert.equal(roleLoginScreenCopy.PATIENT.title, "Welcome back to CareGo");
    assert.equal(
      roleLoginScreenCopy.PATIENT.subtitle,
      "Access your medical journey and patient workspace.",
    );

    assert.equal(roleLoginScreenCopy.HOSPITAL.title, "Hospital Portal Login");
    assert.equal(
      roleLoginScreenCopy.HOSPITAL.subtitle,
      "Access patient inquiries, authorised case reviews and quotation workflows.",
    );

    assert.equal(roleLoginScreenCopy.ADMIN.title, "Operations Portal Login");
    assert.equal(
      roleLoginScreenCopy.ADMIN.subtitle,
      "Manage CareGo coordination and platform operations.",
    );

    assert.equal(getRequiredBackendRole("patient"), "PATIENT");
    assert.equal(getRequiredBackendRole("hospital"), "HOSPITAL");
    assert.equal(getRequiredBackendRole("admin"), "ADMIN");

    assert.equal(getDashboardPathForRole("PATIENT"), "/patient/dashboard");
    assert.equal(getDashboardPathForRole("HOSPITAL"), "/hospital/dashboard");
    assert.equal(getDashboardPathForRole("ADMIN"), "/admin/dashboard");
  });

  it("evaluates strong password rules, Weak/Medium/Strong levels, and confirmation matching", () => {
    const tooShort = evaluatePasswordPolicy("Ab1!");
    assert.equal(tooShort.valid, false);
    assert.equal(tooShort.strength, "Weak");

    const mediumMissingSpecial = evaluatePasswordPolicy("CareGo2026");
    assert.equal(mediumMissingSpecial.valid, false);
    assert.equal(mediumMissingSpecial.strength, "Medium");
    assert.equal(
      mediumMissingSpecial.checks.find((c) => c.id === "special")?.met,
      false,
    );

    const noUpper = evaluatePasswordPolicy("carego2026!");
    assert.equal(noUpper.valid, false);
    assert.equal(noUpper.strength, "Medium");

    const noLower = evaluatePasswordPolicy("CAREGO2026!");
    assert.equal(noLower.valid, false);
    assert.equal(noLower.strength, "Medium");

    const noNumber = evaluatePasswordPolicy("CareGoPass!");
    assert.equal(noNumber.valid, false);
    assert.equal(noNumber.strength, "Medium");

    const strong = evaluatePasswordPolicy("CareGo#2026");
    assert.equal(strong.valid, true);
    assert.equal(strong.strength, "Strong");
    assert.equal(strong.checks.every((c) => c.met), true);

    const mismatch = validatePasswordWithConfirmation("CareGo#2026", "CareGo#2027");
    assert.equal(mismatch.valid, false);
    assert.equal(mismatch.error, "Passwords do not match.");

    const matched = validatePasswordWithConfirmation("CareGo#2026", "CareGo#2026");
    assert.equal(matched.valid, true);
    assert.equal(matched.error, null);
  });
});
