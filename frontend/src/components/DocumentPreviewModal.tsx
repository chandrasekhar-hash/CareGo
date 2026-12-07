import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LoaderCircle,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatFileSize, issueDocumentAccessUrl } from "../lib/medicalDocumentsApi";
import type { MedicalDocumentItem } from "../types/medicalDocuments";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function formatDate(iso: string | null): string {
  if (!iso) return "Not provided";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function DocumentPreviewModal({
  document: docItem,
  onDownload,
  onClose,
}: {
  document: MedicalDocumentItem;
  onDownload: (docItem: MedicalDocumentItem) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [imageObjectUrl, setImageObjectUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1.15);

  const isPdf = docItem.mimeType === "application/pdf";
  const isImage = docItem.mimeType === "image/jpeg" || docItem.mimeType === "image/png";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;
    setLoading(true);
    setError("");
    setImageObjectUrl(null);
    setNumPages(0);
    setPageNumber(1);

    async function loadContent() {
      try {
        if (!docItem.previewable) {
          setLoading(false);
          return;
        }
        // Obtain short-lived authenticated access URL and fetch binary over credentials
        const access = await issueDocumentAccessUrl(docItem.id, "inline");
        const res = await fetch(access.url, { credentials: "same-origin" });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Unable to retrieve preview (${res.status}).`);
        }

        if (isImage) {
          const blob = await res.blob();
          createdBlobUrl = URL.createObjectURL(blob);
          if (active) setImageObjectUrl(createdBlobUrl);
        } else if (isPdf) {
          const buffer = await res.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
          loadingTaskRef.current = loadingTask;
          const pdfDoc = await loadingTask.promise;
          if (!active) {
            void loadingTask.destroy();
            return;
          }
          pdfDocRef.current = pdfDoc;
          setNumPages(pdfDoc.numPages);
          setPageNumber(1);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to render document preview.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadContent();

    return () => {
      active = false;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      }
      pdfDocRef.current = null;
    };
  }, [docItem.id, docItem.previewable, isImage, isPdf]);

  // Render active PDF page onto canvas whenever pageNumber or zoom changes
  useEffect(() => {
    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    async function renderPage() {
      const pdfDoc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!pdfDoc || !canvas || !isPdf) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom });
        const context = canvas.getContext("2d");
        if (!context) return;
        const outputScale = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

        renderTask = page.render({
          canvas,
          canvasContext: context,
          transform,
          viewport,
        });
        await renderTask.promise;
      } catch {
        // Ignore cancelled render tasks
      }
    }

    if (numPages > 0) {
      void renderPage();
    }

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [isPdf, numPages, pageNumber, zoom]);

  return (
    <div
      className="modal-backdrop doc-preview-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-doc-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal doc-preview-modal">
        <div className="doc-preview-header">
          <div>
            <span className="eyebrow">SECURE DOCUMENT VIEWER</span>
            <h2 id="preview-doc-title">{docItem.documentName}</h2>
            <div className="doc-preview-meta-pills">
              <span>{docItem.category}</span>
              <span>Doc date: {formatDate(docItem.documentDate)}</span>
              {docItem.sourceOrganisation && <span>Source: {docItem.sourceOrganisation}</span>}
              <span>{formatFileSize(docItem.fileSize)}</span>
              <span>Status: {docItem.processingLabel}</span>
            </div>
          </div>
          <div className="doc-preview-header-actions">
            <button
              type="button"
              className="secondary-cancel-btn"
              onClick={() => onDownload(docItem)}
            >
              <Download size={15} /> Download
            </button>
            <button
              type="button"
              className="doc-preview-close"
              onClick={onClose}
              aria-label="Close preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {(isPdf || isImage) && !loading && !error && (
          <div className="doc-preview-toolbar">
            {isPdf && numPages > 0 && (
              <div className="pdf-page-controls">
                <button
                  type="button"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  aria-label="Previous PDF page"
                >
                  <ChevronLeft size={15} /> Previous
                </button>
                <span>
                  Page <b>{pageNumber}</b> of <b>{numPages}</b>
                </span>
                <button
                  type="button"
                  disabled={pageNumber >= numPages}
                  onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                  aria-label="Next PDF page"
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            )}

            <div className="pdf-zoom-controls">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
                aria-label="Zoom out"
              >
                <ZoomOut size={15} />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.4, Math.round((z + 0.15) * 100) / 100))}
                aria-label="Zoom in"
              >
                <ZoomIn size={15} />
              </button>
            </div>
          </div>
        )}

        <div className="doc-preview-stage">
          {loading ? (
            <div className="doc-preview-state">
              <LoaderCircle className="spin" size={24} />
              <p>Retrieving authenticated document preview...</p>
            </div>
          ) : error ? (
            <div className="doc-preview-state error">
              <p>{error}</p>
            </div>
          ) : !docItem.previewable ? (
            <div className="doc-preview-state">
              <FileText size={32} />
              <strong>In-browser preview is available for PDF, JPG, and PNG files</strong>
              <p>
                {docItem.originalFileName} ({docItem.mimeType}) can be downloaded securely for
                viewing on your device.
              </p>
              <button
                type="button"
                className="button button-primary"
                onClick={() => onDownload(docItem)}
              >
                <Download size={15} /> Download Document
              </button>
            </div>
          ) : isImage && imageObjectUrl ? (
            <img
              src={imageObjectUrl}
              alt={docItem.documentName}
              style={{ maxWidth: `${Math.round(zoom * 100)}%` }}
              className="doc-preview-image"
            />
          ) : isPdf ? (
            <canvas ref={canvasRef} className="doc-preview-pdf-canvas" />
          ) : null}
        </div>
      </div>
    </div>
  );
}
