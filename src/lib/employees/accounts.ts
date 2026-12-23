/**
 * Staff app accounts for many employees at once: the login is the employee's
 * mobile number and a temporary password they must change the first time.
 * Passwords are returned once, for the company to hand out, and never stored.
 */
import { randomInt, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { ensureSystemRoles } from "@/lib/auth/authorization";
import { normalizeEgyptianMobile } from "@/lib/auth/egypt-mobile-number";
import { hashPassword } from "@/lib/auth/password";
import { SYSTEM_ROLE_CODES } from "@/lib/auth/permission-catalog";

/** Employees per call: hashing a password takes time, so the page asks in rounds. */
export const ACCOUNT_BATCH = 40;

export type AccountSkip = "NO_PHONE" | "BAD_PHONE" | "DUPLICATE_PHONE" | "INVITED" | "HAS_ACCOUNT" | "FAILED";
type Person = { id: string; code: string; name: string; branch: string };
export type AccountResult = Person & ({ ok: true; phone: string; password: string } | { ok: false; reason: AccountSkip });

/** Four letters and four digits, without the ones people misread (o/0, l/1, i). */
export function temporaryPassword(): string {
  const pick = (from: string) => from[randomInt(from.length)];
  return Array.from({ length: 4 }, () => pick("abcdefghjkmnpqrstuvwxyz")).join("") + Array.from({ length: 4 }, () => pick("23456789")).join("");
}

/** Who still needs an account, and who was given one but has not signed in yet. */
export async function accountStatus(companyId: string) {
  const base = { companyId, deletedAt: null, status: "ACTIVE" as const };
  const [missing, waiting, active] = await Promise.all([
    db.employee.findMany({ where: { ...base, user: null }, select: { id: true }, orderBy: { employeeCode: "asc" } }),
    db.employee.findMany({ where: { ...base, user: { mobilePhoneOnly: true, forcePasswordChange: true, status: "ACTIVE", deletedAt: null } }, select: { id: true }, orderBy: { employeeCode: "asc" } }),
    db.employee.count({ where: { ...base, user: { forcePasswordChange: false, status: "ACTIVE", deletedAt: null } } }),
  ]);
  return { missing: missing.map((e) => e.id), waiting: waiting.map((e) => e.id), active };
}

/**
 * Opens accounts for the given employees, or a new temporary password for
 * those who never used theirs. Someone already using the app is left alone.
 */
export async function openStaffAccounts(companyId: string, employeeIds: string[], actor: { userId: string; email: string }): Promise<AccountResult[]> {
  const employees = await db.employee.findMany({
    where: { id: { in: employeeIds }, companyId, deletedAt: null, status: "ACTIVE" },
    select: {
      id: true, employeeCode: true, fullName: true, arabicName: true, phone: true, branch: { select: { name: true } },
      user: { select: { id: true, mobilePhoneOnly: true, forcePasswordChange: true, mobileLoginPhone: true, status: true, deletedAt: true, passwordHash: true } },
    },
    orderBy: { employeeCode: "asc" },
  });
  const role = (await ensureSystemRoles(companyId)).find((r) => r.code === SYSTEM_ROLE_CODES.EMPLOYEE);
  if (!role) throw new Error("EMPLOYEE_ROLE_MISSING");
  const phones = employees.map((e) => (e.phone ? normalizeEgyptianMobile(e.phone) : null));
  const [taken, invited] = await Promise.all([
    db.user.findMany({ where: { companyId, mobileLoginPhone: { in: phones.filter((p): p is string => p !== null) } }, select: { mobileLoginPhone: true } }),
    db.userInvitation.findMany({ where: { companyId, employeeId: { in: employees.map((e) => e.id) }, status: "PENDING", revokedAt: null, expiresAt: { gt: new Date() } }, select: { employeeId: true } }),
  ]);
  const usedPhones = new Set(taken.map((u) => u.mobileLoginPhone));
  const invitedIds = new Set(invited.map((i) => i.employeeId));

  const results: AccountResult[] = [];
  for (const [i, e] of employees.entries()) {
    const person: Person = { id: e.id, code: e.employeeCode, name: e.arabicName || e.fullName, branch: e.branch?.name ?? "" };
    const skip = (reason: AccountSkip) => results.push({ ...person, ok: false, reason });
    const password = temporaryPassword();

    if (e.user) {
      const waiting = e.user.mobilePhoneOnly && e.user.forcePasswordChange && e.user.status === "ACTIVE" && !e.user.deletedAt && e.user.mobileLoginPhone;
      if (!waiting) { skip("HAS_ACCOUNT"); continue; }
      const now = new Date();
      const changed = await db.user.updateMany({
        // Not if they finished signing in while this ran.
        where: { id: e.user.id, companyId, forcePasswordChange: true, passwordHash: e.user.passwordHash },
        data: { passwordHash: await hashPassword(password), lastPasswordChangeAt: now, mobilePhoneBoundAt: now, failedLoginAttempts: 0, lockedUntil: null },
      });
      if (changed.count) results.push({ ...person, ok: true, phone: waiting, password }); else skip("HAS_ACCOUNT");
      continue;
    }

    const phone = phones[i];
    if (!e.phone) { skip("NO_PHONE"); continue; }
    if (!phone) { skip("BAD_PHONE"); continue; }
    if (usedPhones.has(phone)) { skip("DUPLICATE_PHONE"); continue; }
    if (invitedIds.has(e.id)) { skip("INVITED"); continue; }
    try {
      const passwordHash = await hashPassword(password);
      await db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            companyId, role: "EMPLOYEE", status: "ACTIVE", employeeId: e.id, name: person.name,
            email: `employee-${randomUUID()}@staff.b-attend.invalid`, passwordHash,
            mobilePhoneOnly: true, mobileLoginPhone: phone, mobilePhoneBoundAt: new Date(), forcePasswordChange: true,
          },
          select: { id: true },
        });
        await tx.employee.update({ where: { id: e.id, companyId }, data: { userId: user.id } });
        await tx.userRoleAssignment.create({ data: { companyId, userId: user.id, roleId: role.id, scopeType: "SELF", scopeKey: "*", grantedByUserId: actor.userId } });
      });
      usedPhones.add(phone);
      results.push({ ...person, ok: true, phone, password });
    } catch (error) {
      if ((error as { code?: string })?.code !== "P2002") console.error("[accounts] could not open an account", (error as Error).name);
      skip((error as { code?: string })?.code === "P2002" ? "DUPLICATE_PHONE" : "FAILED");
    }
  }
  return results;
}
