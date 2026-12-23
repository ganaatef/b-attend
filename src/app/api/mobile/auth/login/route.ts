import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createMobileSessionToken } from "@/lib/auth/session";
import { STAFF_APP_ROLES } from "@/lib/auth/mobile";
import { managerAreas } from "@/lib/mobile/manager";
import { requireActiveSubscription } from "@/lib/auth/tenant";

import { normalizeEgyptianMobile } from "@/lib/auth/egypt-mobile-number";
import { isMobilePasswordPilotEnabled, isValidMobilePilotPassword } from "@/lib/auth/mobile-password-pilot";

const LoginSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()).optional(),
  phone: z.string().max(40).optional(),
  newPassword: z.string().max(72).optional(),
  password: z.string().min(1).max(256),
  workspace: z.string().trim().min(1).max(100).optional(),
}).refine(value => Boolean(value.email) !== Boolean(value.phone) && (!value.newPassword || Boolean(value.phone)));

const LOCK_AFTER_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(request: NextRequest) {
  const parsed = LoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 400 });

  const phone = parsed.data.phone ? normalizeEgyptianMobile(parsed.data.phone) : null;
  if (parsed.data.phone && (!phone || !isMobilePasswordPilotEnabled())) {
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }

  const candidates = await db.user.findMany({
    where: {
      ...(phone ? { mobileLoginPhone: phone, mobilePhoneBoundAt: { not: null } } : { email: parsed.data.email, mobilePhoneOnly: false, forcePasswordChange: false }),
      // Phone logins are employee accounts; email logins are anyone in the company.
      role: phone ? "EMPLOYEE" : { in: [...STAFF_APP_ROLES] },
      status: "ACTIVE",
      deletedAt: null,
      ...(phone ? { employeeId: { not: null } } : {}),
      ...(parsed.data.workspace
        ? { tenant: { slug: parsed.data.workspace, deletedAt: null } }
        : { tenant: { deletedAt: null } }),
    },
    include: {
      employee: true,
      tenant: { select: { slug: true } },
    },
    take: parsed.data.workspace ? 1 : 5,
  });

  if (candidates.length === 0) {
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }

  const now = new Date();
  const validCandidates = [] as typeof candidates;
  for (const candidate of candidates) {
    if (candidate.lockedUntil && candidate.lockedUntil > now) continue;
    // A linked employee must be active; an owner or HR login may have none.
    if (candidate.employeeId && (!candidate.employee || candidate.employee.companyId !== candidate.companyId || candidate.employee.status !== "ACTIVE" || candidate.employee.deletedAt)) continue;
    if (await verifyPassword(parsed.data.password, candidate.passwordHash)) validCandidates.push(candidate);
  }

  if (validCandidates.length === 0) {
    const failed = phone ? candidates : candidates.length === 1 ? candidates : [];
    for (const candidate of failed) {
      await db.$transaction(async tx => {
        const where = { id: candidate.id, passwordHash: candidate.passwordHash,
          OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] };
        await tx.user.updateMany({ where, data: { failedLoginAttempts: { increment: 1 } } });
        await tx.user.updateMany({
          where: { ...where, failedLoginAttempts: { gte: LOCK_AFTER_ATTEMPTS } },
          data: { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) },
        });
      });
    }
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }

  if (validCandidates.length > 1 && !parsed.data.workspace) {
    return NextResponse.json({
      error: "WORKSPACE_REQUIRED",
      message: "More than one workspace matches. Enter your company workspace code.",
    }, { status: 409 });
  }

  const user = validCandidates[0];
  const subscriptionActive = await requireActiveSubscription(user.companyId);
  if (!subscriptionActive) return NextResponse.json({ error: "SUBSCRIPTION_INACTIVE" }, { status: 403 });

  if (!user.employee) {
    const { can } = await managerAreas({ companyId: user.companyId, userId: user.id, role: user.role, email: user.email, employeeId: "" });
    if (!Object.values(can).some(Boolean)) return NextResponse.json({ error: "NO_APP_ACCESS" }, { status: 403 });
  }

  if (phone && user.forcePasswordChange) {
    if (user.mobilePhoneOnly && user.mobilePhoneBoundAt &&
        now.getTime() - user.mobilePhoneBoundAt.getTime() >= (/^[0-9]{6}$/.test(parsed.data.password) ? 1 : 7 * 24) * 3600_000) {
      return NextResponse.json({ error: "TEMP_PASSWORD_EXPIRED" }, { status: 403 });
    }
    const next = parsed.data.newPassword;
    if (!next) return NextResponse.json({ error: "PASSWORD_CHANGE_REQUIRED" }, { status: 409 });
    if (!isValidMobilePilotPassword(next) || (!user.mobilePhoneOnly && next.length < 12) || await verifyPassword(next, user.passwordHash)) {
      return NextResponse.json({ error: "INVALID_NEW_PASSWORD" }, { status: 400 });
    }
    const passwordHash = await hashPassword(next);
    const changed = await db.$transaction(async tx => {
      const updated = await tx.user.updateMany({
        where: { id: user.id, companyId: user.companyId, passwordHash: user.passwordHash,
          mobileLoginPhone: phone, mobilePhoneBoundAt: user.mobilePhoneBoundAt,
          forcePasswordChange: true, status: "ACTIVE", deletedAt: null,
          employee: { companyId: user.companyId, status: "ACTIVE", deletedAt: null } },
        data: { passwordHash, forcePasswordChange: false, lastPasswordChangeAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
      });
      if (!updated.count) return false;
      await tx.auditLog.create({ data: { companyId: user.companyId, actorId: user.id,
        actorEmail: user.email, entityId: user.id, entityType: "User", action: "EMPLOYEE_TEMP_PASSWORD_CHANGED" } });
      return true;
    });
    if (!changed) return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  } else if (parsed.data.newPassword !== undefined) {
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }

  const token = await createMobileSessionToken({
    sub: user.id,
    kind: "tenant",
    role: user.role,
    name: user.name,
    email: user.email,
    tenantId: user.companyId,
    ...(phone && user.mobilePhoneBoundAt ? { phoneBindingVersion: user.mobilePhoneBoundAt.toISOString() } : {}),
  });

  await Promise.all([
    db.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
    }),
    db.auditLog.create({
      data: {
        companyId: user.companyId,
        actorId: user.id,
        actorEmail: user.email,
        action: "MOBILE_LOGIN",
        entityType: "User",
        entityId: user.id,
      },
    }),
  ]);

  return NextResponse.json({
    token,
    expiresInSeconds: 60 * 60 * 24 * 7,
    workspace: user.tenant.slug,
    // No employee record: the app opens on the team screens, without clock-in or "my" pages.
    managerOnly: !user.employee,
    employee: {
      id: user.employee?.id ?? null,
      name: user.employee?.fullName ?? user.name,
      arabicName: user.employee?.arabicName ?? null,
    },
  });
}
