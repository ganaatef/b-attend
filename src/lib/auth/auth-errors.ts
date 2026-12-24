/**
 * Error and notice codes returned by the auth server actions (login,
 * password reset/change, invitation acceptance).
 *
 * Actions return a code plus an English fallback; the client shows the
 * translation under auth.errors.<CODE> / auth.notices.<CODE>, so Arabic users
 * never see English server text. Pure module (no "use server").
 */

export const AUTH_ERROR_MESSAGES_EN = {
  INVALID_INPUT: "Please check the form and try again.",
  INVALID_EMAIL: "Enter a valid email address.",
  PASSWORD_REQUIRED: "Password is required.",
  INVALID_CREDENTIALS: "Invalid email or password.",
  ACCOUNT_LOCKED: "Too many wrong passwords. Wait 15 minutes, or choose “Forgot password” to set a new one and sign in right away.",
  SUBSCRIPTION_INACTIVE: "Your company's subscription is not active. Ask the company owner to complete billing activation.",
  PASSWORD_TOO_SHORT: "Password must be at least 10 characters.",
  PASSWORD_TOO_LONG: "Password is too long.",
  PASSWORD_NEEDS_LETTER: "Password must include at least one letter.",
  PASSWORD_NEEDS_DIGIT: "Password must include at least one number.",
  PASSWORDS_DO_NOT_MATCH: "Passwords do not match.",
  CURRENT_PASSWORD_REQUIRED: "Current password is required.",
  CURRENT_PASSWORD_INCORRECT: "Current password is incorrect.",
  NOT_SIGNED_IN: "You must be signed in to change your password.",
  USER_NOT_FOUND: "User not found.",
  RESET_LINK_INVALID: "This reset link is invalid or has expired. Request a new one.",
  INVITE_INVALID: "This invitation is invalid or has already been used.",
  INVITE_EXPIRED: "This invitation has expired. Ask your company administrator for a new invitation.",
  INVITE_WORKSPACE_INACTIVE: "This company workspace is not currently active. Contact your company administrator.",
  INVITE_NO_ROLE: "This invitation has no access role. Ask your company administrator to resend it.",
  INVITE_OWNER_TRANSFER: "Owner access must be transferred through the protected ownership flow.",
  INVITE_EMAIL_EXISTS: "An account with this email already exists in this company.",
  INVITE_EMPLOYEE_HAS_ACCOUNT: "This employee already has an app account.",
  INVITE_EMPLOYEE_UNAVAILABLE: "The linked employee record is no longer available.",
  INVITE_CLOSED: "This invitation is no longer available.",
  INVITE_ALREADY_ACCEPTED: "This account was already created. Sign in instead.",
  INVITE_FAILED: "Could not activate the account. Please try again.",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERROR_MESSAGES_EN;

export const AUTH_NOTICE_MESSAGES_EN = {
  RESET_LINK_SENT: "If an account exists with this email, a reset link has been sent.",
  PASSWORD_RESET_DONE: "Password reset successful. You can now sign in.",
  INVITE_ACCEPTED: "Your TeamLano account is ready. You can sign in now.",
} as const;

export type AuthNoticeCode = keyof typeof AUTH_NOTICE_MESSAGES_EN;

export function isAuthErrorCode(value: unknown): value is AuthErrorCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AUTH_ERROR_MESSAGES_EN, value);
}

/** Failure result for an auth action: a code for translation plus English text. */
export function authFailure(code: AuthErrorCode) {
  return { ok: false as const, errorCode: code, error: AUTH_ERROR_MESSAGES_EN[code] };
}

/**
 * Turns a zod issue message into an error code. Auth schemas use codes as
 * their messages; anything else falls back to the given code.
 */
export function issueCode(message: string | undefined, fallback: AuthErrorCode = "INVALID_INPUT"): AuthErrorCode {
  return isAuthErrorCode(message) ? message : fallback;
}
