export type AboutMilestoneStatus =
  | "Available"
  | "Completed / Research conducted"
  | "In Development"
  | "In Progress"
  | "Planned / Not Yet Operational";

export interface ApproachItem {
  key: string;
  label: string;
  title: string;
  description: string;
  iconName: "FolderKanban" | "Building2" | "ShieldCheck" | "Compass";
}

export interface PrincipleItem {
  label: string;
  title: string;
  description: string;
}

export interface ProgressMilestone {
  title: string;
  status: AboutMilestoneStatus;
  tone: "teal" | "orange" | "grey";
  description: string;
}

export const aboutHeroContent = {
  eyebrow: "ABOUT CAREGO",
  heading: "Making international healthcare journeys easier to navigate.",
  description:
    "CareGo is being built to help international patients organise medical information, explore healthcare options in India and navigate treatment coordination with greater clarity.",
  imageSrc: "/assets/carego-about-hero.png?v=2",
  imageAssetPath: "frontend/public/assets/carego-about-hero.png",
  imageAlt:
    "International patient discussing healthcare options with a doctor in a modern hospital.",
};

export const aboutChallengeContent = {
  eyebrow: "THE CHALLENGE",
  heading: "Healthcare journeys can become difficult to navigate.",
  intro:
    "Cross-border healthcare planning involves clinical records, unfamiliar hospital processes, and complex financial comparisons. CareGo is motivated by recurring coordination challenges observed during early planning and clinician conversations.",
  challenges: [
    "Medical documents are often scattered across prescriptions, reports, PDFs and messaging applications.",
    "Patients may struggle to organise their medical history before approaching hospitals.",
    "Comparing treatment estimates can be difficult when inclusions and exclusions differ.",
    "Hospital communication and travel planning can involve multiple disconnected interactions.",
    "Patients need greater clarity and control over how their medical information is shared.",
  ],
  imageSrc: "/assets/carego-medical-records.png",
  imageAlt: "Medical folders, diagnostic reports and scan films neatly organised on a clinic desk",
};

export const aboutApproachContent = {
  eyebrow: "THE CAREGO APPROACH",
  heading: "One journey. Better organised.",
  note: "Several coordination workflows shown across this platform are currently in interactive prototype or active MVP development.",
  areas: [
    {
      key: "A",
      label: "A. Medical Clarity",
      title: "Medical Clarity",
      description:
        "Bring prescriptions, reports and medical history together into an organised, structured case file.",
      iconName: "FolderKanban",
    },
    {
      key: "B",
      label: "B. Informed Choices",
      title: "Informed Choices",
      description:
        "Explore hospitals, understand available treatment information and compare indicative treatment cost estimates.",
      iconName: "Building2",
    },
    {
      key: "C",
      label: "C. Patient Control",
      title: "Patient Control",
      description:
        "Give patients control over their medical information, including explicit consent before sharing records with selected hospitals.",
      iconName: "ShieldCheck",
    },
    {
      key: "D",
      label: "D. Journey Coordination",
      title: "Journey Coordination",
      description:
        "Help organise communication, hospital interactions and treatment journey planning.",
      iconName: "Compass",
    },
  ] as ApproachItem[],
};

export const aboutPrinciplesContent = {
  eyebrow: "HOW CAREGO INTENDS TO OPERATE",
  heading: "Built around transparency, organisation and patient consent.",
  principles: [
    {
      label: "TRANSPARENCY",
      title: "Transparency",
      description:
        "Distinguish published information, indicative estimates and hospital-provided quotations. Make limitations clear.",
    },
    {
      label: "ORGANISATION",
      title: "Organisation",
      description:
        "Structure medical information and coordination activities so patients can navigate the process more easily.",
    },
    {
      label: "PATIENT CONSENT",
      title: "Patient Consent",
      description:
        "Medical records should only be shared with hospitals after the patient's explicit authorisation.",
    },
    {
      label: "HUMAN OVERSIGHT",
      title: "Human Oversight",
      description:
        "Important medical information and coordination decisions require appropriate human review. CareGo is not a replacement for medical professionals.",
    },
  ] as PrincipleItem[],
};

export const aboutProgressContent = {
  eyebrow: "WHERE WE ARE TODAY",
  heading: "Building carefully, one step at a time.",
  description:
    "CareGo is an early-stage initiative. We believe progress should be communicated honestly, without presenting plans as completed services.",
  transparencyNotice:
    "CareGo does not claim signed hospital partnerships, live hospital integrations, completed patient pilots, verified clinical outcomes, guaranteed treatment quotations, regulatory certifications, or clinical validation.",
  milestones: [
    {
      title: "Business Planning & Coordination Model",
      status: "Available",
      tone: "teal",
      description:
        "Core international patient journey design, consent-first coordination model, and interactive platform prototype.",
    },
    {
      title: "Initial Doctor Discussions",
      status: "Completed / Research conducted",
      tone: "teal",
      description:
        "Early discussions with two doctors highlighted recurring friction around scattered medical records, quotation delays, and follow-up continuity.",
    },
    {
      title: "Medical Case File MVP",
      status: "In Development",
      tone: "orange",
      description:
        "Structuring uploaded clinical reports into patient-reviewed Medical Case Files linked back to original source documents.",
    },
    {
      title: "Hospital Research & Outreach",
      status: "In Progress",
      tone: "orange",
      description:
        "Ongoing compilation of public hospital information in India and initial provider outreach. No formal hospital partnerships are signed.",
    },
    {
      title: "Live Estimate Exchange & Travel Coordination",
      status: "Planned / Not Yet Operational",
      tone: "grey",
      description:
        "Direct hospital quotation workflows, live coordinator portals, travel logistics tracking, and structured post-treatment follow-up.",
    },
  ] as ProgressMilestone[],
};

export const aboutTeamContent = {
  eyebrow: "TEAM & GOVERNANCE",
  heading: "The people behind CareGo.",
  intro:
    "CareGo is currently led as an early-stage healthcare coordination initiative. Approved individual biographies, team portraits, and registered corporate governance details will be added here once formalised.",
  blocks: [
    {
      label: "Early-Stage Product & Architecture",
      body: "Designed and engineered around patient record clarity, non-directive treatment discovery, and transparent cost estimation boundaries.",
    },
    {
      label: "Informal Clinical Discovery Input",
      body: "Shaped by initial conversations with two practising doctors on cross-border documentation gaps, without fabricating an advisory board or medical endorsements.",
    },
  ],
};

export const aboutFinalCtaContent = {
  eyebrow: "NEXT STEPS",
  heading: "Better clarity starts with better organisation.",
  description:
    "Explore how CareGo aims to simplify the journey from understanding your medical needs to exploring healthcare options in India.",
  primaryButton: "Explore How It Works",
  primaryHref: "/how-it-works",
  secondaryButton: "Contact CareGo",
  secondaryHref: "/contact",
};
