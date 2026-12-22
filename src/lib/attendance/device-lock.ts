/**
 * One phone per employee. The first phone an employee clocks in from becomes
 * theirs; the same phone cannot clock in anyone else in the company, and
 * another phone needs a manager's approval. Kiosk and manager punches are not
 * affected. Only a hash of the phone's identifier is stored.
 */
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { canApproveAttendanceFor } from "@/lib/attendance/attendance-authz";
import { approverUserIds, notifyRequestDecided } from "@/lib/notifications/request-events";
import { notifyUsers } from "@/lib/notifications/push";

export const DEVICE_LOCK_MODES = ["OFF", "ON", "STRICT"] as const;
export type DeviceLockMode = (typeof DEVICE_LOCK_MODES)[number];
export type DeviceBlock = "DEVICE_OF_COLLEAGUE" | "DEVICE_CHANGED" | "DEVICE_ID_REQUIRED" | "USE_YOUR_PHONE";

export function deviceLockMode(value: string | null | undefined): DeviceLockMode {
  return (DEVICE_LOCK_MODES as readonly string[]).includes(value ?? "") ? (value as DeviceLockMode) : "ON";
}

/** Browsers keep a "web:" mark: a phone with the app always takes over from one. */
export function hashDevice(raw: string) {
  const hash = createHash("sha256").update(`b-attend-device:${raw}`).digest("hex");
  return raw.startsWith("web:") ? `web:${hash}` : hash;
}

/** The identifier the staff app sends, or null when missing or malformed. */
export function deviceFromHeaders(headers: Headers): { id: string | null; label: string | null } {
  const id = headers.get("x-device-id")?.trim() ?? "";
  const name = headers.get("x-device-name")?.trim() ?? "";
  let label = name;
  try { label = decodeURIComponent(name); } catch { /* keep as sent */ }
  return { id: /^[A-Za-z0-9:_-]{8,128}$/.test(id) ? id : null, label: label.slice(0, 80) || null };
}

type Employee = { id: string; companyId: string; userId?: string | null };

/** Tells the managers, at most once a day for the same employee and reason. */
async function alertManagers(employee: Employee, event: "DEVICE_REQUESTED" | "DEVICE_MISUSE", entityId: string, facts: Record<string, unknown>) {
  const recent = await db.auditLog.findFirst({ where: { companyId: employee.companyId, actorEmail: "system", action: event, entityId, createdAt: { gte: new Date(Date.now() - 86_400_000) } }, select: { id: true } });
  await logTenantEvent({ companyId: employee.companyId, actorEmail: "system", action: event, entityType: "EmployeeDevice", entityId, afterData: { employeeId: employee.id, ...facts } });
  if (recent) return;
  try {
    const person = await db.employee.findFirst({ where: { id: employee.id, companyId: employee.companyId }, select: { fullName: true, arabicName: true } });
    const users = await approverUserIds(employee.companyId, employee.id, "attendance.approve");
    await notifyUsers(users.map((userId) => ({ companyId: employee.companyId, userId, eventType: event, title: person?.arabicName || person?.fullName || "", body: JSON.stringify(facts), link: event === "DEVICE_REQUESTED" ? "/approvals" : `/employees/${employee.id}` })));
  } catch (error) {
    console.error("[device] alert:", (error as Error).message);
  }
}

export async function checkClockDevice(input: {
  employee: Employee;
  mode: DeviceLockMode;
  device: { id: string | null; label: string | null };
  channel: "APP" | "WEB";
}): Promise<{ ok: true } | { ok: false; code: DeviceBlock }> {
  const { employee, mode, device, channel } = input;
  if (mode === "OFF") return { ok: true };
  if (channel === "WEB" && mode === "STRICT") return { ok: false, code: "USE_YOUR_PHONE" };
  const mine = await db.employeeDevice.findUnique({ where: { activeEmployee: employee.id }, select: { id: true, deviceHash: true } });
  const onBrowser = Boolean(mine?.deviceHash.startsWith("web:"));
  if (!device.id) {
    // An older app version can't say which phone it is. It keeps working only
    // until the employee has a registered phone, so it is not a way around it.
    if (mode === "STRICT" || (mine && !onBrowser)) return { ok: false, code: "DEVICE_ID_REQUIRED" };
    return { ok: true };
  }
  const deviceHash = hashDevice(device.id);
  if (mine?.deviceHash === deviceHash) {
    await db.employeeDevice.update({ where: { id: mine.id }, data: { lastUsedAt: new Date(), ...(device.label ? { label: device.label } : {}) } });
    return { ok: true };
  }
  const owner = await db.employeeDevice.findUnique({ where: { activeDevice: `${employee.companyId}:${deviceHash}` }, select: { employeeId: true, employee: { select: { fullName: true, arabicName: true } } } });
  if (owner && owner.employeeId !== employee.id) {
    await alertManagers(employee, "DEVICE_MISUSE", employee.id, { owner: owner.employee.arabicName || owner.employee.fullName, device: device.label });
    return { ok: false, code: "DEVICE_OF_COLLEAGUE" };
  }
  if (mine && onBrowser && channel === "APP") {
    // They used the website until now and have just installed the app.
    await db.employeeDevice.updateMany({ where: { id: mine.id }, data: { status: "REVOKED", activeEmployee: null, activeDevice: null } });
  } else if (mine) {
    if (channel === "WEB" && !onBrowser) return { ok: false, code: "USE_YOUR_PHONE" };
    let pending = await db.employeeDevice.findFirst({ where: { companyId: employee.companyId, employeeId: employee.id, deviceHash, status: "PENDING" }, select: { id: true } });
    if (!pending) {
      // Only the latest new phone waits for a decision.
      await db.employeeDevice.deleteMany({ where: { companyId: employee.companyId, employeeId: employee.id, status: "PENDING" } });
      pending = await db.employeeDevice.create({ data: { companyId: employee.companyId, employeeId: employee.id, deviceHash, label: device.label, status: "PENDING" }, select: { id: true } });
      await alertManagers(employee, "DEVICE_REQUESTED", pending.id, { device: device.label });
    }
    return { ok: false, code: "DEVICE_CHANGED" };
  }
  try {
    const row = await db.employeeDevice.create({ data: { companyId: employee.companyId, employeeId: employee.id, deviceHash, label: device.label, status: "ACTIVE", activeEmployee: employee.id, activeDevice: `${employee.companyId}:${deviceHash}`, lastUsedAt: new Date() }, select: { id: true } });
    await logTenantEvent({ companyId: employee.companyId, actorEmail: "system", action: "DEVICE_REGISTERED", entityType: "EmployeeDevice", entityId: row.id, afterData: { employeeId: employee.id, device: device.label } });
    return { ok: true };
  } catch (error) {
    // Two punches at once: the other one registered a phone first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await db.employeeDevice.findUnique({ where: { activeEmployee: employee.id }, select: { deviceHash: true } });
      return again?.deviceHash === deviceHash ? { ok: true } : { ok: false, code: again ? "DEVICE_CHANGED" : "DEVICE_OF_COLLEAGUE" };
    }
    throw error;
  }
}

type Actor = { companyId: string; userId: string; role: string; email: string };
type DecideError = "NOT_FOUND" | "NOT_PENDING" | "OWN_REQUEST" | "OUT_OF_SCOPE" | "DEVICE_OF_COLLEAGUE";

async function mayManage(actor: Actor, employee: { id: string; userId: string | null; branchId: string | null; departmentId: string | null; divisionId: string | null }): Promise<DecideError | null> {
  if (actor.role !== "COMPANY_OWNER" && (await employeeLoginUserIds(actor.companyId, employee.id, employee.userId)).includes(actor.userId)) return "OWN_REQUEST";
  return (await canApproveAttendanceFor({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, employee })) ? null : "OUT_OF_SCOPE";
}
const EMPLOYEE = { select: { id: true, userId: true, branchId: true, departmentId: true, divisionId: true } } as const;

/** Approves (the new phone replaces the old one) or refuses a waiting phone. */
export async function decideDevice(actor: Actor, id: string, approve: boolean, notes: string | null): Promise<{ ok: true } | { ok: false; error: DecideError }> {
  const row = await db.employeeDevice.findFirst({ where: { id, companyId: actor.companyId }, include: { employee: EMPLOYEE } });
  if (!row) return { ok: false, error: "NOT_FOUND" };
  const refused = await mayManage(actor, row.employee);
  if (refused) return { ok: false, error: refused };
  if (row.status !== "PENDING") return { ok: false, error: "NOT_PENDING" };
  const now = new Date();
  try {
    const done = await db.$transaction(async (tx) => {
      if (approve) await tx.employeeDevice.updateMany({ where: { activeEmployee: row.employeeId }, data: { status: "REVOKED", activeEmployee: null, activeDevice: null, decidedById: actor.userId, decidedAt: now } });
      const updated = await tx.employeeDevice.updateMany({
        where: { id: row.id, status: "PENDING" },
        data: { status: approve ? "ACTIVE" : "REVOKED", decidedById: actor.userId, decidedAt: now, ...(approve ? { activeEmployee: row.employeeId, activeDevice: `${actor.companyId}:${row.deviceHash}` } : {}) },
      });
      if (updated.count !== 1) throw new Error("NOT_PENDING");
      return true;
    });
    if (!done) return { ok: false, error: "NOT_PENDING" };
  } catch (error) {
    if ((error as Error).message === "NOT_PENDING") return { ok: false, error: "NOT_PENDING" };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, error: "DEVICE_OF_COLLEAGUE" };
    throw error;
  }
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: approve ? "DEVICE_APPROVED" : "DEVICE_REJECTED", entityType: "EmployeeDevice", entityId: row.id, reason: notes ?? undefined, afterData: { employeeId: row.employeeId, device: row.label } });
  await notifyRequestDecided({ companyId: actor.companyId, employeeId: row.employeeId, kind: "DEVICE", approved: approve, facts: { title: row.label, notes } });
  return { ok: true };
}

/** Forgets the employee's phone: the next one they clock in from becomes theirs. */
export async function resetEmployeeDevice(actor: Actor, employeeId: string): Promise<{ ok: true } | { ok: false; error: DecideError }> {
  const employee = await db.employee.findFirst({ where: { id: employeeId, companyId: actor.companyId, deletedAt: null }, select: EMPLOYEE.select });
  if (!employee) return { ok: false, error: "NOT_FOUND" };
  const refused = await mayManage(actor, employee);
  if (refused) return { ok: false, error: refused };
  const freed = await db.employeeDevice.updateMany({ where: { companyId: actor.companyId, employeeId, status: { in: ["ACTIVE", "PENDING"] } }, data: { status: "REVOKED", activeEmployee: null, activeDevice: null, decidedById: actor.userId, decidedAt: new Date() } });
  if (freed.count) await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "DEVICE_RESET", entityType: "Employee", entityId: employeeId });
  return { ok: true };
}
