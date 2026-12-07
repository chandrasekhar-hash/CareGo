import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  LoaderCircle,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
} from "lucide-react";
import { Button, EmptyState, PageIntro, Status } from "../components/ui";
import { buildDirectionsUrl, HospitalMap } from "../components/HospitalMap";
import { hospitals as featuredDirectory } from "../data/hospitals";
import { buildGooglePlaceUrl } from "../lib/googleMapsLoader";
import type { PublicHospitalRecord } from "./HospitalsPage";

interface DetailedHospitalRecord extends PublicHospitalRecord {
  openNow?: boolean | null;
  weekdayHours?: string[];
  googleMapsUri?: string | null;
  editorialSummary?: string | null;
  photos?: Array<{
    name: string;
    widthPx: number | null;
    heightPx: number | null;
    authorName: string | null;
    authorUri: string | null;
  }>;
}

const DEFAULT_NOTICE =
  "Hospital information is compiled from public datasets and may change. Please confirm details directly with the hospital. Directory listings do not imply a CareGo partnership, endorsement or verification of clinical quality.";

const CLINICAL_DISCLAIMER =
  "Ratings and reviews are publicly available user feedback and do not establish clinical quality or treatment outcomes.";

export function HospitalDetailPage() {
  const { id } = useParams();
  const decodedId = id ? decodeURIComponent(id) : "";

  const [loading, setLoading] = useState<boolean>(true);
  const [hospital, setHospital] = useState<DetailedHospitalRecord | null>(null);
  const [notice, setNotice] = useState<string>(DEFAULT_NOTICE);

  useEffect(() => {
    let active = true;
    setLoading(true);

    // Preserve direct detail routes for featured showcase entries from Home
    const staticFallback = featuredDirectory.find((x) => x.id === decodedId);
    if (staticFallback) {
      setHospital({
        id: staticFallback.id,
        name: staticFallback.name,
        city: staticFallback.city,
        state: staticFallback.state,
        country: "India",
        address: `${staticFallback.city}, ${staticFallback.state}`,
        latitude: null,
        longitude: null,
        phone: null,
        website: staticFallback.officialWebsite,
        hospitalType: "Multi-specialty Hospital (Public Information)",
        specialties: staticFallback.specialties,
        bedCount: null,
        rating: null,
        ratingSource: "Not available",
        reviewCount: null,
        accreditation: staticFallback.accreditation,
        sourceName: staticFallback.sourceName,
        sourceUrl: staticFallback.sourceUrl,
        sourceUpdatedAt: null,
        lastSyncedAt: new Date().toISOString().slice(0, 10),
      });
      setLoading(false);
      return;
    }

    fetch(`/api/hospitals/${encodeURIComponent(decodedId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hospital?: DetailedHospitalRecord; transparencyNotice?: string } | null) => {
        if (!active) return;
        setHospital(data?.hospital || null);
        if (data?.transparencyNotice) setNotice(data.transparencyNotice);
      })
      .catch(() => {
        if (active) setHospital(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [decodedId]);

  if (loading) {
    return (
      <section className="section">
        <div className="container">
          <div className="demo-banner loading-banner">
            <LoaderCircle className="spin" size={18} />
            <span>Loading source-backed hospital profile...</span>
          </div>
        </div>
      </section>
    );
  }

  if (!hospital) {
    return (
      <section className="section">
        <div className="container">
          <Link className="back-link" to="/hospitals">
            <ArrowLeft /> Back to hospital discovery
          </Link>
          <div style={{ marginTop: "20px" }}>
            <EmptyState
              title="Hospital record not found"
              copy="The requested hospital listing could not be found in the current public directory."
            />
          </div>
        </div>
      </section>
    );
  }

  const directionsUrl = buildDirectionsUrl(hospital);
  const googlePlaceUrl = buildGooglePlaceUrl(hospital);
  const isGooglePlace =
    hospital.dataSource === "google_places" || hospital.id.startsWith("gplace_");
  const sourceUrls = hospital.sourceUrl
    .split("|")
    .map((u) => u.trim())
    .filter(Boolean);

  return (
    <>
      <PageIntro
        eyebrow={`Public Information — Not a CareGo Partner · ${hospital.city}${hospital.state ? `, ${hospital.state}` : ""}`}
        title={hospital.name}
        copy={
          hospital.address ||
          `${hospital.city}${hospital.state ? `, ${hospital.state}` : ""}, ${hospital.country}`
        }
      >
        <Link className="back-link" to="/hospitals">
          <ArrowLeft /> Back to hospital discovery
        </Link>
      </PageIntro>

      <section className="section">
        <div className="container detail-grid">
          <div>
            <div className="demo-banner">
              <ShieldCheck />
              <span>{notice}</span>
            </div>

            <h2>Source-Backed Profile Details</h2>
            <div className="hospital-detail-facts">
              <p>
                <b>City / State:</b> {hospital.city}
                {hospital.state ? `, ${hospital.state}` : ""} ({hospital.country})
              </p>
              <p>
                <b>Address:</b> {hospital.address || "Not available in public record"}
              </p>
              <p>
                <b>Category / Type:</b> {hospital.hospitalType || "Not specified in dataset"}
              </p>
              <p>
                <b>Phone:</b>{" "}
                {hospital.phone ? (
                  <>
                    <Phone size={13} /> {hospital.phone}
                  </>
                ) : (
                  "Not available in public dataset"
                )}
              </p>
              <p>
                <b>Bed Capacity (dataset):</b>{" "}
                {hospital.bedCount !== null ? `${hospital.bedCount} beds` : "Not reported"}
              </p>
              <p>
                <b>Rating:</b>{" "}
                {hospital.rating !== null ? (
                  <>
                    <Star size={13} /> {hospital.rating.toFixed(1)} / 5
                    {hospital.reviewCount !== null
                      ? ` (${hospital.reviewCount.toLocaleString()} reviews)`
                      : ""}{" "}
                    · {hospital.ratingSource}
                  </>
                ) : (
                  "Not available"
                )}
              </p>
              {typeof hospital.openNow === "boolean" && (
                <p>
                  <b>Current hours status:</b>{" "}
                  <Clock size={13} /> {hospital.openNow ? "Open now" : "Closed now"} (reported via
                  Google Places)
                </p>
              )}
              {hospital.editorialSummary && (
                <p>
                  <b>Google Maps summary:</b> {hospital.editorialSummary}
                </p>
              )}
              {hospital.accreditation && (
                <p>
                  <b>Accreditation note:</b> {hospital.accreditation}
                </p>
              )}
              <p>
                <b>Coordinates:</b>{" "}
                {hospital.latitude !== null && hospital.longitude !== null
                  ? `${hospital.latitude}, ${hospital.longitude}`
                  : "Coordinates not available in source dataset"}
              </p>
            </div>

            {hospital.rating !== null && (
              <p className="clinical-rating-disclaimer">{CLINICAL_DISCLAIMER}</p>
            )}

            {hospital.weekdayHours && hospital.weekdayHours.length > 0 && (
              <div className="hospital-hours-box">
                <h3>Opening Hours (Google Places)</h3>
                <ul>
                  {hospital.weekdayHours.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {hospital.photos && hospital.photos.length > 0 && (
              <div className="hospital-photos-section">
                <h3>Facility Photos (Google Places)</h3>
                <div className="hospital-photos-grid">
                  {hospital.photos.slice(0, 3).map((photo) => (
                    <figure key={photo.name} className="hospital-photo-card">
                      <img
                        src={`/api/hospitals/place-photo?name=${encodeURIComponent(photo.name)}&maxWidth=720`}
                        alt={hospital.name}
                        loading="lazy"
                      />
                      {photo.authorName && (
                        <figcaption>
                          Photo attribution:{" "}
                          {photo.authorUri ? (
                            <a href={photo.authorUri} target="_blank" rel="noopener noreferrer">
                              {photo.authorName}
                            </a>
                          ) : (
                            photo.authorName
                          )}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </div>
            )}

            {hospital.specialties.length > 0 && (
              <>
                <h3>Listed Specialties</h3>
                <div className="tag-row large">
                  {hospital.specialties.map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>
              </>
            )}

            {hospital.latitude !== null && hospital.longitude !== null && (
              <div style={{ marginTop: "24px" }}>
                <h3>Location Map</h3>
                <HospitalMap hospitals={[hospital]} height={320} />
              </div>
            )}

            <div className="disclaimer" style={{ marginTop: "24px" }}>
              <strong>Source Provenance & Attribution</strong>
              <p>
                <b>Data provider:</b>{" "}
                {isGooglePlace
                  ? "Google Places API (public Google Maps business listing & user review counts)"
                  : hospital.sourceName}
                {hospital.sourceUpdatedAt ? ` · Dataset updated: ${hospital.sourceUpdatedAt}` : ""}
                {hospital.lastSyncedAt ? ` · Retrieved: ${hospital.lastSyncedAt.slice(0, 10)}` : ""}
              </p>
              <p>
                <b>Platform distinction:</b> Listing details and public ratings are retrieved from
                external sources and do not constitute CareGo medical endorsement, partnership, or
                clinical quality verification.
              </p>
              {sourceUrls.length > 0 && (
                <p>
                  <b>Source links:</b>{" "}
                  {sourceUrls.map((u, idx) => (
                    <span key={u}>
                      {idx > 0 ? " · " : ""}
                      <a href={u} target="_blank" rel="noopener noreferrer">
                        {u} <ExternalLink size={12} />
                      </a>
                    </span>
                  ))}
                </p>
              )}
            </div>
          </div>

          <aside className="action-card">
            <Status tone="grey">Public Listing · Not a CareGo Partner</Status>
            <h3>Hospital Actions</h3>
            <p>
              Confirm clinical availability, doctor schedules, and final quotations directly with
              the hospital.
            </p>
            {hospital.website && (
              <a
                className="button button-primary"
                href={hospital.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit official website <ExternalLink size={16} />
              </a>
            )}
            <a
              className="button button-secondary"
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={15} /> Directions in Google Maps
            </a>
            {isGooglePlace && (
              <a
                className="button button-secondary"
                href={googlePlaceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={15} /> Open Listing on Google Maps
              </a>
            )}
            <Button to="/register" variant="secondary">
              <MapPin size={15} /> Request a Personalised Estimate
            </Button>
            <small>
              Listing this hospital does not imply an active CareGo partnership, endorsement, or
              clinical-quality verification.
            </small>
          </aside>
        </div>
      </section>
    </>
  );
}
