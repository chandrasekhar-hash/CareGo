import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CreditCard, Search, ShieldCheck, X } from "lucide-react";
import { Button, EmptyState, PageIntro, Reveal, SectionTitle, Status } from "../components/ui";
import { SpecialtyVisual } from "../components/SpecialtyVisual";
import {
  MEDICAL_CONTENT_DISCLAIMER,
  specialtyCategories,
  specialtyDirectory,
  treatments,
  type TreatmentItem,
} from "../data/treatments";
import { hasAnyVerifiedBenchmark } from "../data/pricing";

const EXAMPLE_SEARCHES = [
  "Knee Osteoarthritis",
  "Coronary Artery Disease",
  "Heart Bypass Surgery",
  "Breast Cancer",
  "Kidney Transplant",
  "IVF",
  "Spine Surgery",
  "Dental Implants",
];

function scoreMatch(item: TreatmentItem, q: string): number {
  if (!q) return 0;
  const query = q.toLowerCase().trim();
  const name = item.name.toLowerCase();
  const specialty = item.specialty.toLowerCase();
  const keywords = item.searchKeywords.join(" ").toLowerCase();
  const summary = item.summary.toLowerCase();

  if (name === query) return 100;
  if (name.includes(query)) return 80;
  if (keywords.includes(query)) return 65;
  if (specialty.includes(query)) return 40;
  if (summary.includes(query)) return 25;

  const tokens = query.split(/\s+/).filter(Boolean);
  if (
    tokens.length > 1 &&
    tokens.every((tok) => `${name} ${keywords} ${specialty} ${summary}`.includes(tok))
  ) {
    return 50;
  }
  return 0;
}

export function TreatmentsPage() {
  const navigate = useNavigate();
  const directoryRef = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState("");
  const [focused, setFocused] = useState(false);
  const [specialtyFilter, setSpecialtyFilter] = useState("All");
  const [kindFilter, setKindFilter] = useState("All");
  const [surgicalFilter, setSurgicalFilter] = useState("All");
  const [costFilter, setCostFilter] = useState("All");

  const trimmedQuery = search.trim();

  const autocompleteData = useMemo(() => {
    if (!trimmedQuery) return { items: [], specialties: [] };
    const q = trimmedQuery.toLowerCase();

    const directMatches = treatments
      .map((item) => ({ item, score: scoreMatch(item, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    const seenIds = new Set(directMatches.map((m) => m.item.id));
    const relatedItems: Array<{ item: TreatmentItem; isRelated: boolean }> = [];

    for (const m of directMatches) {
      relatedItems.push({ item: m.item, isRelated: false });
      for (const relSlug of m.item.relatedSlugs) {
        const rel = treatments.find((t) => t.slug === relSlug);
        if (rel && !seenIds.has(rel.id)) {
          seenIds.add(rel.id);
          relatedItems.push({ item: rel, isRelated: true });
        }
      }
    }

    const matchingSpecialties = specialtyDirectory.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        directMatches.some((m) => m.item.specialty === s.name),
    );

    return {
      items: relatedItems.slice(0, 7),
      specialties: matchingSpecialties.slice(0, 3),
    };
  }, [trimmedQuery]);

  const visibleTreatments = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    const matched = treatments.filter((t) => {
      if (specialtyFilter !== "All" && t.specialty !== specialtyFilter) return false;
      if (kindFilter !== "All" && t.entryKind !== kindFilter) return false;
      if (surgicalFilter !== "All" && t.surgicalType !== surgicalFilter) return false;

      const hasCost = hasAnyVerifiedBenchmark(t.costBenchmarkId);
      if (costFilter === "Benchmark listed" && !hasCost) return false;
      if (costFilter === "Unavailable" && hasCost) return false;

      if (!q) return true;
      if (scoreMatch(t, q) > 0) return true;

      // Also surface directly related condition <-> procedure matches when searching
      return treatments.some(
        (other) => scoreMatch(other, q) >= 65 && other.relatedSlugs.includes(t.slug),
      );
    });

    if (!q) return matched;
    return [...matched].sort((a, b) => scoreMatch(b, q) - scoreMatch(a, q));
  }, [trimmedQuery, specialtyFilter, kindFilter, surgicalFilter, costFilter]);

  function selectSpecialtyAndScroll(specialtyName: string) {
    setSpecialtyFilter(specialtyName);
    setFocused(false);
    directoryRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function clearFilters() {
    setSearch("");
    setSpecialtyFilter("All");
    setKindFilter("All");
    setSurgicalFilter("All");
    setCostFilter("All");
  }

  const hasActiveFilters =
    Boolean(trimmedQuery) ||
    specialtyFilter !== "All" ||
    kindFilter !== "All" ||
    surgicalFilter !== "All" ||
    costFilter !== "All";

  return (
    <>
      <PageIntro
        eyebrow="Treatment & condition discovery"
        title="Explore Medical Treatments and Care Pathways"
        copy="Explore medical conditions, understand available treatment pathways and compare indicative healthcare costs in India with your home country."
      >
        <div className="treatment-search-wrap">
          <div className="search-box treatment-search-box">
            <Search />
            <input
              value={search}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 180)}
              onChange={(e) => {
                setSearch(e.target.value);
                setFocused(true);
              }}
              placeholder="Search a disease, medical condition or treatment..."
              aria-label="Search a disease, medical condition or treatment"
            />
            {search && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {focused &&
            trimmedQuery &&
            (autocompleteData.items.length > 0 || autocompleteData.specialties.length > 0) && (
              <div className="autocomplete-menu" role="listbox">
                {autocompleteData.items.map(({ item, isRelated }) => (
                  <button
                    key={item.id}
                    type="button"
                    className="autocomplete-row"
                    onMouseDown={() => navigate(`/treatments/${item.slug}`)}
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.specialty}</small>
                    </div>
                    <Status tone={isRelated ? "orange" : "teal"}>
                      {isRelated ? `Related ${item.entryKind}` : item.entryKind}
                    </Status>
                  </button>
                ))}
                {autocompleteData.specialties.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    className="autocomplete-row specialty-match"
                    onMouseDown={() => selectSpecialtyAndScroll(spec.name)}
                  >
                    <div>
                      <strong>{spec.name}</strong>
                      <small>Browse all conditions and procedures in this specialty</small>
                    </div>
                    <Status tone="grey">Specialty</Status>
                  </button>
                ))}
              </div>
            )}

          <div className="example-chips">
            <span>Examples:</span>
            {EXAMPLE_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setSearch(term);
                  directoryRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </PageIntro>

      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="8 major clinical areas"
            title="Explore Treatment Specialties"
            copy="Browse core specialty areas, common conditions evaluated, and associated procedures."
          />
          <div className="card-grid specialties-grid">
            {specialtyDirectory.map((spec) => (
              <Reveal key={spec.id} className="content-card specialty-card">
                <SpecialtyVisual specialtyId={spec.id} />
                <h3>{spec.name}</h3>
                <p>{spec.intro}</p>
                <div className="specialty-lists">
                  <div>
                    <small>Common conditions</small>
                    <span>{spec.commonConditions.join(" · ")}</span>
                  </div>
                  <div>
                    <small>Common procedures</small>
                    <span>{spec.commonProcedures.join(" · ")}</span>
                  </div>
                </div>
                <Button variant="secondary" onClick={() => selectSpecialtyAndScroll(spec.name)}>
                  View Treatments
                </Button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="directory" ref={directoryRef} className="section tinted">
        <div className="container">
          <SectionTitle
            eyebrow="Condition & procedure directory"
            title="Browse Conditions, Evaluations & Procedures"
            copy="Filter by specialty, entry type, surgical approach, or public cost information availability."
          />

          <div className="advanced-filters panel">
            <label>
              Specialty
              <select
                value={specialtyFilter}
                onChange={(e) => setSpecialtyFilter(e.target.value)}
              >
                <option value="All">All specialties (8)</option>
                {specialtyCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Condition / Entry type
              <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
                <option value="All">All types</option>
                <option value="Condition">Condition</option>
                <option value="Procedure">Procedure</option>
                <option value="Condition & Procedure">Condition & Procedure</option>
                <option value="Evaluation">Evaluation</option>
              </select>
            </label>
            <label>
              Surgical / Non-surgical
              <select value={surgicalFilter} onChange={(e) => setSurgicalFilter(e.target.value)}>
                <option value="All">All approaches</option>
                <option value="Surgical">Surgical</option>
                <option value="Non-surgical">Non-surgical</option>
                <option value="Surgical & Non-surgical">Surgical & Non-surgical</option>
              </select>
            </label>
            <label>
              Cost information
              <select value={costFilter} onChange={(e) => setCostFilter(e.target.value)}>
                <option value="All">All entries</option>
                <option value="Benchmark listed">Public benchmark listed</option>
                <option value="Unavailable">Awaiting verification / unavailable</option>
              </select>
            </label>
          </div>

          <div className="directory-toolbar">
            <span>
              Showing <strong>{visibleTreatments.length}</strong> of {treatments.length} entries
              {trimmedQuery ? ` for “${trimmedQuery}”` : ""}
            </span>
            {hasActiveFilters && (
              <button type="button" className="text-link clear-btn" onClick={clearFilters}>
                Clear all filters
              </button>
            )}
          </div>

          <div className="card-grid three">
            {visibleTreatments.map((t) => {
              const hasCost = hasAnyVerifiedBenchmark(t.costBenchmarkId);
              return (
                <article key={t.id} className="content-card treatment-card">
                  <div className="treatment-badges">
                    <Status tone="teal">{t.entryKind}</Status>
                    <Status tone={hasCost ? "orange" : "grey"}>
                      {hasCost ? "Home benchmark listed" : "Cost estimate on request"}
                    </Status>
                  </div>
                  <small>{t.specialty}</small>
                  <h3>{t.name}</h3>
                  <p>{t.summary}</p>
                  <div className="treatment-card-actions">
                    <Link to={`/treatments/${t.slug}`}>
                      View Details <ArrowRight />
                    </Link>
                    <Link to={`/treatments/${t.slug}#cost-comparison`} className="compare-link">
                      <CreditCard size={14} /> Compare Costs
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {!visibleTreatments.length && (
            <EmptyState
              title="No matching conditions or treatments"
              copy="Try clearing your filters or searching a broader medical term."
            />
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <SectionTitle
            eyebrow="International patient context"
            title="Treatments International Patients Explore in India"
            copy="These eight specialty categories reflect treatment areas commonly referenced in Indian medical-tourism information, not a verified ranking of the most common individual diseases."
          />
          <div className="featured-categories-grid">
            {specialtyDirectory.map((spec, idx) => (
              <button
                key={spec.id}
                type="button"
                className="featured-category-pill"
                onClick={() => selectSpecialtyAndScroll(spec.name)}
              >
                <span>{String(idx + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{spec.name}</strong>
                  <small>{spec.commonProcedures.slice(0, 2).join(" · ")}</small>
                </div>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>

          <div className="notice" style={{ marginTop: "28px" }}>
            <ShieldCheck />
            <p>
              <strong>Medical Information Disclaimer</strong>
              {MEDICAL_CONTENT_DISCLAIMER}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
