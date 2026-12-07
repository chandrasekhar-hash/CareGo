import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PORTAL_SHELL_CONFIG,
  getInitials,
  getTimeGreeting,
  partitionPortalNavItems,
  resolveActivePortalItem,
} from "../src/data/portalNavigation.ts";
import {
  getStageSemanticTone,
  groupStagesIntoPhases,
} from "../src/data/patientJourneyPhases.ts";
import type { PatientJourneyStage } from "../src/types/patientOverview.ts";

describe("CareGo TopNav PortalShell — Navigation Links, More Overflow & Role Isolation", () => {
  it("groups primary and More items accurately for Patient, Hospital, and Admin portals", () => {
    // Patient: 7 primary + 3 More
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.patient.primaryItems.map((i) => i.label),
      [
        "Overview",
        "My Profile",
        "Medical Records",
        "My Case File",
        "Find Hospitals",
        "My Quotations",
        "My Journey",
      ],
    );
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.patient.moreItems.map((i) => i.label),
      ["Messages", "Support", "Settings"],
    );

    // Hospital: 7 primary + 2 More
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.hospital.primaryItems.map((i) => i.label),
      [
        "Overview",
        "Inquiries",
        "Patient Cases",
        "Case Review",
        "Quotations",
        "Appointments",
        "Messages",
      ],
    );
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.hospital.moreItems.map((i) => i.label),
      ["Hospital Profile", "Settings"],
    );

    // Admin: 7 primary + 3 More
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.admin.primaryItems.map((i) => i.label),
      [
        "Overview",
        "Patients",
        "Hospitals",
        "Medical Cases",
        "Quotations",
        "Coordination",
        "Communications",
      ],
    );
    assert.deepEqual(
      PORTAL_SHELL_CONFIG.admin.moreItems.map((i) => i.label),
      ["Support", "Audit Logs", "Settings"],
    );

    // Role isolation checks
    const patientPaths = PORTAL_SHELL_CONFIG.patient.items.map((i) => i.path);
    assert.equal(patientPaths.includes("audit-logs"), false);
    assert.equal(patientPaths.includes("inquiries"), false);

    const hospitalPaths = PORTAL_SHELL_CONFIG.hospital.items.map((i) => i.path);
    assert.equal(hospitalPaths.includes("audit-logs"), false);
    assert.equal(hospitalPaths.includes("patients"), false);
  });

  it("adapts visible links vs More overflow smoothly across desktop and tablet widths", () => {
    const wide = partitionPortalNavItems(PORTAL_SHELL_CONFIG.patient, 1366);
    assert.equal(wide.visibleItems.length, 7);
    assert.deepEqual(
      wide.moreItems.map((i) => i.label),
      ["Messages", "Support", "Settings"],
    );

    const compactDesktop = partitionPortalNavItems(PORTAL_SHELL_CONFIG.patient, 1140);
    assert.equal(compactDesktop.visibleItems.length, 5);
    assert.deepEqual(
      compactDesktop.moreItems.map((i) => i.label),
      ["My Quotations", "My Journey", "Messages", "Support", "Settings"],
    );

    const tablet = partitionPortalNavItems(PORTAL_SHELL_CONFIG.hospital, 940);
    assert.equal(tablet.visibleItems.length, 4);
    assert.deepEqual(
      tablet.moreItems.map((i) => i.label),
      ["Quotations", "Appointments", "Messages", "Hospital Profile", "Settings"],
    );
  });

  it("resolves active navigation item, initials, and greetings cleanly", () => {
    assert.equal(resolveActivePortalItem("patient", "/patient/dashboard").label, "Overview");
    assert.equal(resolveActivePortalItem("patient", "/patient/settings").label, "Settings");
    assert.equal(resolveActivePortalItem("hospital", "/hospital/inquiries").label, "Inquiries");
    assert.equal(resolveActivePortalItem("admin", "/admin/audit-logs").label, "Audit Logs");

    assert.equal(getInitials("Priya Nair"), "PN");
    assert.equal(getTimeGreeting(new Date("2026-01-01T09:00:00")), "Good morning");
  });

  it("groups 12 backend workflow stages cleanly into 5 phases with semantic colour tones", () => {
    const sampleStages: PatientJourneyStage[] = [
      { number: 1, key: "enquiry", title: "Enquiry submitted", status: "Completed", completedAt: "2026-11-20T08:00:00Z", pendingAction: null },
      { number: 2, key: "profile", title: "Patient profile completed", status: "Completed", completedAt: "2026-11-20T09:00:00Z", pendingAction: null },
      { number: 3, key: "records", title: "Medical records uploaded", status: "Completed", completedAt: "2026-11-21T09:00:00Z", pendingAction: null },
      { number: 4, key: "case_prepared", title: "Structured medical case file prepared", status: "Completed", completedAt: "2026-11-21T12:00:00Z", pendingAction: null },
      { number: 5, key: "human_review", title: "Human review completed", status: "Completed", completedAt: "2026-11-22T12:00:00Z", pendingAction: null },
      { number: 6, key: "patient_approval", title: "Patient reviews and approves the case file", status: "Awaiting patient", completedAt: null, pendingAction: "Approve reviewed case file" },
      { number: 7, key: "hospitals_and_consent", title: "Patient explores hospitals and grants sharing consent", status: "Not started", completedAt: null, pendingAction: null },
      { number: 8, key: "hospital_review", title: "Hospital reviews the authorised case", status: "Not started", completedAt: null, pendingAction: null },
      { number: 9, key: "estimates_or_quotes", title: "Treatment estimates or hospital quotations received", status: "Not started", completedAt: null, pendingAction: null },
      { number: 10, key: "select_hospital", title: "Patient compares options and selects a hospital", status: "Not started", completedAt: null, pendingAction: null },
      { number: 11, key: "travel_coordination", title: "Treatment and travel coordination", status: "Not started", completedAt: null, pendingAction: null },
      { number: 12, key: "follow_up", title: "Follow-up coordination", status: "Not applicable", completedAt: null, pendingAction: null },
    ];

    const grouped = groupStagesIntoPhases(sampleStages);
    assert.equal(grouped.phases.length, 5);
    assert.equal(grouped.phases[0].title, "Getting Started");
    assert.equal(grouped.phases[0].tone, "completed");
    assert.equal(grouped.phases[0].statusLabel, "Completed");

    assert.equal(grouped.phases[1].title, "Medical Information");
    assert.equal(grouped.phases[1].tone, "action");
    assert.equal(grouped.phases[1].statusLabel, "Action needed");
    assert.equal(grouped.phases[1].isCurrent, true);
    assert.equal(grouped.currentPhaseNumber, 2);

    assert.equal(getStageSemanticTone("Completed"), "completed");
    assert.equal(getStageSemanticTone("Awaiting patient"), "action");
    assert.equal(getStageSemanticTone("Awaiting CareGo review"), "progress");
    assert.equal(getStageSemanticTone("Not started"), "neutral");
  });
});
