export interface PasswordCheckItem {
  id: "minLength" | "uppercase" | "lowercase" | "number" | "special";
  label: string;
  met: boolean;
}

export type PasswordStrengthLevel = "Weak" | "Medium" | "Strong";

export interface PasswordPolicyEvaluation {
  valid: boolean;
  strength: PasswordStrengthLevel;
  score: number;
  checks: PasswordCheckItem[];
  firstError: string | null;
}

/**
 * Shared frontend strong password policy validator.
 * Mirrors backend enforcement across Patient Registration, Password Reset, and Invite Activation.
 */
export function evaluatePasswordPolicy(
  password: string,
  minLength = 8,
): PasswordPolicyEvaluation {
  const checks: PasswordCheckItem[] = [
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

  const metCount = checks.filter((item) => item.met).length;
  const valid = metCount === checks.length;
  const strength: PasswordStrengthLevel = valid
    ? "Strong"
    : password.length >= minLength && metCount >= 3
      ? "Medium"
      : "Weak";

  const firstUnmet = checks.find((item) => !item.met);
  return {
    valid,
    strength,
    score: metCount,
    checks,
    firstError: firstUnmet ? `Password requires: ${firstUnmet.label.toLowerCase()}.` : null,
  };
}

/** Validate both password strength rules and confirmation match before submission. */
export function validatePasswordWithConfirmation(
  password: string,
  confirmPassword: string,
  minLength = 8,
): { valid: boolean; error: string | null; evaluation: PasswordPolicyEvaluation } {
  const evaluation = evaluatePasswordPolicy(password, minLength);
  if (!evaluation.valid) {
    return {
      valid: false,
      error: evaluation.firstError,
      evaluation,
    };
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      error: "Passwords do not match.",
      evaluation,
    };
  }
  return {
    valid: true,
    error: null,
    evaluation,
  };
}
