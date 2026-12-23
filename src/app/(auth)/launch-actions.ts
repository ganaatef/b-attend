"use server";

import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { demoVisitor } from "@/lib/auth/demo-company";
import { createSession, type SessionKind } from "@/lib/auth/session";
import { logPlatformEvent } from "@/lib/auth/audit";
import { authFailure, issueCode, type AuthErrorCode } from "@/lib/auth/auth-errors";

function isLiveSubscription(input: {
  tenantStatus: string;
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
  graceEndsAt: Date | null;
  currentPeriodEnd: Date | null;
}): boolean {
  const now = Date.now();
  if (!new Set(["TRIAL_ACTIVE", "ACTIVE"]).has(input.tenantStatus)) return false;
  if (!input.subscriptionStatus || !new Set(["TRIALING", "ACTIVE", "GRACE_PERIOD"]).has(input.subscriptionStatus)) return false;
  if (input.subscriptionStatus === "TRIALING" && input.trialEndsAt && input.trialEndsAt.getTime() <= now) return false;
  if (input.subscriptionStatus === "GRACE_PERIOD" && input.graceEndsAt && input.graceEndsAt.getTime() <= now) return false;
  if (input.subscriptionStatus === "ACTIVE" && input.currentPeriodEnd && input.currentPeriodEnd.getTime() <= now) return false;
  return true;
}

const LoginSchema = z.object({
  email: z.string().email("INVALID_EMAIL"),
  password: z.string().min(1, "PASSWORD_REQUIRED"),
  next: z.string().optional(),
});

export type LaunchLoginState =
  | { ok: false; error?: string; errorCode?: AuthErrorCode }
  | { ok: true; next?: string; forcePasswordChange?: false }
  | { ok: true; forcePasswordChange: true };

/** "Try the demo" on the sign-in page: the demo company, read only, no password. */
export async function openDemoAction(): Promise<void> {
  const visitor = await demoVisitor();
  if (!visitor) redirect("/login");
  await createSession({ sub: visitor.owner.id, kind: "tenant", role: visitor.owner.role, name: visitor.owner.name, email: visitor.owner.email, tenantId: visitor.tenantId, demo: true });
  redirect("/dashboard");
}

/** Five wrong passwords lock the account for 15 minutes; the next five start from zero. */
function afterWrongPassword(attemptsBefore: number) {
  const attempts = attemptsBefore + 1;
  return attempts >= 5
    ? { failedLoginAttempts: 0, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) }
    : { failedLoginAttempts: attempts, lockedUntil: null };
}

export async function launchLoginAction(
  _prev: LaunchLoginState,
  formData: FormData,
): Promise<LaunchLoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) return authFailure(issueCode(parsed.error.issues[0]?.message));

  const { email, password, next } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const platform = await db.platformUser.findUnique({ where: { email: normalizedEmail } });
  if (platform && platform.status === "ACTIVE") {
    if (platform.lockedUntil && platform.lockedUntil > new Date()) {
      return authFailure("ACCOUNT_LOCKED");
    }
    const passwordOk = await verifyPassword(password, platform.passwordHash);
    if (passwordOk) {
      await db.platformUser.update({
        where: { id: platform.id },
        data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
      });
      await createSession({
        sub: platform.id,
        kind: "platform" as SessionKind,
        role: platform.role,
        name: platform.name,
        email: platform.email,
      });
      await logPlatformEvent({
        actorId: platform.id,
        actorEmail: platform.email,
        action: "LOGIN",
        entityType: "PlatformUser",
        entityId: platform.id,
      });
      revalidatePath("/");
      if (platform.forcePasswordChange) return { ok: true, forcePasswordChange: true };
      redirect(safeRedirectPath(next, "/admin"));
    }

    await db.platformUser.update({ where: { id: platform.id }, data: afterWrongPassword(platform.failedLoginAttempts) });
    return authFailure("INVALID_CREDENTIALS");
  }

  const tenantUser = await db.user.findFirst({
    where: { email: normalizedEmail, deletedAt: null, mobilePhoneOnly: false },
    include: { tenant: { include: { subscription: true } } },
  });

  if (!tenantUser || tenantUser.status !== "ACTIVE" || !tenantUser.tenant) {
    return authFailure("INVALID_CREDENTIALS");
  }
  if (tenantUser.lockedUntil && tenantUser.lockedUntil > new Date()) {
    return authFailure("ACCOUNT_LOCKED");
  }

  const passwordOk = await verifyPassword(password, tenantUser.passwordHash);
  if (!passwordOk) {
    await db.user.update({ where: { id: tenantUser.id }, data: afterWrongPassword(tenantUser.failedLoginAttempts) });
    return authFailure("INVALID_CREDENTIALS");
  }

  const subscription = tenantUser.tenant.subscription;
  const live = isLiveSubscription({
    tenantStatus: tenantUser.tenant.status,
    subscriptionStatus: subscription?.status ?? null,
    trialEndsAt: subscription?.trialEndsAt ?? null,
    graceEndsAt: subscription?.graceEndsAt ?? null,
    currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
  });

  // When billing is inactive, only the company owner receives a restricted
  // signed session. getSession() will reject it for normal product operations,
  // while /billing and /support intentionally use getSessionAllowInactive().
  if (!live && tenantUser.role !== "COMPANY_OWNER") {
    return authFailure("SUBSCRIPTION_INACTIVE");
  }

  await db.user.update({
    where: { id: tenantUser.id },
    data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
  });
  await createSession({
    sub: tenantUser.id,
    kind: "tenant" as SessionKind,
    role: tenantUser.role,
    name: tenantUser.name,
    email: tenantUser.email,
    tenantId: tenantUser.companyId,
  });
  try {
    await db.auditLog.create({
      data: {
        companyId: tenantUser.companyId,
        actorId: tenantUser.id,
        actorEmail: tenantUser.email,
        action: "LOGIN",
        entityType: "User",
        entityId: tenantUser.id,
      },
    });
  } catch (error) {
    console.error("[audit] tenant LOGIN failed:", error);
  }

  revalidatePath("/");
  if (!live) redirect("/billing?reason=subscription");
  if (tenantUser.forcePasswordChange) return { ok: true, forcePasswordChange: true };
  redirect(safeRedirectPath(next, "/dashboard"));
}
