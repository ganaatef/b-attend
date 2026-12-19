/**
 * The one password rule for every place a person sets a password:
 * invitation acceptance, password reset and password change.
 *
 * At least 10 characters, with at least one letter and one digit (any
 * script: Arabic letters and Arabic-Indic digits count). Pure module, safe
 * for client components and tests.
 */
import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordPolicyError =
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_LONG"
  | "PASSWORD_NEEDS_LETTER"
  | "PASSWORD_NEEDS_DIGIT";

/** Returns the first rule the password breaks, or null when it is acceptable. */
export function checkPasswordPolicy(password: string): PasswordPolicyError | null {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return "PASSWORD_TOO_SHORT";
  if (length > PASSWORD_MAX_LENGTH) return "PASSWORD_TOO_LONG";
  if (!/\p{L}/u.test(password)) return "PASSWORD_NEEDS_LETTER";
  if (!/\p{Nd}/u.test(password)) return "PASSWORD_NEEDS_DIGIT";
  return null;
}

/** Zod schema for a new password; the issue message is the error code. */
export const newPasswordSchema = z.string().superRefine((value, ctx) => {
  const error = checkPasswordPolicy(value);
  if (error) ctx.addIssue({ code: "custom", message: error });
});
