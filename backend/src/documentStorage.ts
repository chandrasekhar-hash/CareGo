import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.ts";

export class StorageUnavailableError extends Error {
  readonly code = "storage_unavailable";
  readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

export class InvalidStorageKeyError extends Error {
  readonly code = "invalid_storage_key";
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "InvalidStorageKeyError";
  }
}

export interface DocumentStorageInfo {
  providerKey: "local" | "s3";
  providerLabel: string;
  isProductionCloudStorage: boolean;
  notice: string;
}

export interface DocumentStorageProvider {
  putObject(input: { storageKey: string; buffer: Buffer; contentType: string }): Promise<void>;
  getObjectBuffer(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
  describe(): DocumentStorageInfo;
}

/** Validate storageKey is strictly safe relative path under `patients/<patientId>/<filename>` */
export function assertValidStorageKey(storageKey: string): string {
  const clean = storageKey.trim();
  if (
    !clean ||
    clean.startsWith("/") ||
    clean.startsWith("\\") ||
    clean.includes("..") ||
    clean.includes("\0") ||
    !/^patients\/[A-Za-z0-9-]{8,64}\/[A-Za-z0-9._-]{8,120}$/.test(clean)
  ) {
    throw new InvalidStorageKeyError("Invalid private document storage key.");
  }
  return clean;
}

/**
 * Private local filesystem storage adapter intended for development/local verification.
 * Stores files strictly outside public web routes and prevents path traversal.
 */
export class LocalPrivateDocumentStorage implements DocumentStorageProvider {
  private readonly rootDir: string;

  constructor(rootDir = config.documentLocalStorageDir) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(storageKey: string): string {
    const safeKey = assertValidStorageKey(storageKey);
    const resolved = path.resolve(this.rootDir, safeKey);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new InvalidStorageKeyError("Path traversal outside private storage root rejected.");
    }
    return resolved;
  }

  async putObject(input: { storageKey: string; buffer: Buffer; contentType: string }): Promise<void> {
    const targetPath = this.resolveSafePath(input.storageKey);
    try {
      await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
      await fs.writeFile(targetPath, input.buffer, { mode: 0o600 });
    } catch {
      throw new StorageUnavailableError(
        "Unable to store medical document in private server storage.",
      );
    }
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      const stat = await fs.lstat(targetPath);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new StorageUnavailableError("Stored document target is invalid.");
      }
      return await fs.readFile(targetPath);
    } catch (err) {
      if (err instanceof StorageUnavailableError) throw err;
      throw new StorageUnavailableError(
        "Document binary could not be retrieved from private storage.",
      );
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.rm(targetPath, { force: true });
    } catch {
      throw new StorageUnavailableError("Unable to remove file from private storage.");
    }
  }

  describe(): DocumentStorageInfo {
    return {
      providerKey: "local",
      providerLabel: "Private Server Storage (Local Development)",
      isProductionCloudStorage: false,
      notice:
        "Local development private storage is active: encrypted transport and server-side ownership checks apply, and files remain outside any public web directory. Configure S3-compatible private object storage for cloud deployment.",
    };
  }
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * AWS Signature V4 S3-compatible private object storage adapter (supports AWS S3,
 * Cloudflare R2, MinIO, and Supabase S3-compatible buckets).
 */
export class S3CompatibleDocumentStorage implements DocumentStorageProvider {
  private readonly endpoint: string;
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly forcePathStyle: boolean;
  private readonly fetchImpl: typeof fetch;

  constructor(opts?: {
    endpoint?: string;
    region?: string;
    bucket?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    forcePathStyle?: boolean;
    fetchImpl?: typeof fetch;
  }) {
    this.endpoint = (opts?.endpoint ?? config.s3Endpoint).replace(/\/+$/, "");
    this.region = opts?.region ?? config.s3Region;
    this.bucket = opts?.bucket ?? config.s3Bucket;
    this.accessKeyId = opts?.accessKeyId ?? config.s3AccessKeyId;
    this.secretAccessKey = opts?.secretAccessKey ?? config.s3SecretAccessKey;
    this.forcePathStyle = opts?.forcePathStyle ?? config.s3ForcePathStyle;
    this.fetchImpl = opts?.fetchImpl ?? fetch;
  }

  private assertConfigured() {
    if (!this.endpoint || !this.bucket || !this.accessKeyId || !this.secretAccessKey) {
      throw new StorageUnavailableError(
        "Cloud object storage (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) is not completely configured.",
      );
    }
  }

  private signAndBuildRequest(
    method: "PUT" | "GET" | "DELETE",
    storageKey: string,
    payload: Buffer,
    contentType?: string,
  ): { url: string; headers: Record<string, string> } {
    this.assertConfigured();
    const safeKey = assertValidStorageKey(storageKey);
    const parsedEndpoint = new URL(this.endpoint);
    const encodedKey = safeKey.split("/").map(encodeURIComponent).join("/");

    const host = this.forcePathStyle
      ? parsedEndpoint.host
      : `${this.bucket}.${parsedEndpoint.host}`;
    const canonicalUri = this.forcePathStyle
      ? `/${encodeURIComponent(this.bucket)}/${encodedKey}`
      : `/${encodedKey}`;
    const url = `${parsedEndpoint.protocol}//${host}${canonicalUri}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(payload);

    const headersToSign: Record<string, string> = {
      host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
    };
    if (contentType) {
      headersToSign["content-type"] = contentType;
    }

    const sortedKeys = Object.keys(headersToSign).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
    const signedHeaders = sortedKeys.join(";");
    const canonicalRequest = [
      method,
      canonicalUri,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmacSha256(`AWS4${this.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign, "utf8")
      .digest("hex");

    return {
      url,
      headers: {
        ...headersToSign,
        Authorization: `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  async putObject(input: { storageKey: string; buffer: Buffer; contentType: string }): Promise<void> {
    const reqInfo = this.signAndBuildRequest("PUT", input.storageKey, input.buffer, input.contentType);
    const res = await this.fetchImpl(reqInfo.url, {
      method: "PUT",
      headers: reqInfo.headers,
      body: new Uint8Array(input.buffer),
    });
    if (!res.ok) {
      throw new StorageUnavailableError(`Cloud storage upload failed (${res.status}).`);
    }
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const reqInfo = this.signAndBuildRequest("GET", storageKey, Buffer.alloc(0));
    const res = await this.fetchImpl(reqInfo.url, {
      method: "GET",
      headers: reqInfo.headers,
    });
    if (!res.ok) {
      throw new StorageUnavailableError(`Cloud storage download failed (${res.status}).`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(storageKey: string): Promise<void> {
    const reqInfo = this.signAndBuildRequest("DELETE", storageKey, Buffer.alloc(0));
    const res = await this.fetchImpl(reqInfo.url, {
      method: "DELETE",
      headers: reqInfo.headers,
    });
    if (!res.ok && res.status !== 204 && res.status !== 404) {
      throw new StorageUnavailableError(`Cloud storage deletion failed (${res.status}).`);
    }
  }

  describe(): DocumentStorageInfo {
    return {
      providerKey: "s3",
      providerLabel: `Private Cloud Bucket (${this.bucket || "unconfigured"})`,
      isProductionCloudStorage: Boolean(this.endpoint && this.bucket && this.accessKeyId),
      notice:
        "Connected to private S3-compatible object storage with authenticated server-side access controls.",
    };
  }
}

export function createDefaultDocumentStorage(): DocumentStorageProvider {
  if (config.documentStorageProvider === "s3") {
    return new S3CompatibleDocumentStorage();
  }
  return new LocalPrivateDocumentStorage();
}
