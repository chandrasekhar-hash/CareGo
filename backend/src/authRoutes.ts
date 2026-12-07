import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { config } from "./config.ts";
import {
  buildTotpUri,
  generateTotpSecret,
  verifyPassword,
  verifyTotpCode,
} from "./authSecurity.ts";
import {
  AUTH_ROLES,
  AuthStore,
  normalizeEmail,
  type AuthRole,
  type PublicAuthUser,
  type SessionRecord,
} from "./authStore.ts";
import {
  createDefaultDocumentStorage,
  StorageUnavailableError,
  type DocumentStorageProvider,
} from "./documentStorage.ts";
import { ConfigEmailService, type EmailDispatchService } from "./emailService.ts";
import {
  DocumentValidationError,
  MEDICAL_DOCUMENT_CATEGORIES,
  MedicalDocumentStore,
  validateUploadedMedicalFile,
} from "./medicalDocumentStore.ts";
import {
  CASE_TIMELINE_EVENT_TYPES,
  MedicalCaseStore,
} from "./medicalCaseStore.ts";
import { addStrongPasswordIssues } from "./passwordPolicy.ts";
import { PatientPortalStore } from "./patientPortalStore.ts";
import {
  PatientProfileStore,
  RecordAccessError,
} from "./patientProfileStore.ts";
import { DuplicateShortlistError, PatientShortlistStore } from "./patientShortlistStore.ts";
import {
  PatientQuotationStore,
  QUOTATION_LINE_ITEM_CATEGORIES,
  QuotationValidationError,
} from "./patientQuotationStore.ts";
import { PatientJourneyStore } from "./patientJourneyStore.ts";
import { SlidingWindowRateLimiter } from "./rateLimit.ts";

export interface AuthenticatedContext {
  user: PublicAuthUser;
  session: SessionRecord;
  rawToken: string;
}

export interface IssuedTokenEvent {
  type: "password_reset" | "email_verification" | "admin_invite" | "hospital_setup";
  email: string;
  token: string;
}

export interface AuthModuleDeps {
  authStore?: AuthStore;
  patientPortalStore?: PatientPortalStore;
  patientProfileStore?: PatientProfileStore;
  medicalDocumentStore?: MedicalDocumentStore;
  medicalCaseStore?: MedicalCaseStore;
  patientShortlistStore?: PatientShortlistStore;
  patientQuotationStore?: PatientQuotationStore;
  patientJourneyStore?: PatientJourneyStore;
  documentStorage?: DocumentStorageProvider;
  maxDocumentFileSizeBytes?: number;
  emailService?: EmailDispatchService;
  loginLimiter?: SlidingWindowRateLimiter;
  adminLoginLimiter?: SlidingWindowRateLimiter;
  recoveryLimiter?: SlidingWindowRateLimiter;
  onTokenIssued?: (event: IssuedTokenEvent) => void;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

const LoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required.").max(200),
  expectedRole: z.enum(AUTH_ROLES),
  rememberMe: z.boolean().optional().default(false),
  mfaCode: z.string().trim().max(12).optional(),
});

const PatientRegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required.").max(120),
    email: z.string().trim().email("Enter a valid email address.").max(180),
    country: z.string().trim().min(2, "Country is required.").max(100),
    phone: z.string().trim().max(30).optional(),
    password: z.string().max(200, "Password is too long."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the privacy policy and terms." }),
    }),
  })
  .superRefine((v, ctx) => {
    addStrongPasswordIssues(v.password, ctx, "password", 8);
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

const HospitalAccessRequestSchema = z.object({
  hospitalName: z.string().trim().min(2, "Hospital name is required.").max(160),
  officialEmail: z.string().trim().email("Enter a valid official hospital email.").max(180),
  contactPerson: z.string().trim().min(2, "Contact person is required.").max(120),
  designation: z.string().trim().min(2, "Designation is required.").max(120),
  hospitalLocation: z.string().trim().min(2, "Hospital location is required.").max(160),
  website: z
    .string()
    .trim()
    .max(240)
    .optional()
    .refine(
      (val) => !val || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val),
      "Website must be a valid http:// or https:// URL.",
    ),
  message: z.string().trim().max(1500).optional(),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid registered email address.").max(180),
  role: z.enum(AUTH_ROLES).optional(),
});

const ResetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, "Reset token is invalid or missing.").max(256),
    newPassword: z.string().max(200, "Password is too long."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .superRefine((v, ctx) => {
    addStrongPasswordIssues(v.newPassword, ctx, "newPassword", 8);
    if (v.newPassword !== v.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

const VerifyEmailSchema = z.object({
  token: z.string().trim().min(16, "Verification token is invalid.").max(256),
});

const AdminInviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(180),
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
});

const AdminAcceptInviteSchema = z
  .object({
    token: z.string().trim().min(16, "Invitation token is invalid.").max(256),
    password: z.string().max(200, "Password is too long."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .superRefine((v, ctx) => {
    addStrongPasswordIssues(v.password, ctx, "password", 12);
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

const HospitalDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(500).optional(),
});

const MfaCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit authenticator code."),
});

const PatientProfileUpdateSchema = z.object({
  preferredLanguage: z.string().trim().max(60).optional().nullable(),
  dateOfBirth: z.string().trim().max(40).optional().nullable(),
  allergies: z.string().trim().max(500).optional().nullable(),
  medications: z.string().trim().max(500).optional().nullable(),
  medicalHistory: z.string().trim().max(1500).optional().nullable(),
  emergencyContact: z.string().trim().max(240).optional().nullable(),
  enquirySummary: z.string().trim().max(1000).optional().nullable(),
});

const PersonalInfoSchema = z.object({
  fullName: z.string().trim().min(2, "Full legal name is required.").max(120),
  dateOfBirth: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter date of birth in YYYY-MM-DD format."),
  gender: z.string().trim().max(60).optional().nullable(),
  country: z.string().trim().min(2, "Country of residence is required.").max(100),
  state: z.string().trim().max(100).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  preferredLanguage: z.string().trim().max(60).optional().nullable(),
  onboardingStep: z.number().int().min(1).max(6).optional(),
});

const ContactInfoSchema = z.object({
  phoneNumber: z.string().trim().max(30).optional().nullable(),
});

const CommunicationPrefsSchema = z.object({
  preferredMethod: z
    .enum(["Email", "Phone", "WhatsApp", ""])
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  preferredLanguage: z.string().trim().max(60).optional().nullable(),
  preferredContactTime: z.string().trim().max(100).optional().nullable(),
  onboardingStep: z.number().int().min(1).max(6).optional(),
});

const MedicalStatusSchema = z.object({
  allergiesStatus: z.enum(["UNSET", "HAS_ENTRIES", "NONE_KNOWN", "NOT_SURE"]).optional(),
  medicationsStatus: z.enum(["UNSET", "HAS_ENTRIES", "NONE_KNOWN", "NOT_SURE"]).optional(),
  conditionsStatus: z.enum(["UNSET", "HAS_ENTRIES", "NONE_KNOWN", "NOT_SURE"]).optional(),
});

const EmergencyContactSchema = z.object({
  fullName: z.string().trim().min(2, "Emergency contact full name is required.").max(120),
  relationship: z.string().trim().min(2, "Relationship is required.").max(60),
  countryCode: z.string().trim().min(1, "Country code is required.").max(12),
  phoneNumber: z.string().trim().min(4, "Phone number is required.").max(30),
  email: z
    .string()
    .trim()
    .max(180)
    .optional()
    .nullable()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid contact email."),
});

const AllergySchema = z.object({
  allergyName: z.string().trim().min(2, "Allergy name is required.").max(120),
  reaction: z.string().trim().max(240).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

const MedicationSchema = z.object({
  medicationName: z.string().trim().min(2, "Medication name is required.").max(140),
  dosage: z.string().trim().max(100).optional().nullable(),
  frequency: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

const ConditionSchema = z.object({
  conditionName: z.string().trim().min(2, "Condition name is required.").max(160),
  diagnosedDate: z.string().trim().max(40).optional().nullable(),
  currentStatus: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const MedicalHistorySchema = z.object({
  historyType: z.enum([
    "General History",
    "Previous Surgery",
    "Hospitalisation",
    "Family History",
    "Other",
  ]),
  description: z.string().trim().min(2, "Description is required.").max(500),
  eventDate: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const TreatmentInterestSchema = z.object({
  department: z.string().trim().min(2, "Medical department or specialty is required.").max(140),
  conditionOrProcedure: z.string().trim().max(200).optional().nullable(),
  destinationCountry: z.string().trim().min(2, "Preferred destination is required.").max(100),
  notes: z.string().trim().max(800).optional().nullable(),
});

const ConsentDecisionSchema = z.object({
  consentType: z.enum(["PRIVACY_PROCESSING", "HOSPITAL_RECORD_SHARING", "COMMUNICATIONS"]),
  granted: z.boolean(),
  purpose: z.string().trim().min(4, "Consent purpose description is required.").max(300),
  sharingScope: z.string().trim().max(240).optional().nullable(),
  recipientHospitalName: z.string().trim().max(180).optional().nullable(),
  consentVersion: z.string().trim().max(40).optional(),
});

const OnboardingProgressSchema = z.object({
  currentStep: z.number().int().min(1).max(6).optional(),
  complete: z.boolean().optional(),
});

const DocumentMetadataItemSchema = z.object({
  documentName: z.string().trim().min(1, "Document name is required.").max(140),
  category: z.enum(MEDICAL_DOCUMENT_CATEGORIES).optional().default("Other Documents"),
  documentDate: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD format for document date."),
  sourceOrganisation: z.string().trim().max(160).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
});

const DocumentAccessTokenSchema = z.object({
  disposition: z.enum(["inline", "attachment"]).optional().default("inline"),
});

const CaseEntryCreateSchema = z.object({
  entryKind: z.enum(["TIMELINE_EVENT", "CLINICAL_FINDING", "MISSING_INFO", "CONFLICT"]),
  eventType: z.string().trim().min(2, "Event or entry type is required.").max(120),
  title: z.string().trim().min(2, "Entry title is required.").max(180),
  description: z.string().trim().min(2, "Description is required.").max(1000),
  entryDate: z.string().trim().max(40).optional().nullable(),
  originType: z
    .enum(["PATIENT_REPORTED", "EXTRACTED_FROM_DOCUMENT", "COORDINATOR_FLAGGED"])
    .optional()
    .default("PATIENT_REPORTED"),
  sourceDocumentId: z.string().trim().max(80).optional().nullable(),
  sourcePage: z.string().trim().max(30).optional().nullable(),
  sourceSection: z.string().trim().max(100).optional().nullable(),
});

const CaseEntryPatchSchema = z.object({
  eventType: z.string().trim().min(2).max(120).optional(),
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().min(2).max(1000).optional(),
  entryDate: z.string().trim().max(40).optional().nullable(),
  sourceDocumentId: z.string().trim().max(80).optional().nullable(),
  sourcePage: z.string().trim().max(30).optional().nullable(),
  sourceSection: z.string().trim().max(100).optional().nullable(),
  confirmationStatus: z
    .enum(["UNCONFIRMED", "PATIENT_CONFIRMED", "MARKED_INCORRECT", "CLARIFICATION_REQUESTED"])
    .optional(),
  patientCorrectionNote: z.string().trim().max(500).optional().nullable(),
});

const CaseConfirmationActionSchema = z.object({
  targetSection: z.enum([
    "MEDICAL_BACKGROUND",
    "MEDICATIONS",
    "ALLERGIES",
    "REPORTS",
    "TREATMENT_INFO",
    "TIMELINE",
    "SUMMARY",
  ]),
  targetEntryId: z.string().trim().max(80).optional().nullable(),
  action: z.enum(["CONFIRMED", "CORRECTED", "MARKED_INCORRECT", "CLARIFICATION_REQUESTED"]),
  note: z.string().trim().max(500).optional().nullable(),
});

const CaseTreatmentNotesSchema = z.object({
  previousTreatmentNotes: z.string().trim().max(1500).optional().nullable(),
  questionsOrConcerns: z.string().trim().max(1500).optional().nullable(),
});

const CaseSharingGrantCreateSchema = z.object({
  hospitalId: z.string().trim().max(140).optional().nullable(),
  hospitalName: z.string().trim().min(2, "Select a hospital to authorise.").max(180),
  hospitalCity: z.string().trim().max(120).optional().nullable(),
  includeCaseSummary: z.boolean().default(true),
  documentIds: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  purpose: z.string().trim().min(4, "Sharing purpose is required.").max(300),
  consentVersion: z.string().trim().max(40).optional(),
});

const AdminCaseReviewSchema = z.object({
  reviewerName: z.string().trim().min(2).max(120),
  qualification: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const ShortlistSaveSchema = z.object({
  hospital: z.object({
    id: z.string().trim().min(1).max(180),
    placeId: z.string().trim().max(180).optional().nullable(),
    name: z.string().trim().min(2).max(240),
    city: z.string().trim().max(120).default(""),
    state: z.string().trim().max(120).default(""),
    country: z.string().trim().max(80).optional(),
    address: z.string().trim().max(500).nullable().optional().transform((v) => v ?? null),
    latitude: z.number().finite().nullable().optional().transform((v) => v ?? null),
    longitude: z.number().finite().nullable().optional().transform((v) => v ?? null),
    phone: z.string().trim().max(80).nullable().optional().transform((v) => v ?? null),
    website: z.string().trim().max(400).nullable().optional().transform((v) => v ?? null),
    hospitalType: z.string().trim().max(160).nullable().optional().transform((v) => v ?? null),
    specialties: z.array(z.string().trim().max(120)).max(40).default([]),
    bedCount: z.number().int().nonnegative().nullable().optional().transform((v) => v ?? null),
    rating: z.number().min(0).max(5).nullable().optional().transform((v) => v ?? null),
    ratingSource: z.string().trim().max(140).default("Not available"),
    reviewCount: z.number().int().nonnegative().nullable().optional().transform((v) => v ?? null),
    accreditation: z.string().trim().max(260).nullable().optional().transform((v) => v ?? null),
    sourceName: z.string().trim().max(200).default("Public dataset"),
    sourceUrl: z.string().trim().max(500).default(""),
    dataSource: z.enum(["google_places", "public_directory"]).optional(),
    weekdayHours: z.array(z.string().trim().max(120)).max(14).optional(),
    editorialSummary: z.string().trim().max(1000).nullable().optional().transform((v) => v ?? null),
    googleMapsUri: z.string().trim().max(400).nullable().optional().transform((v) => v ?? null),
    photoName: z.string().trim().max(300).nullable().optional().transform((v) => v ?? null),
  }),
  patientNotes: z.string().trim().max(1500).optional().nullable(),
});

const ShortlistNotePatchSchema = z.object({
  patientNotes: z.string().trim().max(1500).nullable().optional(),
});

const QuotationRequestCreateSchema = z.object({
  treatment: z.string().trim().min(2, "Treatment or procedure is required.").max(180),
  departmentId: z.string().trim().max(80).optional().nullable(),
  departmentName: z.string().trim().min(2, "Medical department is required.").max(140),
  hospitals: z
    .array(
      z.object({
        hospitalId: z.string().trim().min(1).max(180),
        hospitalName: z.string().trim().min(2).max(240),
        hospitalCity: z.string().trim().max(120).optional().nullable(),
        hospitalState: z.string().trim().max(120).optional().nullable(),
      }),
    )
    .min(1, "Select at least one hospital.")
    .max(12),
  includeCaseSummary: z.boolean().default(true),
  sharedDocumentIds: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  patientNotes: z.string().trim().max(1500).optional().nullable(),
  consentGranted: z.boolean(),
  consentVersion: z.string().trim().max(40).optional(),
});

const QuotationReviewPatchSchema = z.object({
  markUnderReview: z.boolean().optional(),
  patientNotes: z.string().trim().max(1500).nullable().optional(),
  clarificationRequestNote: z.string().trim().max(1000).nullable().optional(),
});

const QuotationDecisionSchema = z.object({
  decision: z.enum(["ACCEPTED", "DECLINED"]),
  note: z.string().trim().max(1000).optional().nullable(),
});

const AdminHospitalQuotationIngestSchema = z.object({
  patientUserId: z.string().trim().min(1).max(80),
  requestId: z.string().trim().max(80).optional().nullable(),
  requestHospitalId: z.string().trim().max(80).optional().nullable(),
  hospitalId: z.string().trim().max(180).optional().nullable(),
  hospitalName: z.string().trim().min(2).max(240),
  hospitalLocation: z.string().trim().max(200).optional().nullable(),
  treatment: z.string().trim().min(2).max(180),
  department: z.string().trim().max(140).optional().nullable(),
  quotationReference: z.string().trim().min(2).max(120),
  originalCurrency: z.string().trim().length(3),
  quotedTotal: z.number().positive(),
  quotationDate: z.string().trim().max(40).optional(),
  validityDate: z.string().trim().max(40).optional().nullable(),
  inclusions: z.array(z.string().trim().max(300)).max(40).default([]),
  exclusions: z.array(z.string().trim().max(300)).max(40).default([]),
  expectedStay: z.string().trim().max(120).optional().nullable(),
  hospitalContact: z.string().trim().max(240).optional().nullable(),
  sourceLabel: z.string().trim().min(2).max(180),
  sourceDocumentId: z.string().trim().max(80).optional().nullable(),
  lineItems: z
    .array(
      z.object({
        category: z.enum(QUOTATION_LINE_ITEM_CATEGORIES),
        description: z.string().trim().min(1).max(240),
        amount: z.number().nonnegative(),
        currency: z.string().trim().length(3).optional(),
      }),
    )
    .max(30)
    .default([]),
});

const RequestHospitalTrackingSchema = z.object({
  patientUserId: z.string().trim().min(1).max(80),
  transmissionStatus: z.enum([
    "CONSENT_RECORDED_AWAITING_TRANSMISSION",
    "NOTIFIED",
    "ACKNOWLEDGED",
    "MORE_INFO_REQUESTED",
    "QUOTATION_RECEIVED",
  ]),
  note: z.string().trim().max(1000).optional().nullable(),
});

const JourneyEnquirySchema = z.object({
  treatmentName: z.string().trim().min(2, "Treatment name is required.").max(180),
  homeCountry: z.string().trim().max(100).optional().nullable(),
  destinationCountry: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const JourneyTravelSchema = z.object({
  visaStatus: z.enum(["NOT_STARTED", "IN_PREPARATION", "APPLIED", "APPROVED", "NOT_NEEDED"]),
  visaNotes: z.string().trim().max(1000).optional().nullable(),
  flightDetails: z.string().trim().max(500).optional().nullable(),
  accommodationDetails: z.string().trim().max(500).optional().nullable(),
  admissionDate: z.string().trim().max(60).optional().nullable(),
  hospitalName: z.string().trim().max(200).optional().nullable(),
  coordinatorNote: z.string().trim().max(1000).optional().nullable(),
});

const JourneyAppointmentRequestSchema = z.object({
  providerName: z.string().trim().min(2, "Hospital or clinician name is required.").max(180),
  appointmentType: z.string().trim().min(2, "Consultation type is required.").max(120),
  scheduledAt: z.string().trim().min(4, "Preferred date/time is required.").max(80),
});

const JourneyFollowUpSchema = z.object({
  eventKind: z.enum([
    "ADMISSION_CONFIRMED",
    "TREATMENT_COMPLETED",
    "DISCHARGE_SUMMARY_ADDED",
    "FOLLOW_UP_SCHEDULED",
    "FOLLOW_UP_NOTE",
  ]),
  title: z.string().trim().min(2, "Title is required.").max(180),
  notes: z.string().trim().max(1500).optional().nullable(),
  eventDate: z.string().trim().max(60).optional().nullable(),
  documentId: z.string().trim().max(80).optional().nullable(),
});

const AppointmentDecisionSchema = z.object({
  status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED"]),
});

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function extractSessionToken(req: Request): string {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[config.sessionCookieName];
  if (fromCookie) return fromCookie;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return "";
}

function writeSessionCookie(req: Request, res: Response, rawToken: string, rememberMe: boolean): void {
  const maxAgeSeconds = rememberMe
    ? config.rememberMeTtlDays * 24 * 60 * 60
    : config.sessionTtlHours * 60 * 60;
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  const attributes = [
    `${config.sessionCookieName}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    attributes.push("Secure");
  }
  res.setHeader("Set-Cookie", attributes.join("; "));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    "Set-Cookie",
    `${config.sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function formatZodError(err: z.ZodError): string {
  const first = err.issues[0];
  return first?.message || "Invalid request input.";
}

export function createAuthHandlers(deps: AuthModuleDeps = {}) {
  const authStore = deps.authStore ?? new AuthStore();
  const patientPortalStore = deps.patientPortalStore ?? new PatientPortalStore(authStore.getDatabase());
  const patientProfileStore =
    deps.patientProfileStore ?? new PatientProfileStore(authStore.getDatabase(), authStore);
  const medicalDocumentStore =
    deps.medicalDocumentStore ?? new MedicalDocumentStore(authStore.getDatabase());
  const medicalCaseStore =
    deps.medicalCaseStore ??
    new MedicalCaseStore(authStore.getDatabase(), patientProfileStore, medicalDocumentStore);
  const patientShortlistStore =
    deps.patientShortlistStore ?? new PatientShortlistStore(authStore.getDatabase());
  const patientQuotationStore =
    deps.patientQuotationStore ??
    new PatientQuotationStore(
      authStore.getDatabase(),
      patientProfileStore,
      medicalDocumentStore,
      medicalCaseStore,
      patientPortalStore,
    );
  const patientJourneyStore =
    deps.patientJourneyStore ??
    new PatientJourneyStore(
      authStore.getDatabase(),
      patientPortalStore,
      patientProfileStore,
      medicalDocumentStore,
      medicalCaseStore,
      patientShortlistStore,
      patientQuotationStore,
    );
  const documentStorage = deps.documentStorage ?? createDefaultDocumentStorage();
  const maxDocumentFileSizeBytes =
    deps.maxDocumentFileSizeBytes ?? config.documentMaxFileSizeBytes;
  const uploadDocumentsMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxDocumentFileSizeBytes,
      files: 10,
    },
  });
  const emailService = deps.emailService ?? new ConfigEmailService();
  const loginLimiter =
    deps.loginLimiter ??
    new SlidingWindowRateLimiter(config.loginRateLimitWindowMs, config.loginRateLimitMaxRequests);
  const adminLoginLimiter =
    deps.adminLoginLimiter ??
    new SlidingWindowRateLimiter(
      config.loginRateLimitWindowMs,
      config.adminLoginRateLimitMaxRequests,
    );
  const recoveryLimiter =
    deps.recoveryLimiter ??
    new SlidingWindowRateLimiter(config.loginRateLimitWindowMs, config.recoveryRateLimitMaxRequests);

  function isAllowedOriginForCookieMutation(req: Request): boolean {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return true;
    }
    const originHeader = req.headers.origin;
    if (!originHeader) {
      return true;
    }
    const normalizedOrigin = originHeader.replace(/\/+$/, "").toLowerCase();
    const hostHeader = req.headers.host ? req.headers.host.toLowerCase() : "";
    const allowedOrigins = new Set<string>([
      ...config.corsOrigin
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, "").toLowerCase())
        .filter(Boolean),
      ...config.appBaseUrl
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, "").toLowerCase())
        .filter(Boolean),
    ]);
    if (hostHeader) {
      allowedOrigins.add(`http://${hostHeader}`);
      allowedOrigins.add(`https://${hostHeader}`);
    }
    const forwardedHost = req.headers["x-forwarded-host"];
    if (typeof forwardedHost === "string" && forwardedHost.trim()) {
      const normalizedForwarded = forwardedHost.split(",")[0].trim().toLowerCase();
      allowedOrigins.add(`http://${normalizedForwarded}`);
      allowedOrigins.add(`https://${normalizedForwarded}`);
    }
    if (allowedOrigins.has(normalizedOrigin)) {
      return true;
    }
    if (process.env.NODE_ENV !== "production") {
      return /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(
        normalizedOrigin,
      );
    }
    return false;
  }

  function requireAuth(req: Request, res: Response, next: NextFunction): void {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    const rawToken = extractSessionToken(req);
    const resolved = authStore.resolveSession(rawToken);
    if (!resolved) {
      clearSessionCookie(res);
      res.status(401).json({
        error: "Authentication required. Please sign in to continue.",
        code: "unauthenticated",
      });
      return;
    }

    if (!isAllowedOriginForCookieMutation(req)) {
      res.status(403).json({
        error: "Cross-site state-changing request rejected.",
        code: "csrf_origin_mismatch",
      });
      return;
    }

    if (resolved.user.status !== "ACTIVE") {
      authStore.revokeSession(rawToken);
      clearSessionCookie(res);
      res.status(403).json({
        error: "Your account is not active. Please contact CareGo support.",
        code: "account_not_active",
      });
      return;
    }

    req.auth = {
      user: resolved.user,
      session: resolved.session,
      rawToken,
    };
    next();
  }

  function requireRole(...allowedRoles: AuthRole[]) {
    return (req: Request, res: Response, next: NextFunction): void => {
      const user = req.auth?.user;
      if (!user) {
        res.status(401).json({
          error: "Authentication required.",
          code: "unauthenticated",
        });
        return;
      }

      if (!allowedRoles.includes(user.role)) {
        authStore.recordAuditEvent({
          userId: user.id,
          email: user.email,
          role: user.role,
          eventType: "RBAC_DENIED",
          ipAddress: getClientIp(req),
          outcome: "DENIED",
          detail: `Attempted access to ${req.path} requiring [${allowedRoles.join(",")}]`,
        });
        res.status(403).json({
          error: `Access denied. This resource requires ${allowedRoles.join(" or ")} authorisation.`,
          code: "forbidden_role",
        });
        return;
      }

      next();
    };
  }

  const router = express.Router();

  // Safe capability check for frontend screens
  router.get("/auth/config", (_req: Request, res: Response) => {
    const counts = authStore.countUsersByRole();
    res.json({
      provider: "carego-sqlite-session-auth",
      emailDeliveryConfigured: emailService.isConfigured(),
      requireEmailVerification: config.requireEmailVerification,
      mfaSupported: true,
      passwordResetSupported: true,
      hasActiveAdminAccount: counts.ADMIN > 0,
    });
  });

  // Current authenticated user session
  router.get("/auth/me", requireAuth, (req: Request, res: Response) => {
    res.json({
      authenticated: true,
      user: req.auth!.user,
      session: {
        id: req.auth!.session.id,
        role: req.auth!.session.role,
        expiresAt: req.auth!.session.expiresAt,
      },
    });
  });

  // Role-verified sign-in
  router.post("/auth/login", (req: Request, res: Response) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const { email, password, expectedRole, rememberMe, mfaCode } = parsed.data;
    const normalizedEmail = normalizeEmail(email);
    const ip = getClientIp(req);
    const limiter = expectedRole === "ADMIN" ? adminLoginLimiter : loginLimiter;
    const limitResult = limiter.consume(`login:${expectedRole}:${ip}:${normalizedEmail}`);
    if (!limitResult.allowed) {
      authStore.recordAuditEvent({
        email: normalizedEmail,
        role: expectedRole,
        eventType: "LOGIN_RATE_LIMITED",
        ipAddress: ip,
        outcome: "DENIED",
      });
      res.setHeader("Retry-After", String(limitResult.retryAfterSeconds));
      res.status(429).json({
        error: "Too many sign-in attempts. Please wait before trying again.",
        code: "rate_limited",
        retryAfterSeconds: limitResult.retryAfterSeconds,
      });
      return;
    }

    const user = authStore.findUserByEmail(normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      authStore.recordAuditEvent({
        userId: user?.id ?? null,
        email: normalizedEmail,
        role: expectedRole,
        eventType: "LOGIN_FAILED",
        ipAddress: ip,
        outcome: "DENIED",
        detail: "Invalid email or password",
      });
      res.status(401).json({
        error: "Invalid email address or password.",
        code: "invalid_credentials",
      });
      return;
    }

    if (user.status === "PENDING_APPROVAL") {
      authStore.recordAuditEvent({
        userId: user.id,
        email: user.email,
        role: user.role,
        eventType: "LOGIN_PENDING_APPROVAL",
        ipAddress: ip,
        outcome: "DENIED",
      });
      res.status(403).json({
        error: "Your account is pending administrator approval and cannot sign in yet.",
        code: "pending_approval",
      });
      return;
    }

    if (user.status !== "ACTIVE") {
      res.status(403).json({
        error: "This account is currently inactive. Please contact CareGo support.",
        code: "account_inactive",
      });
      return;
    }

    if (user.role !== expectedRole) {
      authStore.recordAuditEvent({
        userId: user.id,
        email: user.email,
        role: user.role,
        eventType: "LOGIN_ROLE_MISMATCH",
        ipAddress: ip,
        outcome: "DENIED",
        detail: `Account role ${user.role} attempted login on ${expectedRole} portal`,
      });
      res.status(403).json({
        error:
          "This account is not authorised for the selected portal. Please sign in through your assigned CareGo portal.",
        code: "role_mismatch",
      });
      return;
    }

    if (config.requireEmailVerification && !user.emailVerified) {
      res.status(403).json({
        error: "Please verify your email address before signing in.",
        code: "email_not_verified",
      });
      return;
    }

    if (user.mfaEnabled && user.mfaSecret) {
      if (!mfaCode) {
        res.status(401).json({
          error: "Enter your 6-digit authenticator code to complete administrator sign-in.",
          code: "mfa_required",
          mfaRequired: true,
        });
        return;
      }
      if (!verifyTotpCode(user.mfaSecret, mfaCode)) {
        authStore.recordAuditEvent({
          userId: user.id,
          email: user.email,
          role: user.role,
          eventType: "LOGIN_MFA_FAILED",
          ipAddress: ip,
          outcome: "DENIED",
        });
        res.status(401).json({
          error: "Invalid authenticator code.",
          code: "invalid_mfa_code",
          mfaRequired: true,
        });
        return;
      }
    }

    const session = authStore.createSession(user.id, user.role, rememberMe);
    writeSessionCookie(req, res, session.rawToken, rememberMe);
    authStore.recordAuditEvent({
      userId: user.id,
      email: user.email,
      role: user.role,
      eventType: "LOGIN_SUCCESS",
      ipAddress: ip,
      outcome: "SUCCESS",
    });

    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } = user;
    const onboardingRequired =
      user.role === "PATIENT"
        ? !patientProfileStore.getWorkspaceProfile(pub).onboarding.completedAt
        : false;

    res.json({
      authenticated: true,
      user: pub,
      onboardingRequired,
      redirectTo:
        user.role === "PATIENT"
          ? onboardingRequired
            ? "/patient/onboarding"
            : "/patient/dashboard"
          : user.role === "HOSPITAL"
            ? "/hospital/dashboard"
            : "/admin/dashboard",
      session: {
        id: session.sessionId,
        role: user.role,
        expiresAt: session.expiresAt,
      },
    });
  });

  // Session logout & revocation
  router.post("/auth/logout", (req: Request, res: Response) => {
    const rawToken = extractSessionToken(req);
    if (rawToken) {
      const resolved = authStore.resolveSession(rawToken);
      authStore.revokeSession(rawToken);
      if (resolved) {
        authStore.recordAuditEvent({
          userId: resolved.user.id,
          email: resolved.user.email,
          role: resolved.user.role,
          eventType: "LOGOUT",
          ipAddress: getClientIp(req),
          outcome: "SUCCESS",
        });
      }
    }
    clearSessionCookie(res);
    res.json({ ok: true, loggedOut: true });
  });

  // Real Patient account creation (always forces PATIENT role on server)
  router.post("/auth/register/patient", async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limitResult = loginLimiter.consume(`register:patient:${ip}`);
    if (!limitResult.allowed) {
      res.setHeader("Retry-After", String(limitResult.retryAfterSeconds));
      res.status(429).json({
        error: "Too many registration attempts. Please try again later.",
        code: "rate_limited",
      });
      return;
    }

    const parsed = PatientRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    if (authStore.findUserByEmail(email)) {
      res.status(409).json({
        error: "An account with this email address already exists.",
        code: "email_exists",
      });
      return;
    }

    const user = authStore.createPatientUser({
      fullName: parsed.data.fullName,
      email,
      country: parsed.data.country,
      phone: parsed.data.phone || null,
      password: parsed.data.password,
      acceptedTerms: true,
    });

    patientProfileStore.recordConsentDecision(user.id, {
      consentType: "PRIVACY_PROCESSING",
      granted: true,
      purpose: "Account registration terms of service and coordination privacy notice acceptance",
      consentVersion: "v1.0-2026",
    });

    const verification = authStore.createEmailVerificationToken(user.id);
    deps.onTokenIssued?.({
      type: "email_verification",
      email: user.email,
      token: verification.rawToken,
    });
    const verifyUrl = `${config.appBaseUrl}/verify-email?token=${encodeURIComponent(verification.rawToken)}`;
    const emailResult = await emailService.sendVerificationEmail({
      to: user.email,
      fullName: user.fullName,
      verifyUrl,
    });

    authStore.recordAuditEvent({
      userId: user.id,
      email: user.email,
      role: user.role,
      eventType: "PATIENT_REGISTERED",
      ipAddress: ip,
      outcome: "SUCCESS",
    });

    if (!config.requireEmailVerification) {
      const session = authStore.createSession(user.id, "PATIENT", false);
      writeSessionCookie(req, res, session.rawToken, false);
      res.status(201).json({
        created: true,
        authenticated: true,
        onboardingRequired: true,
        user,
        redirectTo: "/patient/onboarding",
        emailVerification: {
          required: false,
          emailConfigured: emailResult.configured,
          verificationEmailSent: emailResult.sent,
        },
      });
      return;
    }

    res.status(201).json({
      created: true,
      authenticated: false,
      user,
      emailVerification: {
        required: true,
        emailConfigured: emailResult.configured,
        verificationEmailSent: emailResult.sent,
      },
      message: emailResult.sent
        ? "Account created. Check your email to verify your address before signing in."
        : "Account created, but email delivery is not configured on this server for verification.",
    });
  });

  // Explicitly block public admin registration
  router.post("/auth/register/admin", (_req: Request, res: Response) => {
    res.status(403).json({
      error: "Administrator accounts cannot be self-registered. An authorised administrator invitation is required.",
      code: "admin_registration_forbidden",
    });
  });

  // Hospital access request (stores pending request; NEVER grants dashboard access)
  router.post("/auth/hospital/request-access", (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limitResult = loginLimiter.consume(`hospital:request:${ip}`);
    if (!limitResult.allowed) {
      res.status(429).json({
        error: "Too many access requests. Please wait before trying again.",
        code: "rate_limited",
      });
      return;
    }

    const parsed = HospitalAccessRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const requestRecord = authStore.createHospitalAccessRequest({
      hospitalName: parsed.data.hospitalName,
      officialEmail: parsed.data.officialEmail,
      contactPerson: parsed.data.contactPerson,
      designation: parsed.data.designation,
      hospitalLocation: parsed.data.hospitalLocation,
      website: parsed.data.website || null,
      message: parsed.data.message || null,
    });

    authStore.recordAuditEvent({
      email: requestRecord.officialEmail,
      role: "HOSPITAL",
      eventType: "HOSPITAL_ACCESS_REQUESTED",
      ipAddress: ip,
      outcome: "INFO",
      detail: `Hospital request ${requestRecord.id} for ${requestRecord.hospitalName}`,
    });

    res.status(201).json({
      submitted: true,
      authenticated: false,
      requestId: requestRecord.id,
      status: requestRecord.status,
      message:
        "Your hospital onboarding request has been submitted for administrator review. Dashboard access is granted only after administrator approval.",
    });
  });

  // Admin invite acceptance
  router.post("/auth/admin/accept-invite", (req: Request, res: Response) => {
    const parsed = AdminAcceptInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const result = authStore.acceptAdminInvitation({
      rawToken: parsed.data.token,
      password: parsed.data.password,
    });

    if (!result.ok) {
      const status = result.code === "email_exists" ? 409 : 400;
      const error =
        result.code === "expired_token"
          ? "This administrator invitation has expired."
          : result.code === "email_exists"
            ? "An account already exists for this email address."
            : "This administrator invitation is invalid or has already been used.";
      res.status(status).json({ error, code: result.code });
      return;
    }

    authStore.recordAuditEvent({
      userId: result.user.id,
      email: result.user.email,
      role: "ADMIN",
      eventType: "ADMIN_INVITE_ACCEPTED",
      ipAddress: getClientIp(req),
      outcome: "SUCCESS",
    });

    res.status(201).json({
      activated: true,
      user: result.user,
      message: "Administrator account activated. You may now sign in through the Operations Portal.",
    });
  });

  // Password recovery initiation
  router.post("/auth/forgot-password", async (req: Request, res: Response) => {
    const parsed = ForgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    const ip = getClientIp(req);
    const limitResult = recoveryLimiter.consume(`forgot:${ip}:${email}`);
    if (!limitResult.allowed) {
      res.status(429).json({
        error: "Too many password recovery requests. Please wait before trying again.",
        code: "rate_limited",
      });
      return;
    }

    const user = authStore.findUserByEmail(email);
    let emailConfigured = emailService.isConfigured();
    let emailSent = false;

    if (user && user.status === "ACTIVE" && (!parsed.data.role || user.role === parsed.data.role)) {
      const resetToken = authStore.createPasswordResetToken(user.id, 30);
      deps.onTokenIssued?.({
        type: "password_reset",
        email: user.email,
        token: resetToken.rawToken,
      });
      const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(resetToken.rawToken)}`;
      const dispatch = await emailService.sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      });
      emailConfigured = dispatch.configured;
      emailSent = dispatch.sent;

      authStore.recordAuditEvent({
        userId: user.id,
        email: user.email,
        role: user.role,
        eventType: "PASSWORD_RESET_REQUESTED",
        ipAddress: ip,
        outcome: dispatch.sent ? "SUCCESS" : "INFO",
        detail: dispatch.configured ? "Reset email attempted" : "Email delivery not configured",
      });
    }

    if (!emailConfigured) {
      res.json({
        initiated: true,
        emailConfigured: false,
        emailSent: false,
        message:
          "Password recovery token support is enabled, but automated email delivery is not configured on this server. No email was sent; an administrator must configure RESEND_API_KEY and EMAIL_FROM.",
      });
      return;
    }

    res.json({
      initiated: true,
      emailConfigured: true,
      emailSent,
      message: emailSent
        ? "If an active account matches that email address, a password reset link has been sent."
        : "Email delivery is configured but could not dispatch the reset message right now.",
    });
  });

  // Password reset confirmation
  router.post("/auth/reset-password", (req: Request, res: Response) => {
    const parsed = ResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const result = authStore.consumePasswordResetToken(parsed.data.token, parsed.data.newPassword);
    if (!result.ok) {
      res.status(400).json({
        error:
          result.code === "expired_token"
            ? "This password reset link has expired. Request a new reset link."
            : "This password reset link is invalid or has already been used.",
        code: result.code,
      });
      return;
    }

    clearSessionCookie(res);
    authStore.recordAuditEvent({
      userId: result.userId,
      eventType: "PASSWORD_RESET_COMPLETED",
      ipAddress: getClientIp(req),
      outcome: "SUCCESS",
    });

    res.json({
      reset: true,
      message: "Your password has been updated. Sign in with your new password.",
    });
  });

  // Email verification
  router.post("/auth/verify-email", (req: Request, res: Response) => {
    const parsed = VerifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }

    const result = authStore.consumeEmailVerificationToken(parsed.data.token);
    if (!result.ok) {
      res.status(400).json({
        error:
          result.code === "expired_token"
            ? "This verification link has expired."
            : "This verification link is invalid or already used.",
        code: result.code,
      });
      return;
    }

    authStore.recordAuditEvent({
      userId: result.userId,
      eventType: "EMAIL_VERIFIED",
      ipAddress: getClientIp(req),
      outcome: "SUCCESS",
    });

    res.json({ verified: true, message: "Your email address is now verified." });
  });

  // Authenticated ADMIN MFA setup & enablement
  router.post("/auth/mfa/setup", requireAuth, requireRole("ADMIN"), (req: Request, res: Response) => {
    const user = req.auth!.user;
    const secret = generateTotpSecret();
    authStore.setUserMfa(user.id, false, secret);
    res.json({
      secret,
      otpauthUri: buildTotpUri(secret, user.email),
    });
  });

  router.post("/auth/mfa/enable", requireAuth, requireRole("ADMIN"), (req: Request, res: Response) => {
    const parsed = MfaCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const stored = authStore.findUserById(req.auth!.user.id);
    if (!stored || !stored.mfaSecret) {
      res.status(400).json({ error: "Initialize MFA setup first.", code: "mfa_not_initialized" });
      return;
    }
    if (!verifyTotpCode(stored.mfaSecret, parsed.data.code)) {
      res.status(400).json({ error: "Invalid authenticator code.", code: "invalid_mfa_code" });
      return;
    }
    authStore.setUserMfa(stored.id, true, stored.mfaSecret);
    authStore.recordAuditEvent({
      userId: stored.id,
      email: stored.email,
      role: stored.role,
      eventType: "ADMIN_MFA_ENABLED",
      ipAddress: getClientIp(req),
      outcome: "SUCCESS",
    });
    res.json({ mfaEnabled: true });
  });

  // Protected Role-Specific Portal Endpoints (server-enforced RBAC + per-patient ownership)
  router.get("/portal/patient/overview", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    res.json(patientPortalStore.getPatientOverview(req.auth!.user));
  });

  router.get("/portal/patient/cases/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const caseId = String(req.params.id || "").trim();
    if (!caseId) {
      res.status(400).json({ error: "Case ID is required.", code: "validation_error" });
      return;
    }
    const found = patientPortalStore.getCaseFileById(caseId);
    if (!found) {
      res.status(404).json({ error: "Medical case file not found.", code: "not_found" });
      return;
    }
    if (found.patientUserId !== req.auth!.user.id) {
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "PATIENT_CASE_CROSS_ACCESS_DENIED",
        ipAddress: getClientIp(req),
        outcome: "DENIED",
        detail: `Patient attempted to access foreign case ${caseId}`,
      });
      res.status(403).json({
        error: "Access denied. You do not have permission to view another patient's medical case.",
        code: "forbidden_ownership",
      });
      return;
    }
    res.json({ caseFile: found });
  });

  router.put("/portal/patient/profile", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = PatientProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientPortalStore.upsertProfile(req.auth!.user.id, parsed.data);
    patientPortalStore.addJourneyEvent({
      patientUserId: req.auth!.user.id,
      eventType: "PROFILE_UPDATED",
      title: "Patient profile updated",
      description: "Saved patient preferences and coordination details.",
      statusTone: "teal",
    });
    res.json(patientPortalStore.getPatientOverview(req.auth!.user));
  });

  function sendOwnedProfilePayload(req: Request, res: Response, statusCode = 200) {
    const refreshedUser = authStore.findUserById(req.auth!.user.id);
    if (!refreshedUser) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } =
      refreshedUser;
    res.status(statusCode).json(patientProfileStore.getWorkspaceProfile(pub));
  }

  function handleOwnedRecordError(req: Request, res: Response, err: unknown): void {
    if (err instanceof RecordAccessError) {
      if (err.code === "forbidden_ownership") {
        authStore.recordAuditEvent({
          userId: req.auth!.user.id,
          email: req.auth!.user.email,
          role: req.auth!.user.role,
          eventType: "PATIENT_RECORD_CROSS_ACCESS_DENIED",
          ipAddress: getClientIp(req),
          outcome: "DENIED",
        });
      }
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    res.status(500).json({ error: "Unable to process patient profile request." });
  }

  router.get("/portal/patient/profile", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    sendOwnedProfilePayload(req, res);
  });

  router.put("/portal/patient/profile/personal", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = PersonalInfoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientProfileStore.updatePersonalInformation(req.auth!.user.id, parsed.data);
    patientPortalStore.addJourneyEvent({
      patientUserId: req.auth!.user.id,
      eventType: "PROFILE_PERSONAL_SAVED",
      title: "Personal information updated",
      description: "Saved patient identity and residence details.",
      statusTone: "teal",
    });
    sendOwnedProfilePayload(req, res);
  });

  router.put("/portal/patient/profile/contact", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ContactInfoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientProfileStore.updateContactInformation(req.auth!.user.id, parsed.data);
    sendOwnedProfilePayload(req, res);
  });

  router.put("/portal/patient/profile/communication", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CommunicationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientProfileStore.updateCommunicationPreferences(req.auth!.user.id, parsed.data);
    sendOwnedProfilePayload(req, res);
  });

  router.put("/portal/patient/profile/medical-status", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = MedicalStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientProfileStore.setMedicalBackgroundStatus(req.auth!.user.id, parsed.data);
    sendOwnedProfilePayload(req, res);
  });

  router.post("/portal/patient/emergency-contacts", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = EmergencyContactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addEmergencyContact(req.auth!.user.id, parsed.data);
    patientPortalStore.addJourneyEvent({
      patientUserId: req.auth!.user.id,
      eventType: "EMERGENCY_CONTACT_ADDED",
      title: "Emergency contact saved",
      description: "Saved patient coordination emergency contact.",
      statusTone: "teal",
    });
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/emergency-contacts/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = EmergencyContactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateEmergencyContact(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/emergency-contacts/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteEmergencyContact(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/allergies", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = AllergySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addAllergy(req.auth!.user.id, parsed.data);
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/allergies/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = AllergySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateAllergy(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/allergies/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteAllergy(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/medications", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = MedicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addMedication(req.auth!.user.id, parsed.data);
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/medications/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = MedicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateMedication(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/medications/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteMedication(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/conditions", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ConditionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addCondition(req.auth!.user.id, parsed.data);
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/conditions/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ConditionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateCondition(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/conditions/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteCondition(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/medical-history", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = MedicalHistorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addMedicalHistory(req.auth!.user.id, parsed.data);
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/medical-history/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = MedicalHistorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateMedicalHistory(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/medical-history/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteMedicalHistory(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/treatment-interests", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = TreatmentInterestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const created = patientProfileStore.addTreatmentInterest(req.auth!.user.id, parsed.data);
    res.status(201).json({
      record: created,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.put("/portal/patient/treatment-interests/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = TreatmentInterestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientProfileStore.updateTreatmentInterest(req.auth!.user.id, String(req.params.id), parsed.data);
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/treatment-interests/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientProfileStore.deleteTreatmentInterest(req.auth!.user.id, String(req.params.id));
      sendOwnedProfilePayload(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.get("/portal/patient/consents", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const history = patientProfileStore.listConsents(req.auth!.user.id);
    res.json({ history });
  });

  router.post("/portal/patient/consents", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ConsentDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const record = patientProfileStore.recordConsentDecision(req.auth!.user.id, parsed.data);
    authStore.recordAuditEvent({
      userId: req.auth!.user.id,
      email: req.auth!.user.email,
      role: req.auth!.user.role,
      eventType: `CONSENT_${parsed.data.consentType}_${parsed.data.granted ? "GRANTED" : "WITHDRAWN"}`,
      ipAddress: getClientIp(req),
      outcome: "SUCCESS",
    });
    res.status(201).json({
      record,
      profile: patientProfileStore.getWorkspaceProfile(authStore.findUserById(req.auth!.user.id)!),
    });
  });

  router.post("/portal/patient/onboarding", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = OnboardingProgressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientProfileStore.updateOnboardingProgress(req.auth!.user.id, parsed.data);
    if (parsed.data.complete) {
      patientPortalStore.addJourneyEvent({
        patientUserId: req.auth!.user.id,
        eventType: "ONBOARDING_COMPLETED",
        title: "Patient onboarding completed",
        description: "Initial profile, background, and privacy preferences saved.",
        statusTone: "teal",
      });
    }
    sendOwnedProfilePayload(req, res);
  });

  // =========================================================================
  // Medical Documents Management Centre (Authenticated Patient Ownership Only)
  // =========================================================================

  router.get("/portal/patient/documents", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const uploadDateFrom =
      typeof req.query.uploadDateFrom === "string" ? req.query.uploadDateFrom : undefined;
    const uploadDateTo =
      typeof req.query.uploadDateTo === "string" ? req.query.uploadDateTo : undefined;
    const sortParam = String(req.query.sort || "newest");
    const sort = sortParam === "oldest" || sortParam === "name" ? sortParam : "newest";

    const documents = medicalDocumentStore.listDocuments(req.auth!.user.id, {
      q,
      category,
      uploadDateFrom,
      uploadDateTo,
      sort,
    });

    res.json({
      documents,
      categories: MEDICAL_DOCUMENT_CATEGORIES,
      maxFileSizeBytes: maxDocumentFileSizeBytes,
      storageInfo: documentStorage.describe(),
    });
  });

  router.post(
    "/portal/patient/documents",
    requireAuth,
    requireRole("PATIENT"),
    (req: Request, res: Response, next: NextFunction) => {
      uploadDocumentsMiddleware.array("files", 10)(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            const mb = Math.round(maxDocumentFileSizeBytes / (1024 * 1024));
            res.status(400).json({
              error: `One or more files exceed the ${mb} MB maximum size limit.`,
              code: "file_too_large",
            });
            return;
          }
          res.status(400).json({
            error: err.message || "Invalid multipart document upload.",
            code: "validation_error",
          });
          return;
        }
        if (err) {
          res.status(400).json({ error: "Unable to parse uploaded files.", code: "validation_error" });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      if (files.length === 0) {
        res.status(400).json({ error: "Select at least one document file to upload.", code: "validation_error" });
        return;
      }

      let rawMetadataList: unknown[] = [];
      if (typeof req.body?.itemsMetadata === "string" && req.body.itemsMetadata.trim()) {
        try {
          const parsedJson = JSON.parse(req.body.itemsMetadata);
          if (Array.isArray(parsedJson)) rawMetadataList = parsedJson;
        } catch {
          res.status(400).json({ error: "Invalid document metadata payload.", code: "validation_error" });
          return;
        }
      }

      // 1. Validate every file and metadata entry upfront before storing binaries
      const prepared: Array<{
        file: Express.Multer.File;
        validated: ReturnType<typeof validateUploadedMedicalFile>;
        meta: z.infer<typeof DocumentMetadataItemSchema>;
        storageKey: string;
      }> = [];

      try {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const validated = validateUploadedMedicalFile({
            originalName: file.originalname,
            mimeType: file.mimetype,
            buffer: file.buffer,
            maxFileSizeBytes: maxDocumentFileSizeBytes,
          });
          const fallbackMeta = {
            documentName: validated.safeOriginalName.replace(/\.[^.]+$/, "") || validated.safeOriginalName,
            category: "Other Documents",
          };
          const parsedMeta = DocumentMetadataItemSchema.safeParse(rawMetadataList[i] ?? fallbackMeta);
          if (!parsedMeta.success) {
            res.status(400).json({ error: formatZodError(parsedMeta.error), code: "validation_error" });
            return;
          }
          prepared.push({
            file,
            validated,
            meta: parsedMeta.data,
            storageKey: medicalDocumentStore.generateStorageKey(
              req.auth!.user.id,
              validated.safeExt,
            ),
          });
        }
      } catch (err) {
        if (err instanceof DocumentValidationError) {
          res.status(400).json({ error: err.message, code: err.code });
          return;
        }
        res.status(400).json({ error: "Invalid file upload.", code: "validation_error" });
        return;
      }

      // 2. Persist binaries in private storage first (clean rollback if any write or DB step fails)
      const storedKeys: string[] = [];
      const createdDocs = [];
      const storageInfo = documentStorage.describe();

      try {
        for (const item of prepared) {
          await documentStorage.putObject({
            storageKey: item.storageKey,
            buffer: item.file.buffer,
            contentType: item.validated.canonicalMimeType,
          });
          storedKeys.push(item.storageKey);
        }

        for (const item of prepared) {
          const doc = medicalDocumentStore.createDocument({
            patientId: req.auth!.user.id,
            documentName: item.meta.documentName,
            originalFileName: item.validated.safeOriginalName,
            storageKey: item.storageKey,
            storageProvider: storageInfo.providerKey,
            mimeType: item.validated.canonicalMimeType,
            fileSize: item.file.buffer.length,
            category: item.meta.category,
            documentDate: item.meta.documentDate || null,
            sourceOrganisation: item.meta.sourceOrganisation || null,
            description: item.meta.description || null,
            sha256Checksum: item.validated.sha256,
            processingStatus: "NOT_PROCESSED",
          });
          createdDocs.push(doc);

          authStore.recordAuditEvent({
            userId: req.auth!.user.id,
            email: req.auth!.user.email,
            role: req.auth!.user.role,
            eventType: "DOCUMENT_UPLOADED",
            ipAddress: getClientIp(req),
            outcome: "SUCCESS",
            detail: `docId=${doc.id} category=${doc.category} size=${doc.fileSize}`,
          });
        }

        patientPortalStore.addJourneyEvent({
          patientUserId: req.auth!.user.id,
          eventType: "DOCUMENT_UPLOADED",
          title:
            createdDocs.length === 1
              ? "Medical document uploaded"
              : `${createdDocs.length} medical documents uploaded`,
          description: "Stored securely in private patient document storage.",
          statusTone: "teal",
        });

        res.status(201).json({
          uploaded: createdDocs,
          documents: medicalDocumentStore.listDocuments(req.auth!.user.id),
          storageInfo,
        });
      } catch (err) {
        // Roll back any binaries written before failure
        await Promise.all(
          storedKeys.map((k) => documentStorage.deleteObject(k).catch(() => undefined)),
        );
        const status = err instanceof StorageUnavailableError ? err.statusCode : 500;
        const message =
          err instanceof StorageUnavailableError
            ? err.message
            : "Failed to store medical document safely.";
        res.status(status).json({ error: message, code: "storage_unavailable" });
      }
    },
  );

  router.patch("/portal/patient/documents/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = DocumentMetadataItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const updated = medicalDocumentStore.updateDocumentMetadata(
        String(req.params.id),
        req.auth!.user.id,
        parsed.data,
      );
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "DOCUMENT_UPDATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `docId=${updated.id}`,
      });
      res.json({
        document: updated,
        documents: medicalDocumentStore.listDocuments(req.auth!.user.id),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post(
    "/portal/patient/documents/:id/access-token",
    requireAuth,
    requireRole("PATIENT"),
    (req: Request, res: Response) => {
      const parsed = DocumentAccessTokenSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
        return;
      }
      try {
        const doc = medicalDocumentStore.getOwnedDocument(String(req.params.id), req.auth!.user.id);
        const issued = medicalDocumentStore.issueAccessToken({
          docId: doc.id,
          patientId: req.auth!.user.id,
          disposition: parsed.data.disposition,
        });
        res.json({
          token: issued.token,
          expiresAt: issued.expiresAt,
          url: `/api/portal/patient/documents/${encodeURIComponent(doc.id)}/content?token=${encodeURIComponent(issued.token)}`,
        });
      } catch (err) {
        handleOwnedRecordError(req, res, err);
      }
    },
  );

  router.get(
    "/portal/patient/documents/:id/content",
    requireAuth,
    requireRole("PATIENT"),
    async (req: Request, res: Response) => {
      try {
        const doc = medicalDocumentStore.getOwnedDocument(String(req.params.id), req.auth!.user.id);
        let disposition: "inline" | "attachment" =
          req.query.disposition === "attachment" ? "attachment" : "inline";

        if (typeof req.query.token === "string" && req.query.token.trim()) {
          const verified = medicalDocumentStore.verifyAccessToken(
            req.query.token.trim(),
            doc.id,
            req.auth!.user.id,
          );
          if (!verified) {
            res.status(403).json({
              error: "Document retrieval link expired or invalid.",
              code: "invalid_document_token",
            });
            return;
          }
          disposition = verified.disposition;
        }

        if (!doc.storageKey) {
          res.status(404).json({ error: "Document binary is not stored for this record.", code: "not_found" });
          return;
        }

        const buffer = await documentStorage.getObjectBuffer(doc.storageKey);
        authStore.recordAuditEvent({
          userId: req.auth!.user.id,
          email: req.auth!.user.email,
          role: req.auth!.user.role,
          eventType: disposition === "attachment" ? "DOCUMENT_DOWNLOADED" : "DOCUMENT_PREVIEWED",
          ipAddress: getClientIp(req),
          outcome: "SUCCESS",
          detail: `docId=${doc.id}`,
        });

        res.setHeader("Content-Type", doc.mimeType);
        res.setHeader("Content-Length", String(buffer.length));
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader(
          "Content-Disposition",
          `${disposition}; filename="${doc.originalFileName.replace(/"/g, "")}"`,
        );
        res.send(buffer);
      } catch (err) {
        if (err instanceof StorageUnavailableError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        handleOwnedRecordError(req, res, err);
      }
    },
  );

  router.delete(
    "/portal/patient/documents/:id",
    requireAuth,
    requireRole("PATIENT"),
    async (req: Request, res: Response) => {
      try {
        const owned = medicalDocumentStore.getOwnedDocument(String(req.params.id), req.auth!.user.id);
        if (owned.storageKey) {
          await documentStorage.deleteObject(owned.storageKey);
        }
        medicalDocumentStore.deleteDocument(owned.id, req.auth!.user.id);
        authStore.recordAuditEvent({
          userId: req.auth!.user.id,
          email: req.auth!.user.email,
          role: req.auth!.user.role,
          eventType: "DOCUMENT_DELETED",
          ipAddress: getClientIp(req),
          outcome: "SUCCESS",
          detail: `docId=${owned.id}`,
        });
        res.json({
          deletedId: owned.id,
          documents: medicalDocumentStore.listDocuments(req.auth!.user.id),
        });
      } catch (err) {
        if (err instanceof StorageUnavailableError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        handleOwnedRecordError(req, res, err);
      }
    },
  );

  // =========================================================================
  // Medical Case File, Timeline, Confirmation & Consent-Based Sharing Routes
  // =========================================================================

  function sendOwnedCaseWorkspace(req: Request, res: Response, statusCode = 200) {
    const user = authStore.findUserById(req.auth!.user.id);
    if (!user) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    const { passwordHash: _ph, mfaSecret: _ms, acceptedTermsAt: _at, updatedAt: _ua, ...pub } = user;
    res.status(statusCode).json({
      ...medicalCaseStore.getCaseWorkspace(pub),
      timelineEventTypes: CASE_TIMELINE_EVENT_TYPES,
    });
  }

  router.get("/portal/patient/case-file", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    sendOwnedCaseWorkspace(req, res);
  });

  router.post("/portal/patient/case-file/entries", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CaseEntryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const entry = medicalCaseStore.addCaseEntry(req.auth!.user.id, parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_ENTRY_CREATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `entryId=${entry.id} kind=${entry.entryKind}`,
      });
      res.status(201).json({
        entry,
        workspace: medicalCaseStore.getCaseWorkspace(req.auth!.user),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.patch("/portal/patient/case-file/entries/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CaseEntryPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const entry = medicalCaseStore.updateCaseEntry(
        String(req.params.id),
        req.auth!.user.id,
        parsed.data,
      );
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_ENTRY_UPDATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `entryId=${entry.id}`,
      });
      sendOwnedCaseWorkspace(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/case-file/entries/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      medicalCaseStore.deleteCaseEntry(String(req.params.id), req.auth!.user.id);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_ENTRY_DELETED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `entryId=${String(req.params.id)}`,
      });
      sendOwnedCaseWorkspace(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/case-file/confirmations", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CaseConfirmationActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      medicalCaseStore.recordConfirmationAction(req.auth!.user.id, parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: `CASE_${parsed.data.action}`,
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `section=${parsed.data.targetSection}`,
      });
      sendOwnedCaseWorkspace(req, res, 201);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.put("/portal/patient/case-file/treatment-notes", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CaseTreatmentNotesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    medicalCaseStore.saveTreatmentNotes(req.auth!.user.id, parsed.data);
    sendOwnedCaseWorkspace(req, res);
  });

  router.post("/portal/patient/case-file/generate-summary", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      const summary = medicalCaseStore.generateAndSaveStructuredSummary(req.auth!.user);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_SUMMARY_GENERATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
      });
      res.status(201).json({
        summary,
        workspace: medicalCaseStore.getCaseWorkspace(req.auth!.user),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/case-file/submit-for-review", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      medicalCaseStore.submitPatientConfirmationForReview(req.auth!.user.id);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_SUBMITTED_FOR_HUMAN_REVIEW",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
      });
      sendOwnedCaseWorkspace(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/case-file/sharing-grants", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = CaseSharingGrantCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const grant = medicalCaseStore.createSharingGrant(req.auth!.user.id, parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_SHARING_CONSENT_GRANTED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `grantId=${grant.id} hospital=${grant.hospitalName} docs=${grant.sharedDocumentIds.length}`,
      });
      res.status(201).json({
        grant,
        workspace: medicalCaseStore.getCaseWorkspace(req.auth!.user),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/case-file/sharing-grants/:id/revoke", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      const grant = medicalCaseStore.revokeSharingGrant(String(req.params.id), req.auth!.user.id);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "CASE_SHARING_CONSENT_REVOKED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `grantId=${grant.id}`,
      });
      sendOwnedCaseWorkspace(req, res);
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  // Patient-scoped Hospital Shortlist endpoints (completely separate from public hospital DB & consent sharing)
  router.get("/portal/patient/hospital-shortlist", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    res.json({
      items: patientShortlistStore.listShortlist(req.auth!.user.id),
    });
  });

  router.post("/portal/patient/hospital-shortlist", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ShortlistSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const item = patientShortlistStore.saveToShortlist(req.auth!.user.id, parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "PATIENT_HOSPITAL_SHORTLISTED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `shortlistId=${item.id} hospitalId=${item.hospitalId}`,
      });
      res.status(201).json({
        item,
        items: patientShortlistStore.listShortlist(req.auth!.user.id),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.patch("/portal/patient/hospital-shortlist/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = ShortlistNotePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const item = patientShortlistStore.updateNotes(
        String(req.params.id),
        req.auth!.user.id,
        parsed.data.patientNotes ?? null,
      );
      res.json({
        item,
        items: patientShortlistStore.listShortlist(req.auth!.user.id),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.delete("/portal/patient/hospital-shortlist/:id", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    try {
      patientShortlistStore.removeFromShortlist(String(req.params.id), req.auth!.user.id);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "PATIENT_HOSPITAL_SHORTLIST_REMOVED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `shortlistId=${String(req.params.id)}`,
      });
      res.json({
        removed: true,
        items: patientShortlistStore.listShortlist(req.auth!.user.id),
      });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  // Patient-scoped Quotation Request & Hospital Quotations Management endpoints
  router.get("/portal/patient/quotations", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    res.json(patientQuotationStore.getQuotationWorkspace(req.auth!.user));
  });

  router.post("/portal/patient/quotation-requests", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = QuotationRequestCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const createdRequest = patientQuotationStore.createQuotationRequest(req.auth!.user.id, parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "QUOTATION_REQUEST_CREATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `requestId=${createdRequest.id} hospitals=${createdRequest.hospitals.length} docs=${createdRequest.sharedDocumentIds.length}`,
      });
      res.status(201).json({
        request: createdRequest,
        workspace: patientQuotationStore.getQuotationWorkspace(req.auth!.user),
      });
    } catch (err) {
      if (err instanceof QuotationValidationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.patch("/portal/patient/quotations/:id/review", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = QuotationReviewPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const updated = patientQuotationStore.updateQuotationReview(
        String(req.params.id),
        req.auth!.user.id,
        parsed.data,
      );
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "QUOTATION_REVIEW_UPDATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `quotationId=${updated.id}`,
      });
      res.json({
        quotation: updated,
        workspace: patientQuotationStore.getQuotationWorkspace(req.auth!.user),
      });
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  });

  router.post("/portal/patient/quotations/:id/decision", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = QuotationDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const decided = patientQuotationStore.decideQuotation(
        String(req.params.id),
        req.auth!.user.id,
        parsed.data,
      );
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: `QUOTATION_${parsed.data.decision}`,
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `quotationId=${decided.id}`,
      });
      res.json({
        quotation: decided,
        workspace: patientQuotationStore.getQuotationWorkspace(req.auth!.user),
      });
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  });

  router.get("/portal/patient/quotations/:id/download", requireAuth, requireRole("PATIENT"), async (req: Request, res: Response) => {
    try {
      const quotation = patientQuotationStore.getOwnedQuotation(
        String(req.params.id),
        req.auth!.user.id,
      );

      if (quotation.sourceDocumentId) {
        const doc = medicalDocumentStore.getOwnedDocument(
          quotation.sourceDocumentId,
          req.auth!.user.id,
        );
        if (doc.storageKey) {
          const buffer = await documentStorage.getObjectBuffer(doc.storageKey);
          authStore.recordAuditEvent({
            userId: req.auth!.user.id,
            email: req.auth!.user.email,
            role: req.auth!.user.role,
            eventType: "QUOTATION_DOCUMENT_DOWNLOADED",
            ipAddress: getClientIp(req),
            outcome: "SUCCESS",
            detail: `quotationId=${quotation.id} docId=${doc.id}`,
          });
          res.setHeader("Content-Type", doc.mimeType);
          res.setHeader("Content-Length", String(buffer.length));
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Cache-Control", "private, no-store");
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="${doc.originalFileName.replace(/"/g, "")}"`,
          );
          res.send(buffer);
          return;
        }
      }

      const textSummary = patientQuotationStore.buildTextQuotationSummary(quotation);
      const buf = Buffer.from(textSummary, "utf8");
      const safeRef = quotation.quotationReference.replace(/[^A-Za-z0-9_-]/g, "_");
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "QUOTATION_SUMMARY_DOWNLOADED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `quotationId=${quotation.id}`,
      });
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="CareGo_Quotation_${safeRef}.txt"`,
      );
      res.send(buf);
    } catch (err) {
      if (err instanceof StorageUnavailableError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  // Authorised Hospital / Admin ingestion of genuine received quotations (strictly blocked for PATIENT)
  const ingestQuotationHandler = (actorPrefix: string) => (req: Request, res: Response) => {
    const parsed = AdminHospitalQuotationIngestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const created = patientQuotationStore.recordReceivedQuotation({
        ...parsed.data,
        actorLabel: `${actorPrefix}: ${req.auth!.user.fullName}`,
      });
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "HOSPITAL_QUOTATION_RECORDED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `quotationId=${created.id} patientId=${parsed.data.patientUserId}`,
      });
      res.status(201).json({ quotation: created });
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  };

  router.post("/portal/admin/quotations", requireAuth, requireRole("ADMIN"), ingestQuotationHandler("CareGo Coordinator"));
  router.post("/portal/hospital/quotations", requireAuth, requireRole("HOSPITAL"), ingestQuotationHandler("Hospital Coordinator"));

  const updateTrackingHandler = (actorPrefix: string) => (req: Request, res: Response) => {
    const parsed = RequestHospitalTrackingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      patientQuotationStore.updateRequestHospitalTracking(
        String(req.params.requestHospitalId),
        parsed.data.patientUserId,
        {
          transmissionStatus: parsed.data.transmissionStatus,
          note: parsed.data.note,
          actorLabel: `${actorPrefix}: ${req.auth!.user.fullName}`,
        },
      );
      res.json({ updated: true });
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  };

  router.patch("/portal/admin/quotation-requests/hospitals/:requestHospitalId/tracking", requireAuth, requireRole("ADMIN"), updateTrackingHandler("CareGo Coordinator"));
  router.patch("/portal/hospital/quotation-requests/hospitals/:requestHospitalId/tracking", requireAuth, requireRole("HOSPITAL"), updateTrackingHandler("Hospital Coordinator"));

  // Patient Treatment Journey endpoints (real derived state, zero client milestone completion forgery)
  router.get("/portal/patient/journey", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    res.json(patientJourneyStore.getJourneyWorkspace(req.auth!.user));
  });

  router.post("/portal/patient/journey/enquiry", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = JourneyEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientJourneyStore.recordInitialEnquiry(req.auth!.user.id, parsed.data);
    res.status(201).json(patientJourneyStore.getJourneyWorkspace(req.auth!.user));
  });

  router.put("/portal/patient/journey/travel", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = JourneyTravelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    patientJourneyStore.saveTravelCoordination(req.auth!.user.id, parsed.data);
    res.json(patientJourneyStore.getJourneyWorkspace(req.auth!.user));
  });

  router.post("/portal/patient/journey/appointments", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = JourneyAppointmentRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    const appt = patientJourneyStore.requestConsultationAppointment(req.auth!.user.id, parsed.data);
    res.status(201).json({
      appointment: appt,
      workspace: patientJourneyStore.getJourneyWorkspace(req.auth!.user),
    });
  });

  router.post("/portal/patient/journey/follow-up", requireAuth, requireRole("PATIENT"), (req: Request, res: Response) => {
    const parsed = JourneyFollowUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const entry = patientJourneyStore.addFollowUpUpdate(req.auth!.user.id, parsed.data);
      res.status(201).json({
        update: entry,
        workspace: patientJourneyStore.getJourneyWorkspace(req.auth!.user),
      });
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  });

  const decideAppointmentHandler = (actorPrefix: string) => (req: Request, res: Response) => {
    const parsed = AppointmentDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const updated = patientJourneyStore.decideAppointmentStatus(
        String(req.params.id),
        parsed.data.status,
        `${actorPrefix}: ${req.auth!.user.fullName}`,
      );
      res.json(updated);
    } catch (err) {
      handleOwnedRecordError(req, res, err);
    }
  };

  router.patch("/portal/admin/appointments/:id", requireAuth, requireRole("ADMIN"), decideAppointmentHandler("CareGo Coordinator"));
  router.patch("/portal/hospital/appointments/:id", requireAuth, requireRole("HOSPITAL"), decideAppointmentHandler("Hospital Coordinator"));

  // Authorised CareGo Reviewer endpoint (Admin role strictly enforced; blocked for PATIENT)
  router.post("/portal/admin/case-files/:caseId/review", requireAuth, requireRole("ADMIN"), (req: Request, res: Response) => {
    const parsed = AdminCaseReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
      return;
    }
    try {
      const result = medicalCaseStore.recordAuthorisedHumanReview(String(req.params.caseId), parsed.data);
      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: req.auth!.user.role,
        eventType: "ADMIN_CASE_HUMAN_REVIEW_COMPLETED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `caseId=${String(req.params.caseId)} patientId=${result.patientUserId}`,
      });
      res.json({ reviewed: true, caseId: String(req.params.caseId) });
    } catch (err) {
      if (err instanceof DuplicateShortlistError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleOwnedRecordError(req, res, err);
    }
  });

  router.get("/portal/hospital/overview", requireAuth, requireRole("HOSPITAL"), (req: Request, res: Response) => {
    res.json({
      authorizedRole: "HOSPITAL",
      user: req.auth!.user,
    });
  });

  router.get("/portal/admin/overview", requireAuth, requireRole("ADMIN"), (req: Request, res: Response) => {
    const roleCounts = authStore.countUsersByRole();
    const pendingHospitalRequests = authStore.listHospitalAccessRequests();
    const auditLogs = authStore.listRecentAuditLogs(25);
    res.json({
      authorizedRole: "ADMIN",
      user: req.auth!.user,
      roleCounts,
      hospitalRequests: pendingHospitalRequests,
      auditLogs,
    });
  });

  router.post(
    "/portal/admin/hospital-requests/:id/decision",
    requireAuth,
    requireRole("ADMIN"),
    async (req: Request, res: Response) => {
      const requestId = String(req.params.id || "").trim();
      if (!requestId) {
        res.status(400).json({ error: "Request id is required.", code: "validation_error" });
        return;
      }

      const parsed = HospitalDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
        return;
      }

      try {
        const result = authStore.decideHospitalAccessRequest({
          requestId,
          adminUserId: req.auth!.user.id,
          decision: parsed.data.decision,
          reviewNote: parsed.data.reviewNote,
        });

        let resetDispatch = { configured: emailService.isConfigured(), sent: false };
        if (result.provisionedUser && result.resetToken) {
          deps.onTokenIssued?.({
            type: "hospital_setup",
            email: result.provisionedUser.email,
            token: result.resetToken,
          });
          const resetUrl = `${config.appBaseUrl}/reset-password?token=${encodeURIComponent(result.resetToken)}`;
          resetDispatch = await emailService.sendPasswordResetEmail({
            to: result.provisionedUser.email,
            fullName: result.provisionedUser.fullName,
            resetUrl,
          });
        }

        authStore.recordAuditEvent({
          userId: req.auth!.user.id,
          email: req.auth!.user.email,
          role: "ADMIN",
          eventType: `HOSPITAL_REQUEST_${parsed.data.decision}`,
          ipAddress: getClientIp(req),
          outcome: "SUCCESS",
          detail: `Request ${requestId}`,
        });

        res.json({
          request: result.request,
          provisionedUser: result.provisionedUser,
          setupEmailSent: resetDispatch.sent,
          emailConfigured: resetDispatch.configured,
        });
      } catch (err) {
        res.status(404).json({
          error: err instanceof Error ? err.message : "Hospital access request not found.",
          code: "not_found",
        });
      }
    },
  );

  router.post(
    "/portal/admin/invitations",
    requireAuth,
    requireRole("ADMIN"),
    async (req: Request, res: Response) => {
      const parsed = AdminInviteSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error), code: "validation_error" });
        return;
      }

      if (authStore.findUserByEmail(parsed.data.email)) {
        res.status(409).json({ error: "An account for this email already exists.", code: "email_exists" });
        return;
      }

      const invite = authStore.createAdminInvitation({
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        invitedByUserId: req.auth!.user.id,
      });

      deps.onTokenIssued?.({
        type: "admin_invite",
        email: invite.email,
        token: invite.rawToken,
      });

      const inviteUrl = `${config.appBaseUrl}/admin/accept-invite?token=${encodeURIComponent(invite.rawToken)}`;
      const dispatch = await emailService.sendAdminInviteEmail({
        to: invite.email,
        fullName: parsed.data.fullName,
        inviteUrl,
      });

      authStore.recordAuditEvent({
        userId: req.auth!.user.id,
        email: req.auth!.user.email,
        role: "ADMIN",
        eventType: "ADMIN_INVITE_CREATED",
        ipAddress: getClientIp(req),
        outcome: "SUCCESS",
        detail: `Invited ${invite.email}`,
      });

      res.status(201).json({
        invited: true,
        invitation: {
          id: invite.id,
          email: invite.email,
          expiresAt: invite.expiresAt,
        },
        emailConfigured: dispatch.configured,
        emailSent: dispatch.sent,
      });
    },
  );

  return { router, authStore, requireAuth, requireRole };
}
