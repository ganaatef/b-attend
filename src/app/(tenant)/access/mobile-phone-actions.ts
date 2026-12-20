"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ensureSystemRoles } from "@/lib/auth/authorization";
import { SYSTEM_ROLE_CODES } from "@/lib/auth/permission-catalog";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getSession } from "@/lib/auth/session";
import { isMobilePhoneLoginEnabled } from "@/lib/auth/mobile-sms-provider";
import { isMobilePasswordPilotEnabled, isValidMobilePilotTemporaryCode } from "@/lib/auth/mobile-password-pilot";
import { normalizeEgyptianMobile } from "@/lib/auth/egypt-mobile-number";

type Result = { ok: boolean; error?: "forbidden" | "invalid" | "duplicate" | "notFound" | "changed" | "failed" };

export async function updateEmployeeMobileLogin(
  userId: string, input: string | null,
): Promise<Result> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || session.role !== "COMPANY_OWNER" || !session.tenantId) return { ok: false, error: "forbidden" };
  if (!z.string().min(1).max(128).safeParse(userId).success) return { ok: false, error: "invalid" };
  if (input !== null && (!(isMobilePhoneLoginEnabled() || isMobilePasswordPilotEnabled()) || !z.string().max(40).safeParse(input).success)) return { ok: false, error: "invalid" };
  const phone = input === null ? null : normalizeEgyptianMobile(input);
  if (input !== null && !phone) return { ok: false, error: "invalid" };
  const companyId = session.tenantId;

  try {
    const result: Result = await db.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: {
          id: userId, companyId, role: "EMPLOYEE", deletedAt: null,
          ...(phone ? { status: "ACTIVE", forcePasswordChange: false, employee: { companyId, deletedAt: null, status: "ACTIVE" } } : {}),
        },
        select: { mobileLoginPhone: true, mobilePhoneBoundAt: true },
      });
      if (!target) return { ok: false, error: "notFound" };
      if (phone === target.mobileLoginPhone) return { ok: true };
      const changed = await tx.user.updateMany({
        where: {
          id: userId, companyId, role: "EMPLOYEE", deletedAt: null,
          mobileLoginPhone: target.mobileLoginPhone, mobilePhoneBoundAt: target.mobilePhoneBoundAt,
          ...(phone ? { status: "ACTIVE", forcePasswordChange: false, employee: { companyId, deletedAt: null, status: "ACTIVE" } } : {}),
        },
        data: { mobileLoginPhone: phone, mobilePhoneBoundAt: phone ? new Date() : null },
      });
      if (!changed.count) return { ok: false, error: "changed" };
      await tx.auditLog.create({ data: {
        companyId, actorId: session.sub, actorEmail: session.email, entityId: userId,
        entityType: "User", action: phone ? "EMPLOYEE_PHONE_LOGIN_CHANGED" : "EMPLOYEE_PHONE_LOGIN_REMOVED",
      } });
      return { ok: true };
    });
    if (result.ok) revalidatePath("/access");
    return result;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, error: "duplicate" };
    return { ok: false, error: "failed" };
  }
}


export async function createEmployeePhoneAccount(employeeId: string, input: string, temporaryPassword?: string): Promise<Result> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || session.role !== "COMPANY_OWNER" || !session.tenantId) return { ok: false, error: "forbidden" };
  const parsed = z.object({ employeeId: z.string().min(1).max(128), input: z.string().max(40) }).safeParse({ employeeId, input });
  const phone = parsed.success ? normalizeEgyptianMobile(parsed.data.input) : null;
  const pilot = isMobilePasswordPilotEnabled();
  if (!phone || (!isMobilePhoneLoginEnabled() && !pilot) ||
      (pilot && (typeof temporaryPassword !== "string" || !isValidMobilePilotTemporaryCode(temporaryPassword)))) return { ok: false, error: "invalid" };
  const companyId = session.tenantId;
  try {
    const roles = await ensureSystemRoles(companyId);
    const role = roles.find(item => item.code === SYSTEM_ROLE_CODES.EMPLOYEE);
    if (!role) return { ok: false, error: "failed" };
    const passwordHash = await hashPassword(pilot ? temporaryPassword! : randomBytes(32).toString("base64url"));
    const result: Result = await db.$transaction(async tx => {
      const employee = await tx.employee.findFirst({
        where: { id: employeeId, companyId, deletedAt: null, status: "ACTIVE", user: null },
        select: { id: true, fullName: true, arabicName: true },
      });
      if (!employee) return { ok: false, error: "notFound" };
      // A pending email invite must explicitly be withdrawn first; don't silently
      // replace an in-progress onboarding path.
      const invitation = await tx.userInvitation.findFirst({
        where: { companyId, employeeId: employee.id, status: "PENDING", revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      });
      if (invitation) return { ok: false, error: "changed" };
      const user = await tx.user.create({
        data: {
          companyId, role: "EMPLOYEE", status: "ACTIVE", employeeId: employee.id,
          email: `employee-${randomUUID()}@staff.b-attend.invalid`, passwordHash,
          name: employee.arabicName || employee.fullName, mobilePhoneOnly: true,
          mobileLoginPhone: phone, mobilePhoneBoundAt: new Date(), forcePasswordChange: pilot,
        },
        select: { id: true },
      });
      await tx.employee.update({ where: { id: employee.id, companyId }, data: { userId: user.id } });
      await tx.userRoleAssignment.create({ data: {
        companyId, userId: user.id, roleId: role.id,
        scopeType: "SELF", scopeKey: "*", grantedByUserId: session.sub,
      } });
      await tx.auditLog.create({ data: {
        companyId, actorId: session.sub, actorEmail: session.email, entityId: user.id,
        entityType: "User", action: "EMPLOYEE_PHONE_ACCOUNT_CREATED",
      } });
      return { ok: true };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result.ok) revalidatePath("/access");
    return result;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { ok: false, error: (Array.isArray(error.meta?.target) && error.meta.target.includes("mobileLoginPhone")) ? "duplicate" : "changed" };
      if (error.code === "P2034") return { ok: false, error: "changed" };
    }
    return { ok: false, error: "failed" };
  }
}


export async function resetEmployeeMobilePilotPassword(userId: string, temporaryPassword: string): Promise<Result> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || session.role !== "COMPANY_OWNER" || !session.tenantId) return { ok: false, error: "forbidden" };
  if (!isMobilePasswordPilotEnabled() || typeof temporaryPassword !== "string" ||
      !isValidMobilePilotTemporaryCode(temporaryPassword) || !z.string().min(1).max(128).safeParse(userId).success) return { ok: false, error: "invalid" };
  const companyId = session.tenantId;
  const where = { id: userId, companyId, role: "EMPLOYEE" as const, status: "ACTIVE" as const,
    deletedAt: null, mobilePhoneOnly: true, mobileLoginPhone: { not: null }, employee: { companyId, status: "ACTIVE" as const, deletedAt: null } };
  try {
    const target = await db.user.findFirst({ where, select: { passwordHash: true, mobilePhoneBoundAt: true } });
    if (!target) return { ok: false, error: "notFound" };
    if (await verifyPassword(temporaryPassword, target.passwordHash)) return { ok: false, error: "invalid" };
    const passwordHash = await hashPassword(temporaryPassword);
    const now = new Date(Math.max(Date.now(), (target.mobilePhoneBoundAt?.getTime() ?? 0) + 1));
    const result = await db.$transaction(async tx => {
      const changed = await tx.user.updateMany({
        where: { ...where, passwordHash: target.passwordHash, mobilePhoneBoundAt: target.mobilePhoneBoundAt },
        data: { passwordHash, forcePasswordChange: true, lastPasswordChangeAt: now, mobilePhoneBoundAt: now, lockedUntil: null, failedLoginAttempts: 0 },
      });
      if (!changed.count) return false;
      await tx.auditLog.create({ data: { companyId, actorId: session.sub, actorEmail: session.email,
        entityId: userId, entityType: "User", action: "EMPLOYEE_MOBILE_PASSWORD_RESET" } });
      return true;
    });
    if (result) revalidatePath("/access");
    return result ? { ok: true } : { ok: false, error: "changed" };
  } catch {
    return { ok: false, error: "failed" };
  }
}
