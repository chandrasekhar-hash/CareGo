import type { AuthenticatedUser } from "../context/AuthContext";

export type MedicalBackgroundStatus = "UNSET" | "HAS_ENTRIES" | "NONE_KNOWN" | "NOT_SURE";
export type MedicalHistoryType =
  | "General History"
  | "Previous Surgery"
  | "Hospitalisation"
  | "Family History"
  | "Other";
export type ConsentType =
  | "PRIVACY_PROCESSING"
  | "HOSPITAL_RECORD_SHARING"
  | "COMMUNICATIONS";

export interface EmergencyContactItem {
  id: string;
  patientUserId: string;
  fullName: string;
  relationship: string;
  countryCode: string;
  phoneNumber: string;
  email: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientAllergyItem {
  id: string;
  patientUserId: string;
  allergyName: string;
  reaction: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicationItem {
  id: string;
  patientUserId: string;
  medicationName: string;
  dosage: string | null;
  frequency: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientConditionItem {
  id: string;
  patientUserId: string;
  conditionName: string;
  diagnosedDate: string | null;
  currentStatus: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicalHistoryItem {
  id: string;
  patientUserId: string;
  historyType: MedicalHistoryType;
  description: string;
  eventDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientTreatmentInterestItem {
  id: string;
  patientUserId: string;
  department: string;
  conditionOrProcedure: string | null;
  destinationCountry: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientConsentItem {
  id: string;
  patientUserId: string;
  consentType: ConsentType;
  purpose: string;
  sharingScope: string | null;
  recipientHospitalName: string | null;
  granted: boolean;
  consentVersion: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  createdAt: string;
}

export interface ProfileSectionCompletion {
  key: string;
  label: string;
  completed: boolean;
  completedCount: number;
  totalCount: number;
}

export interface PatientProfileWorkspace {
  user: AuthenticatedUser;
  personal: {
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
    country: string | null;
    state: string | null;
    city: string | null;
    preferredLanguage: string | null;
  };
  contact: {
    email: string;
    emailVerified: boolean;
    phoneNumber: string | null;
  };
  communication: {
    preferredMethod: string | null;
    preferredLanguage: string | null;
    preferredContactTime: string | null;
  };
  emergencyContacts: EmergencyContactItem[];
  medicalBackground: {
    disclaimer: string;
    allergiesStatus: MedicalBackgroundStatus;
    medicationsStatus: MedicalBackgroundStatus;
    conditionsStatus: MedicalBackgroundStatus;
    allergies: PatientAllergyItem[];
    medications: PatientMedicationItem[];
    conditions: PatientConditionItem[];
  };
  medicalHistory: PatientMedicalHistoryItem[];
  treatmentInterests: PatientTreatmentInterestItem[];
  consents: {
    current: {
      privacyProcessing: PatientConsentItem | null;
      hospitalSharing: PatientConsentItem | null;
      communications: PatientConsentItem | null;
    };
    history: PatientConsentItem[];
  };
  onboarding: {
    completedAt: string | null;
    currentStep: number;
  };
  completion: {
    percentage: number;
    completedSections: number;
    totalSections: number;
    missingSections: string[];
    sections: ProfileSectionCompletion[];
  };
  lastUpdatedAt: string | null;
}
