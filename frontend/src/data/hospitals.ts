export interface HospitalListing {
  id: string;
  name: string;
  city: string;
  state: string;
  officialWebsite: string;
  specialties: string[];
  servicesNote: string[];
  accreditation: string;
  accreditationSourceName: string;
  accreditationSourceUrl: string;
  verificationStatus: "Public Information — Not a CareGo Partner";
  sourceName: string;
  sourceUrl: string;
  description: string;
}

export const hospitals: HospitalListing[] = [
  {
    id: "apollo-chennai",
    name: "Apollo Hospitals, Chennai",
    city: "Chennai",
    state: "Tamil Nadu",
    officialWebsite: "https://www.apollohospitals.com",
    specialties: [
      "Cardiology",
      "Oncology",
      "Neurology",
      "Orthopaedics",
      "Organ Transplants",
      "General Surgery",
    ],
    servicesNote: [
      "Dedicated international patient services portal",
      "Quaternary multi-specialty care",
      "Dedicated oncology campus (Apollo Proton Cancer Centre)",
    ],
    accreditation:
      "JCI and NABH accreditations disclosed for flagship Chennai facilities (per Apollo Hospitals)",
    accreditationSourceName: "Apollo Hospitals Accreditations",
    accreditationSourceUrl: "https://www.apollohospitals.com/accreditations/",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Apollo Hospitals Official Website",
    sourceUrl: "https://www.apollohospitals.com",
    description:
      "Multi-specialty quaternary care hospital group in Chennai offering cardiac sciences, oncology, neurosciences, orthopaedics, and surgical programmes. Listed for informational discovery only.",
  },
  {
    id: "medanta-gurugram",
    name: "Medanta – The Medicity",
    city: "Gurugram",
    state: "Haryana (Delhi NCR)",
    officialWebsite: "https://www.medanta.org/",
    specialties: [
      "Cardiology",
      "Oncology",
      "Neurology",
      "Orthopaedics",
      "Organ Transplants",
      "Fertility and IVF",
      "General Surgery",
    ],
    servicesNote: [
      "International Patient Services department",
      "Multi-super specialty campus in Delhi NCR",
      "NABL-accredited diagnostic laboratories (per Medanta)",
    ],
    accreditation: "JCI, NABH, and NABL accredited (per Medanta official site)",
    accreditationSourceName: "Medanta Official Website",
    accreditationSourceUrl: "https://www.medanta.org/",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Medanta International Patient Services",
    sourceUrl: "https://www.medanta.org/international-patient-services/",
    description:
      "Large multi-super specialty institute in Gurugram with dedicated institutes for cardiac care, cancer, neurosciences, bone & joint, and minimal access surgery. Listed for informational discovery only.",
  },
  {
    id: "fortis-fmri-gurugram",
    name: "Fortis Memorial Research Institute (FMRI)",
    city: "Gurugram",
    state: "Haryana (Delhi NCR)",
    officialWebsite:
      "https://www.fortishealthcare.com/hospitals/fortis-memorial-research-institute-gurgaon",
    specialties: [
      "Cardiology",
      "Oncology",
      "Neurology",
      "Orthopaedics",
      "Organ Transplants",
      "Fertility and IVF",
    ],
    servicesNote: [
      "International Patient Services desk",
      "Quaternary care facility in Delhi NCR",
      "Multi-disciplinary surgical and diagnostic departments",
    ],
    accreditation: "JCI, NABH, and NABL accredited (per Fortis FMRI official page)",
    accreditationSourceName: "Fortis FMRI Official Page",
    accreditationSourceUrl:
      "https://www.fortishealthcare.com/hospitals/fortis-memorial-research-institute-gurgaon",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Fortis Healthcare Official Website",
    sourceUrl:
      "https://www.fortishealthcare.com/hospitals/fortis-memorial-research-institute-gurgaon",
    description:
      "Quaternary care hospital in Gurugram providing cardiac sciences, oncology, neurosciences, orthopaedics, and reproductive medicine. Listed for informational discovery only.",
  },
  {
    id: "narayana-nics-bengaluru",
    name: "Narayana Institute of Cardiac Sciences",
    city: "Bengaluru",
    state: "Karnataka",
    officialWebsite:
      "https://www.narayanahealth.org/hospitals/bangalore/narayana-health-city-international-wing",
    specialties: ["Cardiology", "General Surgery", "Neurology", "Orthopaedics"],
    servicesNote: [
      "International Wing at NH Health City, Bommasandra",
      "High-volume cardiac sciences unit",
      "Multi-specialty campus support",
    ],
    accreditation: "JCI and NABH accredited (per Narayana Health official disclosure)",
    accreditationSourceName: "Narayana Health Official Website",
    accreditationSourceUrl:
      "https://www.narayanahealth.org/hospitals/bangalore/narayana-health-city-international-wing",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Narayana Health Official Website",
    sourceUrl:
      "https://www.narayanahealth.org/hospitals/bangalore/narayana-health-city-international-wing",
    description:
      "Flagship cardiac sciences and tertiary care centre within Narayana Health City, Bengaluru. Listed for informational discovery only.",
  },
  {
    id: "max-saket-delhi",
    name: "Max Super Speciality Hospital, Saket",
    city: "New Delhi",
    state: "Delhi",
    officialWebsite: "https://www.maxhealthcare.in",
    specialties: [
      "Oncology",
      "Cardiology",
      "Neurology",
      "Orthopaedics",
      "Organ Transplants",
      "Reconstructive Surgery",
      "General Surgery",
    ],
    servicesNote: [
      "International patient coordination via Max Healthcare",
      "Multi-super specialty East and West blocks",
      "Advanced neurosurgical and oncology units",
    ],
    accreditation: "NABH and NABL accredited (verify JCI unit status on official Max portal)",
    accreditationSourceName: "Max Healthcare Official Website",
    accreditationSourceUrl: "https://www.maxhealthcare.in",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Max Healthcare Official Website",
    sourceUrl: "https://www.maxhealthcare.in",
    description:
      "Multi-super speciality hospital in South Delhi covering oncology, cardiac sciences, neurosciences, orthopaedics, and minimal access surgery. Listed for informational discovery only.",
  },
  {
    id: "manipal-oar-bengaluru",
    name: "Manipal Hospital, Old Airport Road",
    city: "Bengaluru",
    state: "Karnataka",
    officialWebsite: "https://www.manipalhospitals.com",
    specialties: [
      "Orthopaedics",
      "Cardiology",
      "Oncology",
      "Neurology",
      "Organ Transplants",
      "Reconstructive Surgery",
      "General Surgery",
    ],
    servicesNote: [
      "Flagship Bengaluru hospital (established 1991)",
      "Dedicated orthopaedics, robotic surgery & spine teams",
      "International patient support services",
    ],
    accreditation: "NABH and NABL accredited (per Manipal Hospitals disclosure)",
    accreditationSourceName: "Manipal Hospitals Official Website",
    accreditationSourceUrl: "https://www.manipalhospitals.com",
    verificationStatus: "Public Information — Not a CareGo Partner",
    sourceName: "Manipal Hospitals Official Website",
    sourceUrl: "https://www.manipalhospitals.com",
    description:
      "Flagship multi-specialty tertiary and quaternary care hospital on Old Airport Road, Bengaluru. Listed for informational discovery only.",
  },
];
