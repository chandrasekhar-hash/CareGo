import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Compass,
  Edit3,
  HeartPulse,
  PhoneCall,
  Pill,
  Plus,
  ShieldAlert,
  Stethoscope,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "./ui";
import { WORLD_COUNTRIES } from "../data/countries";
import { SEED_DEPARTMENTS, SEED_TREATMENTS } from "../data/catalogueBootstrap";
import {
  addAllergy,
  addCondition,
  addEmergencyContact,
  addMedicalHistory,
  addMedication,
  addTreatmentInterest,
  deleteAllergy,
  deleteCondition,
  deleteEmergencyContact,
  deleteMedicalHistory,
  deleteMedication,
  deleteTreatmentInterest,
  saveMedicalStatus,
  updateAllergy,
  updateCondition,
  updateEmergencyContact,
  updateMedicalHistory,
  updateMedication,
  updateTreatmentInterest,
} from "../lib/patientProfileApi";
import type {
  EmergencyContactItem,
  MedicalBackgroundStatus,
  MedicalHistoryType,
  PatientAllergyItem,
  PatientConditionItem,
  PatientMedicalHistoryItem,
  PatientMedicationItem,
  PatientProfileWorkspace,
  PatientTreatmentInterestItem,
} from "../types/patientProfile";

const HISTORY_TYPES: MedicalHistoryType[] = [
  "General History",
  "Previous Surgery",
  "Hospitalisation",
  "Family History",
  "Other",
];

function StatusPillSelector({
  status,
  hasEntries,
  disabled,
  onSelectStatus,
}: {
  status: MedicalBackgroundStatus;
  hasEntries: boolean;
  disabled: boolean;
  onSelectStatus: (next: MedicalBackgroundStatus) => void;
}) {
  if (hasEntries) return null;
  return (
    <div className="med-status-pills" role="group" aria-label="Availability status">
      <button
        type="button"
        disabled={disabled}
        className={status === "NONE_KNOWN" ? "active" : ""}
        onClick={() => onSelectStatus(status === "NONE_KNOWN" ? "UNSET" : "NONE_KNOWN")}
      >
        None known
      </button>
      <button
        type="button"
        disabled={disabled}
        className={status === "NOT_SURE" ? "active" : ""}
        onClick={() => onSelectStatus(status === "NOT_SURE" ? "UNSET" : "NOT_SURE")}
      >
        Not sure
      </button>
    </div>
  );
}

export function EmergencyContactsEditor({
  contacts,
  onWorkspaceUpdated,
}: {
  contacts: EmergencyContactItem[];
  onWorkspaceUpdated: (next: PatientProfileWorkspace) => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [countryCode, setCountryCode] = useState("+1");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function openNew() {
    setEditingId(null);
    setFullName("");
    setRelationship("");
    setCountryCode("+1");
    setPhoneNumber("");
    setEmail("");
    setError("");
    setSuccess("");
    setFormOpen(true);
  }

  function openEdit(c: EmergencyContactItem) {
    setEditingId(c.id);
    setFullName(c.fullName);
    setRelationship(c.relationship);
    setCountryCode(c.countryCode);
    setPhoneNumber(c.phoneNumber);
    setEmail(c.email || "");
    setError("");
    setSuccess("");
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2 || !relationship.trim() || phoneNumber.trim().length < 4) {
      setError("Enter the contact person's full name, relationship, and valid phone number.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        fullName: fullName.trim(),
        relationship: relationship.trim(),
        countryCode: countryCode.trim() || "+1",
        phoneNumber: phoneNumber.trim(),
        email: email.trim() || null,
      };
      const updated = editingId
        ? await updateEmergencyContact(editingId, payload)
        : await addEmergencyContact(payload);
      onWorkspaceUpdated(updated);
      setFormOpen(false);
      setSuccess(editingId ? "Emergency contact updated." : "Emergency contact saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save emergency contact.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await deleteEmergencyContact(id);
      onWorkspaceUpdated(updated);
      setSuccess("Emergency contact removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove contact.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-crud-block">
      <div className="profile-privacy-note">
        <PhoneCall size={16} aria-hidden="true" />
        <span>
          Emergency contact information is used only for appropriate care coordination purposes and
          strictly according to your permissions.
        </span>
      </div>

      {contacts.length === 0 ? (
        <div className="profile-empty-note">Not provided. Add a trusted person CareGo or an authorised coordinator may contact in an emergency.</div>
      ) : (
        <div className="profile-item-list">
          {contacts.map((c) => (
            <div key={c.id} className="profile-item-card">
              <div className="profile-item-main">
                <strong>{c.fullName}</strong>
                <span>
                  {c.relationship} · {c.countryCode} {c.phoneNumber}
                  {c.email ? ` · ${c.email}` : ""}
                </span>
              </div>
              <div className="profile-item-actions">
                <button type="button" className="icon-text-btn" onClick={() => openEdit(c)}>
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  type="button"
                  className="icon-text-btn danger"
                  disabled={saving}
                  onClick={() => void handleDelete(c.id)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!formOpen ? (
        <button type="button" className="add-entry-btn" onClick={openNew}>
          <Plus size={15} /> Add emergency contact
        </button>
      ) : (
        <form className="inline-entry-form" onSubmit={handleSave}>
          <div className="form-grid">
            <label>
              Contact person full name
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full legal name"
                required
              />
            </label>
            <label>
              Relationship
              <input
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g. Spouse, Parent, Sibling"
                required
              />
            </label>
            <label>
              Country code
              <input
                type="text"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                placeholder="+1 / +44 / +971"
                required
              />
            </label>
            <label>
              Phone number
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Phone number"
                required
              />
            </label>
            <label className="span-2">
              Email (optional)
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@example.com"
              />
            </label>
          </div>
          <div className="inline-form-actions">
            <Button type="submit" loading={saving}>
              {editingId ? "Update contact" : "Save contact"}
            </Button>
            <button
              type="button"
              className="secondary-cancel-btn"
              onClick={() => setFormOpen(false)}
            >
              <X size={14} /> Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="inline-success" role="status">
          <CheckCircle2 size={15} /> {success}
        </p>
      )}
    </div>
  );
}

export function MedicalBackgroundEditor({
  workspace,
  onWorkspaceUpdated,
}: {
  workspace: PatientProfileWorkspace;
  onWorkspaceUpdated: (next: PatientProfileWorkspace) => void;
}) {
  const { allergies, medications, conditions, allergiesStatus, medicationsStatus, conditionsStatus } =
    workspace.medicalBackground;

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Allergy form state
  const [allergyOpen, setAllergyOpen] = useState(false);
  const [editAllergyId, setEditAllergyId] = useState<string | null>(null);
  const [allergyName, setAllergyName] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");
  const [allergyNotes, setAllergyNotes] = useState("");

  // Medication form state
  const [medOpen, setMedOpen] = useState(false);
  const [editMedId, setEditMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medFrequency, setMedFrequency] = useState("");
  const [medNotes, setMedNotes] = useState("");

  // Condition form state
  const [condOpen, setCondOpen] = useState(false);
  const [editCondId, setEditCondId] = useState<string | null>(null);
  const [condName, setCondName] = useState("");
  const [condDate, setCondDate] = useState("");
  const [condStatus, setCondStatus] = useState("");
  const [condNotes, setCondNotes] = useState("");

  const hasAnyMedicalEntries =
    allergies.length > 0 ||
    medications.length > 0 ||
    conditions.length > 0 ||
    allergiesStatus !== "UNSET" ||
    medicationsStatus !== "UNSET" ||
    conditionsStatus !== "UNSET";

  async function updateBgStatus(patch: {
    allergiesStatus?: MedicalBackgroundStatus;
    medicationsStatus?: MedicalBackgroundStatus;
    conditionsStatus?: MedicalBackgroundStatus;
  }) {
    setBusy(true);
    setFeedback(null);
    try {
      const next = await saveMedicalStatus(patch);
      onWorkspaceUpdated(next);
      setFeedback({ type: "ok", text: "Medical status preference saved." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to update status.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function submitAllergy(e: FormEvent) {
    e.preventDefault();
    if (allergyName.trim().length < 2) {
      setFeedback({ type: "err", text: "Enter the allergy or allergen name." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        allergyName: allergyName.trim(),
        reaction: allergyReaction.trim() || null,
        notes: allergyNotes.trim() || null,
      };
      const next = editAllergyId
        ? await updateAllergy(editAllergyId, payload)
        : await addAllergy(payload);
      onWorkspaceUpdated(next);
      setAllergyOpen(false);
      setFeedback({ type: "ok", text: editAllergyId ? "Allergy updated." : "Allergy saved." });
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  async function submitMedication(e: FormEvent) {
    e.preventDefault();
    if (medName.trim().length < 2) {
      setFeedback({ type: "err", text: "Enter the medication name." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        medicationName: medName.trim(),
        dosage: medDosage.trim() || null,
        frequency: medFrequency.trim() || null,
        notes: medNotes.trim() || null,
      };
      const next = editMedId ? await updateMedication(editMedId, payload) : await addMedication(payload);
      onWorkspaceUpdated(next);
      setMedOpen(false);
      setFeedback({ type: "ok", text: editMedId ? "Medication updated." : "Medication saved." });
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  async function submitCondition(e: FormEvent) {
    e.preventDefault();
    if (condName.trim().length < 2) {
      setFeedback({ type: "err", text: "Enter the condition name." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        conditionName: condName.trim(),
        diagnosedDate: condDate.trim() || null,
        currentStatus: condStatus.trim() || null,
        notes: condNotes.trim() || null,
      };
      const next = editCondId
        ? await updateCondition(editCondId, payload)
        : await addCondition(payload);
      onWorkspaceUpdated(next);
      setCondOpen(false);
      setFeedback({ type: "ok", text: editCondId ? "Condition updated." : "Condition saved." });
    } catch (err) {
      setFeedback({ type: "err", text: err instanceof Error ? err.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  function startEditAllergy(a: PatientAllergyItem) {
    setEditAllergyId(a.id);
    setAllergyName(a.allergyName);
    setAllergyReaction(a.reaction || "");
    setAllergyNotes(a.notes || "");
    setAllergyOpen(true);
  }

  function startEditMed(m: PatientMedicationItem) {
    setEditMedId(m.id);
    setMedName(m.medicationName);
    setMedDosage(m.dosage || "");
    setMedFrequency(m.frequency || "");
    setMedNotes(m.notes || "");
    setMedOpen(true);
  }

  function startEditCond(c: PatientConditionItem) {
    setEditCondId(c.id);
    setCondName(c.conditionName);
    setCondDate(c.diagnosedDate || "");
    setCondStatus(c.currentStatus || "");
    setCondNotes(c.notes || "");
    setCondOpen(true);
  }

  return (
    <div className="profile-crud-block">
      <div className="med-unverified-notice" role="note">
        <AlertCircle size={16} aria-hidden="true" />
        <span>Self-reported medical information. It has not necessarily been clinically verified.</span>
      </div>

      {!hasAnyMedicalEntries && (
        <div className="profile-empty-note">Your medical information has not been added yet.</div>
      )}

      {feedback && (
        <p className={feedback.type === "err" ? "form-error" : "inline-success"} role="status">
          {feedback.type === "ok" && <CheckCircle2 size={15} />}
          {feedback.text}
        </p>
      )}

      {/* Known Allergies */}
      <div className="med-subsection">
        <div className="med-subsection-head">
          <div>
            <h4>
              <ShieldAlert size={16} aria-hidden="true" /> Known allergies
            </h4>
            <p>
              {allergies.length > 0
                ? `${allergies.length} recorded entr${allergies.length === 1 ? "y" : "ies"}`
                : allergiesStatus === "NONE_KNOWN"
                  ? "Marked as: None known"
                  : allergiesStatus === "NOT_SURE"
                    ? "Marked as: Not sure"
                    : "Not provided."}
            </p>
          </div>
          <StatusPillSelector
            status={allergiesStatus}
            hasEntries={allergies.length > 0}
            disabled={busy}
            onSelectStatus={(next) => void updateBgStatus({ allergiesStatus: next })}
          />
        </div>

        {allergies.length > 0 && (
          <div className="profile-item-list">
            {allergies.map((a) => (
              <div key={a.id} className="profile-item-card">
                <div className="profile-item-main">
                  <strong>{a.allergyName}</strong>
                  <span>
                    {a.reaction ? `Reaction: ${a.reaction}` : "No reaction noted"}
                    {a.notes ? ` · ${a.notes}` : ""}
                  </span>
                </div>
                <div className="profile-item-actions">
                  <button type="button" className="icon-text-btn" onClick={() => startEditAllergy(a)}>
                    <Edit3 size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="icon-text-btn danger"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void deleteAllergy(a.id)
                        .then(onWorkspaceUpdated)
                        .finally(() => setBusy(false));
                    }}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!allergyOpen ? (
          <button
            type="button"
            className="add-entry-btn"
            onClick={() => {
              setEditAllergyId(null);
              setAllergyName("");
              setAllergyReaction("");
              setAllergyNotes("");
              setAllergyOpen(true);
            }}
          >
            <Plus size={15} /> Add allergy entry
          </button>
        ) : (
          <form className="inline-entry-form" onSubmit={submitAllergy}>
            <div className="form-grid">
              <label>
                Allergy / substance
                <input
                  type="text"
                  value={allergyName}
                  onChange={(e) => setAllergyName(e.target.value)}
                  placeholder="e.g. Penicillin, Latex, Shellfish"
                  required
                />
              </label>
              <label>
                Reaction (optional)
                <input
                  type="text"
                  value={allergyReaction}
                  onChange={(e) => setAllergyReaction(e.target.value)}
                  placeholder="e.g. Rash, Swelling"
                />
              </label>
              <label className="span-2">
                Notes (optional)
                <input
                  type="text"
                  value={allergyNotes}
                  onChange={(e) => setAllergyNotes(e.target.value)}
                  placeholder="Severity or clinical context"
                />
              </label>
            </div>
            <div className="inline-form-actions">
              <Button type="submit" loading={busy}>
                {editAllergyId ? "Update allergy" : "Save allergy"}
              </Button>
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => setAllergyOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Current Medications */}
      <div className="med-subsection">
        <div className="med-subsection-head">
          <div>
            <h4>
              <Pill size={16} aria-hidden="true" /> Current medications
            </h4>
            <p>
              {medications.length > 0
                ? `${medications.length} recorded entr${medications.length === 1 ? "y" : "ies"}`
                : medicationsStatus === "NONE_KNOWN"
                  ? "Marked as: None taken"
                  : medicationsStatus === "NOT_SURE"
                    ? "Marked as: Not sure"
                    : "Not provided."}
            </p>
          </div>
          <StatusPillSelector
            status={medicationsStatus}
            hasEntries={medications.length > 0}
            disabled={busy}
            onSelectStatus={(next) => void updateBgStatus({ medicationsStatus: next })}
          />
        </div>

        {medications.length > 0 && (
          <div className="profile-item-list">
            {medications.map((m) => (
              <div key={m.id} className="profile-item-card">
                <div className="profile-item-main">
                  <strong>{m.medicationName}</strong>
                  <span>
                    {[m.dosage, m.frequency, m.notes].filter(Boolean).join(" · ") ||
                      "No dosage/frequency noted"}
                  </span>
                </div>
                <div className="profile-item-actions">
                  <button type="button" className="icon-text-btn" onClick={() => startEditMed(m)}>
                    <Edit3 size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="icon-text-btn danger"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void deleteMedication(m.id)
                        .then(onWorkspaceUpdated)
                        .finally(() => setBusy(false));
                    }}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!medOpen ? (
          <button
            type="button"
            className="add-entry-btn"
            onClick={() => {
              setEditMedId(null);
              setMedName("");
              setMedDosage("");
              setMedFrequency("");
              setMedNotes("");
              setMedOpen(true);
            }}
          >
            <Plus size={15} /> Add medication entry
          </button>
        ) : (
          <form className="inline-entry-form" onSubmit={submitMedication}>
            <div className="form-grid">
              <label>
                Medication name
                <input
                  type="text"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="e.g. Metformin, Atorvastatin"
                  required
                />
              </label>
              <label>
                Dosage (optional)
                <input
                  type="text"
                  value={medDosage}
                  onChange={(e) => setMedDosage(e.target.value)}
                  placeholder="e.g. 500 mg"
                />
              </label>
              <label>
                Frequency (optional)
                <input
                  type="text"
                  value={medFrequency}
                  onChange={(e) => setMedFrequency(e.target.value)}
                  placeholder="e.g. Once daily"
                />
              </label>
              <label>
                Notes (optional)
                <input
                  type="text"
                  value={medNotes}
                  onChange={(e) => setMedNotes(e.target.value)}
                  placeholder="Additional notes"
                />
              </label>
            </div>
            <div className="inline-form-actions">
              <Button type="submit" loading={busy}>
                {editMedId ? "Update medication" : "Save medication"}
              </Button>
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => setMedOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Existing Medical Conditions */}
      <div className="med-subsection">
        <div className="med-subsection-head">
          <div>
            <h4>
              <HeartPulse size={16} aria-hidden="true" /> Existing medical conditions
            </h4>
            <p>
              {conditions.length > 0
                ? `${conditions.length} recorded entr${conditions.length === 1 ? "y" : "ies"}`
                : conditionsStatus === "NONE_KNOWN"
                  ? "Marked as: None known"
                  : conditionsStatus === "NOT_SURE"
                    ? "Marked as: Not sure"
                    : "Not provided."}
            </p>
          </div>
          <StatusPillSelector
            status={conditionsStatus}
            hasEntries={conditions.length > 0}
            disabled={busy}
            onSelectStatus={(next) => void updateBgStatus({ conditionsStatus: next })}
          />
        </div>

        {conditions.length > 0 && (
          <div className="profile-item-list">
            {conditions.map((c) => (
              <div key={c.id} className="profile-item-card">
                <div className="profile-item-main">
                  <strong>{c.conditionName}</strong>
                  <span>
                    {[c.currentStatus, c.diagnosedDate ? `Diagnosed: ${c.diagnosedDate}` : null, c.notes]
                      .filter(Boolean)
                      .join(" · ") || "Self-reported condition"}
                  </span>
                </div>
                <div className="profile-item-actions">
                  <button type="button" className="icon-text-btn" onClick={() => startEditCond(c)}>
                    <Edit3 size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="icon-text-btn danger"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void deleteCondition(c.id)
                        .then(onWorkspaceUpdated)
                        .finally(() => setBusy(false));
                    }}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!condOpen ? (
          <button
            type="button"
            className="add-entry-btn"
            onClick={() => {
              setEditCondId(null);
              setCondName("");
              setCondDate("");
              setCondStatus("Active / ongoing");
              setCondNotes("");
              setCondOpen(true);
            }}
          >
            <Plus size={15} /> Add medical condition
          </button>
        ) : (
          <form className="inline-entry-form" onSubmit={submitCondition}>
            <div className="form-grid">
              <label>
                Condition name
                <input
                  type="text"
                  value={condName}
                  onChange={(e) => setCondName(e.target.value)}
                  placeholder="e.g. Type 2 Diabetes, Osteoarthritis"
                  required
                />
              </label>
              <label>
                Current status (optional)
                <select value={condStatus} onChange={(e) => setCondStatus(e.target.value)}>
                  <option value="">Not specified</option>
                  <option value="Active / ongoing">Active / ongoing</option>
                  <option value="Managed with treatment">Managed with treatment</option>
                  <option value="In remission / resolved">In remission / resolved</option>
                </select>
              </label>
              <label>
                Diagnosed date or year (optional)
                <input
                  type="text"
                  value={condDate}
                  onChange={(e) => setCondDate(e.target.value)}
                  placeholder="e.g. 2021 or May 2022"
                />
              </label>
              <label>
                Notes (optional)
                <input
                  type="text"
                  value={condNotes}
                  onChange={(e) => setCondNotes(e.target.value)}
                  placeholder="Additional context"
                />
              </label>
            </div>
            <div className="inline-form-actions">
              <Button type="submit" loading={busy}>
                {editCondId ? "Update condition" : "Save condition"}
              </Button>
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => setCondOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function MedicalHistoryEditor({
  items,
  onWorkspaceUpdated,
}: {
  items: PatientMedicalHistoryItem[];
  onWorkspaceUpdated: (next: PatientProfileWorkspace) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [historyType, setHistoryType] = useState<MedicalHistoryType>("General History");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function openNew(defaultType: MedicalHistoryType = "General History") {
    setEditId(null);
    setHistoryType(defaultType);
    setDescription("");
    setEventDate("");
    setNotes("");
    setError("");
    setSuccess("");
    setOpen(true);
  }

  function startEdit(item: PatientMedicalHistoryItem) {
    setEditId(item.id);
    setHistoryType(item.historyType);
    setDescription(item.description);
    setEventDate(item.eventDate || "");
    setNotes(item.notes || "");
    setError("");
    setSuccess("");
    setOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (description.trim().length < 2) {
      setError("Describe the relevant medical history or previous surgery.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        historyType,
        description: description.trim(),
        eventDate: eventDate.trim() || null,
        notes: notes.trim() || null,
      };
      const next = editId
        ? await updateMedicalHistory(editId, payload)
        : await addMedicalHistory(payload);
      onWorkspaceUpdated(next);
      setOpen(false);
      setSuccess(editId ? "History entry updated." : "History entry saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save history entry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-crud-block">
      {items.length === 0 ? (
        <div className="profile-empty-note">
          Your medical information has not been added yet. Include relevant prior procedures,
          previous surgeries (optional), or hospitalisations to give coordinators accurate context.
        </div>
      ) : (
        <div className="profile-item-list">
          {items.map((item) => (
            <div key={item.id} className="profile-item-card">
              <div className="profile-item-main">
                <strong>
                  <ClipboardList size={14} aria-hidden="true" /> {item.historyType}:{" "}
                  {item.description}
                </strong>
                <span>
                  {[item.eventDate ? `Date: ${item.eventDate}` : null, item.notes]
                    .filter(Boolean)
                    .join(" · ") || "Self-reported history entry"}
                </span>
              </div>
              <div className="profile-item-actions">
                <button type="button" className="icon-text-btn" onClick={() => startEdit(item)}>
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  type="button"
                  className="icon-text-btn danger"
                  disabled={saving}
                  onClick={() => {
                    setSaving(true);
                    void deleteMedicalHistory(item.id)
                      .then(onWorkspaceUpdated)
                      .finally(() => setSaving(false));
                  }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!open ? (
        <div className="inline-form-actions">
          <button
            type="button"
            className="add-entry-btn"
            onClick={() => openNew("General History")}
          >
            <Plus size={15} /> Add medical history
          </button>
          <button
            type="button"
            className="add-entry-btn secondary"
            onClick={() => openNew("Previous Surgery")}
          >
            <Plus size={15} /> Add previous surgery (optional)
          </button>
        </div>
      ) : (
        <form className="inline-entry-form" onSubmit={handleSave}>
          <div className="form-grid">
            <label>
              History category
              <select
                value={historyType}
                onChange={(e) => setHistoryType(e.target.value as MedicalHistoryType)}
              >
                {HISTORY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date or year (optional)
              <input
                type="text"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                placeholder="e.g. 2019 or March 2023"
              />
            </label>
            <label className="span-2">
              Description
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Laparoscopic appendectomy, Cardiac stent placement"
                required
              />
            </label>
            <label className="span-2">
              Additional notes (optional)
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Hospital or outcome notes"
              />
            </label>
          </div>
          <div className="inline-form-actions">
            <Button type="submit" loading={saving}>
              {editId ? "Update entry" : "Save entry"}
            </Button>
            <button type="button" className="secondary-cancel-btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="inline-success" role="status">
          <CheckCircle2 size={15} /> {success}
        </p>
      )}
    </div>
  );
}

export function TreatmentInterestsEditor({
  items,
  onWorkspaceUpdated,
}: {
  items: PatientTreatmentInterestItem[];
  onWorkspaceUpdated: (next: PatientProfileWorkspace) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [department, setDepartment] = useState(SEED_DEPARTMENTS[0]?.name || "");
  const [conditionOrProcedure, setConditionOrProcedure] = useState("");
  const [destinationCountry, setDestinationCountry] = useState("India");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedDeptObj = SEED_DEPARTMENTS.find((d) => d.name === department);
  const scopedTreatments = selectedDeptObj
    ? SEED_TREATMENTS.filter((t) => t.departmentId === selectedDeptObj.departmentId)
    : [];

  function openNew() {
    setEditId(null);
    setDepartment(SEED_DEPARTMENTS[0]?.name || "");
    setConditionOrProcedure("");
    setDestinationCountry("India");
    setNotes("");
    setError("");
    setSuccess("");
    setOpen(true);
  }

  function startEdit(item: PatientTreatmentInterestItem) {
    setEditId(item.id);
    setDepartment(item.department);
    setConditionOrProcedure(item.conditionOrProcedure || "");
    setDestinationCountry(item.destinationCountry || "India");
    setNotes(item.notes || "");
    setError("");
    setSuccess("");
    setOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!department.trim() || !destinationCountry.trim()) {
      setError("Select a medical department/specialty and preferred treatment destination.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        department: department.trim(),
        conditionOrProcedure: conditionOrProcedure.trim() || null,
        destinationCountry: destinationCountry.trim(),
        notes: notes.trim() || null,
      };
      const next = editId
        ? await updateTreatmentInterest(editId, payload)
        : await addTreatmentInterest(payload);
      onWorkspaceUpdated(next);
      setOpen(false);
      setSuccess(editId ? "Treatment interest updated." : "Treatment interest saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save treatment interest.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-crud-block">
      {items.length === 0 ? (
        <div className="profile-empty-note">
          Not provided. Select a CareGo medical department or treatment specialty you are exploring.
        </div>
      ) : (
        <div className="profile-item-list">
          {items.map((item) => (
            <div key={item.id} className="profile-item-card">
              <div className="profile-item-main">
                <strong>
                  <Stethoscope size={14} aria-hidden="true" /> {item.department}
                  {item.conditionOrProcedure ? ` — ${item.conditionOrProcedure}` : ""}
                </strong>
                <span>
                  <Compass size={12} aria-hidden="true" /> Preferred destination:{" "}
                  {item.destinationCountry}
                  {item.notes ? ` · ${item.notes}` : ""}
                </span>
              </div>
              <div className="profile-item-actions">
                <button type="button" className="icon-text-btn" onClick={() => startEdit(item)}>
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  type="button"
                  className="icon-text-btn danger"
                  disabled={saving}
                  onClick={() => {
                    setSaving(true);
                    void deleteTreatmentInterest(item.id)
                      .then(onWorkspaceUpdated)
                      .finally(() => setSaving(false));
                  }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!open ? (
        <button type="button" className="add-entry-btn" onClick={openNew}>
          <Plus size={15} /> Add treatment interest
        </button>
      ) : (
        <form className="inline-entry-form" onSubmit={handleSave}>
          <div className="form-grid">
            <label>
              Medical department / specialty
              <select
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setConditionOrProcedure("");
                }}
                required
              >
                {SEED_DEPARTMENTS.map((dept) => (
                  <option key={dept.departmentId} value={dept.name}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Preferred treatment destination
              <select
                value={destinationCountry}
                onChange={(e) => setDestinationCountry(e.target.value)}
                required
              >
                <option value="India">India</option>
                {WORLD_COUNTRIES.filter((c) => c.countryName !== "India").map((c) => (
                  <option key={c.cca2} value={c.countryName}>
                    {c.countryName}
                  </option>
                ))}
              </select>
            </label>
            <label className="span-2">
              Condition, treatment or procedure (optional)
              <input
                type="text"
                list="carego-catalogue-procedures"
                value={conditionOrProcedure}
                onChange={(e) => setConditionOrProcedure(e.target.value)}
                placeholder="Select from CareGo directory or type specific procedure"
              />
              <datalist id="carego-catalogue-procedures">
                {scopedTreatments.map((t) => (
                  <option key={t.treatmentId} value={t.treatmentName} />
                ))}
              </datalist>
            </label>
            <label className="span-2">
              Additional coordination notes (optional)
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred cities, timeline, or language assistance notes"
              />
            </label>
          </div>
          <div className="inline-form-actions">
            <Button type="submit" loading={saving}>
              {editId ? "Update interest" : "Save interest"}
            </Button>
            <button type="button" className="secondary-cancel-btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="inline-success" role="status">
          <CheckCircle2 size={15} /> {success}
        </p>
      )}
    </div>
  );
}
