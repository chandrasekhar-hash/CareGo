import type { RefinementCtx } from "zod";

export interface PasswordRequirementCheck {
  id: "minLength" | "uppercase" | "lowercase" | "number" | "special";
  label: string;
  met: boolean;
}

export interface PasswordValidationResult {
  valid: boolean;
  strength: "Weak" | "Medium" | "Strong";
  checks: PasswordRequirementCheck[];
  firstError: string | null;
}

/**
 * Evaluate CareGo strong password policy:
 * 1. Minimum `minLength` characters (default 8)
 * 2. At least one uppercase letter (A-Z)
 * 3. At least one lowercase letter (a-z)
 * 4. At least one number (0-9)
 * 5. At least one special character (e.g. @, #, $, %, !, &)
 */
export function evaluatePasswordPolicy(
  password: string,
  minLength = 8,
): PasswordValidationResult {
  const checks: PasswordRequirementCheck[] = [
    {
      id: "minLength",
      label: `Minimum ${minLength} characters`,
      met: password.length >= minLength,
    },
    {
      id: "uppercase",
      label: "At least one uppercase letter (A–Z)",
      met: /[A-Z]/.test(password),
    },
    {
      id: "lowercase",
      label: "At least one lowercase letter (a–z)",
      met: /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "At least one number (0–9)",
      met: /[0-9]/.test(password),
    },
    {
      id: "special",
      label: "At least one special character (e.g. @, #, $, %, !, &)",
      met: /[^A-Za-z0-9\s]/.test(password),
    },
  ];

  const metCount = checks.filter((c) => c.met).length;
  const valid = metCount === checks.length;
  const strength: "Weak" | "Medium" | "Strong" = valid
    ? "Strong"
    : password.length >= minLength && metCount >= 3
      ? "Medium"
      : "Weak";

  const unmet = checks.find((c) => !c.met);
  return {
    valid,
    strength,
    checks,
    firstError: unmet ? `Password requirement not met: ${unmet.label}.` : null,
  };
}

/** Attach CareGo strong password validation issues to a Zod object field. */
export function addStrongPasswordIssues(
  password: string,
  ctx: RefinementCtx,
  pathKey: string,
  minLength = 8,
): void {
  const evaluation = evaluatePasswordPolicy(password, minLength);
  if (!evaluation.valid) {
    ctx.addIssue({
      code: "custom",
      path: [pathKey],
      message:
        evaluation.firstError ||
        "Password must meet all CareGo strength requirements.",
    });
  }
}
