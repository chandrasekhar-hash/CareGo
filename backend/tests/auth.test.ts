import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { computeTotpCode, generateTotpSecret } from "../src/authSecurity.ts";
import type { EmailDispatchService } from "../src/emailService.ts";
import type { IssuedTokenEvent } from "../src/authRoutes.ts";

class StubDisabledEmailService implements EmailDispatchService {
  isConfigured() {
    return false;
  }
  async sendPasswordResetEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendVerificationEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendAdminInviteEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
}

function extractCookieValue(setCookieHeader: string | null): string {
  if (!setCookieHeader) return "";
  const firstPair = setCookieHeader.split(";")[0] || "";
  return firstPair.trim();
}

describe("CareGo Role-Based Authentication, Security & Access Control", () => {
  let authStore: AuthStore;
  let issuedTokens: IssuedTokenEvent[];
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  beforeEach(async () => {
    authStore = new AuthStore(":memory:");
    issuedTokens = [];
    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        emailService: new StubDisabledEmailService(),
        onTokenIssued: (ev) => issuedTokens.push(ev),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
  });

  it("applies versioned SQLite migrations and hashes passwords with scrypt (never plaintext)", () => {
    assert.equal(authStore.getMigrationVersion(), 8);
    const created = authStore.createPatientUser({
      fullName: "Ada Lovelace",
      email: "Ada@Example.com",
      country: "United Kingdom",
      phone: "+447700900123",
      password: "PatientSecret!99",
      acceptedTerms: true,
    });
    assert.equal(created.email, "ada@example.com");
    assert.equal(created.role, "PATIENT");

    const stored = authStore.findUserByEmail("ada@example.com");
    assert.ok(stored);
    assert.equal(stored.passwordHash.startsWith("scrypt$16384$8$1$"), true);
    assert.equal(stored.passwordHash.includes("PatientSecret!99"), false);
  });

  it("1-3 & 13: supports Patient registration, login success, login failure, logout & session invalidation", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Nadia Khan",
        email: "nadia.khan@example.com",
        country: "United Arab Emirates",
        phone: "+971500001111",
        password: "StrongPatientPassword!1",
        confirmPassword: "StrongPatientPassword!1",
        acceptedTerms: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as {
      created: boolean;
      authenticated: boolean;
      user: { role: string; email: string };
    };
    assert.equal(regJson.created, true);
    assert.equal(regJson.authenticated, true);
    assert.equal(regJson.user.role, "PATIENT");

    const regCookie = extractCookieValue(regRes.headers.get("set-cookie"));
    assert.ok(regCookie.startsWith("carego_session="));

    // Wrong password fails
    const failLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "nadia.khan@example.com",
        password: "WrongPassword123",
        expectedRole: "PATIENT",
        rememberMe: false,
      }),
    });
    assert.equal(failLogin.status, 401);

    // Correct password succeeds
    const okLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "nadia.khan@example.com",
        password: "StrongPatientPassword!1",
        expectedRole: "PATIENT",
        rememberMe: true,
      }),
    });
    assert.equal(okLogin.status, 200);
    const cookie = extractCookieValue(okLogin.headers.get("set-cookie"));
    assert.ok(cookie.startsWith("carego_session="));

    // Can access protected patient endpoint
    const patientPortalRes = await fetch(`${baseUrl}/api/portal/patient/overview`, {
      headers: { Cookie: cookie },
    });
    assert.equal(patientPortalRes.status, 200);

    // Logout invalidates session server-side
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(logoutRes.status, 200);

    // Reusing invalidated cookie is rejected cleanly
    const afterLogout = await fetch(`${baseUrl}/api/portal/patient/overview`, {
      headers: { Cookie: cookie },
    });
    assert.equal(afterLogout.status, 401);
  });

  it("4: supports Patient password recovery, rejects invalid/expired tokens, and does not pretend email was sent", async () => {
    authStore.createPatientUser({
      fullName: "Recovery Patient",
      email: "recovery@example.com",
      country: "Kenya",
      password: "InitialPassword!1",
      acceptedTerms: true,
    });

    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "recovery@example.com", role: "PATIENT" }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotJson = (await forgotRes.json()) as {
      initiated: boolean;
      emailConfigured: boolean;
      emailSent: boolean;
      message: string;
    };
    assert.equal(forgotJson.initiated, true);
    assert.equal(forgotJson.emailConfigured, false);
    assert.equal(forgotJson.emailSent, false);
    assert.match(forgotJson.message, /not configured|No email was sent/i);

    const resetEv = issuedTokens.find(
      (ev) => ev.type === "password_reset" && ev.email === "recovery@example.com",
    );
    assert.ok(resetEv);

    // Invalid token rejected
    const invalidReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "invalid-token-value-1234567890",
        newPassword: "UpdatedPassword!9",
        confirmPassword: "UpdatedPassword!9",
      }),
    });
    assert.equal(invalidReset.status, 400);

    // Expired token rejected
    const patient = authStore.findUserByEmail("recovery@example.com")!;
    const expired = authStore.createPasswordResetToken(patient.id, -5);
    const expiredReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: expired.rawToken,
        newPassword: "UpdatedPassword!9",
        confirmPassword: "UpdatedPassword!9",
      }),
    });
    assert.equal(expiredReset.status, 400);

    // Valid token updates password
    const validReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: resetEv.token,
        newPassword: "UpdatedPassword!9",
        confirmPassword: "UpdatedPassword!9",
      }),
    });
    assert.equal(validReset.status, 200);

    // Old password rejected, new password works
    const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "recovery@example.com",
        password: "InitialPassword!1",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "recovery@example.com",
        password: "UpdatedPassword!9",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(newLogin.status, 200);
  });

  it("5-7: Hospital access requests require Admin approval and unapproved hospitals are rejected", async () => {
    const reqRes = await fetch(`${baseUrl}/api/auth/hospital/request-access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hospitalName: "CareGo Partner Medical Centre",
        officialEmail: "desk@partnerhospital.org",
        contactPerson: "Dr. Meera Nair",
        designation: "International Desk Head",
        hospitalLocation: "Bengaluru, India",
        website: "https://partnerhospital.org",
        message: "NABH accredited cardiology unit.",
      }),
    });
    assert.equal(reqRes.status, 201);
    const reqJson = (await reqRes.json()) as {
      submitted: boolean;
      authenticated: boolean;
      requestId: string;
      status: string;
    };
    assert.equal(reqJson.submitted, true);
    assert.equal(reqJson.authenticated, false);
    assert.equal(reqJson.status, "PENDING");
    assert.equal(reqRes.headers.get("set-cookie"), null);

    // Unapproved hospital account (PENDING_APPROVAL) cannot log in
    authStore.createPrivilegedUser({
      fullName: "Pending Hospital",
      email: "pending.hosp@example.org",
      role: "HOSPITAL",
      status: "PENDING_APPROVAL",
      hospitalName: "Pending Hospital",
      password: "HospitalPassword!1",
    });
    const pendingLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "pending.hosp@example.org",
        password: "HospitalPassword!1",
        expectedRole: "HOSPITAL",
      }),
    });
    assert.equal(pendingLogin.status, 403);

    // Approved active hospital can log in and reach /api/portal/hospital/overview
    authStore.createPrivilegedUser({
      fullName: "Approved Hospital",
      email: "approved.hosp@example.org",
      role: "HOSPITAL",
      status: "ACTIVE",
      hospitalName: "Approved Hospital",
      password: "HospitalPassword!1",
    });
    const hospLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "approved.hosp@example.org",
        password: "HospitalPassword!1",
        expectedRole: "HOSPITAL",
      }),
    });
    assert.equal(hospLogin.status, 200);
    const hospCookie = extractCookieValue(hospLogin.headers.get("set-cookie"));

    const hospOverview = await fetch(`${baseUrl}/api/portal/hospital/overview`, {
      headers: { Cookie: hospCookie },
    });
    assert.equal(hospOverview.status, 200);
  });

  it("8-12: Admin MFA login, admin registration block, strict cross-role RBAC & unauthenticated blocks", async () => {
    // 9. Public admin registration blocked
    const blockedAdminReg = await fetch(`${baseUrl}/api/auth/register/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "attacker@example.com", password: "Password123!" }),
    });
    assert.equal(blockedAdminReg.status, 403);

    // 12. Unauthenticated access to all three portals rejected
    for (const ep of [
      "/api/auth/me",
      "/api/portal/patient/overview",
      "/api/portal/hospital/overview",
      "/api/portal/admin/overview",
    ]) {
      const unauth = await fetch(`${baseUrl}${ep}`);
      assert.equal(unauth.status, 401);
    }

    // Create Patient & Hospital accounts
    authStore.createPatientUser({
      fullName: "Patient User",
      email: "patient.rbac@example.com",
      country: "India",
      password: "PatientRbacPass!1",
      acceptedTerms: true,
    });
    authStore.createPrivilegedUser({
      fullName: "Hospital User",
      email: "hospital.rbac@example.com",
      role: "HOSPITAL",
      status: "ACTIVE",
      hospitalName: "RBAC Hospital",
      password: "HospitalRbacPass!1",
    });

    const pLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "patient.rbac@example.com",
        password: "PatientRbacPass!1",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(pLogin.status, 200);
    const pCookie = extractCookieValue(pLogin.headers.get("set-cookie"));

    // 10. Patient cannot access Hospital or Admin routes
    const pToHosp = await fetch(`${baseUrl}/api/portal/hospital/overview`, {
      headers: { Cookie: pCookie },
    });
    assert.equal(pToHosp.status, 403);
    const pToAdmin = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Cookie: pCookie },
    });
    assert.equal(pToAdmin.status, 403);

    // Patient cannot log in on /login/hospital
    const pWrongPortal = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "patient.rbac@example.com",
        password: "PatientRbacPass!1",
        expectedRole: "HOSPITAL",
      }),
    });
    assert.equal(pWrongPortal.status, 403);

    // 11. Hospital cannot access Admin routes
    const hLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "hospital.rbac@example.com",
        password: "HospitalRbacPass!1",
        expectedRole: "HOSPITAL",
      }),
    });
    assert.equal(hLogin.status, 200);
    const hCookie = extractCookieValue(hLogin.headers.get("set-cookie"));
    const hToAdmin = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Cookie: hCookie },
    });
    assert.equal(hToAdmin.status, 403);

    // 8. Admin login with TOTP MFA
    const mfaSecret = generateTotpSecret();
    authStore.createPrivilegedUser({
      fullName: "CareGo Ops Lead",
      email: "ops.lead@carego.example",
      role: "ADMIN",
      status: "ACTIVE",
      password: "SuperStrongAdminPass!2026",
      emailVerified: true,
      mfaEnabled: true,
      mfaSecret,
    });

    const missingMfa = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ops.lead@carego.example",
        password: "SuperStrongAdminPass!2026",
        expectedRole: "ADMIN",
      }),
    });
    assert.equal(missingMfa.status, 401);
    const missingMfaJson = (await missingMfa.json()) as { code: string; mfaRequired: boolean };
    assert.equal(missingMfaJson.code, "mfa_required");
    assert.equal(missingMfaJson.mfaRequired, true);

    const validTotp = computeTotpCode(mfaSecret);
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "ops.lead@carego.example",
        password: "SuperStrongAdminPass!2026",
        expectedRole: "ADMIN",
        mfaCode: validTotp,
      }),
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = extractCookieValue(adminLogin.headers.get("set-cookie"));

    const adminOverview = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminOverview.status, 200);

    // Admin can approve a submitted hospital access request and issue setup password token
    const hospReqRes = await fetch(`${baseUrl}/api/auth/hospital/request-access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hospitalName: "Approved By Admin Institute",
        officialEmail: "admin.approved@hospital.org",
        contactPerson: "Dr. Rao",
        designation: "Medical Director",
        hospitalLocation: "Chennai, India",
      }),
    });
    const hospReqJson = (await hospReqRes.json()) as { requestId: string };
    const approveRes = await fetch(
      `${baseUrl}/api/portal/admin/hospital-requests/${hospReqJson.requestId}/decision`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminCookie,
        },
        body: JSON.stringify({ decision: "APPROVED", reviewNote: "Verified NABH record." }),
      },
    );
    assert.equal(approveRes.status, 200);
    const setupEv = issuedTokens.find(
      (ev) => ev.type === "hospital_setup" && ev.email === "admin.approved@hospital.org",
    );
    assert.ok(setupEv);

    // Approved hospital completes password setup and logs in successfully
    const setupResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: setupEv.token,
        newPassword: "HospitalApprovedPass!1",
        confirmPassword: "HospitalApprovedPass!1",
      }),
    });
    assert.equal(setupResetRes.status, 200);

    const newlyApprovedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin.approved@hospital.org",
        password: "HospitalApprovedPass!1",
        expectedRole: "HOSPITAL",
      }),
    });
    assert.equal(newlyApprovedLogin.status, 200);

    // Strict admin login rate limit kicks in after 5 failed attempts
    for (let attempt = 0; attempt < 5; attempt++) {
      const badAdmin = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "rate.limit@carego.example",
          password: "wrong",
          expectedRole: "ADMIN",
        }),
      });
      assert.equal(badAdmin.status, 401);
    }
    const rateLimitedAdmin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "rate.limit@carego.example",
        password: "wrong",
        expectedRole: "ADMIN",
      }),
    });
    assert.equal(rateLimitedAdmin.status, 429);
  });

  it("enforces strong password rules on Patient Registration, Password Reset, and Admin Invite flows", async () => {
    const weakCases = [
      { label: "too short (< 8)", pw: "Ab1!abc" },
      { label: "missing uppercase", pw: "carego123!" },
      { label: "missing lowercase", pw: "CAREGO123!" },
      { label: "missing number", pw: "CareGoPass!" },
      { label: "missing special char", pw: "CareGoPass123" },
    ];

    for (const c of weakCases) {
      const res = await fetch(`${baseUrl}/api/auth/register/patient`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Weak Password Tester",
          email: "weak.tester@example.com",
          country: "India",
          password: c.pw,
          confirmPassword: c.pw,
          acceptedTerms: true,
        }),
      });
      assert.equal(res.status, 400, `Expected 400 for ${c.label}`);
      const json = (await res.json()) as { code: string; error: string };
      assert.equal(json.code, "validation_error");
    }
    assert.equal(authStore.findUserByEmail("weak.tester@example.com"), null);

    // Mismatched confirmPassword rejected
    const mismatchRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Mismatch Tester",
        email: "mismatch@example.com",
        country: "India",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2027",
        acceptedTerms: true,
      }),
    });
    assert.equal(mismatchRes.status, 400);

    // Valid strong password creates Patient account
    const validRes = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Strong Password User",
        email: "strong.user@example.com",
        country: "United Kingdom",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(validRes.status, 201);

    // Password reset rejects weak password & keeps token intact for valid reset
    const user = authStore.findUserByEmail("strong.user@example.com")!;
    const resetTok = authStore.createPasswordResetToken(user.id, 30);

    const weakResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: resetTok.rawToken,
        newPassword: "weakpassword1",
        confirmPassword: "weakpassword1",
      }),
    });
    assert.equal(weakResetRes.status, 400);

    const strongResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: resetTok.rawToken,
        newPassword: "NewStrongPass@99",
        confirmPassword: "NewStrongPass@99",
      }),
    });
    assert.equal(strongResetRes.status, 200);

    // Admin invitation rejects weak complexity & accepts strong 12+ char password
    const invite = authStore.createAdminInvitation({
      email: "invited.admin@carego.example",
      fullName: "Invited Admin",
      invitedByUserId: null,
    });
    const weakAdminInvite = await fetch(`${baseUrl}/api/auth/admin/accept-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: invite.rawToken,
        password: "LongAdminPassword123", // missing special character
        confirmPassword: "LongAdminPassword123",
      }),
    });
    assert.equal(weakAdminInvite.status, 400);

    const strongAdminInvite = await fetch(`${baseUrl}/api/auth/admin/accept-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: invite.rawToken,
        password: "AdminInvited#2026",
        confirmPassword: "AdminInvited#2026",
      }),
    });
    assert.equal(strongAdminInvite.status, 201);
  });
});
