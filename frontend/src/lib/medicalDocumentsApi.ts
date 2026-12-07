import type {
  DocumentMetadataPayload,
  DocumentsListResponse,
  MedicalDocumentItem,
  StagedUploadFile,
} from "../types/medicalDocuments";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"]);

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateClientUploadFile(file: File, maxFileSizeBytes: number): string | null {
  const lowerName = file.name.toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return `${file.name}: Unsupported format. Allowed types: PDF, JPG/JPEG, PNG, DOC, DOCX.`;
  }
  if (file.size <= 0) {
    return `${file.name}: Empty files cannot be uploaded.`;
  }
  if (file.size > maxFileSizeBytes) {
    const mb = Math.round(maxFileSizeBytes / (1024 * 1024));
    return `${file.name}: File exceeds the ${mb} MB maximum size limit.`;
  }
  return null;
}

export async function fetchMedicalDocuments(filters?: {
  q?: string;
  category?: string;
  uploadDateFrom?: string;
  uploadDateTo?: string;
  sort?: "newest" | "oldest" | "name";
}): Promise<DocumentsListResponse> {
  const qs = new URLSearchParams();
  if (filters?.q?.trim()) qs.set("q", filters.q.trim());
  if (filters?.category && filters.category !== "All categories") {
    qs.set("category", filters.category);
  }
  if (filters?.uploadDateFrom) qs.set("uploadDateFrom", filters.uploadDateFrom);
  if (filters?.uploadDateTo) qs.set("uploadDateTo", filters.uploadDateTo);
  if (filters?.sort) qs.set("sort", filters.sort);

  const queryStr = qs.toString();
  const res = await fetch(
    `/api/portal/patient/documents${queryStr ? `?${queryStr}` : ""}`,
    {
      method: "GET",
      credentials: "same-origin",
    },
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Unable to load medical records.");
  }
  return data as unknown as DocumentsListResponse;
}

export function uploadMedicalDocuments(
  items: StagedUploadFile[],
  onProgress?: (percent: number) => void,
): Promise<{ uploaded: MedicalDocumentItem[]; documents: MedicalDocumentItem[] }> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    const metadataList: DocumentMetadataPayload[] = [];

    for (const item of items) {
      formData.append("files", item.file, item.file.name);
      metadataList.push({
        documentName: item.documentName.trim() || item.file.name,
        category: item.category,
        documentDate: item.documentDate.trim() || null,
        sourceOrganisation: item.sourceOrganisation.trim() || null,
        description: item.description.trim() || null,
      });
    }
    formData.append("itemsMetadata", JSON.stringify(metadataList));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/portal/patient/documents", true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(xhr.responseText || "{}");
      } catch {
        // ignore JSON parse failure
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as { uploaded: MedicalDocumentItem[]; documents: MedicalDocumentItem[] });
      } else {
        reject(
          new Error(
            typeof body.error === "string"
              ? body.error
              : `Upload failed (${xhr.status}). Please verify your files and try again.`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error occurred while uploading medical records."));
    };

    xhr.send(formData);
  });
}

export async function updateMedicalDocumentMetadata(
  docId: string,
  payload: DocumentMetadataPayload,
): Promise<{ document: MedicalDocumentItem; documents: MedicalDocumentItem[] }> {
  const res = await fetch(`/api/portal/patient/documents/${encodeURIComponent(docId)}`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Unable to update document details.");
  }
  return data as { document: MedicalDocumentItem; documents: MedicalDocumentItem[] };
}

export async function deleteMedicalDocument(
  docId: string,
): Promise<{ deletedId: string; documents: MedicalDocumentItem[] }> {
  const res = await fetch(`/api/portal/patient/documents/${encodeURIComponent(docId)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Unable to delete document.");
  }
  return data as { deletedId: string; documents: MedicalDocumentItem[] };
}

export async function issueDocumentAccessUrl(
  docId: string,
  disposition: "inline" | "attachment" = "inline",
): Promise<{ token: string; expiresAt: string; url: string }> {
  const res = await fetch(
    `/api/portal/patient/documents/${encodeURIComponent(docId)}/access-token`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disposition }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.url !== "string") {
    throw new Error(
      typeof data.error === "string" ? data.error : "Unable to authorise document retrieval.",
    );
  }
  return data as { token: string; expiresAt: string; url: string };
}
