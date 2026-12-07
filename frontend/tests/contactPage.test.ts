import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CONTACT_CHANNEL_CONFIG,
  ENQUIRY_TYPE_OPTIONS,
  PROTOTYPE_ENQUIRIES_STORAGE_KEY,
  contactFormContent,
  contactHeroContent,
  contactInfoPanelContent,
  getAvailablePreferredContactMethods,
  savePrototypeEnquiry,
  validateContactForm,
  type ContactFormValues,
  type StorageLike,
} from "../src/data/contactContent.ts";
import { WORLD_COUNTRIES, findCountry } from "../src/data/countries.ts";

describe("CareGo Contact Page — Form Validation, Channels & Prototype Submission", () => {
  it("contains accurate hero, right info panel topics, privacy, and emergency notices without fake contacts", () => {
    assert.equal(contactHeroContent.eyebrow, "CONTACT CAREGO");
    assert.equal(contactHeroContent.heading, "Let's start a conversation.");
    assert.equal(contactFormContent.heading, "Send us an enquiry");
    assert.equal(contactFormContent.submitLabel, "Submit Enquiry");
    assert.equal(
      contactFormContent.successHeading,
      "Thank you for contacting CareGo. Your enquiry has been recorded.",
    );

    const publicText = JSON.stringify({
      contactHeroContent,
      contactFormContent,
      contactInfoPanelContent,
    });
    assert.doesNotMatch(publicText, /prototype|demo|not connected to support|sent to our team/i);
    assert.equal(contactInfoPanelContent.heading, "How can we help?");
    assert.deepEqual(
      contactInfoPanelContent.sections.map((s) => s.label),
      ["TREATMENT ENQUIRIES", "HOSPITAL INFORMATION", "GENERAL SUPPORT"],
    );

    assert.equal(
      contactFormContent.belowFormNote,
      "Please do not include sensitive medical records, passwords or urgent medical information in this form.",
    );
    assert.equal(
      contactInfoPanelContent.privacyCopy,
      "This form is intended for general enquiries only. Please do not submit sensitive medical records or urgent medical information.",
    );
    assert.equal(
      contactInfoPanelContent.emergencyCopy,
      "CareGo is not an emergency medical service. If you are experiencing a medical emergency, contact your local emergency services or seek immediate medical attention.",
    );

    // Enquiry types exact
    assert.deepEqual([...ENQUIRY_TYPE_OPTIONS], [
      "General enquiry",
      "Treatment information",
      "Hospital information",
      "Estimated treatment costs",
      "Medical case coordination",
      "Partnership enquiry",
      "Other",
    ]);

    // WhatsApp must NOT appear when not configured; appears only if configured
    assert.equal(CONTACT_CHANNEL_CONFIG.isWhatsAppConfigured, false);
    assert.deepEqual(getAvailablePreferredContactMethods(), ["Email", "Phone"]);
    assert.deepEqual(
      getAvailablePreferredContactMethods({
        isEmailLiveConfigured: true,
        isPhoneLiveConfigured: true,
        isWhatsAppConfigured: true,
      }),
      ["Email", "Phone", "WhatsApp"],
    );
  });

  it("validates required fields, email format, phone digits, and saves prototype enquiries safely without losing values on error", () => {
    const emptyErrors = validateContactForm({
      fullName: "",
      email: "bad-email",
      country: "",
      dialCode: "+44",
      phoneNumber: "12",
      enquiryType: "",
      medicalInterest: "",
      preferredContact: "",
      message: "hi",
    });

    assert.ok(emptyErrors.fullName);
    assert.ok(emptyErrors.email);
    assert.ok(emptyErrors.country);
    assert.ok(emptyErrors.phoneNumber);
    assert.ok(emptyErrors.enquiryType);
    assert.ok(emptyErrors.message);

    // Calling codes populated on worldwide countries
    assert.equal(findCountry(WORLD_COUNTRIES, "India")?.dialCode, "+91");
    assert.equal(findCountry(WORLD_COUNTRIES, "United Kingdom")?.dialCode, "+44");
    assert.equal(findCountry(WORLD_COUNTRIES, "United Arab Emirates")?.dialCode, "+971");
    assert.equal(findCountry(WORLD_COUNTRIES, "United States")?.dialCode, "+1");

    const validValues: ContactFormValues = {
      fullName: "Amina Yusuf",
      email: "amina@example.com",
      country: "Nigeria",
      dialCode: "+234",
      phoneNumber: "8012345678",
      enquiryType: "Estimated treatment costs",
      medicalInterest: "Orthopaedics",
      preferredContact: "Email",
      message: "Looking for guidance on orthopaedic consultation steps and record preparation.",
    };
    assert.deepEqual(validateContactForm(validValues), {});

    // Storage failure throws cleanly so form preserves entered values
    assert.throws(() => savePrototypeEnquiry(validValues, null));

    // In-memory mock storage persists prototype submission cleanly
    const memory = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => {
        memory.set(k, v);
      },
    };
    const saved = savePrototypeEnquiry(validValues, storage);
    assert.equal(saved.deliveryMode, "local_prototype_only");
    assert.equal(saved.values.country, "Nigeria");
    const storedList = JSON.parse(memory.get(PROTOTYPE_ENQUIRIES_STORAGE_KEY)!);
    assert.equal(storedList.length, 1);
    assert.equal(storedList[0].enquiryId, saved.enquiryId);
  });
});
