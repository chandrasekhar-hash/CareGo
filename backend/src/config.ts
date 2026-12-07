import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const backendEnvFile = path.resolve(import.meta.dirname, "../.env");
const envFileExists = fs.existsSync(backendEnvFile);

// Load backend/.env before reading any environment configuration
dotenv.config({ path: backendEnvFile });

const rawGroqKey = (process.env.GROQ_API_KEY || "").trim();
const isPlaceholderKey = /^your_.*here$/i.test(rawGroqKey);
const groqConfigured = Boolean(rawGroqKey) && !isPlaceholderKey;

const groqModel = (process.env.GROQ_MODEL || "openai/gpt-oss-20b").trim();

const rawResendKey = (process.env.RESEND_API_KEY || "").trim();
const isPlaceholderResendKey = /^your_.*here$/i.test(rawResendKey);
const rawEmailFrom = (process.env.EMAIL_FROM || "").trim();
const emailConfigured =
  Boolean(rawResendKey) && !isPlaceholderResendKey && Boolean(rawEmailFrom);

const rawGoogleMapsKey = (process.env.GOOGLE_MAPS_SERVER_API_KEY || "").trim();
const isPlaceholderGoogleMapsKey = /^your_.*here$/i.test(rawGoogleMapsKey);
const googleMapsConfigured = Boolean(rawGoogleMapsKey) && !isPlaceholderGoogleMapsKey;

const documentStorageProviderRaw = (process.env.DOCUMENT_STORAGE_PROVIDER || "local").trim().toLowerCase();
const documentStorageProvider =
  documentStorageProviderRaw === "s3" ? ("s3" as const) : ("local" as const);
const maxFileSizeMb = Math.min(100, Math.max(1, Number(process.env.DOCUMENT_MAX_FILE_SIZE_MB || 20)));

export const config = {
  provider: "groq" as const,
  groqApiKey: rawGroqKey,
  groqConfigured,
  groqModel,
  groqFallbackModel: (process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-120b").trim(),
  groqExtractorModel: (process.env.GROQ_EXTRACTOR_MODEL || groqModel).trim(),
  groqBaseUrl: (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, ""),
  port: Number(process.env.PORT || 8787),
  corsOrigin: (process.env.CORS_ORIGIN || "http://localhost:5173").trim(),
  appBaseUrl: (process.env.APP_BASE_URL || process.env.CORS_ORIGIN || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, ""),
  requestTimeoutMs: Math.max(5000, Number(process.env.REQUEST_TIMEOUT_MS || 55000)),
  maxRetries: Math.min(3, Math.max(0, Number(process.env.MAX_RETRIES || 3))),
  maxOutputTokens: Math.min(3000, Math.max(500, Number(process.env.MAX_OUTPUT_TOKENS || 1800))),
  searchBudgetPerCountry: Math.min(3, Math.max(1, Number(process.env.SEARCH_BUDGET_PER_COUNTRY || 2))),
  enableSecondarySearchFallback: process.env.ENABLE_SECONDARY_SEARCH_FALLBACK !== "false",
  cacheTtlHours: Number(process.env.CACHE_TTL_HOURS || 24),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 10),
  loginRateLimitWindowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || 900000),
  loginRateLimitMaxRequests: Number(process.env.LOGIN_RATE_LIMIT_MAX_REQUESTS || 15),
  adminLoginRateLimitMaxRequests: Number(process.env.ADMIN_LOGIN_RATE_LIMIT_MAX_REQUESTS || 5),
  recoveryRateLimitMaxRequests: Number(process.env.RECOVERY_RATE_LIMIT_MAX_REQUESTS || 5),
  maxBodyBytes: 16 * 1024,
  cacheFilePath: path.resolve(import.meta.dirname, "../.cache/research-cache.json"),
  authDbPath: path.resolve(import.meta.dirname, "../.cache/auth.sqlite"),
  sessionCookieName: "carego_session",
  sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 24)),
  rememberMeTtlDays: Math.max(1, Number(process.env.REMEMBER_ME_TTL_DAYS || 30)),
  resendApiKey: rawResendKey,
  emailFrom: rawEmailFrom,
  emailConfigured,
  requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === "true",
  googleMapsServerApiKey: rawGoogleMapsKey,
  googleMapsConfigured,
  googleMapsPlacesTimeoutMs: Math.max(3000, Number(process.env.GOOGLE_MAPS_TIMEOUT_MS || 12000)),
  documentStorageProvider,
  documentLocalStorageDir: (
    process.env.DOCUMENT_LOCAL_STORAGE_DIR ||
    path.resolve(import.meta.dirname, "../.cache/private-documents")
  ).trim(),
  documentMaxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
  documentSigningSecret: (process.env.DOCUMENT_SIGNING_SECRET || "").trim(),
  s3Endpoint: (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, ""),
  s3Region: (process.env.S3_REGION || "us-east-1").trim(),
  s3Bucket: (process.env.S3_BUCKET || "").trim(),
  s3AccessKeyId: (process.env.S3_ACCESS_KEY_ID || "").trim(),
  s3SecretAccessKey: (process.env.S3_SECRET_ACCESS_KEY || "").trim(),
  s3ForcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
  envFileExists,
};

export function getSafeConfigStatus() {
  return {
    provider: config.provider,
    hasGroqApiKey: config.groqConfigured,
    groqConfigured: config.groqConfigured,
    googleMapsConfigured: config.googleMapsConfigured,
    envFileExists: config.envFileExists,
    expectedEnvFile: "backend/.env",
    expectedEnvVariable: "GROQ_API_KEY",
    apiBaseUrl: config.groqBaseUrl,
    researchEndpoint: `${config.groqBaseUrl}/chat/completions`,
    modelConfigured: config.groqModel,
    searchTool: "browser_search",
    maxRetries: config.maxRetries,
    maxOutputTokens: config.maxOutputTokens,
    searchBudgetPerCountry: config.searchBudgetPerCountry,
    cacheTtlHours: config.cacheTtlHours,
    auth: {
      provider: "sqlite-scrypt-sessions",
      emailDeliveryConfigured: config.emailConfigured,
      requireEmailVerification: config.requireEmailVerification,
      mfaSupported: true,
    },
  };
}
