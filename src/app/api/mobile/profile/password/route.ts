import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createMobileSessionToken } from "@/lib/auth/session";
import { isValidMobilePilotPassword } from "@/lib/auth/mobile-password-pilot";

const BodySchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(1).max(200),
  })
  .strict();

const LOCK_AFTER_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/**
 * Changes the signed-in employee's password from inside the staff app.
 * Same rules as the first-login change: phone-only staff need 6+ characters
 * with a letter and a digit; everyone else 12+. Tokens issued before the
 * change stop working, so the response carries a fresh token.
 */
export async function POST(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { currentPassword, newPassword } = parsed.data;

  const user = await db.user.findFirst({
    where: { id: context.user.id, companyId: context.user.companyId, status: "ACTIVE", deletedAt: null },
    select: {
      id: true,
      role: true,
      name: true,
      email: true,
      companyId: true,
      passwordHash: true,
      mobilePhoneOnly: true,
      mobileLoginPhone: true,
      mobilePhoneBoundAt: true,
      lockedUntil: true,
    },
  });
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    return NextResponse.json({ error: "ACCOUNT_LOCKED" }, { status: 423 });
  }

  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { failedLoginAttempts: { increment: 1 } } });
      await tx.user.updateMany({
        where: { id: user.id, failedLoginAttempts: { gte: LOCK_AFTER_ATTEMPTS } },
        data: { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) },
      });
    });
    return NextResponse.json({ error: "INVALID_CURRENT_PASSWORD" }, { status: 400 });
  }

  const validShape = user.mobilePhoneOnly
    ? isValidMobilePilotPassword(newPassword)
    : newPassword.length >= 12 && Buffer.byteLength(newPassword, "utf8") <= 72;
  if (!validShape || newPassword === currentPassword) {
    return NextResponse.json({ error: user.mobilePhoneOnly ? "INVALID_NEW_PASSWORD" : "NEW_PASSWORD_TOO_SHORT" }, { status: 400 });
  }

  const passwordHash = await hashPassword(newPassword);
  const changed = await db.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id: user.id, companyId: user.companyId, passwordHash: user.passwordHash, status: "ACTIVE", deletedAt: null },
      data: { passwordHash, forcePasswordChange: false, lastPasswordChangeAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
    });
    if (!updated.count) return false;
    await tx.auditLog.create({
      data: {
        companyId: user.companyId,
        actorId: user.id,
        actorEmail: user.email,
        entityId: user.id,
        entityType: "User",
        action: "EMPLOYEE_PASSWORD_CHANGED_IN_APP",
      },
    });
    return true;
  });
  if (!changed) return NextResponse.json({ error: "PASSWORD_CHANGED_ELSEWHERE" }, { status: 409 });

  const token = await createMobileSessionToken({
    sub: user.id,
    kind: "tenant",
    role: user.role,
    name: user.name,
    email: user.email,
    tenantId: user.companyId,
    ...(user.mobileLoginPhone && user.mobilePhoneBoundAt
      ? { phoneBindingVersion: user.mobilePhoneBoundAt.toISOString() }
      : {}),
  });
  return NextResponse.json({ ok: true, token, expiresInSeconds: 60 * 60 * 24 * 7 });
}
