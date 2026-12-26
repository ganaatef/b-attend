"use server";

/**
 * TeamLano auth Server Actions — logout, signup request, contact, demo
 * request, forgot/reset/change password. Sign-in lives in launch-actions.ts.
 *
 * Validation: zod. Password: bcrypt via @/lib/auth/password. Session: jose JWT
 * via @/lib/auth/session. Audit: @/lib/auth/audit.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { destroySession, getSession } from "@/lib/auth/session";
import { logPlatformEvent } from "@/lib/auth/audit";
import { notifyPlatformAfterCommit } from "@/lib/notifications/platform-push";
import {
  generateResetToken,
  generatePlatformResetToken,
  verifyResetToken,
  verifyPlatformResetToken,
  markTokenUsed,
  markPlatformTokenUsed,
} from "@/lib/auth/password-reset";
import { newPasswordSchema } from "@/lib/auth/password-policy";
import {
  AUTH_NOTICE_MESSAGES_EN,
  authFailure,
  issueCode,
  type AuthErrorCode,
  type AuthNoticeCode,
} from "@/lib/auth/auth-errors";
import { sendTransactionalEmail } from "@/lib/email/transactional";
import { alreadyRegisteredEmail, passwordResetEmail, trialReadyEmail } from "@/lib/email/templates";
import { selfSignupOpen } from "@/lib/onboarding/self-signup";
import { provisionCompanyFromLead } from "@/lib/onboarding/provision-company";

// ─────────────────────────────────────────────
// LOGOUT
// ─────────────────────────────────────────────

export async function logoutAction(): Promise<void> {
  await destroySession();
  revalidatePath("/");
  redirect("/login");
}

// ─────────────────────────────────────────────
// SIGNUP REQUEST (sales-led onboarding)
// The public /signup form only records a lead. It never creates a company,
// a user or a password: a platform admin creates the company from the lead
// and sends the owner an invitation link.
// ─────────────────────────────────────────────

export type SignupRequestField =
  | "companyName"
  | "contactName"
  | "phone"
  | "email"
  | "employeesCount"
  | "branchesCount"
  | "city"
  | "message";

export type SignupRequestErrorCode = "required" | "invalidEmail" | "invalidPhone" | "invalidNumber" | "tooLong";

const optionalCount = (max: number) =>
  z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z.coerce.number({ message: "invalidNumber" }).int("invalidNumber").min(0, "invalidNumber").max(max, "invalidNumber").optional(),
  );

const SignupRequestSchema = z.object({
  companyName: z.string().trim().min(2, "required").max(120, "tooLong"),
  contactName: z.string().trim().min(2, "required").max(120, "tooLong"),
  phone: z.string().trim().min(6, "invalidPhone").max(32, "invalidPhone").regex(/^[+0-9\s()-]+$/, "invalidPhone"),
  email: z.string().trim().max(254, "tooLong").email("invalidEmail"),
  employeesCount: optionalCount(100_000),
  branchesCount: optionalCount(10_000),
  city: z.string().trim().max(80, "tooLong").optional(),
  message: z.string().trim().max(2000, "tooLong").optional(),
});

export type SignupRequestState =
  | { ok: false; fieldErrors?: Partial<Record<SignupRequestField, SignupRequestErrorCode>>; formError?: "generic" }
  /** checkEmail: the account is ready and its link was emailed. */
  | { ok: true; checkEmail?: boolean };

const SIGNUP_ERROR_CODES = new Set<string>(["required", "invalidEmail", "invalidPhone", "invalidNumber", "tooLong"]);

export async function signupRequestAction(_prev: SignupRequestState, formData: FormData): Promise<SignupRequestState> {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const parsed = SignupRequestSchema.safeParse({
    companyName: text("companyName"),
    contactName: text("contactName"),
    phone: text("phone"),
    email: text("email"),
    employeesCount: text("employeesCount"),
    branchesCount: text("branchesCount"),
    city: text("city") || undefined,
    message: text("message") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<SignupRequestField, SignupRequestErrorCode>> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "") as SignupRequestField;
      if (!fieldErrors[key]) {
        fieldErrors[key] = (SIGNUP_ERROR_CODES.has(issue.message) ? issue.message : "required") as SignupRequestErrorCode;
      }
    }
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;
  const email = d.email.toLowerCase();

  let leadId: string;
  try {
    const lead = await db.lead.create({
      data: {
        name: d.contactName,
        company: d.companyName,
        phone: d.phone,
        email,
        employeesCount: d.employeesCount ?? null,
        branchesCount: d.branchesCount ?? null,
        city: d.city || null,
        message: d.message || null,
        sourcePage: "SIGNUP",
        status: "NEW",
      },
    });

    leadId = lead.id;

    await logPlatformEvent({
      actorEmail: email,
      action: "LEAD_CREATED",
      entityType: "Lead",
      entityId: lead.id,
      reason: "Signup request form submission",
    });
    notifyPlatformAfterCommit("LEAD");
  } catch (error) {
    console.error("[signup] could not save the request", error);
    return { ok: false, formError: "generic" };
  }

  if (await selfSignupOpen()) {
    // Same answer whether the address is new or not; the email says which.
    const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
    const issuer = await db.platformUser.findFirst({ where: { role: "SUPER_ADMIN", status: "ACTIVE", deletedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (issuer) {
      const result = await provisionCompanyFromLead({
        leadId, companyName: d.companyName, ownerName: d.contactName, ownerEmail: email, ownerPhone: d.phone,
        businessType: "OTHER", city: d.city || null, employeesCount: d.employeesCount ?? 0, branchesCount: d.branchesCount ?? 0,
        billing: { mode: "TRIAL" }, actor: { id: issuer.id, email: "self-signup" },
      });
      const message = result.ok
        ? trialReadyEmail({ to: email, name: d.contactName, company: d.companyName, url: result.invitationUrl, trialDays: result.trialDays ?? 14, appUrl })
        : result.code === "EMAIL_IN_USE" ? alreadyRegisteredEmail({ to: email, appUrl }) : null;
      if (message && (await sendTransactionalEmail(message)).sent) return { ok: true, checkEmail: true };
      console.error("[signup] self-service signup fell back to a request", result.ok ? "email not sent" : result.code);
    }
  }

  // Nothing internal (no ID, no status) goes back to the public page.
  return { ok: true };
}

// ─────────────────────────────────────────────
// CONTACT (Lead capture from /contact)
// ─────────────────────────────────────────────

const ContactSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  company: z.string().optional(),
  phone: z.string().min(6, "Enter a valid phone"),
  email: z.string().email("Enter a valid email"),
  businessType: z.string().optional(),
  employeesCount: z.coerce.number().int().min(0).max(100000).optional(),
  branchesCount: z.coerce.number().int().min(0).max(10000).optional(),
  message: z.string().min(5, "Tell us a bit more (at least 5 characters)"),
});

export type ContactState =
  | { ok: false; error?: string; fieldErrors?: Record<string, string> }
  | { ok: true };

export async function contactAction(prev: ContactState, formData: FormData): Promise<ContactState> {
  const parsed = ContactSchema.safeParse({
    name: formData.get("name"),
    company: formData.get("company") || undefined,
    phone: formData.get("phone"),
    email: formData.get("email"),
    businessType: formData.get("businessType") || undefined,
    employeesCount: formData.get("employeesCount") || undefined,
    branchesCount: formData.get("branchesCount") || undefined,
    message: formData.get("message"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;

  await db.lead.create({
    data: {
      name: d.name,
      company: d.company || null,
      phone: d.phone,
      email: d.email.toLowerCase(),
      businessType: (d.businessType as any) || null,
      employeesCount: d.employeesCount ?? null,
      branchesCount: d.branchesCount ?? null,
      message: d.message,
      sourcePage: "CONTACT",
      status: "NEW",
    },
  });

  await logPlatformEvent({
    actorEmail: d.email.toLowerCase(),
    action: "LEAD_CREATED",
    entityType: "Lead",
    reason: "Contact form submission",
  });
    notifyPlatformAfterCommit("LEAD");

  return { ok: true };
}

// ─────────────────────────────────────────────
// DEMO REQUEST (Lead capture from /request-demo)
// ─────────────────────────────────────────────

const DemoSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  company: z.string().min(2, "Enter your company name"),
  phone: z.string().min(6, "Enter a valid phone"),
  email: z.string().email("Enter a valid email"),
  businessType: z.string().min(1, "Select a business type"),
  employeesCount: z.coerce.number().int().min(1).max(100000),
  branchesCount: z.coerce.number().int().min(1).max(10000),
  message: z.string().optional(),
});

export type DemoState =
  | { ok: false; error?: string; fieldErrors?: Record<string, string> }
  | { ok: true };

export async function demoRequestAction(prev: DemoState, formData: FormData): Promise<DemoState> {
  const parsed = DemoSchema.safeParse({
    name: formData.get("name"),
    company: formData.get("company"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    businessType: formData.get("businessType"),
    employeesCount: formData.get("employeesCount"),
    branchesCount: formData.get("branchesCount"),
    message: formData.get("message") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;

  await db.lead.create({
    data: {
      name: d.name,
      company: d.company,
      phone: d.phone,
      email: d.email.toLowerCase(),
      businessType: d.businessType as any,
      employeesCount: d.employeesCount,
      branchesCount: d.branchesCount,
      message: d.message || null,
      sourcePage: "REQUEST_DEMO",
      status: "NEW",
    },
  });

  await logPlatformEvent({
    actorEmail: d.email.toLowerCase(),
    action: "LEAD_CREATED",
    entityType: "Lead",
    reason: "Demo request form submission",
  });
    notifyPlatformAfterCommit("LEAD");

  return { ok: true };
}

// ─────────────────────────────────────────────
// FORGOT PASSWORD
// Results carry codes (auth.errors.* / auth.notices.*) so the page shows
// them in the user's language.
// ─────────────────────────────────────────────

const ForgotPasswordSchema = z.object({
  email: z.string().email("INVALID_EMAIL"),
});

export type ForgotPasswordState =
  | { ok: false; error?: string; errorCode?: AuthErrorCode }
  | { ok: true; message: string; noticeCode?: AuthNoticeCode };

const RESET_LINK_SENT = { ok: true as const, message: AUTH_NOTICE_MESSAGES_EN.RESET_LINK_SENT, noticeCode: "RESET_LINK_SENT" as const };

/**
 * Sends the reset link by email when a provider is configured. The link is a
 * credential: it is never logged in production. Outside production it is
 * printed so a developer without email can still test the flow.
 */
async function deliverResetLink(email: string, url: string, kind: "platform" | "tenant") {
  const delivery = await sendTransactionalEmail(passwordResetEmail({ to: email, url }));
  if (process.env.NODE_ENV !== "production") {
    console.log(`[DEV] ${kind} password reset URL: ${url}`);
  } else {
    console.info(`[forgot-password] reset requested for a ${kind} account; email sent: ${delivery.sent}`);
  }
}

export async function forgotPasswordAction(
  prev: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const parsed = ForgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) return authFailure(issueCode(parsed.error.issues[0]?.message));

  const email = parsed.data.email.toLowerCase();
  const resetUrlBase = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

  // 1. Check platform users
  const platformUser = await db.platformUser.findUnique({
    where: { email },
  });
  if (platformUser) {
    try {
      const token = await generatePlatformResetToken(platformUser.id);
      const url = `${resetUrlBase}/reset-password?token=${token}&userId=${platformUser.id}`;
      await deliverResetLink(platformUser.email, url, "platform");
    } catch (e) {
      console.error("[forgot-password] Platform token error:", e);
    }
    return RESET_LINK_SENT;
  }

  // 2. Check tenant users
  const tenantUser = await db.user.findFirst({
    where: { email, deletedAt: null, mobilePhoneOnly: false },
  });
  if (tenantUser) {
    try {
      const token = await generateResetToken(tenantUser.id);
      const url = `${resetUrlBase}/reset-password?token=${token}&userId=${tenantUser.id}`;
      await deliverResetLink(tenantUser.email, url, "tenant");
    } catch (e) {
      console.error("[forgot-password] Tenant token error:", e);
    }
    return RESET_LINK_SENT;
  }

  // 3. No user found — same answer (no account enumeration)
  return RESET_LINK_SENT;
}

// ─────────────────────────────────────────────
// RESET PASSWORD
// ─────────────────────────────────────────────

const ResetPasswordSchema = z
  .object({
    token: z.string().min(1, "RESET_LINK_INVALID"),
    userId: z.string().min(1, "RESET_LINK_INVALID"),
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "PASSWORDS_DO_NOT_MATCH",
    path: ["confirmPassword"],
  });

export type ResetPasswordState =
  | { ok: false; error?: string; errorCode?: AuthErrorCode }
  | { ok: true; message: string; noticeCode?: AuthNoticeCode };

const PASSWORD_RESET_DONE = { ok: true as const, message: AUTH_NOTICE_MESSAGES_EN.PASSWORD_RESET_DONE, noticeCode: "PASSWORD_RESET_DONE" as const };

export async function resetPasswordAction(
  prev: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const parsed = ResetPasswordSchema.safeParse({
    token: formData.get("token"),
    userId: formData.get("userId"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return authFailure(issueCode(parsed.error.issues[0]?.message));

  const { token, userId, newPassword } = parsed.data;

  // 1. Try platform user first
  const platformUser = await db.platformUser.findUnique({
    where: { id: userId },
  });
  if (platformUser) {
    const result = await verifyPlatformResetToken(token, userId);
    if (!result.valid) return authFailure("RESET_LINK_INVALID");

    const passwordHash = await hashPassword(newPassword);
    await db.platformUser.update({
      where: { id: userId },
      data: {
        passwordHash,
        forcePasswordChange: false,
        lastPasswordChangeAt: new Date(),
        // A new password from the emailed link also ends a temporary lock.
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    if (result.tokenId) {
      await markPlatformTokenUsed(result.tokenId);
    }

    await logPlatformEvent({
      actorId: platformUser.id,
      actorEmail: platformUser.email,
      action: "PASSWORD_RESET",
      entityType: "PlatformUser",
      entityId: platformUser.id,
    });

    return PASSWORD_RESET_DONE;
  }

  // 2. Try a password-enabled tenant user
  const tenantUser = await db.user.findUnique({
    where: { id: userId, mobilePhoneOnly: false },
  });
  if (tenantUser) {
    const result = await verifyResetToken(token, userId);
    if (!result.valid) return authFailure("RESET_LINK_INVALID");

    const passwordHash = await hashPassword(newPassword);
    await db.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        forcePasswordChange: false,
        lastPasswordChangeAt: new Date(),
        // A new password from the emailed link also ends a temporary lock.
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    if (result.tokenId) {
      await markTokenUsed(result.tokenId);
    }

    // Tenant audit
    try {
      await db.auditLog.create({
        data: {
          companyId: tenantUser.companyId,
          actorId: tenantUser.id,
          actorEmail: tenantUser.email,
          action: "PASSWORD_RESET",
          entityType: "User",
          entityId: tenantUser.id,
        },
      });
    } catch (e) {
      console.error("[audit] tenant PASSWORD_RESET failed:", e);
    }

    return PASSWORD_RESET_DONE;
  }

  return authFailure("RESET_LINK_INVALID");
}

// ─────────────────────────────────────────────
// CHANGE PASSWORD
// ─────────────────────────────────────────────

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "CURRENT_PASSWORD_REQUIRED"),
  newPassword: newPasswordSchema,
  confirmPassword: z.string(),
});

export type ChangePasswordState =
  | { ok: false; error?: string; errorCode?: AuthErrorCode; fieldErrors?: Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", AuthErrorCode>> }
  | { ok: true };

export async function changePasswordAction(
  prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const parsed = ChangePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", AuthErrorCode>> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if ((key === "currentPassword" || key === "newPassword" || key === "confirmPassword") && !fieldErrors[key]) {
        fieldErrors[key] = issueCode(issue.message);
      }
    }
    return { ok: false, fieldErrors };
  }
  const { currentPassword, newPassword, confirmPassword } = parsed.data;

  if (newPassword !== confirmPassword) {
    return { ok: false, fieldErrors: { confirmPassword: "PASSWORDS_DO_NOT_MATCH" } };
  }

  const session = await getSession();
  if (!session) return authFailure("NOT_SIGNED_IN");

  if (session.kind === "platform") {
    const platform = await db.platformUser.findUnique({ where: { id: session.sub } });
    if (!platform) return authFailure("USER_NOT_FOUND");
    const valid = await verifyPassword(currentPassword, platform.passwordHash);
    if (!valid) return authFailure("CURRENT_PASSWORD_INCORRECT");
    const passwordHash = await hashPassword(newPassword);
    await db.platformUser.update({
      where: { id: platform.id },
      data: {
        passwordHash,
        forcePasswordChange: false,
        lastPasswordChangeAt: new Date(),
      },
    });
  } else {
    const tenantUser = await db.user.findUnique({ where: { id: session.sub } });
    if (!tenantUser) return authFailure("USER_NOT_FOUND");
    const valid = await verifyPassword(currentPassword, tenantUser.passwordHash);
    if (!valid) return authFailure("CURRENT_PASSWORD_INCORRECT");
    const passwordHash = await hashPassword(newPassword);
    await db.user.update({
      where: { id: tenantUser.id },
      data: {
        passwordHash,
        forcePasswordChange: false,
        lastPasswordChangeAt: new Date(),
      },
    });
  }

  // Force re-login with new password
  await destroySession();
  revalidatePath("/");
  redirect("/login?reason=loggedout");
}
