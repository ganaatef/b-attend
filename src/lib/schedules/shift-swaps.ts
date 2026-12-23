/**
 * Shift swaps between colleagues.
 *
 * 1. An employee picks one of their own future shifts and a colleague in the
 *    same branch: either the colleague takes the shift (cover), or the two
 *    exchange shifts (the colleague's shift is picked too).
 * 2. The colleague accepts or declines.
 * 3. A manager with schedules.manage on the branch approves or rejects.
 * Only an approval changes the schedules. Any shift that has started, has a
 * punch, or was changed in between makes the swap expire instead.
 */

import type { Prisma, ShiftSwapRequest } from "@prisma/client";
import { db } from "@/lib/db";
import { getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { nearestManagers } from "@/lib/notifications/request-events";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { notifyUsers } from "@/lib/notifications/push";

export type SwapError =
  | "NOT_FOUND"
  | "NOT_YOUR_SHIFT"
  | "SHIFT_STARTED"
  | "SHIFT_HAS_PUNCHES"
  | "SAME_EMPLOYEE"
  | "OTHER_BRANCH"
  | "COLLEAGUE_BUSY"
  | "YOU_ARE_BUSY"
  | "ALREADY_ASKED"
  | "NOT_PENDING"
  | "NOT_FOR_YOU"
  | "OUT_OF_SCOPE"
  | "OWN_SWAP"
  | "REASON_REQUIRED";

type Client = Prisma.TransactionClient | typeof db;
type ScheduleRow = { id: string; employeeId: string; branchId: string | null; date: Date; expectedStart: Date | null; status: string };

const OPEN = ["PENDING_PEER", "PENDING_MANAGER"] as const;

async function scheduleUsable(client: Client, companyId: string, schedule: ScheduleRow | null, now: Date): Promise<SwapError | null> {
  if (!schedule || schedule.status !== "SCHEDULED") return "NOT_FOUND";
  if (!schedule.expectedStart || schedule.expectedStart.getTime() <= now.getTime()) return "SHIFT_STARTED";
  const punches = await client.punch.count({ where: { companyId, scheduleId: schedule.id } });
  return punches > 0 ? "SHIFT_HAS_PUNCHES" : null;
}

async function hasScheduleOn(client: Client, companyId: string, employeeId: string, date: Date, except?: string) {
  const row = await client.schedule.findUnique({ where: { companyId_employeeId_date: { companyId, employeeId, date } }, select: { id: true, status: true } });
  return Boolean(row && row.id !== except && row.status !== "CANCELLED");
}

/** Checks that both shifts still allow the swap and neither person ends up with two shifts on one day. */
async function swapBlocker(client: Client, swap: Pick<ShiftSwapRequest, "companyId" | "requesterEmployeeId" | "requesterScheduleId" | "targetEmployeeId" | "targetScheduleId">, now: Date): Promise<SwapError | null> {
  const mine = await client.schedule.findFirst({ where: { id: swap.requesterScheduleId, companyId: swap.companyId } });
  if (!mine || mine.employeeId !== swap.requesterEmployeeId) return "NOT_YOUR_SHIFT";
  const mineBlock = await scheduleUsable(client, swap.companyId, mine, now);
  if (mineBlock) return mineBlock;
  if (!swap.targetScheduleId) {
    if (await hasScheduleOn(client, swap.companyId, swap.targetEmployeeId, mine.date)) return "COLLEAGUE_BUSY";
    return null;
  }
  const theirs = await client.schedule.findFirst({ where: { id: swap.targetScheduleId, companyId: swap.companyId } });
  if (!theirs || theirs.employeeId !== swap.targetEmployeeId) return "NOT_FOUND";
  const theirsBlock = await scheduleUsable(client, swap.companyId, theirs, now);
  if (theirsBlock) return theirsBlock;
  if (mine.date.getTime() !== theirs.date.getTime()) {
    if (await hasScheduleOn(client, swap.companyId, swap.targetEmployeeId, mine.date)) return "COLLEAGUE_BUSY";
    if (await hasScheduleOn(client, swap.companyId, swap.requesterEmployeeId, theirs.date)) return "YOU_ARE_BUSY";
  }
  return null;
}

async function notify(companyId: string, employeeIds: string[], eventType: string, title: string, link: string) {
  const users = new Set<string>();
  for (const employeeId of employeeIds) {
    const employee = await db.employee.findFirst({ where: { id: employeeId, companyId }, select: { id: true, userId: true } });
    if (!employee) continue;
    for (const id of await employeeLoginUserIds(companyId, employee.id, employee.userId)) users.add(id);
  }
  if (users.size === 0) return;
  await notifyUsers([...users].map((userId) => ({ companyId, userId, eventType, title, body: "{}", link })));
}

/** Managers who may approve swaps in this branch (schedules.manage), never the two employees. */
/** A swap belongs to the branch of the shift, and to whoever the requester works under. */
export function swapInScope(scopes: PermissionAccessScopes, branchId: string | null | undefined, requesterEmployeeId: string): boolean {
  if (scopes.tenant) return true;
  if (scopes.superiorIds?.includes(requesterEmployeeId)) return false;
  return Boolean((branchId && scopes.branchIds.includes(branchId)) || scopes.employeeIds?.includes(requesterEmployeeId));
}

export async function swapApproverUserIds(companyId: string, branchId: string | null, exclude: string[], requesterEmployeeId: string): Promise<string[]> {
  const nearest = (await nearestManagers(companyId, requesterEmployeeId, "schedules.manage")).filter((id) => !exclude.includes(id));
  if (nearest.length > 0) return nearest;
  const candidates = await db.user.findMany({
    where: { companyId, status: "ACTIVE", deletedAt: null, OR: [{ role: { not: "EMPLOYEE" } }, { roleAssignments: { some: { revokedAt: null, role: { code: { not: "EMPLOYEE" } } } } }] },
    select: { id: true, role: true },
    take: 2000,
  });
  const skip = new Set(exclude);
  const out: string[] = [];
  for (const user of candidates) {
    if (skip.has(user.id)) continue;
    const scopes = await getPermissionAccessScopes({ companyId, userId: user.id, legacyRole: user.role, permission: "schedules.manage" });
    if (swapInScope(scopes, branchId, requesterEmployeeId)) out.push(user.id);
  }
  return out;
}

export async function createShiftSwap(params: {
  companyId: string;
  requester: { employeeId: string; branchId: string | null; userId: string };
  scheduleId: string;
  targetEmployeeId: string;
  targetScheduleId?: string | null;
  reason?: string | null;
  now?: Date;
}): Promise<{ ok: true; swap: ShiftSwapRequest } | { ok: false; error: SwapError }> {
  const now = params.now ?? new Date();
  if (params.targetEmployeeId === params.requester.employeeId) return { ok: false, error: "SAME_EMPLOYEE" };
  const target = await db.employee.findFirst({
    where: { id: params.targetEmployeeId, companyId: params.companyId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, branchId: true },
  });
  if (!target) return { ok: false, error: "NOT_FOUND" };
  const mine = await db.schedule.findFirst({ where: { id: params.scheduleId, companyId: params.companyId }, select: { branchId: true } });
  const branch = mine?.branchId ?? params.requester.branchId;
  if (!branch || target.branchId !== branch) return { ok: false, error: "OTHER_BRANCH" };
  const draft = {
    companyId: params.companyId,
    requesterEmployeeId: params.requester.employeeId,
    requesterScheduleId: params.scheduleId,
    targetEmployeeId: target.id,
    targetScheduleId: params.targetScheduleId ?? null,
  };
  const blocker = await swapBlocker(db, draft, now);
  if (blocker) return { ok: false, error: blocker };
  const open = await db.shiftSwapRequest.count({
    where: { companyId: params.companyId, status: { in: [...OPEN] }, OR: [{ requesterScheduleId: params.scheduleId }, { targetScheduleId: params.scheduleId }] },
  });
  if (open > 0) return { ok: false, error: "ALREADY_ASKED" };
  const swap = await db.shiftSwapRequest.create({
    data: { ...draft, reason: params.reason?.trim() || null, requestedById: params.requester.userId },
  });
  await db.auditLog.create({
    data: { companyId: params.companyId, actorId: params.requester.userId, actorEmail: "", action: "SHIFT_SWAP_REQUESTED", entityType: "ShiftSwapRequest", entityId: swap.id, afterData: JSON.stringify(draft) },
  });
  await notify(params.companyId, [target.id], "SHIFT_SWAP_ASKED", "SHIFT_SWAP_ASKED", "/my-schedule");
  return { ok: true, swap };
}

/** The colleague accepts or declines. */
export async function respondToShiftSwap(params: {
  companyId: string;
  swapId: string;
  employeeId: string;
  userId: string;
  accept: boolean;
  now?: Date;
}): Promise<{ ok: true; status: string } | { ok: false; error: SwapError }> {
  const now = params.now ?? new Date();
  const swap = await db.shiftSwapRequest.findFirst({ where: { id: params.swapId, companyId: params.companyId } });
  if (!swap) return { ok: false, error: "NOT_FOUND" };
  if (swap.targetEmployeeId !== params.employeeId) return { ok: false, error: "NOT_FOR_YOU" };
  if (swap.status !== "PENDING_PEER") return { ok: false, error: "NOT_PENDING" };
  if (params.accept) {
    const blocker = await swapBlocker(db, swap, now);
    if (blocker) {
      await db.shiftSwapRequest.update({ where: { id: swap.id }, data: { status: "EXPIRED" } });
      return { ok: false, error: blocker };
    }
  }
  const status = params.accept ? "PENDING_MANAGER" : "DECLINED";
  const updated = await db.shiftSwapRequest.updateMany({ where: { id: swap.id, status: "PENDING_PEER" }, data: { status, peerRespondedAt: now } });
  if (updated.count === 0) return { ok: false, error: "NOT_PENDING" };
  await db.auditLog.create({
    data: { companyId: params.companyId, actorId: params.userId, actorEmail: "", action: params.accept ? "SHIFT_SWAP_ACCEPTED" : "SHIFT_SWAP_DECLINED", entityType: "ShiftSwapRequest", entityId: swap.id },
  });
  await notify(params.companyId, [swap.requesterEmployeeId], params.accept ? "SHIFT_SWAP_ACCEPTED" : "SHIFT_SWAP_DECLINED", params.accept ? "SHIFT_SWAP_ACCEPTED" : "SHIFT_SWAP_DECLINED", "/my-schedule");
  if (params.accept) {
    const schedule = await db.schedule.findFirst({ where: { id: swap.requesterScheduleId }, select: { branchId: true } });
    const own = [
      ...(await employeeLoginUserIds(params.companyId, swap.requesterEmployeeId, null)),
      ...(await employeeLoginUserIds(params.companyId, swap.targetEmployeeId, null)),
    ];
    const approvers = await swapApproverUserIds(params.companyId, schedule?.branchId ?? null, own, swap.requesterEmployeeId);
    if (approvers.length > 0) {
      const who = await db.employee.findFirst({ where: { id: swap.requesterEmployeeId, companyId: params.companyId }, select: { fullName: true, arabicName: true } });
      await notifyUsers(approvers.map((userId) => ({ companyId: params.companyId, userId, eventType: "SHIFT_SWAP_TO_APPROVE", title: who?.arabicName || who?.fullName || "SHIFT_SWAP_TO_APPROVE", body: "{}", link: "/schedules/swaps" })));
    }
  }
  return { ok: true, status };
}

export async function cancelShiftSwap(params: { companyId: string; swapId: string; employeeId: string; userId: string }): Promise<{ ok: true } | { ok: false; error: SwapError }> {
  const swap = await db.shiftSwapRequest.findFirst({ where: { id: params.swapId, companyId: params.companyId } });
  if (!swap) return { ok: false, error: "NOT_FOUND" };
  if (swap.requesterEmployeeId !== params.employeeId) return { ok: false, error: "NOT_FOR_YOU" };
  const updated = await db.shiftSwapRequest.updateMany({ where: { id: swap.id, status: { in: [...OPEN] } }, data: { status: "CANCELLED" } });
  if (updated.count === 0) return { ok: false, error: "NOT_PENDING" };
  await db.auditLog.create({ data: { companyId: params.companyId, actorId: params.userId, actorEmail: "", action: "SHIFT_SWAP_CANCELLED", entityType: "ShiftSwapRequest", entityId: swap.id } });
  return { ok: true };
}

/** The manager approves (schedules change) or rejects (with a reason). */
export async function decideShiftSwap(params: {
  companyId: string;
  swapId: string;
  actor: { userId: string; role: string; email: string };
  approve: boolean;
  notes?: string | null;
  now?: Date;
}): Promise<{ ok: true; status: string } | { ok: false; error: SwapError }> {
  const now = params.now ?? new Date();
  const notes = params.notes?.trim() || null;
  if (!params.approve && (!notes || notes.length < 3)) return { ok: false, error: "REASON_REQUIRED" };
  const swap = await db.shiftSwapRequest.findFirst({ where: { id: params.swapId, companyId: params.companyId } });
  if (!swap) return { ok: false, error: "NOT_FOUND" };
  if (swap.status !== "PENDING_MANAGER") return { ok: false, error: "NOT_PENDING" };
  const own = [
    ...(await employeeLoginUserIds(params.companyId, swap.requesterEmployeeId, null)),
    ...(await employeeLoginUserIds(params.companyId, swap.targetEmployeeId, null)),
  ];
  if (own.includes(params.actor.userId)) return { ok: false, error: "OWN_SWAP" };
  const schedule = await db.schedule.findFirst({ where: { id: swap.requesterScheduleId, companyId: params.companyId }, select: { branchId: true } });
  const scopes = await getPermissionAccessScopes({ companyId: params.companyId, userId: params.actor.userId, legacyRole: params.actor.role, permission: "schedules.manage" });
  if (!swapInScope(scopes, schedule?.branchId, swap.requesterEmployeeId)) return { ok: false, error: "OUT_OF_SCOPE" };

  if (!params.approve) {
    const updated = await db.shiftSwapRequest.updateMany({
      where: { id: swap.id, status: "PENDING_MANAGER" },
      data: { status: "REJECTED", decidedById: params.actor.userId, decidedAt: now, managerNotes: notes },
    });
    if (updated.count === 0) return { ok: false, error: "NOT_PENDING" };
    await db.auditLog.create({ data: { companyId: params.companyId, actorId: params.actor.userId, actorEmail: params.actor.email, action: "SHIFT_SWAP_REJECTED", entityType: "ShiftSwapRequest", entityId: swap.id, afterData: JSON.stringify({ notes }) } });
    await notify(params.companyId, [swap.requesterEmployeeId, swap.targetEmployeeId], "SHIFT_SWAP_REJECTED", "SHIFT_SWAP_REJECTED", "/my-schedule");
    return { ok: true, status: "REJECTED" };
  }

  const result = await db.$transaction(async (tx) => {
    const blocker = await swapBlocker(tx, swap, now);
    if (blocker) {
      await tx.shiftSwapRequest.update({ where: { id: swap.id }, data: { status: "EXPIRED", decidedById: params.actor.userId, decidedAt: now } });
      return { ok: false as const, error: blocker };
    }
    const mine = await tx.schedule.findUniqueOrThrow({ where: { id: swap.requesterScheduleId } });
    const theirs = swap.targetScheduleId ? await tx.schedule.findUniqueOrThrow({ where: { id: swap.targetScheduleId } }) : null;
    const tag = `Swap ${swap.id}`;
    if (theirs && theirs.date.getTime() === mine.date.getTime()) {
      // Same day: exchange the shift times and policies between the two rows.
      const pick = (s: typeof mine) => ({ branchId: s.branchId, shiftPolicyId: s.shiftPolicyId, expectedStart: s.expectedStart, expectedEnd: s.expectedEnd });
      await tx.schedule.update({ where: { id: mine.id }, data: { ...pick(theirs), notes: tag } });
      await tx.schedule.update({ where: { id: theirs.id }, data: { ...pick(mine), notes: tag } });
    } else {
      await tx.schedule.update({ where: { id: mine.id }, data: { employeeId: swap.targetEmployeeId, notes: tag } });
      if (theirs) await tx.schedule.update({ where: { id: theirs.id }, data: { employeeId: swap.requesterEmployeeId, notes: tag } });
    }
    const updated = await tx.shiftSwapRequest.updateMany({
      where: { id: swap.id, status: "PENDING_MANAGER" },
      data: { status: "APPROVED", decidedById: params.actor.userId, decidedAt: now, managerNotes: notes },
    });
    if (updated.count === 0) throw new Error("SWAP_RACE");
    return { ok: true as const, status: "APPROVED" };
  }).catch((error: Error) => {
    if (error.message === "SWAP_RACE") return { ok: false as const, error: "NOT_PENDING" as const };
    throw error;
  });
  if (!result.ok) return result;
  await db.auditLog.create({ data: { companyId: params.companyId, actorId: params.actor.userId, actorEmail: params.actor.email, action: "SHIFT_SWAP_APPROVED", entityType: "ShiftSwapRequest", entityId: swap.id } });
  await notify(params.companyId, [swap.requesterEmployeeId, swap.targetEmployeeId], "SHIFT_SWAP_APPROVED", "SHIFT_SWAP_APPROVED", "/my-schedule");
  return result;
}
