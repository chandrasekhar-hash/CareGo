export type DevelopmentStatus = "Available" | "In Development" | "Planned";

export const brandIdentity = {
  name: "CareGo",
  tagline: "Your Medical Journey to India, Simplified.",
  positioning:
    "CareGo is an international medical tourism coordination platform in development, designed to help patients explore healthcare options in India, organise medical records into structured case files, compare treatment estimates, and coordinate care.",
  roleNotice:
    "CareGo is a coordination platform. It is not a hospital, medical provider, insurance company, or medical authority.",
};

export const contactConfig = {
  isLiveSupportAvailable: false,
  email: "Not yet configured (use enquiry form)",
  phone: "Not yet configured",
  officeAddress: "Not yet configured",
  responseNote: "Prototype environment — enquiries are stored locally in this browser and are not transmitted to a live support team.",
  emergencyNotice: "If you are experiencing a medical emergency, contact local emergency services immediately.",
};

export const homepageContent = {
  hero: {
    eyebrow: "Medical Journey Coordination · India",
    heading: "Your Medical Journey to India, Simplified.",
    supportingText:
      "Explore healthcare options in India with organised medical records, hospital coordination and transparent treatment estimates—all supported through one guided journey.",
    primaryCta: "Start Your Medical Journey",
    secondaryCta: "Explore Treatments",
    consentNote: "Consent-based record sharing · Human review required · Not a medical provider",
    visualAlt: "Doctor consulting in a modern clinical setting",
  },
  valuePropositions: [
    {
      title: "Organised Medical Records",
      copy: "Keep reports and history structured with source links",
    },
    {
      title: "Hospital Coordination",
      copy: "Consent-based sharing with hospitals in India",
    },
    {
      title: "Treatment Cost Comparison",
      copy: "Compare public benchmarks and estimate inclusions",
    },
    {
      title: "Dedicated Journey Support",
      copy: "Guidance from enquiry through follow-up",
    },
  ],
  workflowOverview: {
    eyebrow: "A clearer path to care",
    title: "How CareGo is designed to work",
    copy: "One organised workflow moving from scattered medical documents to structured coordination.",
    steps: [
      {
        title: "Submit an enquiry & share records",
        copy: "Upload reports in the prototype workspace so documents stay in one place.",
      },
      {
        title: "Organise into a structured case file",
        copy: "Key details are structured alongside original sources and flagged for human review.",
      },
      {
        title: "Explore hospitals & authorise sharing",
        copy: "Browse Indian hospital information and decide if and when to share your file.",
      },
      {
        title: "Compare treatment estimates",
        copy: "Review inclusions, exclusions, and clinical assumptions side by side.",
      },
      {
        title: "Coordinate travel & follow-up",
        copy: "Track appointments, travel logistics, and post-treatment follow-up tasks.",
      },
    ],
  },
  casePreview: {
    eyebrow: "Built around clarity and consent",
    title: "Structured Medical Case Files, reviewed by humans.",
    copy: "CareGo helps turn fragmented reports into a clear, source-linked case file—while ensuring critical clinical details always undergo human review.",
    points: [
      "Organised medical records with direct source references",
      "Consent-based sharing controlled by the patient",
      "Clear separation of included vs. excluded estimate items",
      "Transparent comparison without hidden assumptions",
      "Coordination support across travel and follow-up",
    ],
    cardHeaderId: "DEMO CASE CG-24051",
    cardStatus: "Human review required",
    cardTitle: "Medical Case File (Demo)",
    cardSubtitle:
      "Information is structured from uploaded documents. Automated organisation is never a diagnosis.",
    rows: [
      { label: "Patient & primary concern", status: "Human review" },
      { label: "Clinical timeline", status: "Drafted" },
      { label: "Source documents", status: "3 linked" },
    ],
  },
  journeyStages: [
    { title: "Enquire", subtitle: "Records & preferences" },
    { title: "Organise", subtitle: "Structured case file" },
    { title: "Compare", subtitle: "Hospitals & estimates" },
    { title: "Authorise", subtitle: "Consent-based sharing" },
    { title: "Coordinate", subtitle: "Travel & follow-up" },
  ],
  developmentInsight: {
    eyebrow: "Current development status",
    title: "Grounded in real coordination challenges.",
    quote:
      "Early discussions with two doctors highlighted recurring challenges for international patients: incomplete medical documentation, slow quotation turnaround, and fragmented post-treatment follow-up.",
    attribution:
      "CareGo early discovery findings · Platform currently in planning & MVP development",
  },
  costPreview: {
    eyebrow: "Global cost comparison",
    title: "What does this treatment cost in your country compared with India?",
    copy: "CareGo compares treatment costs only when primary sources and treatment scopes are directly comparable. Comparable international self-pay benchmarks are currently being verified.",
    treatmentScope:
      "Unilateral Total Knee Replacement — International self-pay inpatient surgical package",
    accessDate: "1 Dec 2026",
    entries: [
      {
        country: "United States",
        statusText: "Price information awaiting verification",
        referenceName: "CMS Medicare Procedure Price Lookup (Outpatient CPT 27447)",
        referenceUrl: "https://www.medicare.gov/procedure-price-lookup",
        note: "Public Medicare outpatient figures are excluded because Part B outpatient reimbursement is not comparable to international inpatient self-pay packages.",
      },
      {
        country: "India",
        statusText: "Price information awaiting verification",
        referenceName: "CGHS Portal (Ministry of Health & Family Welfare, India)",
        referenceUrl: "https://cghs.mohfw.gov.in",
        note: "Government beneficiary CGHS tariffs are excluded because they do not represent private international self-pay hospital packages and require direct hospital verification.",
      },
    ],
    footerNote:
      "Treatment costs depend on diagnosis, treatment complexity, hospital, doctor assessment, and length of stay. Final costs must be confirmed directly by the hospital.",
  },
  faq: [
    {
      question: "Does CareGo provide medical advice or diagnoses?",
      answer:
        "No. CareGo is a coordination platform in development—not a hospital, medical provider, insurance company, or clinical authority. Information in a Medical Case File is organised for human review and does not replace evaluation by qualified doctors.",
    },
    {
      question: "Are treatment prices shown on CareGo final hospital quotes?",
      answer:
        "No. CareGo does not display unverified self-pay figures as guaranteed market prices and is currently verifying comparable source-backed cost benchmarks. Final treatment costs depend on diagnosis, complexity, hospital, and doctor assessment, and must be confirmed directly by the hospital.",
    },
    {
      question: "Does CareGo have formal partnerships with the hospitals listed?",
      answer:
        "No. CareGo is currently conducting hospital research and outreach and has no signed hospital partnerships. Hospital listings on the homepage present publicly available details and direct links to official hospital websites for discovery only.",
    },
    {
      question: "Which parts of CareGo are live today?",
      answer:
        "CareGo is currently in planning and MVP development, informed by early discussions with two doctors regarding medical documentation, quotation turnaround, and follow-up challenges. This website demonstrates the platform interface; the Medical Case File MVP is in development, and live hospital estimate exchange and travel coordination are planned.",
    },
  ],
  finalCta: {
    eyebrow: "Explore the platform",
    title: "See how CareGo structures the journey.",
    copy: "Try the interactive prototype workspace to see how records, consent, and cost comparisons fit together.",
    buttonText: "Start Your Medical Journey",
  },
};

export interface WorkflowStepItem {
  number: string;
  phase: "GET STARTED" | "PREPARE YOUR CASE" | "EXPLORE YOUR OPTIONS" | "PLAN YOUR JOURNEY";
  title: string;
  copy: string;
  status: DevelopmentStatus;
}

export const howItWorksSteps: WorkflowStepItem[] = [
  {
    number: "01",
    phase: "GET STARTED",
    title: "Submit an enquiry",
    copy: "Share your treatment interests, home country and communication preferences to begin your coordination request.",
    status: "Available",
  },
  {
    number: "02",
    phase: "GET STARTED",
    title: "Share medical records",
    copy: "Upload consultation notes, blood reports, imaging reports and prescriptions in an organised workspace.",
    status: "Available",
  },
  {
    number: "03",
    phase: "PREPARE YOUR CASE",
    title: "Organise into a structured case file",
    copy: "Medical records are organised into a structured medical case file with links back to the original uploaded files.",
    status: "In Development",
  },
  {
    number: "04",
    phase: "PREPARE YOUR CASE",
    title: "Review and verify the information",
    copy: "Review and correct extracted information before it is used for hospital coordination.",
    status: "In Development",
  },
  {
    number: "05",
    phase: "EXPLORE YOUR OPTIONS",
    title: "Explore suitable hospital options",
    copy: "Explore hospitals and healthcare providers, with available details, specialties and published information.",
    status: "Available",
  },
  {
    number: "06",
    phase: "EXPLORE YOUR OPTIONS",
    title: "Authorise sharing with selected hospitals",
    copy: "Grant explicit consent before sharing your structured case file with selected hospitals.",
    status: "In Development",
  },
  {
    number: "07",
    phase: "EXPLORE YOUR OPTIONS",
    title: "Receive hospital treatment estimates",
    copy: "Selected hospitals may review your case information and provide case-specific treatment estimates.",
    status: "Planned",
  },
  {
    number: "08",
    phase: "EXPLORE YOUR OPTIONS",
    title: "Compare estimates and understand inclusions and exclusions",
    copy: "Review available estimates side by side, including treatment scope, inclusions, exclusions and potential additional costs.",
    status: "Available",
  },
  {
    number: "09",
    phase: "PLAN YOUR JOURNEY",
    title: "Choose a hospital",
    copy: "Make an informed decision based on available treatment information, hospital details and your personal preferences.",
    status: "Planned",
  },
  {
    number: "10",
    phase: "PLAN YOUR JOURNEY",
    title: "Coordinate travel, treatment and follow-up",
    copy: "Manage appointment coordination, travel arrangements, status updates and post-treatment follow-up support where available.",
    status: "Planned",
  },
];

export const aboutPageContent = {
  intro: {
    eyebrow: "About CareGo",
    title: "Coordinating international care with clarity and consent.",
    copy: "CareGo is being developed to help international patients explore healthcare options in India, organise medical documentation, and navigate treatment planning without guesswork.",
  },
  mission: {
    eyebrow: "Why CareGo is being built",
    title: "Addressing documentation, clarity, and follow-up gaps.",
    body: "Seeking medical care across borders often involves scattered PDFs, unclear hospital estimates, and disjointed communication. CareGo is being built as an independent coordination layer—not a hospital, medical provider, or insurer—so patients can prepare structured records, understand cost assumptions, and stay in control of who accesses their information.",
    pillars: [
      "Consent-based sharing of medical information",
      "Structured Medical Case Files with visible sources",
      "Human review before clinical decisions",
    ],
  },
  visionCard: {
    label: "OUR COORDINATION MODEL",
    title: "Organised information before every major healthcare decision.",
    copy: "CareGo aims to connect international patients with hospitals, facilitate estimate comparison, and support travel and follow-up—while keeping medical judgement strictly with qualified clinicians.",
  },
  principles: [
    {
      title: "Transparency",
      copy: "Clear distinctions between indicative public benchmarks, hospital-issued estimates, and excluded expenses.",
    },
    {
      title: "Organisation",
      copy: "Medical histories, lab results, and imaging organised into structured case files linked to original records.",
    },
    {
      title: "Patient Consent",
      copy: "Patients decide when and with whom their records are shared, without hidden referrals or unverified claims.",
    },
  ],
  developmentStatus: {
    eyebrow: "Project status",
    title: "Honest progress on what exists today",
    copy: "CareGo is currently an early-stage initiative. We do not claim completed hospital agreements, live patient volume, or regulatory certifications.",
    items: [
      {
        title: "Business Planning & Coordination Model",
        status: "Available" as DevelopmentStatus,
        description:
          "Core patient journey architecture, consent-first sharing model, and interactive frontend demonstration.",
      },
      {
        title: "Initial Doctor Discussions",
        status: "Available" as DevelopmentStatus,
        description:
          "Early conversations with two doctors identified key friction points around incomplete medical documentation, quotation turnaround, and follow-up continuity.",
      },
      {
        title: "Medical Case File MVP",
        status: "In Development" as DevelopmentStatus,
        description:
          "Planning and development of structured record organisation with mandatory human review safeguards.",
      },
      {
        title: "Hospital Research & Outreach",
        status: "In Development" as DevelopmentStatus,
        description:
          "Ongoing evaluation of healthcare providers in India. No formal hospital partnership agreements have been signed yet.",
      },
      {
        title: "Live Estimate Exchange & Travel Coordination",
        status: "Planned" as DevelopmentStatus,
        description:
          "Production hospital portals, real-time quotation workflows, and end-to-end travel and post-treatment follow-up services.",
      },
    ],
  },
};
