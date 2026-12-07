export type WorkflowStatus = "Available" | "In Development" | "Planned";

export interface JourneyStep {
  number: string;
  label: string;
  title: string;
  description: string;
  status: WorkflowStatus;
}

export interface JourneyPhase {
  id: string;
  phaseNumber: string;
  phaseLabel: string;
  title: string;
  subtitle: string;
  iconName: "ClipboardList" | "FolderKanban" | "Building2" | "Compass";
  steps: JourneyStep[];
}

export const howItWorksHero = {
  eyebrow: "THE CAREGO PATIENT JOURNEY",
  title: "From your first enquiry to coordinated care.",
  description:
    "Understand how CareGo helps organise your medical information, explore healthcare options in India, compare hospital estimates and coordinate your treatment journey.",
  primaryCta: "Start Your Journey",
  secondaryCta: "Explore Treatments",
};

export const howItWorksTransparencyNotice = {
  title: "Platform Scope & Development Transparency",
  body: "Each step below indicates whether a capability is Available in this prototype, In Development, or Planned for future operational rollout. CareGo is a coordination layer — actual treatment quotations are issued directly by hospitals while CareGo reference estimates are indicative, hospital listings do not represent confirmed partnerships or clinical endorsements, and medical records are never shared without your explicit consent.",
};

export const howItWorksGettingStarted = {
  eyebrow: "YOUR JOURNEY BEGINS HERE",
  heading: "Getting started is simple.",
  description:
    "A few simple steps help us understand your medical needs and prepare for the next stage of your journey.",
  blocks: [
    {
      id: "tell-us-what-you-need",
      number: "01",
      title: "Tell us what you need",
      description:
        "Share the treatment you're exploring, where you're travelling from and how we can contact you.",
      imageSrc: "/assets/carego-patient-consultation.png",
      imageAlt:
        "International patient discussing healthcare requirements with a medical care coordinator in a modern, welcoming clinic lounge",
    },
    {
      id: "share-medical-history",
      number: "02",
      title: "Share your medical history",
      description:
        "Provide relevant prescriptions, reports and scans so your medical information can be organised.",
      imageSrc: "/assets/carego-medical-records.png",
      imageAlt:
        "Organised medical folders, laboratory report sheets, prescriptions and diagnostic scan envelopes on a bright clinic desk",
    },
  ],
  trustMessage: {
    title: "Your information matters",
    description:
      "Your medical records should only be shared with hospitals after your explicit permission.",
  },
} as const;

export const howItWorksPhases: JourneyPhase[] = [
  {
    id: "phase-01",
    phaseNumber: "01",
    phaseLabel: "PHASE 01 — GET STARTED",
    title: "Get Started",
    subtitle:
      "Begin by sharing your treatment interests, home country and uploading your existing clinical documents into a single workspace.",
    iconName: "ClipboardList",
    steps: [
      {
        number: "01",
        label: "Step 01",
        title: "Submit an enquiry",
        description:
          "Share your treatment interests, home country and communication preferences to begin your coordination request.",
        status: "Available",
      },
      {
        number: "02",
        label: "Step 02",
        title: "Share medical records",
        description:
          "Upload consultation notes, blood reports, imaging reports and prescriptions in an organised workspace.",
        status: "Available",
      },
    ],
  },
  {
    id: "phase-02",
    phaseNumber: "02",
    phaseLabel: "PHASE 02 — PREPARE YOUR CASE",
    title: "Prepare Your Case",
    subtitle:
      "Turn scattered clinical PDFs and prescriptions into one structured Medical Case File that remains linked to original documents and under your review.",
    iconName: "FolderKanban",
    steps: [
      {
        number: "03",
        label: "Step 03",
        title: "Organise into a structured case file",
        description:
          "Medical records are organised into a structured medical case file with links back to the original uploaded files.",
        status: "In Development",
      },
      {
        number: "04",
        label: "Step 04",
        title: "Review and verify the information",
        description:
          "Review and correct extracted information before it is used for hospital coordination.",
        status: "In Development",
      },
    ],
  },
  {
    id: "phase-03",
    phaseNumber: "03",
    phaseLabel: "PHASE 03 — EXPLORE YOUR OPTIONS",
    title: "Explore Your Options",
    subtitle:
      "Discover healthcare providers in India, grant explicit per-hospital consent before sharing records, and compare estimate scope, inclusions and exclusions clearly.",
    iconName: "Building2",
    steps: [
      {
        number: "05",
        label: "Step 05",
        title: "Explore suitable hospital options",
        description:
          "Explore hospitals and healthcare providers, with available details, specialties and published information.",
        status: "Available",
      },
      {
        number: "06",
        label: "Step 06",
        title: "Authorise sharing with selected hospitals",
        description:
          "Grant explicit consent before sharing your structured case file with selected hospitals.",
        status: "In Development",
      },
      {
        number: "07",
        label: "Step 07",
        title: "Receive hospital treatment estimates",
        description:
          "Selected hospitals may review your case information and provide case-specific treatment estimates.",
        status: "Planned",
      },
      {
        number: "08",
        label: "Step 08",
        title: "Compare estimates and understand inclusions and exclusions",
        description:
          "Review available estimates side by side, including treatment scope, inclusions, exclusions and potential additional costs.",
        status: "Available",
      },
    ],
  },
  {
    id: "phase-04",
    phaseNumber: "04",
    phaseLabel: "PHASE 04 — PLAN YOUR JOURNEY",
    title: "Plan Your Journey",
    subtitle:
      "Choose a hospital based on clarity and preference, then keep appointments, travel preparation and post-treatment follow-up structured in one place.",
    iconName: "Compass",
    steps: [
      {
        number: "09",
        label: "Step 09",
        title: "Choose a hospital",
        description:
          "Make an informed decision based on available treatment information, hospital details and your personal preferences.",
        status: "Planned",
      },
      {
        number: "10",
        label: "Step 10",
        title: "Coordinate travel, treatment and follow-up",
        description:
          "Manage appointment coordination, travel arrangements, status updates and post-treatment follow-up support where available.",
        status: "Planned",
      },
    ],
  },
];

export const howItWorksBottomCta = {
  eyebrow: "Take the next step",
  heading: "Your medical journey starts with understanding your options.",
  description:
    "Tell us what you need, and explore how CareGo can help organise your next steps.",
  primaryButton: "Start Your Journey",
  primaryHref: "/register",
  secondaryLink: "Explore Treatments",
  secondaryHref: "/treatments",
};
