export interface DemoDocument {
  name: string;
  category: string;
  size: string;
  date: string;
  status: "Reviewed (Demo)" | "Awaiting Human Review" | "Uploaded (Demo)";
}

export interface DemoCaseRow {
  id: string;
  patient: string;
  country: string;
  treatment: string;
  status: string;
  owner: string;
}

export const demoPatientProfile = {
  name: "Amara Okafor (Demo Patient)",
  initials: "AO",
  email: "patient.demo@example.invalid",
  country: "Nigeria",
  phone: "Demo placeholder (+000 000 0000)",
  language: "English",
  allergies: "Penicillin (synthetic demo entry)",
  medications: "See demo case file",
  history: "Hypertension (synthetic demo entry)",
  emergencyContact: "Not provided (demo)",
  caseId: "CG-DEMO-01",
};

export const initialDocuments: DemoDocument[] = [
  {
    name: "Sample_Cardiology_Summary.pdf",
    category: "Previous Medical History",
    size: "1.8 MB",
    date: "Demo · Day 1",
    status: "Reviewed (Demo)",
  },
  {
    name: "Sample_Blood_Panel.pdf",
    category: "Blood Reports",
    size: "840 KB",
    date: "Demo · Day 2",
    status: "Awaiting Human Review",
  },
  {
    name: "Sample_Chest_Imaging.jpg",
    category: "Imaging Reports",
    size: "3.2 MB",
    date: "Demo · Day 3",
    status: "Uploaded (Demo)",
  },
];

export const demoCaseFields = [
  {
    label: "Primary medical concern (Synthetic Demo)",
    value: "Documented coronary artery disease — sample demonstration entry",
    source: "Sample_Cardiology_Summary.pdf · p. 2",
    needsReview: false,
  },
  {
    label: "Documented clinical impression",
    value: "Requires specialist confirmation — automated extraction is not a diagnosis",
    source: "Sample_Cardiology_Summary.pdf · p. 3",
    needsReview: true,
  },
  {
    label: "Listed medications (Requires verification)",
    value: "Aspirin 75mg · Atorvastatin 20mg (synthetic demo text)",
    source: "Sample_Cardiology_Summary.pdf · p. 3",
    needsReview: true,
  },
  {
    label: "Allergies (Self-reported demo entry)",
    value: "Penicillin (requires confirmation during human review)",
    source: "Demo patient profile",
    needsReview: false,
  },
];

export const demoJourney: Array<[string, "Complete" | "Current" | "Next" | "Upcoming", string, string]> =
  [
    ["Enquiry submitted", "Complete", "Demo Step 1", "Patient & CareGo"],
    ["Medical records uploaded", "Complete", "Demo Step 2", "Patient"],
    ["Case file structured & human review", "Current", "In review (Demo)", "CareGo Coordinator"],
    ["Explore hospitals & authorise sharing", "Next", "Awaiting consent", "Patient"],
    ["Receive treatment estimates", "Upcoming", "Planned", "Selected Hospitals"],
    ["Compare estimates & choose hospital", "Upcoming", "Planned", "Patient"],
    ["Visa & travel coordination", "Upcoming", "Planned", "CareGo"],
    ["Hospital admission & treatment", "Upcoming", "Planned", "Hospital"],
    ["Discharge summary organised", "Upcoming", "Planned", "Hospital & CareGo"],
    ["Post-treatment follow-up support", "Upcoming", "Planned", "CareGo & Hospital"],
  ];

export const demoMessages = [
  {
    from: "Demo Care Coordinator",
    preview:
      "Illustrative message: Your sample blood panel has been attached to your demo case file for human review.",
    time: "Sample · 10:42",
    unread: true,
  },
  {
    from: "Demo Hospital Desk A (Illustrative)",
    preview:
      "Illustrative message: Sample case file received via simulated consent workflow.",
    time: "Sample · Yesterday",
    unread: false,
  },
  {
    from: "CareGo Demo Support",
    preview:
      "Illustrative message: Remember that all portal items are synthetic product demonstrations.",
    time: "Sample · Earlier",
    unread: false,
  },
];

export const demoCases: DemoCaseRow[] = [
  {
    id: "CG-DEMO-01",
    patient: "Amara Okafor (Demo)",
    country: "Nigeria",
    treatment: "Coronary Artery Bypass (CABG)",
    status: "Human review (Demo)",
    owner: "Demo Coordinator A",
  },
  {
    id: "CG-DEMO-02",
    patient: "Noah Williams (Demo)",
    country: "United Kingdom",
    treatment: "Total Knee Replacement",
    status: "Awaiting records (Demo)",
    owner: "Demo Coordinator B",
  },
  {
    id: "CG-DEMO-03",
    patient: "Lina Haddad (Demo)",
    country: "United Arab Emirates",
    treatment: "Spine & Neurological Surgery",
    status: "Sample estimates ready",
    owner: "Demo Coordinator A",
  },
  {
    id: "CG-DEMO-04",
    patient: "Sofia Martins (Demo)",
    country: "Kenya",
    treatment: "Fertility and IVF Pathways",
    status: "Enquiry logged (Demo)",
    owner: "Demo Coordinator C",
  },
];
