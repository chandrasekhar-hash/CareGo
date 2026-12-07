import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronDown, ExternalLink, ShieldCheck, Stethoscope } from "lucide-react";
import { Button, PageIntro, SectionTitle, Status } from "../components/ui";
import { CostComparisonWidget } from "../components/CostComparisonWidget";
import {
  MEDICAL_CONTENT_DISCLAIMER,
  resolveTreatmentBySlug,
  specialtyDirectory,
  treatments,
} from "../data/treatments";
import { hospitals } from "../data/hospitals";

export function TreatmentDetailPage() {
  const { slug } = useParams();
  const { hash } = useLocation();
  const [openFaq, setOpenFaq] = useState<number>(0);

  const t = resolveTreatmentBySlug(slug);
  const specialtyMeta = specialtyDirectory.find((s) => s.name === t.specialty);

  const relatedItems = t.relatedSlugs
    .map((rel) => treatments.find((item) => item.slug === rel))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const relatedHospitals = specialtyMeta
    ? hospitals.filter((h) => h.specialties.includes(specialtyMeta.hospitalTag))
    : [];

  useEffect(() => {
    setOpenFaq(0);
    if (hash === "#cost-comparison") {
      const el = document.getElementById("cost-comparison");
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth" }), 120);
      }
    }
  }, [slug, hash]);

  return (
    <>
      <PageIntro eyebrow={`${t.specialty} · ${t.entryKind} · ${t.surgicalType}`} title={t.name} copy={t.summary}>
        <div className="detail-intro-actions">
          <Link className="back-link" to="/treatments">
            <ArrowLeft /> Back to all treatments
          </Link>
          <a href="#cost-comparison" className="back-link">
            Jump to International Cost Comparison <ArrowRight size={15} />
          </a>
        </div>
      </PageIntro>

      <section className="section">
        <div className="container detail-grid">
          <div className="detail-main-col">
            <div className="detail-block">
              <h2>Overview</h2>
              {t.overview.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>

            <div className="detail-block">
              <h2>Common Symptoms</h2>
              <p className="detail-subnote">
                Educational summary only. Symptoms vary between individuals and do not establish a
                medical diagnosis.
              </p>
              <ul className="check-list">
                {t.commonSymptoms.map((symptom) => (
                  <li key={symptom}>{symptom}</li>
                ))}
              </ul>
            </div>

            <div className="detail-block">
              <h2>Diagnosis and Evaluation</h2>
              <p className="detail-subnote">
                Diagnostic investigations depend on the patient’s history and the evaluating
                clinician’s examination.
              </p>
              <ul className="check-list">
                {t.diagnosisAndEvaluation.map((test) => (
                  <li key={test}>{test}</li>
                ))}
              </ul>
            </div>

            <div className="detail-block">
              <h2>Treatment Pathways</h2>
              <div className="pathway-cards">
                <div className="panel pathway-box">
                  <Status tone="teal">Non-Surgical / Conservative</Status>
                  <p>{t.treatmentPathways.nonSurgical}</p>
                </div>
                <div className="panel pathway-box">
                  <Status tone="orange">Surgical / Procedural</Status>
                  <p>{t.treatmentPathways.surgical}</p>
                </div>
              </div>
              <p className="detail-subnote" style={{ marginTop: "12px" }}>
                {t.treatmentPathways.clinicalNote}
              </p>
            </div>

            <div className="detail-block">
              <h2>Treatment Cost Factors</h2>
              <p className="detail-subnote">
                Hospital quotations depend on individual clinical and practical factors, including:
              </p>
              <ul className="check-list">
                {t.costFactors.map((factor) => (
                  <li key={factor}>{factor}</li>
                ))}
              </ul>
            </div>

            <div className="notice">
              <ShieldCheck />
              <p>
                <strong>Medical Content Safety Notice</strong>
                {MEDICAL_CONTENT_DISCLAIMER}
              </p>
            </div>
          </div>

          <aside className="detail-sidebar">
            <div className="action-card">
              <span className="card-icon">
                <Stethoscope />
              </span>
              <h3>Explore your options with CareGo</h3>
              <p>
                Organise medical reports into a structured Medical Case File for human review and
                request transparent hospital estimates.
              </p>
              <Button to="/register">Request a Personalised Treatment Estimate</Button>
              <Button to="/how-it-works" variant="secondary">
                See how CareGo works
              </Button>
              <small>
                CareGo coordinates records and estimates. Clinical decisions remain with qualified
                doctors.
              </small>
            </div>

            {relatedItems.length > 0 && (
              <div className="panel related-panel">
                <h3>Related Conditions & Procedures</h3>
                <div className="related-links-list">
                  {relatedItems.map((rel) => (
                    <Link key={rel.id} to={`/treatments/${rel.slug}`} className="related-item-link">
                      <div>
                        <strong>{rel.name}</strong>
                        <small>{rel.entryKind}</small>
                      </div>
                      <ArrowRight size={15} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>

      <section className="section dark-section comparison-band">
        <div className="container">
          <CostComparisonWidget
            defaultTreatmentId={t.costBenchmarkId}
            defaultTreatmentName={t.name}
            conditionName={t.entryKind === "Condition" ? t.name : ""}
          />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="Public hospital directory"
            title={`Hospitals in India Offering ${t.specialty}`}
            copy="Publicly sourced hospital information for discovery only. Listed hospitals are not CareGo partners."
          />
          {relatedHospitals.length > 0 ? (
            <div className="card-grid three">
              {relatedHospitals.slice(0, 3).map((h) => (
                <article key={h.id} className="content-card hospital-card">
                  <small>
                    {h.city}, {h.state} · Not a CareGo partner
                  </small>
                  <h3>{h.name}</h3>
                  <div className="tag-row">
                    {h.specialties.slice(0, 3).map((sp) => (
                      <span key={sp}>{sp}</span>
                    ))}
                  </div>
                  <p>
                    {h.accreditation}{" "}
                    <a
                      className="inline-source-link"
                      href={h.accreditationSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      ({h.accreditationSourceName} <ExternalLink size={12} />)
                    </a>
                  </p>
                  <div className="hospital-card-links">
                    <Link className="text-link" to={`/hospitals/${h.id}`}>
                      View public details <ArrowRight />
                    </Link>
                    <a
                      className="text-link"
                      href={h.officialWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Official website <ExternalLink />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="panel">
              <p>
                Publicly sourced specialist hospital listings for {t.specialty} are currently being
                compiled. You can browse our general multi-specialty hospital directory or submit an
                enquiry for guidance.
              </p>
              <Button to="/hospitals" variant="secondary">
                Browse Hospital Directory
              </Button>
            </div>
          )}
        </div>
      </section>

      <section className="section tinted">
        <div className="container detail-faq-wrap">
          <SectionTitle eyebrow="Frequently asked questions" title={`Questions about ${t.name}`} />
          <div className="faq">
            {t.faqs.map((faq, i) => (
              <button key={faq.question} onClick={() => setOpenFaq(openFaq === i ? -1 : i)}>
                <span>
                  {faq.question}
                  <ChevronDown className={openFaq === i ? "rotate" : ""} />
                </span>
                {openFaq === i && <p>{faq.answer}</p>}
              </button>
            ))}
          </div>
          <div className="detail-bottom-cta">
            <div>
              <h3>Need a case-specific estimate?</h3>
              <p>
                Prepare your structured Medical Case File and request a personalised treatment
                estimate.
              </p>
            </div>
            <Button to="/register">Request a Personalised Treatment Estimate</Button>
          </div>
        </div>
      </section>
    </>
  );
}
