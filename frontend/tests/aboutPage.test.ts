import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  aboutApproachContent,
  aboutChallengeContent,
  aboutFinalCtaContent,
  aboutHeroContent,
  aboutPrinciplesContent,
  aboutProgressContent,
  aboutTeamContent,
} from "../src/data/aboutContent.ts";

describe("CareGo About Page — Editorial Architecture & Authentic Claims", () => {
  it("contains exact hero, challenge, 4-area approach, and 4 operating principles", () => {
    assert.equal(aboutHeroContent.eyebrow, "ABOUT CAREGO");
    assert.equal(
      aboutHeroContent.heading,
      "Making international healthcare journeys easier to navigate.",
    );
    assert.equal(aboutHeroContent.imageSrc, "/assets/carego-about-hero.png?v=2");
    assert.equal(aboutHeroContent.imageAssetPath, "frontend/public/assets/carego-about-hero.png");
    assert.equal(
      aboutHeroContent.imageAlt,
      "International patient discussing healthcare options with a doctor in a modern hospital.",
    );

    assert.equal(aboutChallengeContent.eyebrow, "THE CHALLENGE");
    assert.equal(
      aboutChallengeContent.heading,
      "Healthcare journeys can become difficult to navigate.",
    );
    assert.equal(aboutChallengeContent.challenges.length, 5);

    assert.equal(aboutApproachContent.eyebrow, "THE CAREGO APPROACH");
    assert.equal(aboutApproachContent.heading, "One journey. Better organised.");
    assert.deepEqual(
      aboutApproachContent.areas.map((a) => a.label),
      [
        "A. Medical Clarity",
        "B. Informed Choices",
        "C. Patient Control",
        "D. Journey Coordination",
      ],
    );

    assert.equal(
      aboutPrinciplesContent.heading,
      "Built around transparency, organisation and patient consent.",
    );
    assert.deepEqual(
      aboutPrinciplesContent.principles.map((p) => p.label),
      ["TRANSPARENCY", "ORGANISATION", "PATIENT CONSENT", "HUMAN OVERSIGHT"],
    );
  });

  it("reports honest early-stage milestones, non-fabricated team state, and valid CTA routes", () => {
    assert.equal(aboutProgressContent.eyebrow, "WHERE WE ARE TODAY");
    assert.equal(aboutProgressContent.heading, "Building carefully, one step at a time.");
    assert.deepEqual(
      aboutProgressContent.milestones.map((m) => [m.title, m.status]),
      [
        ["Business Planning & Coordination Model", "Available"],
        ["Initial Doctor Discussions", "Completed / Research conducted"],
        ["Medical Case File MVP", "In Development"],
        ["Hospital Research & Outreach", "In Progress"],
        ["Live Estimate Exchange & Travel Coordination", "Planned / Not Yet Operational"],
      ],
    );

    assert.equal(aboutTeamContent.heading, "The people behind CareGo.");
    assert.match(aboutTeamContent.intro, /once formalised/i);

    assert.equal(aboutFinalCtaContent.heading, "Better clarity starts with better organisation.");
    assert.equal(aboutFinalCtaContent.primaryButton, "Explore How It Works");
    assert.equal(aboutFinalCtaContent.primaryHref, "/how-it-works");
    assert.equal(aboutFinalCtaContent.secondaryButton, "Contact CareGo");
    assert.equal(aboutFinalCtaContent.secondaryHref, "/contact");
  });
});
