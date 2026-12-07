import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  howItWorksBottomCta,
  howItWorksGettingStarted,
  howItWorksHero,
  howItWorksPhases,
  howItWorksTransparencyNotice,
} from "../src/data/howItWorksContent.ts";

describe("CareGo How It Works Page — 4-Phase Patient Journey", () => {
  it("organises all 10 steps cleanly across the 4 phases in exact chronological order", () => {
    assert.equal(howItWorksHero.eyebrow, "THE CAREGO PATIENT JOURNEY");
    assert.equal(howItWorksHero.title, "From your first enquiry to coordinated care.");

    assert.equal(howItWorksPhases.length, 4);
    assert.deepEqual(
      howItWorksPhases.map((p) => p.phaseLabel),
      [
        "PHASE 01 — GET STARTED",
        "PHASE 02 — PREPARE YOUR CASE",
        "PHASE 03 — EXPLORE YOUR OPTIONS",
        "PHASE 04 — PLAN YOUR JOURNEY",
      ],
    );

    const allSteps = howItWorksPhases.flatMap((p) => p.steps);
    assert.equal(allSteps.length, 10);
    assert.deepEqual(
      allSteps.map((s) => s.number),
      ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"],
    );

    assert.deepEqual(
      allSteps.map((s) => s.title),
      [
        "Submit an enquiry",
        "Share medical records",
        "Organise into a structured case file",
        "Review and verify the information",
        "Explore suitable hospital options",
        "Authorise sharing with selected hospitals",
        "Receive hospital treatment estimates",
        "Compare estimates and understand inclusions and exclusions",
        "Choose a hospital",
        "Coordinate travel, treatment and follow-up",
      ],
    );
  });

  it("maintains honest development status, explicit consent, and bottom CTA links", () => {
    const allSteps = howItWorksPhases.flatMap((p) => p.steps);
    const byNum = new Map(allSteps.map((s) => [s.number, s]));

    // Honest status transparency — no false operational claims
    assert.equal(byNum.get("03")?.status, "In Development");
    assert.equal(byNum.get("04")?.status, "In Development");
    assert.equal(byNum.get("06")?.status, "In Development");
    assert.equal(byNum.get("07")?.status, "Planned");
    assert.equal(byNum.get("09")?.status, "Planned");
    assert.equal(byNum.get("10")?.status, "Planned");

    // Explicit consent and non-guaranteed estimate transparency
    assert.match(byNum.get("06")!.description, /explicit consent before sharing/i);
    assert.match(howItWorksTransparencyNotice.body, /explicit consent/i);
    assert.match(howItWorksTransparencyNotice.body, /indicative/i);

    // Bottom CTA wording & targets
    assert.equal(
      howItWorksBottomCta.heading,
      "Your medical journey starts with understanding your options.",
    );
    assert.equal(
      howItWorksBottomCta.description,
      "Tell us what you need, and explore how CareGo can help organise your next steps.",
    );
    assert.equal(howItWorksBottomCta.primaryButton, "Start Your Journey");
    assert.equal(howItWorksBottomCta.primaryHref, "/register");
    assert.equal(howItWorksBottomCta.secondaryLink, "Explore Treatments");
    assert.equal(howItWorksBottomCta.secondaryHref, "/treatments");
  });

  it("renders patient-friendly getting started visual blocks and trust message without technical workspace labels", () => {
    assert.equal(howItWorksGettingStarted.eyebrow, "YOUR JOURNEY BEGINS HERE");
    assert.equal(howItWorksGettingStarted.heading, "Getting started is simple.");
    assert.equal(
      howItWorksGettingStarted.description,
      "A few simple steps help us understand your medical needs and prepare for the next stage of your journey.",
    );
    assert.equal(howItWorksGettingStarted.blocks.length, 2);
    assert.equal(howItWorksGettingStarted.blocks[0]?.title, "Tell us what you need");
    assert.equal(
      howItWorksGettingStarted.blocks[0]?.imageSrc,
      "/assets/carego-patient-consultation.png",
    );
    assert.equal(howItWorksGettingStarted.blocks[1]?.title, "Share your medical history");
    assert.equal(
      howItWorksGettingStarted.blocks[1]?.imageSrc,
      "/assets/carego-medical-records.png",
    );
    assert.equal(howItWorksGettingStarted.trustMessage.title, "Your information matters");
    assert.equal(
      howItWorksGettingStarted.trustMessage.description,
      "Your medical records should only be shared with hospitals after your explicit permission.",
    );
  });
});
