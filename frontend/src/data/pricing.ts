export type PricingVerificationStatus = "Verified Public Source" | "Unavailable";

export interface CostBenchmarkEntry {
  treatmentId: string;
  country: string;
  currency: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  sourceName: string | null;
  sourceUrl: string | null;
  dateAccessed: string | null;
  publicationDate?: string | null;
  pricingScope: string;
  inclusionNotes: string;
  exclusionNotes: string;
  verificationStatus: PricingVerificationStatus;
}

export const COST_COMPARISON_DISCLAIMER =
  "All prices are indicative and depend on the patient's clinical condition, hospital, doctor assessment, treatment complexity and length of stay. Final quotations must be confirmed by the treating hospital.";

export const GLOBAL_COST_DISCLAIMER = COST_COMPARISON_DISCLAIMER;

export const comparisonCountries = [
  "Bangladesh",
  "Iraq",
  "Uzbekistan",
  "Somalia",
  "Oman",
  "Kenya",
  "United States",
  "United Kingdom",
] as const;

export interface ComparisonTreatmentOption {
  id: string;
  label: string;
  specialty: string;
}

export const comparisonTreatmentOptions: ComparisonTreatmentOption[] = [
  { id: "knee-replacement", label: "Total Knee Replacement", specialty: "Orthopaedics and Joint Replacement" },
  { id: "hip-replacement", label: "Total Hip Replacement", specialty: "Orthopaedics and Joint Replacement" },
  { id: "spine-surgery", label: "Spine Conditions and Surgery", specialty: "Orthopaedics and Joint Replacement" },
  { id: "heart-bypass", label: "Coronary Artery Bypass Surgery (CABG)", specialty: "Cardiology and Cardiac Surgery" },
  { id: "angioplasty", label: "Angioplasty (PCI)", specialty: "Cardiology and Cardiac Surgery" },
  { id: "oncology-pathways", label: "Oncology & Cancer Care Pathways", specialty: "Oncology and Cancer Care" },
  { id: "kidney-transplant", label: "Kidney Transplant", specialty: "Organ Transplantation" },
  { id: "liver-transplant", label: "Liver Transplant", specialty: "Organ Transplantation" },
  { id: "brain-and-spine-surgery", label: "Brain and Spine Surgery", specialty: "Neurology and Neurosurgery" },
  { id: "ivf", label: "IVF (In Vitro Fertilisation)", specialty: "Fertility and IVF" },
  { id: "dental-implants", label: "Dental Implants & Full-Mouth Rehabilitation", specialty: "Dental Care" },
  { id: "reconstructive-surgery", label: "Cosmetic & Reconstructive Surgery", specialty: "Cosmetic and Reconstructive Surgery" },
];

export const costDatabase: CostBenchmarkEntry[] = [
  // ================= UNITED STATES =================
  {
    treatmentId: "knee-replacement",
    country: "United States",
    currency: "USD",
    minPrice: 10552,
    maxPrice: 14275,
    sourceName: "CMS Medicare Procedure Price Lookup (CPT 27447)",
    sourceUrl: "https://www.medicare.gov/procedure-price-lookup",
    dateAccessed: "1 Dec 2026",
    publicationDate: "Current CMS lookup",
    pricingScope: "Original Medicare Part B outpatient national average (ASC vs. Hospital Outpatient Department)",
    inclusionNotes:
      "Covers Medicare-approved outpatient facility fee and physician fee in Ambulatory Surgical Centers ($10,552) or Hospital Outpatient Departments ($14,275).",
    exclusionNotes:
      "Excludes inpatient hospital admissions, commercial private insurance negotiated rates, post-discharge physiotherapy, and travel.",
    verificationStatus: "Verified Public Source",
  },
  {
    treatmentId: "hip-replacement",
    country: "United States",
    currency: "USD",
    minPrice: 10776,
    maxPrice: 14278,
    sourceName: "CMS Medicare Procedure Price Lookup (CPT 27130)",
    sourceUrl: "https://www.medicare.gov/procedure-price-lookup",
    dateAccessed: "1 Dec 2026",
    publicationDate: "Current CMS lookup",
    pricingScope: "Original Medicare Part B outpatient national average (ASC vs. Hospital Outpatient Department)",
    inclusionNotes:
      "Covers Medicare-approved outpatient facility fee and surgeon fee in ASCs ($10,776) or Hospital Outpatient Departments ($14,278).",
    exclusionNotes:
      "Excludes inpatient hospital stays, commercial payer rates, rehabilitation, and ancillary services.",
    verificationStatus: "Verified Public Source",
  },
  {
    treatmentId: "heart-bypass",
    country: "United States",
    currency: "USD",
    minPrice: 50000,
    maxPrice: 53000,
    sourceName: "CMS Medicare Inpatient Hospitalisation Benchmark",
    sourceUrl: "https://www.cms.gov",
    dateAccessed: "1 Dec 2026",
    publicationDate: null,
    pricingScope: "Original Medicare inpatient acute CABG hospital payment benchmark",
    inclusionNotes:
      "Reflects average Medicare inpatient payment to a hospital for acute CABG hospitalisation.",
    exclusionNotes:
      "Commercial insurer negotiated prices and uninsured hospital list charges are often significantly higher; excludes pre- and post-discharge outpatient care.",
    verificationStatus: "Verified Public Source",
  },
  {
    treatmentId: "ivf",
    country: "United States",
    currency: "USD",
    minPrice: 15000,
    maxPrice: 25000,
    sourceName: "RESOLVE / ASRM Published US IVF Cycle Cost Benchmarks",
    sourceUrl: "https://resolve.org",
    dateAccessed: "1 Dec 2026",
    publicationDate: null,
    pricingScope: "Indicative single fresh IVF cycle clinic spot price (United States)",
    inclusionNotes:
      "Covers monitoring, oocyte retrieval, laboratory fertilisation, and fresh embryo transfer at typical US clinics.",
    exclusionNotes:
      "Typically excludes ovarian stimulation medications ($3,000–$6,000), ICSI, PGT genetic testing, and embryo storage.",
    verificationStatus: "Verified Public Source",
  },

  // ================= UNITED KINGDOM =================
  {
    treatmentId: "knee-replacement",
    country: "United Kingdom",
    currency: "GBP",
    minPrice: 14341,
    maxPrice: 18236,
    sourceName: "PHIN (Private Healthcare Information Network)",
    sourceUrl: "https://www.phin.org.uk/procedures/knee-replacement",
    dateAccessed: "1 Dec 2026",
    publicationDate: "Current PHIN regional data",
    pricingScope: "UK private hospital self-pay unilateral knee replacement regional averages",
    inclusionNotes:
      "Covers typical all-inclusive private self-pay hospital stay, theatre, standard knee prosthesis, and surgeon/anaesthetist fees across UK regions (e.g., Glasgow to Cambridge).",
    exclusionNotes:
      "Initial outpatient consultant appointment (£150–£300), pre-op scans, and extended post-discharge physiotherapy are commonly billed separately.",
    verificationStatus: "Verified Public Source",
  },
  {
    treatmentId: "hip-replacement",
    country: "United Kingdom",
    currency: "GBP",
    minPrice: 13847,
    maxPrice: 17540,
    sourceName: "PHIN (Private Healthcare Information Network)",
    sourceUrl: "https://www.phin.org.uk/procedures/hip-replacement",
    dateAccessed: "1 Dec 2026",
    publicationDate: "Current PHIN regional data",
    pricingScope: "UK private hospital self-pay unilateral hip replacement regional averages",
    inclusionNotes:
      "Covers private self-pay theatre, inpatient stay, standard prosthesis, and surgical team fees (NHS care is separately funded for eligible UK residents).",
    exclusionNotes:
      "Excludes initial outpatient consultation, pre-operative diagnostics, and non-standard implants.",
    verificationStatus: "Verified Public Source",
  },
  {
    treatmentId: "ivf",
    country: "United Kingdom",
    currency: "GBP",
    minPrice: 3500,
    maxPrice: 7915,
    sourceName: "HFEA / UK Fertility Clinic Published Fee Benchmarks",
    sourceUrl: "https://www.hfea.gov.uk",
    dateAccessed: "1 Dec 2026",
    publicationDate: null,
    pricingScope: "UK private clinic headline single-cycle IVF fee range",
    inclusionNotes:
      "Covers egg collection, fertilisation, embryo culture, and fresh transfer in private UK clinics (NHS funding varies locally).",
    exclusionNotes:
      "Usually excludes fertility medications (£600–£2,500+), ICSI (£1,000–£1,500), screening tests, freezing, and storage.",
    verificationStatus: "Verified Public Source",
  },
];

export function getCostEntry(country: string, treatmentId: string): CostBenchmarkEntry {
  const match = costDatabase.find(
    (entry) => entry.country === country && entry.treatmentId === treatmentId,
  );
  if (match) return match;

  const isIndia = country === "India";
  return {
    treatmentId,
    country,
    currency: null,
    minPrice: null,
    maxPrice: null,
    sourceName: null,
    sourceUrl: null,
    dateAccessed: "1 Dec 2026",
    publicationDate: null,
    pricingScope: isIndia
      ? "Comparable private international self-pay package tariff awaiting verification"
      : "Standardised public self-pay pricing unavailable",
    inclusionNotes: isIndia
      ? "Domestic government reimbursement schedules (such as CGHS) are not equivalent to private international self-pay packages and are excluded here."
      : "No verified standardised public pricing dataset is currently available for this country and treatment.",
    exclusionNotes:
      "Actual pricing depends on diagnosis, hospital selection, implants/medications, room class, and length of stay.",
    verificationStatus: "Unavailable",
  };
}

export function hasAnyVerifiedBenchmark(treatmentId: string): boolean {
  return costDatabase.some(
    (entry) => entry.treatmentId === treatmentId && entry.verificationStatus === "Verified Public Source",
  );
}
