export interface DemoQuotation {
  id: string;
  hospitalLabel: string;
  badge: string;
  total: number;
  doctor: number;
  procedure: number;
  room: number;
  tests: number;
  medicines: number;
  stay: string;
  validity: string;
  included: string;
  excluded: string;
}

export const demoQuotations: DemoQuotation[] = [
  {
    id: "quote-demo-a",
    hospitalLabel: "Demo Hospital A (Illustrative)",
    badge: "SAMPLE ESTIMATE ONLY",
    total: 8200,
    doctor: 1800,
    procedure: 3900,
    room: 1100,
    tests: 600,
    medicines: 800,
    stay: "6–8 days (illustrative)",
    validity: "Sample validity (30 days)",
    included: "Illustrative: Surgical procedure, standard ward room, routine inpatient blood tests",
    excluded: "Illustrative: International flights, visa fees, companion accommodation, unexpected complications",
  },
  {
    id: "quote-demo-b",
    hospitalLabel: "Demo Hospital B (Illustrative)",
    badge: "SAMPLE ESTIMATE ONLY",
    total: 8900,
    doctor: 1950,
    procedure: 4100,
    room: 1350,
    tests: 650,
    medicines: 850,
    stay: "7–9 days (illustrative)",
    validity: "Sample validity (30 days)",
    included: "Illustrative: Surgical procedure, private room, airport pickup coordination",
    excluded: "Illustrative: Visa fees, specialised implants outside standard scope, post-discharge hotel stay",
  },
];

export const demoAdminMetrics = [
  {
    label: "Synthetic Demo Cases",
    value: "4",
    note: "Sample dataset only (0 live patients)",
  },
  {
    label: "Public Hospital Listings",
    value: "6",
    note: "Informational only · 0 signed partners",
  },
  {
    label: "Sample Estimates",
    value: "2",
    note: "Illustrative quotation templates",
  },
  {
    label: "Doctor Discovery Talks",
    value: "2",
    note: "Early clinical feedback completed",
  },
];

export const demoHospitalMetrics = [
  {
    label: "Sample Inquiries",
    value: "3",
    note: "Illustrative consent-shared demos",
  },
  {
    label: "Awaiting Demo Review",
    value: "1",
    note: "Sample case CG-DEMO-01",
  },
  {
    label: "Sample Estimates",
    value: "2",
    note: "Illustrative templates only",
  },
  {
    label: "Scheduled Demo Calls",
    value: "3",
    note: "Simulated timeline entries",
  },
];
