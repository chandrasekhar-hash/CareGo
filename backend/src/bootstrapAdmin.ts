import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { AuthStore } from "./authStore.ts";
import { buildTotpUri, generateTotpSecret } from "./authSecurity.ts";
import { evaluatePasswordPolicy } from "./passwordPolicy.ts";

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function run() {
  const email = (getArg("email") || "").trim();
  const fullName = (getArg("name") || "").trim();
  let password = (getArg("password") || "").trim();
  const withMfa = process.argv.includes("--enable-mfa");

  if (!email || !email.includes("@") || !fullName) {
    console.error(
      "Usage: npm run auth:create-admin -- --email admin@carego.example --name \"Operations Admin\" [--enable-mfa]",
    );
    process.exit(1);
  }

  if (!password) {
    const rl = readline.createInterface({ input, output });
    password = (await rl.question("Enter initial administrator password (min 12 chars): ")).trim();
    rl.close();
  }

  const pwEval = evaluatePasswordPolicy(password, 12);
  if (!pwEval.valid) {
    console.error(pwEval.firstError || "Administrator password does not meet strength requirements.");
    process.exit(1);
  }

  const store = new AuthStore();
  if (store.findUserByEmail(email)) {
    console.error(`An account for ${email} already exists.`);
    store.close();
    process.exit(1);
  }

  const mfaSecret = withMfa ? generateTotpSecret() : null;
  const admin = store.createPrivilegedUser({
    email,
    fullName,
    role: "ADMIN",
    status: "ACTIVE",
    password,
    emailVerified: true,
    mfaSecret,
    mfaEnabled: Boolean(mfaSecret),
  });

  console.log(`Created ADMIN account: ${admin.email} (id=${admin.id})`);
  if (mfaSecret) {
    console.log(`TOTP MFA secret: ${mfaSecret}`);
    console.log(`Provisioning URI: ${buildTotpUri(mfaSecret, admin.email)}`);
  }
  store.close();
}

run().catch((err) => {
  console.error("Failed to create administrator account:", err);
  process.exit(1);
});
