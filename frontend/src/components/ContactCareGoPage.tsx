import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Globe,
  LoaderCircle,
  Phone,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Button } from "./ui";
import { SearchCombobox, type ComboboxOption } from "./SearchCombobox";
import { DepartmentIcon } from "./DepartmentIcon";
import { WORLD_COUNTRIES, findCountry } from "../data/countries";
import { SEED_DEPARTMENTS, SEED_TREATMENTS } from "../data/catalogueBootstrap";
import {
  ENQUIRY_TYPE_OPTIONS,
  contactFormContent,
  contactHeroContent,
  contactInfoPanelContent,
  getAvailablePreferredContactMethods,
  savePrototypeEnquiry,
  validateContactForm,
  type ContactFormErrors,
  type ContactFormValues,
  type StoredPrototypeEnquiry,
} from "../data/contactContent";

const INITIAL_FORM_VALUES: ContactFormValues = {
  fullName: "",
  email: "",
  country: "",
  dialCode: "+44",
  phoneNumber: "",
  enquiryType: "General enquiry",
  medicalInterest: "",
  preferredContact: "Email",
  message: "",
};

export function ContactCareGoPage() {
  const [values, setValues] = useState<ContactFormValues>(INITIAL_FORM_VALUES);
  const [errors, setErrors] = useState<ContactFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<StoredPrototypeEnquiry | null>(null);

  const preferredMethods = useMemo(() => getAvailablePreferredContactMethods(), []);

  const matchedCountry = useMemo(
    () => findCountry(WORLD_COUNTRIES, values.country),
    [values.country],
  );

  const countryOptions: ComboboxOption[] = useMemo(
    () =>
      WORLD_COUNTRIES.map((c) => ({
        value: c.countryName,
        prefix: c.flag,
        subtitle: c.dialCode ? `${c.cca2} · ${c.dialCode}` : `${c.cca2} · ${c.cca3}`,
        badge: c.dialCode || c.cca2,
        aliases: c.aliases,
      })),
    [],
  );

  const dialCodeOptions = useMemo(() => {
    const priority = ["GB", "US", "IN", "AE", "AU", "CA", "DE", "SG", "NG", "NP", "BD", "KE", "ZA"];
    return WORLD_COUNTRIES.filter((c) => Boolean(c.dialCode))
      .map((c) => ({
        code: c.dialCode,
        cca2: c.cca2,
        flag: c.flag,
        name: c.countryName,
      }))
      .sort((a, b) => {
        const ai = priority.indexOf(a.cca2);
        const bi = priority.indexOf(b.cca2);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
  }, []);

  const medicalInterestOptions: ComboboxOption[] = useMemo(() => {
    const deptOpts: ComboboxOption[] = SEED_DEPARTMENTS.map((d) => ({
      value: d.name,
      prefixNode: <DepartmentIcon iconName={d.iconName} size={15} />,
      subtitle: d.shortDescription,
      badge: "Department",
      aliases: [d.departmentId],
    }));

    const seen = new Set(deptOpts.map((d) => d.value.toLowerCase()));
    const treatmentOpts: ComboboxOption[] = [];
    for (const t of SEED_TREATMENTS) {
      if (seen.has(t.treatmentName.toLowerCase())) continue;
      seen.add(t.treatmentName.toLowerCase());
      treatmentOpts.push({
        value: t.treatmentName,
        subtitle: `${t.departmentName || ""} · ${t.category}`,
        badge: t.category,
        aliases: [...t.synonyms, t.departmentName || ""].filter(Boolean),
      });
    }

    return [...deptOpts, ...treatmentOpts];
  }, []);

  function updateField<K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (submitError) setSubmitError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    const validationErrors = validateContactForm(values);
    setErrors(validationErrors);
    setSubmitError(null);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 260));
      const record = savePrototypeEnquiry(values);
      setSubmittedRecord(record);
    } catch {
      setSubmitError(contactFormContent.failureMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleResetForNewEnquiry() {
    setValues(INITIAL_FORM_VALUES);
    setErrors({});
    setSubmitError(null);
    setSubmittedRecord(null);
  }

  return (
    <div className="contact-page">
      {/* 1. HERO SECTION */}
      <section className="contact-hero">
        <div className="contact-container">
          <span className="eyebrow">{contactHeroContent.eyebrow}</span>
          <h1>{contactHeroContent.heading}</h1>
          <p>{contactHeroContent.description}</p>
        </div>
      </section>

      {/* 2. MAIN TWO-COLUMN CONTACT SECTION */}
      <section className="contact-main-section">
        <div className="contact-container contact-layout">
          {/* LEFT COLUMN: ENQUIRY FORM */}
          <div className="contact-form-column">
            {submittedRecord ? (
              <div className="contact-success-card" role="status" aria-live="polite">
                <div className="contact-success-icon" aria-hidden="true">
                  <CheckCircle2 size={32} />
                </div>
                <h2>{contactFormContent.successHeading}</h2>
                <p>{contactFormContent.successBody}</p>

                <div className="contact-summary-box">
                  <div>
                    <small>Reference</small>
                    <strong>{submittedRecord.enquiryId}</strong>
                  </div>
                  <div>
                    <small>Country</small>
                    <strong>{submittedRecord.values.country}</strong>
                  </div>
                  <div>
                    <small>Enquiry type</small>
                    <strong>{submittedRecord.values.enquiryType}</strong>
                  </div>
                  {submittedRecord.values.medicalInterest && (
                    <div>
                      <small>Medical interest</small>
                      <strong>{submittedRecord.values.medicalInterest}</strong>
                    </div>
                  )}
                </div>

                <Button variant="secondary" onClick={handleResetForNewEnquiry}>
                  Submit another enquiry
                </Button>
              </div>
            ) : (
              <form className="contact-form-panel" onSubmit={handleSubmit} noValidate>
                <div className="contact-form-header">
                  <div>
                    <h2>{contactFormContent.heading}</h2>
                    <p>{contactFormContent.intro}</p>
                  </div>
                </div>

                {submitError && (
                  <div className="contact-submit-error" role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="contact-form-fields">
                  <div className="contact-two-col">
                    {/* A. Full name */}
                    <div className="contact-field-group">
                      <label htmlFor="contact-full-name">
                        Full name <span className="required-mark">*</span>
                      </label>
                      <input
                        id="contact-full-name"
                        name="fullName"
                        type="text"
                        required
                        value={values.fullName}
                        onChange={(e) => updateField("fullName", e.target.value)}
                        placeholder="Enter your full name"
                        aria-invalid={Boolean(errors.fullName)}
                        aria-describedby={errors.fullName ? "err-fullName" : undefined}
                      />
                      {errors.fullName && (
                        <small id="err-fullName" className="contact-field-error">
                          {errors.fullName}
                        </small>
                      )}
                    </div>

                    {/* B. Email address */}
                    <div className="contact-field-group">
                      <label htmlFor="contact-email">
                        Email address <span className="required-mark">*</span>
                      </label>
                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        required
                        value={values.email}
                        onChange={(e) => updateField("email", e.target.value)}
                        placeholder="you@example.com"
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? "err-email" : undefined}
                      />
                      {errors.email && (
                        <small id="err-email" className="contact-field-error">
                          {errors.email}
                        </small>
                      )}
                    </div>
                  </div>

                  <div className="contact-two-col">
                    {/* C. Country (required, searchable all countries) */}
                    <div className="contact-field-group">
                      <SearchCombobox
                        id="contact-country"
                        name="contact-country-lookup"
                        label="Country *"
                        value={values.country}
                        placeholder="Search any country (e.g. UK, UAE, Nigeria, Australia)"
                        options={countryOptions}
                        icon={<Globe size={17} />}
                        selectedPrefix={matchedCountry?.flag}
                        allowFreeText={false}
                        clearLabel="Clear country"
                        onChange={(val) => {
                          const found = findCountry(WORLD_COUNTRIES, val);
                          setValues((prev) => ({
                            ...prev,
                            country: val,
                            ...(found?.dialCode ? { dialCode: found.dialCode } : {}),
                          }));
                          setErrors((prev) => {
                            if (!prev.country) return prev;
                            const next = { ...prev };
                            delete next.country;
                            return next;
                          });
                        }}
                        onSelect={(val) => {
                          const found = findCountry(WORLD_COUNTRIES, val);
                          setValues((prev) => ({
                            ...prev,
                            country: found?.countryName || val,
                            ...(found?.dialCode ? { dialCode: found.dialCode } : {}),
                          }));
                          setErrors((prev) => {
                            if (!prev.country) return prev;
                            const next = { ...prev };
                            delete next.country;
                            return next;
                          });
                        }}
                      />
                      {errors.country && (
                        <small id="err-country" className="contact-field-error">
                          {errors.country}
                        </small>
                      )}
                    </div>

                    {/* D. Phone number (optional + calling code) */}
                    <div className="contact-field-group">
                      <label htmlFor="contact-phone-number">
                        Phone number <span className="optional-label">(optional)</span>
                      </label>
                      <div className="contact-phone-row">
                        <select
                          id="contact-dial-code"
                          name="dialCode"
                          aria-label="Country calling code"
                          value={values.dialCode}
                          onChange={(e) => updateField("dialCode", e.target.value)}
                          className="contact-dial-select"
                        >
                          {dialCodeOptions.map((item) => (
                            <option key={`${item.cca2}-${item.code}`} value={item.code}>
                              {item.flag} {item.code} ({item.cca2})
                            </option>
                          ))}
                        </select>
                        <input
                          id="contact-phone-number"
                          name="phoneNumber"
                          type="tel"
                          value={values.phoneNumber}
                          onChange={(e) => updateField("phoneNumber", e.target.value)}
                          placeholder="Phone number"
                          aria-invalid={Boolean(errors.phoneNumber)}
                          aria-describedby={errors.phoneNumber ? "err-phone" : undefined}
                        />
                      </div>
                      {errors.phoneNumber && (
                        <small id="err-phone" className="contact-field-error">
                          {errors.phoneNumber}
                        </small>
                      )}
                    </div>
                  </div>

                  <div className="contact-two-col">
                    {/* E. Enquiry type */}
                    <div className="contact-field-group">
                      <label htmlFor="contact-enquiry-type">
                        Enquiry type <span className="required-mark">*</span>
                      </label>
                      <select
                        id="contact-enquiry-type"
                        name="enquiryType"
                        required
                        value={values.enquiryType}
                        onChange={(e) => updateField("enquiryType", e.target.value)}
                        aria-invalid={Boolean(errors.enquiryType)}
                        aria-describedby={errors.enquiryType ? "err-enquiryType" : undefined}
                      >
                        {ENQUIRY_TYPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      {errors.enquiryType && (
                        <small id="err-enquiryType" className="contact-field-error">
                          {errors.enquiryType}
                        </small>
                      )}
                    </div>

                    {/* F. Medical department or treatment interest */}
                    <div className="contact-field-group">
                      <SearchCombobox
                        id="contact-medical-interest"
                        name="contact-interest-lookup"
                        label="Medical department or treatment interest (optional)"
                        value={values.medicalInterest}
                        placeholder="Search department/treatment or type custom..."
                        options={medicalInterestOptions}
                        icon={<Stethoscope size={17} />}
                        allowFreeText
                        emptyText="Custom entry allowed — you can continue typing your treatment or condition."
                        clearLabel="Clear medical interest"
                        onChange={(val) => updateField("medicalInterest", val)}
                        onSelect={(val) => updateField("medicalInterest", val)}
                      />
                    </div>
                  </div>

                  {/* G. Preferred contact method (WhatsApp omitted unless configured) */}
                  <div className="contact-field-group">
                    <span className="contact-group-label">
                      Preferred contact method <span className="optional-label">(optional)</span>
                    </span>
                    <div className="contact-method-pills" role="radiogroup" aria-label="Preferred contact method">
                      {preferredMethods.map((method) => {
                        const active = values.preferredContact === method;
                        return (
                          <button
                            key={method}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`contact-method-pill ${active ? "active" : ""}`}
                            onClick={() => updateField("preferredContact", method)}
                          >
                            {method}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* H. Message */}
                  <div className="contact-field-group">
                    <label htmlFor="contact-message">
                      Message <span className="required-mark">*</span>
                    </label>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={5}
                      required
                      value={values.message}
                      onChange={(e) => updateField("message", e.target.value)}
                      placeholder={contactFormContent.messagePlaceholder}
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? "err-message" : undefined}
                    />
                    {errors.message && (
                      <small id="err-message" className="contact-field-error">
                        {errors.message}
                      </small>
                    )}
                  </div>
                </div>

                <p className="contact-form-disclaimer">{contactFormContent.belowFormNote}</p>

                <div className="contact-submit-row">
                  <Button type="submit" disabled={isSubmitting} loading={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <LoaderCircle className="spin" size={16} />
                        {contactFormContent.submittingLabel}
                      </>
                    ) : (
                      contactFormContent.submitLabel
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* RIGHT COLUMN: CUSTOMER-FRIENDLY INFORMATION PANEL */}
          <aside className="contact-info-column" aria-label="How CareGo can help">
            <div className="contact-help-card">
              <h2>{contactInfoPanelContent.heading}</h2>
              <div className="contact-help-list">
                {contactInfoPanelContent.sections.map((section, idx) => {
                  const icons = [Stethoscope, Building2, Compass];
                  const Icon = icons[idx % icons.length];
                  return (
                    <div key={section.label} className="contact-help-item">
                      <span className="contact-help-icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <div>
                        <small>{section.label}</small>
                        <p>{section.description}</p>
                        <Link to={section.linkTo} className="contact-help-link">
                          {section.linkLabel} <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="contact-notice-box">
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>{contactInfoPanelContent.privacyTitle}</strong>
                <p>{contactInfoPanelContent.privacyCopy}</p>
              </div>
            </div>

            <div className="contact-notice-box emergency">
              <Phone size={18} aria-hidden="true" />
              <div>
                <strong>{contactInfoPanelContent.emergencyTitle}</strong>
                <p>{contactInfoPanelContent.emergencyCopy}</p>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
