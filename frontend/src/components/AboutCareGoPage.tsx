import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Compass,
  FolderKanban,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button, Reveal, Status } from "./ui";
import {
  aboutApproachContent,
  aboutChallengeContent,
  aboutFinalCtaContent,
  aboutHeroContent,
  aboutPrinciplesContent,
  aboutProgressContent,
  aboutTeamContent,
  type ApproachItem,
} from "../data/aboutContent";

function ApproachIcon({ iconName }: { iconName: ApproachItem["iconName"] }) {
  switch (iconName) {
    case "FolderKanban":
      return <FolderKanban size={22} aria-hidden="true" />;
    case "Building2":
      return <Building2 size={22} aria-hidden="true" />;
    case "ShieldCheck":
      return <ShieldCheck size={22} aria-hidden="true" />;
    case "Compass":
      return <Compass size={22} aria-hidden="true" />;
  }
}

export function AboutCareGoPage() {
  return (
    <div className="about-page">
      {/* 1. HERO — INTRODUCE CAREGO */}
      <section className="about-hero">
        <div className="about-container about-hero-grid">
          <div className="about-hero-copy">
            <span className="eyebrow">{aboutHeroContent.eyebrow}</span>
            <h1>{aboutHeroContent.heading}</h1>
            <p>{aboutHeroContent.description}</p>
            <div className="about-hero-links">
              <a href="#carego-approach" className="about-anchor-pill">
                Explore Our Approach
              </a>
              <a href="#carego-progress" className="about-anchor-pill">
                Where We Are Today
              </a>
            </div>
          </div>

          <div className="about-hero-media">
            <img
              src={aboutHeroContent.imageSrc}
              alt={aboutHeroContent.imageAlt}
              loading="eager"
              decoding="async"
            />
          </div>
        </div>
      </section>

      {/* 2. WHY CAREGO EXISTS */}
      <section className="about-section">
        <div className="about-container about-challenge-grid">
          <Reveal className="about-challenge-intro">
            <span className="eyebrow">{aboutChallengeContent.eyebrow}</span>
            <h2>{aboutChallengeContent.heading}</h2>
            <p>{aboutChallengeContent.intro}</p>
            <div className="about-challenge-media">
              <img
                src={aboutChallengeContent.imageSrc}
                alt={aboutChallengeContent.imageAlt}
                loading="lazy"
              />
            </div>
          </Reveal>

          <Reveal className="about-challenge-list-wrap">
            <span className="about-list-kicker">Observed coordination gaps</span>
            <ul className="about-challenge-list">
              {aboutChallengeContent.challenges.map((item, idx) => (
                <li key={item}>
                  <span className="about-challenge-num" aria-hidden="true">
                    0{idx + 1}
                  </span>
                  <p>{item}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* 3. OUR APPROACH */}
      <section id="carego-approach" className="about-section tinted">
        <div className="about-container">
          <Reveal className="about-section-head">
            <div>
              <span className="eyebrow">{aboutApproachContent.eyebrow}</span>
              <h2>{aboutApproachContent.heading}</h2>
            </div>
            <p className="about-head-aside">{aboutApproachContent.note}</p>
          </Reveal>

          <div className="about-approach-grid">
            {aboutApproachContent.areas.map((area) => (
              <Reveal key={area.key} className="about-approach-card">
                <div className="about-approach-top">
                  <span className="about-approach-icon">
                    <ApproachIcon iconName={area.iconName} />
                  </span>
                  <small>{area.label}</small>
                </div>
                <h3>{area.title}</h3>
                <p>{area.description}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. HOW CAREGO INTENDS TO OPERATE */}
      <section className="about-section">
        <div className="about-container">
          <Reveal className="about-section-head">
            <div>
              <span className="eyebrow">{aboutPrinciplesContent.eyebrow}</span>
              <h2>{aboutPrinciplesContent.heading}</h2>
            </div>
          </Reveal>

          <div className="about-principles-grid">
            {aboutPrinciplesContent.principles.map((principle) => (
              <Reveal key={principle.label} className="about-principle-block">
                <span className="about-principle-tag">{principle.label}</span>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 5. CURRENT PROGRESS — BE TRANSPARENT */}
      <section id="carego-progress" className="about-section tinted">
        <div className="about-container">
          <Reveal className="about-section-head">
            <div>
              <span className="eyebrow">{aboutProgressContent.eyebrow}</span>
              <h2>{aboutProgressContent.heading}</h2>
            </div>
            <p className="about-head-aside">{aboutProgressContent.description}</p>
          </Reveal>

          <div className="about-progress-list">
            {aboutProgressContent.milestones.map((m) => (
              <Reveal key={m.title} className="about-progress-row">
                <div className="about-progress-status">
                  <Status tone={m.tone}>{m.status}</Status>
                </div>
                <div className="about-progress-body">
                  <h3>{m.title}</h3>
                  <p>{m.description}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <div className="about-transparency-notice" role="note" aria-label="Early-stage boundary notice">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>{aboutProgressContent.transparencyNotice}</span>
          </div>
        </div>
      </section>

      {/* 6. TEAM SECTION */}
      <section className="about-section">
        <div className="about-container">
          <Reveal className="about-team-editorial">
            <div className="about-team-header">
              <span className="about-team-icon" aria-hidden="true">
                <Users size={22} />
              </span>
              <div>
                <span className="eyebrow">{aboutTeamContent.eyebrow}</span>
                <h2>{aboutTeamContent.heading}</h2>
                <p>{aboutTeamContent.intro}</p>
              </div>
            </div>

            <div className="about-team-grid">
              {aboutTeamContent.blocks.map((b) => (
                <div key={b.label} className="about-team-block">
                  <strong>{b.label}</strong>
                  <p>{b.body}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. FINAL CTA */}
      <section className="final-cta about-final-cta">
        <div className="about-container about-cta-inner">
          <div>
            <span className="eyebrow light">{aboutFinalCtaContent.eyebrow}</span>
            <h2>{aboutFinalCtaContent.heading}</h2>
            <p>{aboutFinalCtaContent.description}</p>
          </div>
          <div className="about-cta-actions">
            <Button to={aboutFinalCtaContent.primaryHref}>
              {aboutFinalCtaContent.primaryButton}
            </Button>
            <Link to={aboutFinalCtaContent.secondaryHref} className="hiw-secondary-cta-link">
              {aboutFinalCtaContent.secondaryButton} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
