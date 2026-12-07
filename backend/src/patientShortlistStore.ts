import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { RecordAccessError } from "./patientProfileStore.ts";

export class DuplicateShortlistError extends Error {
  readonly statusCode = 409;
  readonly code = "duplicate_shortlist";
  constructor(message = "This hospital is already saved in your shortlist.") {
    super(message);
    this.name = "DuplicateShortlistError";
  }
}

export interface ShortlistedHospitalSnapshot {
  id: string;
  placeId?: string | null;
  name: string;
  city: string;
  state: string;
  country?: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  hospitalType: string | null;
  specialties: string[];
  bedCount: number | null;
  rating: number | null;
  ratingSource: string;
  reviewCount: number | null;
  accreditation: string | null;
  sourceName: string;
  sourceUrl: string;
  dataSource?: "google_places" | "public_directory";
  weekdayHours?: string[];
  editorialSummary?: string | null;
  googleMapsUri?: string | null;
  photoName?: string | null;
}

export interface PatientShortlistRecord {
  id: string;
  patientUserId: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string | null;
  hospitalState: string | null;
  snapshot: ShortlistedHospitalSnapshot;
  patientNotes: string | null;
  savedAt: string;
  updatedAt: string;
}

/**
 * Patient-scoped hospital shortlist persistence stored in auth.sqlite.
 * Keeps private patient notes strictly isolated from the public hospital directory
 * and never grants medical record sharing consent when saving a hospital.
 */
export class PatientShortlistStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  private mapRow(row: {
    id: string;
    patient_user_id: string;
    hospital_id: string;
    hospital_name: string;
    hospital_city: string | null;
    hospital_state: string | null;
    hospital_snapshot_json: string;
    patient_notes: string | null;
    saved_at: string;
    updated_at: string;
  }): PatientShortlistRecord {
    let snapshot: ShortlistedHospitalSnapshot;
    try {
      snapshot = JSON.parse(row.hospital_snapshot_json) as ShortlistedHospitalSnapshot;
    } catch {
      snapshot = {
        id: row.hospital_id,
        name: row.hospital_name,
        city: row.hospital_city || "",
        state: row.hospital_state || "",
        address: null,
        latitude: null,
        longitude: null,
        phone: null,
        website: null,
        hospitalType: null,
        specialties: [],
        bedCount: null,
        rating: null,
        ratingSource: "Not available",
        reviewCount: null,
        accreditation: null,
        sourceName: "Public dataset",
        sourceUrl: "",
      };
    }

    return {
      id: row.id,
      patientUserId: row.patient_user_id,
      hospitalId: row.hospital_id,
      hospitalName: row.hospital_name,
      hospitalCity: row.hospital_city,
      hospitalState: row.hospital_state,
      snapshot,
      patientNotes: row.patient_notes,
      savedAt: row.saved_at,
      updatedAt: row.updated_at,
    };
  }

  private assertOwnership(shortlistId: string, patientUserId: string): { id: string } {
    const row = this.db
      .prepare("SELECT id, patient_user_id FROM patient_hospital_shortlist WHERE id = ? LIMIT 1")
      .get(shortlistId) as { id: string; patient_user_id: string } | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Saved hospital shortlist entry not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "You do not have permission to access another patient's saved hospitals.",
        403,
      );
    }
    return { id: row.id };
  }

  listShortlist(patientUserId: string): PatientShortlistRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM patient_hospital_shortlist
         WHERE patient_user_id = ?
         ORDER BY saved_at DESC`,
      )
      .all(patientUserId) as Array<{
      id: string;
      patient_user_id: string;
      hospital_id: string;
      hospital_name: string;
      hospital_city: string | null;
      hospital_state: string | null;
      hospital_snapshot_json: string;
      patient_notes: string | null;
      saved_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => this.mapRow(r));
  }

  saveToShortlist(
    patientUserId: string,
    input: {
      hospital: ShortlistedHospitalSnapshot;
      patientNotes?: string | null;
    },
  ): PatientShortlistRecord {
    const hospitalId = input.hospital.id.trim();
    const existing = this.db
      .prepare(
        "SELECT id FROM patient_hospital_shortlist WHERE patient_user_id = ? AND hospital_id = ? LIMIT 1",
      )
      .get(patientUserId, hospitalId) as { id: string } | undefined;

    if (existing) {
      throw new DuplicateShortlistError("This hospital is already saved in your shortlist.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const cleanNotes = input.patientNotes?.trim() || null;

    this.db
      .prepare(
        `INSERT INTO patient_hospital_shortlist (
          id, patient_user_id, hospital_id, hospital_name, hospital_city, hospital_state,
          hospital_snapshot_json, patient_notes, saved_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        patientUserId,
        hospitalId,
        input.hospital.name.trim(),
        input.hospital.city?.trim() || null,
        input.hospital.state?.trim() || null,
        JSON.stringify(input.hospital),
        cleanNotes,
        now,
        now,
      );

    return this.listShortlist(patientUserId).find((item) => item.id === id)!;
  }

  updateNotes(
    shortlistId: string,
    patientUserId: string,
    patientNotes: string | null,
  ): PatientShortlistRecord {
    this.assertOwnership(shortlistId, patientUserId);
    const now = new Date().toISOString();
    const cleanNotes = patientNotes?.trim() || null;
    this.db
      .prepare(
        `UPDATE patient_hospital_shortlist
         SET patient_notes = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(cleanNotes, now, shortlistId, patientUserId);
    return this.listShortlist(patientUserId).find((item) => item.id === shortlistId)!;
  }

  removeFromShortlist(shortlistId: string, patientUserId: string): void {
    this.assertOwnership(shortlistId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_hospital_shortlist WHERE id = ? AND patient_user_id = ?")
      .run(shortlistId, patientUserId);
  }
}
