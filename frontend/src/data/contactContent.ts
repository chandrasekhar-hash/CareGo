export const ENQUIRY_TYPE_OPTIONS = [
  "General enquiry",
  "Treatment information",
  "Hospital information",
  "Estimated treatment costs",
  "Medical case coordination",
  "Partnership enquiry",
  "Other",
] as const;

export type EnquiryTypeOption = (typeof ENQUIRY_TYPE_OPTIONS)[number];

export interface ContactChannelConfiguration {
  isEmailLiveConfigured: boolean;
  isPhoneLiveConfigured: boolean;
  isWhatsAppConfigured: boolean;
}

export const CONTACT_CHANNEL_CONFIG: ContactChannelConfiguration = {
  isEmailLiveConfigured: false,
  isPhoneLiveConfigured: false,
  isWhatsAppConfigured: false,
};

export function getAvailablePreferredContactMethods(
  config: ContactChannelConfiguration = CONTACT_CHANNEL_CONFIG,
): Array<"Email" | "Phone" | "WhatsApp"> {
  const methods: Array<"Email" | "Phone" | "WhatsApp"> = ["Email", "Phone"];
  if (config.isWhatsAppConfigured) {
    methods.push("WhatsApp");
  }
  return methods;
}

export const contactHeroContent = {
  eyebrow: "CONTACT CAREGO",
  heading: "Let's start a conversation.",
  description:
    "Have questions about treatment options in India or how CareGo works? Send us an enquiry and tell us how we can help.",
};

export const contactFormContent = {
  heading: "Send us an enquiry",
  intro: "Share your questions and details below so your enquiry can be recorded cleanly.",
  messagePlaceholder: "Tell us what you would like to know or how we can help.",
  belowFormNote:
    "Please do not include sensitive medical records, passwords or urgent medical information in this form.",
  submitLabel: "Submit Enquiry",
  submittingLabel: "Submitting enquiry...",
  successHeading: "Thank you for contacting CareGo. Your enquiry has been recorded.",
  successBody:
    "A summary of your enquiry is shown below for your records. Please note this form does not provide immediate medical consultation.",
  failureMessage:
    "We could not record your enquiry right now. Your entered information has been kept so you can review or try again.",
};

export const contactInfoPanelContent = {
  heading: "How can we help?",
  sections: [
    {
      label: "TREATMENT ENQUIRIES",
      title: "Treatment Enquiries",
      description:
        "Ask about treatment options, medical departments and exploring healthcare in India.",
      linkLabel: "Explore treatments",
      linkTo: "/treatments",
    },
    {
      label: "HOSPITAL INFORMATION",
      title: "Hospital Information",
      description:
        "Learn about exploring hospitals and understanding available public information.",
      linkLabel: "Browse hospitals",
      linkTo: "/hospitals",
    },
    {
      label: "GENERAL SUPPORT",
      title: "General Support",
      description:
        "Ask questions about CareGo, the patient journey or how the platform is intended to work.",
      linkLabel: "See how it works",
      linkTo: "/how-it-works",
    },
  ],
  privacyTitle: "Privacy & data scope",
  privacyCopy:
    "This form is intended for general enquiries only. Please do not submit sensitive medical records or urgent medical information.",
  emergencyTitle: "Not for medical emergencies",
  emergencyCopy:
    "CareGo is not an emergency medical service. If you are experiencing a medical emergency, contact your local emergency services or seek immediate medical attention.",
};

export interface ContactFormValues {
  fullName: string;
  email: string;
  country: string;
  dialCode: string;
  phoneNumber: string;
  enquiryType: string;
  medicalInterest: string;
  preferredContact: string;
  message: string;
}

export type ContactFormErrors = Partial<Record<keyof ContactFormValues, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateContactForm(values: ContactFormValues): ContactFormErrors {
  const errors: ContactFormErrors = {};

  if (values.fullName.trim().length < 2) {
    errors.fullName = "Please enter your full name.";
  }

  const email = values.email.trim();
  if (!email) {
    errors.email = "Please enter your email address.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Please enter a valid email address (for example, name@example.com).";
  }

  if (!values.country.trim()) {
    errors.country = "Please select your country.";
  }

  const cleanPhone = values.phoneNumber.trim();
  if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 5) {
    errors.phoneNumber = "Please enter a complete phone number or leave this field blank.";
  }

  if (!values.enquiryType.trim()) {
    errors.enquiryType = "Please select an enquiry type.";
  }

  if (values.message.trim().length < 8) {
    errors.message = "Please enter a brief message describing how we can help.";
  }

  return errors;
}

export interface StoredPrototypeEnquiry {
  enquiryId: string;
  submittedAt: string;
  deliveryMode: "local_prototype_only";
  values: ContactFormValues;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PROTOTYPE_ENQUIRIES_STORAGE_KEY = "carego_prototype_enquiries";

export function savePrototypeEnquiry(
  values: ContactFormValues,
  storage: StorageLike | null = typeof window !== "undefined" ? window.localStorage : null,
): StoredPrototypeEnquiry {
  const entry: StoredPrototypeEnquiry = {
    enquiryId: `CG-ENQ-${Date.now().toString(36).toUpperCase()}`,
    submittedAt: new Date().toISOString(),
    deliveryMode: "local_prototype_only",
    values: {
      ...values,
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      country: values.country.trim(),
      phoneNumber: values.phoneNumber.trim(),
      medicalInterest: values.medicalInterest.trim(),
      message: values.message.trim(),
    },
  };

  if (!storage) {
    throw new Error("Local browser storage unavailable");
  }

  const existingRaw = storage.getItem(PROTOTYPE_ENQUIRIES_STORAGE_KEY);
  let existing: StoredPrototypeEnquiry[] = [];
  if (existingRaw) {
    try {
      const parsed = JSON.parse(existingRaw);
      if (Array.isArray(parsed)) existing = parsed as StoredPrototypeEnquiry[];
    } catch {
      existing = [];
    }
  }
  const updated = [entry, ...existing].slice(0, 20);
  storage.setItem(PROTOTYPE_ENQUIRIES_STORAGE_KEY, JSON.stringify(updated));
  return entry;
}
