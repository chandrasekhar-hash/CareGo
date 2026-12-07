import crypto from "node:crypto";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";
import { RecordAccessError } from "./patientProfileStore.ts";

export const MEDICAL_DOCUMENT_CATEGORIES = [
  "Prescriptions",
  "Blood and Laboratory Reports",
  "Radiology and Imaging Reports",
  "Discharge Summaries",
  "Consultation Notes",
  "Diagnosis and Medical History",
  "Surgery and Procedure Records",
  "Medication Records",
  "Other Documents",
] as const;

export type MedicalDocumentCategory = (typeof MEDICAL_DOCUMENT_CATEGORIES)[number];

export type DocumentProcessingStatus =
  | "NOT_PROCESSED"
  | "PROCESSING_UNAVAILABLE"
  | "AWAITING_HUMAN_REVIEW"
  | "ORGANISED"
  | "NEEDS_CORRECTION";

export interface MedicalDocumentRecord {
  id: string;
  patientId: string;
  documentName: string;
  originalFileName: string;
  storageKey: string | null;
  storageProvider: string | null;
  mimeType: string;
  fileSize: number;
  category: MedicalDocumentCategory;
  documentDate: string | null;
  sourceOrganisation: string | null;
  description: string | null;
  processingStatus: DocumentProcessingStatus;
  processingLabel: string;
  previewable: boolean;
  uploadedAt: string;
  updatedAt: string;
}

export class DocumentValidationError extends Error {
  readonly code: "invalid_file_type" | "file_too_large" | "empty_file" | "validation_error";
  readonly statusCode = 400;

  constructor(code: DocumentValidationError["code"], message: string) {
    super(message);
    this.name = "DocumentValidationError";
    this.code = code;
  }
}

const EPHEMERAL_DEV_SIGNING_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  const configured = config.documentSigningSecret;
  if (configured && !/^your_.*here$/i.test(configured) && configured.length >= 16) {
    return configured;
  }
  return EPHEMERAL_DEV_SIGNING_SECRET;
}

interface AllowedFileFormat {
  ext: "pdf" | "jpg" | "png" | "doc" | "docx";
  mime: string;
  previewable: boolean;
}

const EXT_TO_FORMAT: Record<string, AllowedFileFormat> = {
  ".pdf": { ext: "pdf", mime: "application/pdf", previewable: true },
  ".jpg": { ext: "jpg", mime: "image/jpeg", previewable: true },
  ".jpeg": { ext: "jpg", mime: "image/jpeg", previewable: true },
  ".png": { ext: "png", mime: "image/png", previewable: true },
  ".doc": { ext: "doc", mime: "application/msword", previewable: false },
  ".docx": {
    ext: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    previewable: false,
  },
};

const ALLOWED_MIMES_BY_EXT: Record<AllowedFileFormat["ext"], string[]> = {
  pdf: ["application/pdf", "application/x-pdf"],
  jpg: ["image/jpeg", "image/pjpeg"],
  png: ["image/png"],
  doc: ["application/msword", "application/vnd.ms-office"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "application/octet-stream",
  ],
};

function matchesMagicBytes(ext: AllowedFileFormat["ext"], buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (ext === "pdf") {
    return buf.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (ext === "jpg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === "png") {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === "doc") {
    return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  if (ext === "docx") {
    // OOXML DOCX files are ZIP archives (PK\x03\x04)
    return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  return false;
}

export function sanitizeDisplayFileName(raw: string): string {
  const base = path.basename(raw.replace(/[\r\n\0]/g, " ").trim());
  const cleaned = base.replace(/[<>:"/\\|?*]+/g, "-").trim();
  return cleaned.slice(0, 140) || "medical-document";
}

export function validateUploadedMedicalFile(input: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  maxFileSizeBytes?: number;
}): {
  safeOriginalName: string;
  canonicalMimeType: string;
  safeExt: AllowedFileFormat["ext"];
  previewable: boolean;
  sha256: string;
} {
  const maxBytes = input.maxFileSizeBytes ?? config.documentMaxFileSizeBytes;
  if (!input.buffer || input.buffer.length === 0) {
    throw new DocumentValidationError("empty_file", "Uploaded file cannot be empty.");
  }
  if (input.buffer.length > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new DocumentValidationError(
      "file_too_large",
      `File exceeds the maximum allowed size of ${mb} MB per file.`,
    );
  }

  const safeOriginalName = sanitizeDisplayFileName(input.originalName);
  const extLower = path.extname(safeOriginalName).toLowerCase();
  const format = EXT_TO_FORMAT[extLower];
  if (!format) {
    throw new DocumentValidationError(
      "invalid_file_type",
      "Unsupported file extension. Allowed formats: PDF, JPG/JPEG, PNG, DOC, DOCX.",
    );
  }

  const incomingMime = (input.mimeType || "").split(";")[0].trim().toLowerCase();
  const acceptedMimes = ALLOWED_MIMES_BY_EXT[format.ext];
  if (incomingMime && incomingMime !== "application/octet-stream" && !acceptedMimes.includes(incomingMime)) {
    throw new DocumentValidationError(
      "invalid_file_type",
      `File MIME type '${incomingMime}' does not match allowed formats.`,
    );
  }

  if (!matchesMagicBytes(format.ext, input.buffer)) {
    throw new DocumentValidationError(
      "invalid_file_type",
      `File contents do not match a valid ${format.ext.toUpperCase()} document.`,
    );
  }

  return {
    safeOriginalName,
    canonicalMimeType: format.mime,
    safeExt: format.ext,
    previewable: format.previewable,
    sha256: crypto.createHash("sha256").update(input.buffer).digest("hex"),
  };
}

function formatProcessingLabel(status: DocumentProcessingStatus): string {
  if (status === "ORGANISED") return "Organised (human verified)";
  if (status === "AWAITING_HUMAN_REVIEW") return "Awaiting human review";
  if (status === "NEEDS_CORRECTION") return "Needs attention";
  if (status === "PROCESSING_UNAVAILABLE") return "Processing unavailable";
  return "Not processed";
}

function normalizeCategory(raw: string | null | undefined): MedicalDocumentCategory {
  if (raw && (MEDICAL_DOCUMENT_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as MedicalDocumentCategory;
  }
  return "Other Documents";
}

function normalizeProcessingStatus(
  proc: string | null | undefined,
  legacyStatus: string | null | undefined,
): DocumentProcessingStatus {
  if (
    proc === "NOT_PROCESSED" ||
    proc === "PROCESSING_UNAVAILABLE" ||
    proc === "AWAITING_HUMAN_REVIEW" ||
    proc === "ORGANISED" ||
    proc === "NEEDS_CORRECTION"
  ) {
    return proc;
  }
  if (legacyStatus === "ORGANISED") return "ORGANISED";
  if (legacyStatus === "AWAITING_REVIEW") return "AWAITING_HUMAN_REVIEW";
  if (legacyStatus === "MISSING_INFO") return "NEEDS_CORRECTION";
  return "NOT_PROCESSED";
}

interface RawDocRow {
  id: string;
  patient_user_id: string;
  file_name: string;
  original_file_name: string | null;
  storage_key: string | null;
  storage_provider: string | null;
  mime_type: string | null;
  file_size: number | null;
  document_type: string;
  category: string | null;
  document_date: string | null;
  source_organisation: string | null;
  description: string | null;
  status: string;
  processing_status: string | null;
  uploaded_at: string;
  updated_at: string | null;
}

function mapDocRow(row: RawDocRow): MedicalDocumentRecord {
  const mime = row.mime_type || "application/octet-stream";
  const category = normalizeCategory(row.category || row.document_type);
  const processingStatus = normalizeProcessingStatus(row.processing_status, row.status);
  return {
    id: row.id,
    patientId: row.patient_user_id,
    documentName: row.file_name,
    originalFileName: row.original_file_name || row.file_name,
    storageKey: row.storage_key,
    storageProvider: row.storage_provider,
    mimeType: mime,
    fileSize: Number(row.file_size || 0),
    category,
    documentDate: row.document_date || null,
    sourceOrganisation: row.source_organisation || null,
    description: row.description || null,
    processingStatus,
    processingLabel: formatProcessingLabel(processingStatus),
    previewable:
      mime === "application/pdf" || mime === "image/jpeg" || mime === "image/png",
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at || row.uploaded_at,
  };
}

/**
 * Patient-owned Medical Document repository storing metadata in SQLite while binaries
 * remain cleanly isolated inside `DocumentStorageProvider`.
 */
export class MedicalDocumentStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  generateStorageKey(patientUserId: string, ext: string): string {
    return `patients/${patientUserId}/${crypto.randomUUID()}.${ext}`;
  }

  createDocument(input: {
    id?: string;
    patientId: string;
    documentName: string;
    originalFileName: string;
    storageKey: string;
    storageProvider: string;
    mimeType: string;
    fileSize: number;
    category: MedicalDocumentCategory;
    documentDate?: string | null;
    sourceOrganisation?: string | null;
    description?: string | null;
    sha256Checksum: string;
    processingStatus?: DocumentProcessingStatus;
  }): MedicalDocumentRecord {
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const docName = sanitizeDisplayFileName(input.documentName);
    const processingStatus = input.processingStatus ?? "NOT_PROCESSED";

    this.db
      .prepare(
        `INSERT INTO patient_documents (
          id, patient_user_id, file_name, original_file_name, storage_key, storage_provider,
          mime_type, file_size, document_type, category, document_date, source_organisation,
          description, status, processing_status, sha256_checksum, uploaded_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UPLOADED', ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.patientId,
        docName,
        input.originalFileName,
        input.storageKey,
        input.storageProvider,
        input.mimeType,
        input.fileSize,
        input.category,
        input.category,
        input.documentDate?.trim() || null,
        input.sourceOrganisation?.trim() || null,
        input.description?.trim() || null,
        processingStatus,
        input.sha256Checksum,
        now,
        now,
      );

    return this.getOwnedDocument(id, input.patientId);
  }

  getOwnedDocument(docId: string, patientUserId: string): MedicalDocumentRecord {
    const row = this.db
      .prepare("SELECT * FROM patient_documents WHERE id = ? LIMIT 1")
      .get(docId) as RawDocRow | undefined;

    if (!row) {
      throw new RecordAccessError("not_found", "Medical document not found.", 404);
    }
    if (row.patient_user_id !== patientUserId) {
      throw new RecordAccessError(
        "forbidden_ownership",
        "Access denied. You cannot access another patient's medical document.",
        403,
      );
    }
    return mapDocRow(row);
  }

  listDocuments(
    patientUserId: string,
    filters?: {
      q?: string;
      category?: string;
      uploadDateFrom?: string;
      uploadDateTo?: string;
      sort?: "newest" | "oldest" | "name";
    },
  ): MedicalDocumentRecord[] {
    const clauses = ["patient_user_id = ?"];
    const args: Array<string> = [patientUserId];

    const q = filters?.q?.trim().toLowerCase();
    if (q) {
      clauses.push("(LOWER(file_name) LIKE ? OR LOWER(COALESCE(source_organisation, '')) LIKE ? OR LOWER(COALESCE(description, '')) LIKE ?)");
      args.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const cat = filters?.category?.trim();
    if (cat && cat !== "All categories") {
      clauses.push("COALESCE(category, document_type) = ?");
      args.push(cat);
    }

    if (filters?.uploadDateFrom?.trim()) {
      clauses.push("substr(uploaded_at, 1, 10) >= ?");
      args.push(filters.uploadDateFrom.trim().slice(0, 10));
    }
    if (filters?.uploadDateTo?.trim()) {
      clauses.push("substr(uploaded_at, 1, 10) <= ?");
      args.push(filters.uploadDateTo.trim().slice(0, 10));
    }

    const sort = filters?.sort || "newest";
    const orderBy =
      sort === "oldest"
        ? "uploaded_at ASC"
        : sort === "name"
          ? "LOWER(file_name) ASC, uploaded_at DESC"
          : "uploaded_at DESC";

    const rows = this.db
      .prepare(`SELECT * FROM patient_documents WHERE ${clauses.join(" AND ")} ORDER BY ${orderBy}`)
      .all(...args) as unknown as RawDocRow[];

    return rows.map(mapDocRow);
  }

  updateDocumentMetadata(
    docId: string,
    patientUserId: string,
    input: {
      documentName: string;
      category: MedicalDocumentCategory;
      documentDate?: string | null;
      sourceOrganisation?: string | null;
      description?: string | null;
    },
  ): MedicalDocumentRecord {
    this.getOwnedDocument(docId, patientUserId);
    const now = new Date().toISOString();
    const docName = sanitizeDisplayFileName(input.documentName);

    this.db
      .prepare(
        `UPDATE patient_documents
         SET file_name = ?, document_type = ?, category = ?, document_date = ?,
             source_organisation = ?, description = ?, updated_at = ?
         WHERE id = ? AND patient_user_id = ?`,
      )
      .run(
        docName,
        input.category,
        input.category,
        input.documentDate?.trim() || null,
        input.sourceOrganisation?.trim() || null,
        input.description?.trim() || null,
        now,
        docId,
        patientUserId,
      );

    return this.getOwnedDocument(docId, patientUserId);
  }

  deleteDocument(docId: string, patientUserId: string): MedicalDocumentRecord {
    const owned = this.getOwnedDocument(docId, patientUserId);
    this.db
      .prepare("DELETE FROM patient_documents WHERE id = ? AND patient_user_id = ?")
      .run(docId, patientUserId);
    return owned;
  }

  issueAccessToken(params: {
    docId: string;
    patientId: string;
    disposition: "inline" | "attachment";
    ttlSeconds?: number;
  }): { token: string; expiresAt: string } {
    const ttl = Math.min(300, Math.max(30, params.ttlSeconds ?? 120));
    const exp = Date.now() + ttl * 1000;
    const payload = Buffer.from(
      JSON.stringify({
        d: params.docId,
        u: params.patientId,
        disp: params.disposition,
        exp,
      }),
      "utf8",
    ).toString("base64url");

    const sig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payload)
      .digest("base64url");

    return {
      token: `${payload}.${sig}`,
      expiresAt: new Date(exp).toISOString(),
    };
  }

  verifyAccessToken(
    token: string,
    expectedDocId: string,
    expectedPatientId: string,
  ): { disposition: "inline" | "attachment" } | null {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payloadB64)
      .digest();
    let actualSig: Buffer;
    try {
      actualSig = Buffer.from(sigB64, "base64url");
    } catch {
      return null;
    }
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
        d?: string;
        u?: string;
        disp?: string;
        exp?: number;
      };
      if (
        !parsed.d ||
        !parsed.u ||
        parsed.d !== expectedDocId ||
        parsed.u !== expectedPatientId ||
        typeof parsed.exp !== "number" ||
        parsed.exp < Date.now()
      ) {
        return null;
      }
      return {
        disposition: parsed.disp === "attachment" ? "attachment" : "inline",
      };
    } catch {
      return null;
    }
  }
}
