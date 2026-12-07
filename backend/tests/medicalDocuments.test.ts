import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/server.ts";
import { AuthStore } from "../src/authStore.ts";
import {
  InvalidStorageKeyError,
  LocalPrivateDocumentStorage,
  StorageUnavailableError,
  type DocumentStorageProvider,
} from "../src/documentStorage.ts";
import { HospitalStore } from "../src/hospitalStore.ts";
import { TreatmentCatalogueStore } from "../src/treatmentCatalogue.ts";
import { PatientPortalStore } from "../src/patientPortalStore.ts";
import { PatientProfileStore } from "../src/patientProfileStore.ts";
import { MedicalDocumentStore } from "../src/medicalDocumentStore.ts";
import type { EmailDispatchService } from "../src/emailService.ts";

class StubDisabledEmailService implements EmailDispatchService {
  isConfigured() {
    return false;
  }
  async sendPasswordResetEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendVerificationEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
  async sendAdminInviteEmail() {
    return { configured: false, sent: false, reason: "email_delivery_not_configured" };
  }
}

const VALID_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "ascii",
);
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
]);

function cookieFrom(res: Response): string {
  return (res.headers.get("set-cookie") || "").split(";")[0].trim();
}

describe("CareGo Real Medical Records Management Centre — Storage, Security & Persistence", () => {
  let tmpDir: string;
  let dbPath: string;
  let storageDir: string;
  let authStore: AuthStore;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
  let baseUrl: string;

  async function bootServer(opts?: {
    storage?: DocumentStorageProvider;
    maxFileSizeBytes?: number;
  }) {
    authStore = new AuthStore(dbPath);
    const storage = opts?.storage ?? new LocalPrivateDocumentStorage(storageDir);
    const app = createApp({
      hospitalStore: new HospitalStore(":memory:"),
      catalogueStore: new TreatmentCatalogueStore(":memory:"),
      authDeps: {
        authStore,
        patientPortalStore: new PatientPortalStore(authStore.getDatabase()),
        patientProfileStore: new PatientProfileStore(authStore.getDatabase(), authStore),
        medicalDocumentStore: new MedicalDocumentStore(authStore.getDatabase()),
        documentStorage: storage,
        maxDocumentFileSizeBytes: opts?.maxFileSizeBytes,
        emailService: new StubDisabledEmailService(),
      },
    });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "carego-docs-test-"));
    dbPath = path.join(tmpDir, "auth.sqlite");
    storageDir = path.join(tmpDir, "private-documents");
    await bootServer();
  });

  afterEach(async () => {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
    authStore?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("blocks path traversal on private storage keys", async () => {
    const storage = new LocalPrivateDocumentStorage(storageDir);
    await assert.rejects(
      () =>
        storage.putObject({
          storageKey: "../../etc/passwd",
          buffer: VALID_PDF_BYTES,
          contentType: "application/pdf",
        }),
      InvalidStorageKeyError,
    );
  });

  it("supports multi-file upload, preview/download signed tokens, metadata edit, ownership isolation, cold restart persistence, and secure deletion", async () => {
    // Register Patient 1 and verify empty library initially
    const reg1 = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Patient One",
        email: "p1.docs@example.com",
        country: "Kenya",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    assert.equal(reg1.status, 201);
    const p1Cookie = cookieFrom(reg1);

    const emptyList = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      headers: { Cookie: p1Cookie },
    });
    assert.equal(emptyList.status, 200);
    const emptyJson = (await emptyList.json()) as {
      documents: unknown[];
      storageInfo: { isProductionCloudStorage: boolean; providerKey: string };
    };
    assert.equal(emptyJson.documents.length, 0);
    assert.equal(emptyJson.storageInfo.providerKey, "local");
    assert.equal(emptyJson.storageInfo.isProductionCloudStorage, false);

    // Reject spoofed .pdf (magic-byte mismatch)
    const spoofForm = new FormData();
    spoofForm.append(
      "files",
      new Blob([Buffer.from("<script>alert(1)</script>")], { type: "application/pdf" }),
      "fake.pdf",
    );
    const spoofRes = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: p1Cookie },
      body: spoofForm,
    });
    assert.equal(spoofRes.status, 400);

    // Multi-file valid upload (1 PDF + 1 PNG) with custom metadata
    const form = new FormData();
    form.append("files", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), "Lab_Report.pdf");
    form.append("files", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "Chest_Scan.png");
    form.append(
      "itemsMetadata",
      JSON.stringify([
        {
          documentName: "Annual Blood Panel",
          category: "Blood and Laboratory Reports",
          documentDate: "2026-10-05",
          sourceOrganisation: "Nairobi Diagnostics",
          description: "CBC and metabolic panel",
        },
        {
          documentName: "Chest Radiograph Scan",
          category: "Radiology and Imaging Reports",
          documentDate: "2026-10-06",
          sourceOrganisation: "Aga Khan Imaging",
        },
      ]),
    );

    const uploadRes = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: p1Cookie },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = (await uploadRes.json()) as {
      uploaded: Array<{
        id: string;
        documentName: string;
        storageKey: string;
        processingStatus: string;
        mimeType: string;
      }>;
    };
    assert.equal(uploadJson.uploaded.length, 2);
    const labDoc = uploadJson.uploaded[0];
    assert.equal(labDoc.documentName, "Annual Blood Panel");
    assert.equal(labDoc.processingStatus, "NOT_PROCESSED");

    // Verify binary file actually exists in private disk directory
    const storedFilePath = path.join(storageDir, labDoc.storageKey);
    assert.equal(fs.existsSync(storedFilePath), true);

    // Signed retrieval token + Preview/Download byte equality + headers
    const tokRes = await fetch(`${baseUrl}/api/portal/patient/documents/${labDoc.id}/access-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: p1Cookie },
      body: JSON.stringify({ disposition: "attachment" }),
    });
    assert.equal(tokRes.status, 200);
    const tokJson = (await tokRes.json()) as { url: string };

    const contentRes = await fetch(`${baseUrl}${tokJson.url}`, {
      headers: { Cookie: p1Cookie },
    });
    assert.equal(contentRes.status, 200);
    assert.equal(contentRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(contentRes.headers.get("cache-control"), "private, no-store");
    const downloadedBuf = Buffer.from(await contentRes.arrayBuffer());
    assert.deepEqual(downloadedBuf, VALID_PDF_BYTES);

    // Tampered token rejected cleanly
    const badTokRes = await fetch(
      `${baseUrl}/api/portal/patient/documents/${labDoc.id}/content?token=invalid.token`,
      { headers: { Cookie: p1Cookie } },
    );
    assert.equal(badTokRes.status, 403);

    // Metadata update + search/filter/sort
    const patchRes = await fetch(`${baseUrl}/api/portal/patient/documents/${labDoc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: p1Cookie },
      body: JSON.stringify({
        documentName: "Updated Cardiac Discharge Summary",
        category: "Discharge Summaries",
        documentDate: "2026-10-12",
        sourceOrganisation: "Nairobi Heart Centre",
        description: "Updated discharge summary notes",
      }),
    });
    assert.equal(patchRes.status, 200);

    const searchRes = await fetch(
      `${baseUrl}/api/portal/patient/documents?category=${encodeURIComponent("Discharge Summaries")}&q=Cardiac`,
      { headers: { Cookie: p1Cookie } },
    );
    assert.equal(searchRes.status, 200);
    const searchJson = (await searchRes.json()) as { documents: Array<{ documentName: string }> };
    assert.equal(searchJson.documents.length, 1);
    assert.equal(searchJson.documents[0].documentName, "Updated Cardiac Discharge Summary");

    // Ownership isolation: Patient 2 cannot read, download, edit, or delete Patient 1's document
    const reg2 = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Patient Two",
        email: "p2.docs@example.com",
        country: "Nigeria",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    const p2Cookie = cookieFrom(reg2);

    const crossContent = await fetch(
      `${baseUrl}/api/portal/patient/documents/${labDoc.id}/content`,
      { headers: { Cookie: p2Cookie } },
    );
    assert.equal(crossContent.status, 403);

    const crossEdit = await fetch(`${baseUrl}/api/portal/patient/documents/${labDoc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: p2Cookie },
      body: JSON.stringify({
        documentName: "Hacked",
        category: "Other Documents",
      }),
    });
    assert.equal(crossEdit.status, 403);

    const crossDelete = await fetch(`${baseUrl}/api/portal/patient/documents/${labDoc.id}`, {
      method: "DELETE",
      headers: { Cookie: p2Cookie },
    });
    assert.equal(crossDelete.status, 403);

    // Cold server restart + logout + re-login persistence
    await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Cookie: p1Cookie } });
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    authStore.close();

    await bootServer();

    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "p1.docs@example.com",
        password: "CareGoUser#2026",
        expectedRole: "PATIENT",
      }),
    });
    assert.equal(relogin.status, 200);
    const reloginCookie = cookieFrom(relogin);

    const afterRestartList = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      headers: { Cookie: reloginCookie },
    });
    assert.equal(afterRestartList.status, 200);
    const afterRestartJson = (await afterRestartList.json()) as {
      documents: Array<{ id: string; documentName: string }>;
    };
    assert.equal(afterRestartJson.documents.length, 2);

    // Secure deletion removes DB row AND deletes physical binary on disk
    const delRes = await fetch(`${baseUrl}/api/portal/patient/documents/${labDoc.id}`, {
      method: "DELETE",
      headers: { Cookie: reloginCookie },
    });
    assert.equal(delRes.status, 200);
    assert.equal(fs.existsSync(storedFilePath), false);
  });

  it("enforces configurable file size limits and rolls back safely on storage provider failure", async () => {
    // Restart server with 1 KB max file size limit & register user
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    authStore.close();

    await bootServer({ maxFileSizeBytes: 512 });

    const reg = await fetch(`${baseUrl}/api/auth/register/patient`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Size Tester",
        email: "size.tester@example.com",
        country: "India",
        password: "CareGoUser#2026",
        confirmPassword: "CareGoUser#2026",
        acceptedTerms: true,
      }),
    });
    const cookie = cookieFrom(reg);

    const bigPdf = Buffer.concat([VALID_PDF_BYTES, Buffer.alloc(1024, "A")]);
    const bigForm = new FormData();
    bigForm.append("files", new Blob([bigPdf], { type: "application/pdf" }), "too_large.pdf");

    const tooBigRes = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: cookie },
      body: bigForm,
    });
    assert.equal(tooBigRes.status, 400);

    // Storage failure handling -> 503 and zero dangling DB rows!
    server.closeAllConnections?.();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    authStore.close();

    const failingStorage: DocumentStorageProvider = {
      async putObject() {
        throw new StorageUnavailableError("Simulated object storage outage.");
      },
      async getObjectBuffer() {
        throw new StorageUnavailableError("Simulated object storage outage.");
      },
      async deleteObject() {
        // no-op
      },
      describe() {
        return {
          providerKey: "s3",
          providerLabel: "Failing Bucket",
          isProductionCloudStorage: true,
          notice: "Simulated failing storage",
        };
      },
    };

    await bootServer({ storage: failingStorage });
    const relogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "size.tester@example.com",
        password: "CareGoUser#2026",
        expectedRole: "PATIENT",
      }),
    });
    const reloginCookie = cookieFrom(relogin);

    const okForm = new FormData();
    okForm.append("files", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), "good.pdf");

    const failUploadRes = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      method: "POST",
      headers: { Cookie: reloginCookie },
      body: okForm,
    });
    assert.equal(failUploadRes.status, 503);

    const listAfterFail = await fetch(`${baseUrl}/api/portal/patient/documents`, {
      headers: { Cookie: reloginCookie },
    });
    const listJson = (await listAfterFail.json()) as { documents: unknown[] };
    assert.equal(listJson.documents.length, 0);
  });
});
