export interface LegalSection {
  heading: string;
  body: string;
}

export interface LegalDocument {
  title: string;
  eyebrow: string;
  intro: string;
  sections: LegalSection[];
}

export const legalDocuments: Record<"privacy" | "terms" | "disclaimer", LegalDocument> = {
  privacy: {
    eyebrow: "CareGo Policy Information",
    title: "Privacy Policy (Prototype Notice)",
    intro:
      "How information is handled inside the CareGo demonstration application and our commitment to consent-based sharing.",
    sections: [
      {
        heading: "1. Prototype & Local Browser Storage",
        body: "This website is a frontend product demonstration. Forms, demo sign-in state, uploaded file metadata, and preference toggles operate locally in your browser and are not transmitted to a live clinical backend.",
      },
      {
        heading: "2. Do Not Submit Real Personal Health Information",
        body: "Because CareGo is currently in MVP development, please do not upload real patient medical records, sensitive identity numbers, or urgent clinical requests through this prototype interface.",
      },
      {
        heading: "3. Consent-First Sharing Principle",
        body: "CareGo's intended coordination architecture requires explicit, granular patient consent before any structured Medical Case File or source document is shared with a selected hospital, with the ability to review and revoke access. Official legal entity registration and designated data-protection contact details will be published here prior to any live clinical onboarding.",
      },
    ],
  },
  terms: {
    eyebrow: "CareGo Policy Information",
    title: "Terms & Conditions (Prototype Notice)",
    intro:
      "Terms governing the use of CareGo's informational website and interactive product demonstration.",
    sections: [
      {
        heading: "1. Scope of Platform",
        body: "CareGo is a healthcare coordination platform in development. CareGo is not a hospital, healthcare provider, medical authority, or insurance company, and does not deliver medical care or guarantee hospital admission.",
      },
      {
        heading: "2. Public Hospital Listings",
        body: "Hospitals displayed on this site are compiled from publicly available official websites for informational discovery. Inclusion does not imply a commercial partnership, endorsement, or active agreement with CareGo.",
      },
      {
        heading: "3. Demonstration Workspaces & Ownership",
        body: "The Patient, Hospital, and Operations (Admin) portals contain synthetic sample data to demonstrate intended product workflows and do not reflect live operational volume. Copyright © 2026 CareGo. Formal corporate entity details are not yet published while the platform remains in early development.",
      },
    ],
  },
  disclaimer: {
    eyebrow: "Medical & Pricing Notice",
    title: "Medical and Pricing Disclaimer",
    intro:
      "Important boundaries regarding medical information, Medical Case Files, and treatment cost comparisons.",
    sections: [
      {
        heading: "1. Not Medical Advice or Diagnosis",
        body: "Content on CareGo—including treatment pathway descriptions and Medical Case File layouts—is for general informational and organisational purposes only. CareGo does not diagnose conditions, recommend treatments, or replace consultation with qualified doctors.",
      },
      {
        heading: "2. Human Review of Medical Case Files",
        body: "CareGo's planned Medical Case File organises information from medical documents with links to original sources. Critical clinical information always requires review and verification by qualified human clinicians.",
      },
      {
        heading: "3. Indicative Pricing Disclaimer",
        body: "Treatment costs are indicative and may vary depending on diagnosis, treatment complexity, hospital, doctor assessment, length of stay and individual patient requirements. Final costs must be confirmed directly by the hospital.",
      },
    ],
  },
};
