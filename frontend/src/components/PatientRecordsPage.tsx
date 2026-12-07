import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileImage,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "./ui";
import { DocumentPreviewModal } from "./DocumentPreviewModal";
import {
  deleteMedicalDocument,
  fetchMedicalDocuments,
  formatFileSize,
  issueDocumentAccessUrl,
  updateMedicalDocumentMetadata,
  uploadMedicalDocuments,
  validateClientUploadFile,
} from "../lib/medicalDocumentsApi";
import {
  MEDICAL_DOCUMENT_CATEGORIES,
  type DocumentStorageInfo,
  type MedicalDocumentCategory,
  type MedicalDocumentItem,
  type StagedUploadFile,
} from "../types/medicalDocuments";

function formatShortDate(iso: string | null): string {
  if (!iso) return "Not provided";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function getFileExtensionLabel(doc: MedicalDocumentItem): string {
  const parts = doc.originalFileName.split(".");
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "FILE";
}

function processingTone(status: MedicalDocumentItem["processingStatus"]): string {
  if (status === "ORGANISED") return "done";
  if (status === "AWAITING_HUMAN_REVIEW") return "pending";
  if (status === "NEEDS_CORRECTION") return "warn";
  return "neutral";
}

export function PatientRecordsPage({
  onOverviewUpdated,
}: {
  onOverviewUpdated: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSectionRef = useRef<HTMLDivElement | null>(null);

  const [documents, setDocuments] = useState<MedicalDocumentItem[]>([]);
  const [storageInfo, setStorageInfo] = useState<DocumentStorageInfo | null>(null);
  const [maxFileSizeBytes, setMaxFileSizeBytes] = useState<number>(20 * 1024 * 1024);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");

  // Filters & view state
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [uploadDateFrom, setUploadDateFrom] = useState("");
  const [uploadDateTo, setUploadDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  // Upload queue state
  const [dragOver, setDragOver] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<StagedUploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFeedback, setUploadFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Preview, Edit, Delete states
  const [previewDoc, setPreviewDoc] = useState<MedicalDocumentItem | null>(null);
  const [editingDoc, setEditingDoc] = useState<MedicalDocumentItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState<MedicalDocumentCategory>("Other Documents");
  const [editDate, setEditDate] = useState("");
  const [editOrg, setEditOrg] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function loadDocuments() {
    setLoading(true);
    setListError("");
    try {
      const res = await fetchMedicalDocuments({
        q: query,
        category: categoryFilter,
        uploadDateFrom,
        uploadDateTo,
        sort: sortBy,
      });
      setDocuments(res.documents);
      setStorageInfo(res.storageInfo);
      setMaxFileSizeBytes(res.maxFileSizeBytes);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Unable to retrieve medical records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDocuments();
    }, 180);
    return () => clearTimeout(timer);
  }, [query, categoryFilter, uploadDateFrom, uploadDateTo, sortBy]);

  function stageSelectedFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadFeedback(null);

    const errors: string[] = [];
    const accepted: StagedUploadFile[] = [];

    for (const f of Array.from(files)) {
      const validationError = validateClientUploadFile(f, maxFileSizeBytes);
      if (validationError) {
        errors.push(validationError);
      } else {
        const cleanBase = f.name.replace(/\.[^.]+$/, "").trim() || f.name;
        accepted.push({
          localId: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 8)}`,
          file: f,
          documentName: cleanBase.slice(0, 140),
          category: "Other Documents",
          documentDate: "",
          sourceOrganisation: "",
          description: "",
        });
      }
    }

    if (accepted.length > 0) {
      setStagedFiles((prev) => [...prev, ...accepted].slice(0, 10));
    }
    if (errors.length > 0) {
      setUploadFeedback({ ok: false, text: errors.join(" ") });
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function updateStagedItem(localId: string, patch: Partial<StagedUploadFile>) {
    setStagedFiles((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    );
  }

  function removeStagedItem(localId: string) {
    setStagedFiles((prev) => prev.filter((item) => item.localId !== localId));
  }

  async function handleUploadSubmit(e: FormEvent) {
    e.preventDefault();
    if (stagedFiles.length === 0) {
      setUploadFeedback({ ok: false, text: "Select at least one valid medical document first." });
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadFeedback(null);

    try {
      const result = await uploadMedicalDocuments(stagedFiles, (pct) => setUploadProgress(pct));
      setStagedFiles([]);
      setUploadProgress(100);
      setUploadFeedback({
        ok: true,
        text: `${result.uploaded.length} medical document${
          result.uploaded.length === 1 ? "" : "s"
        } securely saved to your records library.`,
      });
      await loadDocuments();
      onOverviewUpdated();
    } catch (err) {
      setUploadFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Document upload failed.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(docItem: MedicalDocumentItem) {
    setActionMsg(null);
    try {
      const access = await issueDocumentAccessUrl(docItem.id, "attachment");
      const res = await fetch(access.url, { credentials: "same-origin" });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || "Unable to download document.");
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = docItem.originalFileName || docItem.documentName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Download failed.",
      });
    }
  }

  function openEditModal(docItem: MedicalDocumentItem) {
    setEditingDoc(docItem);
    setEditName(docItem.documentName);
    setEditCategory(docItem.category);
    setEditDate(docItem.documentDate || "");
    setEditOrg(docItem.sourceOrganisation || "");
    setEditDesc(docItem.description || "");
    setEditError("");
  }

  async function handleEditSave(e: FormEvent) {
    e.preventDefault();
    if (!editingDoc) return;
    if (!editName.trim()) {
      setEditError("Document name cannot be empty.");
      return;
    }
    setSavingEdit(true);
    setEditError("");
    try {
      await updateMedicalDocumentMetadata(editingDoc.id, {
        documentName: editName.trim(),
        category: editCategory,
        documentDate: editDate.trim() || null,
        sourceOrganisation: editOrg.trim() || null,
        description: editDesc.trim() || null,
      });
      setEditingDoc(null);
      setActionMsg({ ok: true, text: "Document details updated." });
      await loadDocuments();
      onOverviewUpdated();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Unable to update document details.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete(docId: string) {
    setDeletingId(docId);
    setActionMsg(null);
    try {
      await deleteMedicalDocument(docId);
      setConfirmDeleteId(null);
      setActionMsg({ ok: true, text: "Document permanently deleted from your records." });
      await loadDocuments();
      onOverviewUpdated();
    } catch (err) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to delete document.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function triggerBrowseDevice() {
    uploadSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    fileInputRef.current?.click();
  }

  const maxMbLabel = Math.round(maxFileSizeBytes / (1024 * 1024));
  const hasFilters =
    query.trim().length > 0 ||
    categoryFilter !== "All categories" ||
    uploadDateFrom.length > 0 ||
    uploadDateTo.length > 0;

  return (
    <div className="records-centre">
      {/* Page Header */}
      <div className="portal-page-header">
        <div>
          <div className="records-privacy-pill">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Private medical workspace · Only accessible to authorised users</span>
          </div>
          <h1>Medical Records</h1>
          <p>Securely organise and manage your medical documents in one place.</p>
        </div>
        <Button type="button" onClick={triggerBrowseDevice}>
          <Plus size={16} /> Upload Medical Records
        </Button>
      </div>

      {storageInfo && (
        <div className="records-storage-strip" role="note">
          <strong>{storageInfo.providerLabel}:</strong> <span>{storageInfo.notice}</span>
        </div>
      )}

      {/* Drag & Drop Upload Section */}
      <section ref={uploadSectionRef} className="panel records-upload-panel" aria-label="Upload medical records">
        <div
          className={`records-dropzone ${dragOver ? "drag-over" : ""}`}
          onDragEnter={(e: DragEvent) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragOver={(e: DragEvent) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            setDragOver(false);
            stageSelectedFiles(e.dataTransfer.files);
          }}
        >
          <span className="dropzone-icon">
            <Upload size={22} aria-hidden="true" />
          </span>
          <h2>Upload your medical documents</h2>
          <p>Drag and drop files here, or browse your device.</p>
          <small>
            Supported formats: PDF, JPG / JPEG, PNG, DOC / DOCX · Max {maxMbLabel} MB per file · Up
            to 10 files per batch
          </small>
          <div style={{ marginTop: "14px" }}>
            <button
              type="button"
              className="secondary-cancel-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse device files
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,application/pdf,image/jpeg,image/png,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => stageSelectedFiles(e.target.files)}
          />
        </div>

        {/* Staged Metadata Editor Queue Before Upload */}
        {stagedFiles.length > 0 && (
          <form className="staged-upload-queue" onSubmit={handleUploadSubmit}>
            <div className="staged-queue-head">
              <div>
                <h3>Confirm document details before uploading ({stagedFiles.length})</h3>
                <p>Assign category and document date for accurate clinical organisation.</p>
              </div>
              <button
                type="button"
                className="icon-text-btn"
                onClick={() => setStagedFiles([])}
                disabled={uploading}
              >
                Clear queue
              </button>
            </div>

            <div className="staged-items-stack">
              {stagedFiles.map((item) => (
                <div key={item.localId} className="staged-item-card">
                  <div className="staged-item-top">
                    <div>
                      <strong>{item.file.name}</strong>
                      <small>{formatFileSize(item.file.size)}</small>
                    </div>
                    <button
                      type="button"
                      className="icon-text-btn danger"
                      disabled={uploading}
                      onClick={() => removeStagedItem(item.localId)}
                      aria-label={`Remove ${item.file.name}`}
                    >
                      <X size={14} /> Remove
                    </button>
                  </div>

                  <div className="form-grid">
                    <label>
                      Document name *
                      <input
                        type="text"
                        value={item.documentName}
                        onChange={(e) =>
                          updateStagedItem(item.localId, { documentName: e.target.value })
                        }
                        required
                      />
                    </label>
                    <label>
                      Document category *
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateStagedItem(item.localId, {
                            category: e.target.value as MedicalDocumentCategory,
                          })
                        }
                      >
                        {MEDICAL_DOCUMENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Document date
                      <input
                        type="date"
                        value={item.documentDate}
                        onChange={(e) =>
                          updateStagedItem(item.localId, { documentDate: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Hospital or laboratory name (optional)
                      <input
                        type="text"
                        value={item.sourceOrganisation}
                        onChange={(e) =>
                          updateStagedItem(item.localId, { sourceOrganisation: e.target.value })
                        }
                        placeholder="e.g. Apollo Diagnostics, Mayo Clinic"
                      />
                    </label>
                    <label className="span-2">
                      Short description (optional)
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          updateStagedItem(item.localId, { description: e.target.value })
                        }
                        placeholder="Summary note (e.g. Pre-operative echocardiogram)"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {uploading && (
              <div className="upload-progress-wrap" role="status">
                <div className="upload-progress-meta">
                  <span>Uploading to private storage...</span>
                  <b>{uploadProgress}%</b>
                </div>
                <div className="onboarding-progress-bar">
                  <div style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}

            <div className="section-save-row">
              <Button type="submit" loading={uploading}>
                <Upload size={15} /> Upload {stagedFiles.length}{" "}
                {stagedFiles.length === 1 ? "Document" : "Documents"}
              </Button>
            </div>
          </form>
        )}

        {uploadFeedback && (
          <p className={uploadFeedback.ok ? "inline-success" : "form-error"} role="status">
            {uploadFeedback.ok && <CheckCircle2 size={15} />}
            {uploadFeedback.text}
          </p>
        )}
      </section>

      {/* Structured Medical Records Library */}
      <section className="panel records-library-panel" aria-label="Uploaded medical records library">
        <div className="records-library-toolbar">
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by document name or facility"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option>All categories</option>
            {MEDICAL_DOCUMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <label className="date-filter-field" aria-label="Filter uploaded from date">
            <Calendar size={14} aria-hidden="true" />
            <input
              type="date"
              value={uploadDateFrom}
              onChange={(e) => setUploadDateFrom(e.target.value)}
              title="Uploaded from date"
            />
          </label>

          <select
            aria-label="Sort documents"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "name")}
          >
            <option value="newest">Sort: Newest uploaded</option>
            <option value="oldest">Sort: Oldest uploaded</option>
            <option value="name">Sort: Document name (A–Z)</option>
          </select>

          <div className="view-toggle-group" role="group" aria-label="Records layout view">
            <button
              type="button"
              className={viewMode === "list" ? "active" : ""}
              onClick={() => setViewMode("list")}
            >
              <List size={14} /> List
            </button>
            <button
              type="button"
              className={viewMode === "grid" ? "active" : ""}
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid size={14} /> Grid
            </button>
          </div>
        </div>

        {actionMsg && (
          <p className={actionMsg.ok ? "inline-success" : "form-error"} role="status">
            {actionMsg.ok && <CheckCircle2 size={15} />}
            {actionMsg.text}
          </p>
        )}

        {listError && (
          <p className="form-error" role="alert">
            {listError}
          </p>
        )}

        {loading ? (
          <div className="records-loading-state">
            <LoaderCircle className="spin" size={20} />
            <span>Loading your encrypted medical records library...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="records-empty-state">
            <span className="empty-state-icon">
              <FolderOpen size={28} aria-hidden="true" />
            </span>
            <h2>No medical records yet</h2>
            <p>
              {hasFilters
                ? "No uploaded documents match your current search or category filters."
                : "Upload your prescriptions, reports and other healthcare documents to start building your medical history."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                className="secondary-cancel-btn"
                onClick={() => {
                  setQuery("");
                  setCategoryFilter("All categories");
                  setUploadDateFrom("");
                  setUploadDateTo("");
                }}
              >
                Clear filters
              </button>
            ) : (
              <Button type="button" onClick={triggerBrowseDevice}>
                <Upload size={15} /> Upload Medical Records
              </Button>
            )}
          </div>
        ) : (
          <div className={viewMode === "grid" ? "records-grid" : "records-list"}>
            {documents.map((docItem) => {
              const isImage = docItem.mimeType.startsWith("image/");
              const badgeExt = getFileExtensionLabel(docItem);
              const confirmingDelete = confirmDeleteId === docItem.id;
              return (
                <article
                  key={docItem.id}
                  className={viewMode === "grid" ? "record-grid-card" : "record-list-row"}
                >
                  <div className="record-identity">
                    <span className="record-file-badge" aria-hidden="true">
                      {isImage ? <FileImage size={19} /> : <FileText size={19} />}
                      <small>{badgeExt}</small>
                    </span>
                    <div className="record-text">
                      <strong>{docItem.documentName}</strong>
                      <div className="record-meta-sub">
                        <span className="record-cat-pill">{docItem.category}</span>
                        <span>Doc date: {formatShortDate(docItem.documentDate)}</span>
                        <span>Uploaded: {formatShortDate(docItem.uploadedAt)}</span>
                        <span>{formatFileSize(docItem.fileSize)}</span>
                      </div>
                      {(docItem.sourceOrganisation || docItem.description) && (
                        <small className="record-desc-line">
                          {[docItem.sourceOrganisation, docItem.description]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      )}
                    </div>
                  </div>

                  <div className="record-right-controls">
                    <span className={`proc-status-pill ${processingTone(docItem.processingStatus)}`}>
                      {docItem.processingLabel}
                    </span>

                    {confirmingDelete ? (
                      <div className="delete-confirm-inline">
                        <span>Delete?</span>
                        <button
                          type="button"
                          className="icon-text-btn danger"
                          disabled={deletingId === docItem.id}
                          onClick={() => void handleConfirmDelete(docItem.id)}
                        >
                          {deletingId === docItem.id ? "Deleting..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="record-actions-row">
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => setPreviewDoc(docItem)}
                          title={
                            docItem.previewable
                              ? "Preview document"
                              : "View details & download"
                          }
                        >
                          <Eye size={14} /> Preview
                        </button>
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => void handleDownload(docItem)}
                        >
                          <Download size={14} /> Download
                        </button>
                        <button
                          type="button"
                          className="icon-text-btn"
                          onClick={() => openEditModal(docItem)}
                        >
                          <Edit3 size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          className="icon-text-btn danger"
                          onClick={() => setConfirmDeleteId(docItem.id)}
                          aria-label={`Delete ${docItem.documentName}`}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Secure Authenticated Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onDownload={handleDownload}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {/* Edit Metadata Modal */}
      {editingDoc && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-doc-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingDoc(null);
          }}
        >
          <div className="modal doc-edit-modal">
            <button
              type="button"
              className="modal-close"
              onClick={() => setEditingDoc(null)}
              aria-label="Close edit modal"
            >
              <X />
            </button>
            <h2 id="edit-doc-title">Edit Document Details</h2>
            <p className="section-subcopy">
              Original uploaded file: <b>{editingDoc.originalFileName}</b>
            </p>
            <form onSubmit={handleEditSave} className="profile-crud-block">
              <label>
                Document name *
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </label>
              <label>
                Category *
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as MedicalDocumentCategory)}
                >
                  {MEDICAL_DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Document date
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </label>
              <label>
                Hospital or laboratory name (optional)
                <input
                  type="text"
                  value={editOrg}
                  onChange={(e) => setEditOrg(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label>
                Short description (optional)
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              {editError && (
                <p className="form-error" role="alert">
                  {editError}
                </p>
              )}
              <div className="inline-form-actions">
                <Button type="submit" loading={savingEdit}>
                  Save Changes
                </Button>
                <button
                  type="button"
                  className="secondary-cancel-btn"
                  onClick={() => setEditingDoc(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
