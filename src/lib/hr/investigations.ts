/**
 * Investigations (التحقيق): a manager or HR refers an employee, HR asks and
 * the employee answers in writing, HR closes it with an outcome. Entries are
 * only ever added, so the record can be relied on later. Labour Law 14/2025:
 * start within 7 days of discovery and finish within 3 months (art. 141),
 * suspension by written decision up to 60 days with full pay (art. 145),
 * dismissal by the labour court only (art. 148).
 */
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { canApproveAttendanceFor } from "@/lib/attendance/attendance-authz";
import { ATTACHMENT_PURPOSE, prepareUpload, storeAttachment, type PreparedFile } from "@/lib/files/attachments";
import { notifyUsers } from "@/lib/notifications/push";
import { addDaysYmd, dayKeyFromYmd, isYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { createPenaltyCase, type PenaltyActor } from "./penalty-cases";

export const START_WITHIN_DAYS = 7;
export const FINISH_WITHIN_MONTHS = 3;
export const MAX_SUSPENSION_DAYS = 60;
/** The law asks to keep the employee's file this long after service ends. */
export const FILE_RETENTION_YEARS = 5;

export type InvestigationError =
  | "NOT_FOUND" | "OUT_OF_SCOPE" | "OWN_REQUEST" | "TITLE_REQUIRED" | "INVALID_DATE" | "TEXT_REQUIRED" | "CLOSED"
  | "SUSPENSION_INVALID" | "NO_ANSWER" | "OUTCOME_NOTES_REQUIRED" | "FILE_INVALID" | "PENALTY_FAILED";
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: InvestigationError };
export type InvestigationActor = PenaltyActor;

export async function canRunInvestigations(actor: InvestigationActor) {
  return (await evaluatePermission({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "payroll.manage" })).allowed;
}

async function tellEmployee(companyId: string, employeeId: string, event: string, title: string, facts: object = {}) {
  try {
    const employee = await db.employee.findFirst({ where: { id: employeeId, companyId }, select: { userId: true } });
    const users = await employeeLoginUserIds(companyId, employeeId, employee?.userId ?? null);
    await notifyUsers(users.map((userId) => ({ companyId, userId, eventType: event, title, body: JSON.stringify(facts), link: "/my-warnings" })));
  } catch (error) {
    console.error("[investigations] notify:", (error as Error).message);
  }
}

export async function openInvestigation(actor: InvestigationActor, input: { employeeId: string; title: string; details?: string | null; occurredOn: string; discoveredOn?: string | null; question?: string | null }): Promise<Result<{ id: string; number: number }>> {
  const employee = await db.employee.findFirst({ where: { id: input.employeeId, companyId: actor.companyId, deletedAt: null }, select: { id: true, userId: true, branchId: true, departmentId: true, divisionId: true, fullName: true, arabicName: true } });
  if (!employee) return { ok: false, error: "NOT_FOUND" };
  if ((await employeeLoginUserIds(actor.companyId, employee.id, employee.userId)).includes(actor.userId)) return { ok: false, error: "OWN_REQUEST" };
  const hr = await canRunInvestigations(actor);
  if (!hr && !(await canApproveAttendanceFor({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, employee }))) return { ok: false, error: "OUT_OF_SCOPE" };
  const title = input.title.trim().slice(0, 160);
  if (title.length < 3) return { ok: false, error: "TITLE_REQUIRED" };
  const today = tenantToday(await getCompanyTimeZone(actor.companyId)).ymd;
  const discovered = input.discoveredOn || today;
  if (!isYmd(input.occurredOn) || !isYmd(discovered) || discovered > today || input.occurredOn > discovered) return { ok: false, error: "INVALID_DATE" };
  const question = input.question?.trim().slice(0, 4000) || null;
  const created = await db.$transaction(async (tx) => {
    // Numbers run per company; the lock keeps two referrals from taking one.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`investigation:${actor.companyId}`}))`;
    const last = await tx.investigation.aggregate({ where: { companyId: actor.companyId }, _max: { number: true } });
    return tx.investigation.create({
      data: {
        companyId: actor.companyId, employeeId: employee.id, number: (last._max.number ?? 0) + 1, title, details: input.details?.trim().slice(0, 4000) || null,
        occurredOn: dayKeyFromYmd(input.occurredOn), discoveredOn: dayKeyFromYmd(discovered), openedById: actor.userId,
        ...(question ? { entries: { create: { companyId: actor.companyId, kind: "QUESTION", text: question, authorId: actor.userId } } } : {}),
      },
      select: { id: true, number: true },
    });
  });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "INVESTIGATION_OPENED", entityType: "Investigation", entityId: created.id, afterData: { employeeId: employee.id, number: created.number, title } });
  await tellEmployee(actor.companyId, employee.id, "INVESTIGATION_OPENED", title, { date: input.occurredOn });
  if (!hr) {
    const users = await db.user.findMany({ where: { companyId: actor.companyId, status: "ACTIVE", deletedAt: null, role: { in: ["COMPANY_OWNER", "HR_ADMIN"] } }, select: { id: true } });
    await notifyUsers(users.map((u) => ({ companyId: actor.companyId, userId: u.id, eventType: "INVESTIGATION_REFERRED", title: employee.arabicName || employee.fullName, body: JSON.stringify({ title }), link: `/hr/investigations/${created.id}` }))).catch(() => undefined);
  }
  return { ok: true, ...created };
}

async function openRow(actor: InvestigationActor, id: string) {
  if (!(await canRunInvestigations(actor))) return { ok: false as const, error: "OUT_OF_SCOPE" as const };
  const row = await db.investigation.findFirst({ where: { id, companyId: actor.companyId }, include: { employee: { select: { id: true, userId: true } }, entries: { select: { kind: true } } } });
  if (!row) return { ok: false as const, error: "NOT_FOUND" as const };
  if ((await employeeLoginUserIds(actor.companyId, row.employeeId, row.employee.userId)).includes(actor.userId)) return { ok: false as const, error: "OWN_REQUEST" as const };
  if (row.status !== "OPEN") return { ok: false as const, error: "CLOSED" as const };
  return { ok: true as const, row };
}

/** HR adds a question, a witness's words, a note, or an answer taken down on paper. */
export async function addInvestigationEntry(actor: InvestigationActor, id: string, input: { kind: string; text: string; speaker?: string | null; file?: unknown }): Promise<Result> {
  const open = await openRow(actor, id);
  if (!open.ok) return open;
  if (!["QUESTION", "ANSWER", "WITNESS", "NOTE"].includes(input.kind)) return { ok: false, error: "TEXT_REQUIRED" };
  const text = input.text.trim().slice(0, 4000);
  if (text.length < 2) return { ok: false, error: "TEXT_REQUIRED" };
  let prepared: PreparedFile | null = null;
  if (input.file instanceof File && input.file.size > 0) {
    const upload = await prepareUpload(input.file);
    if (!upload.ok) return { ok: false, error: "FILE_INVALID" };
    prepared = upload.file;
  }
  await db.$transaction(async (tx) => {
    const attachment = prepared ? await storeAttachment(tx, { companyId: actor.companyId, employeeId: null, uploadedById: actor.userId, purpose: ATTACHMENT_PURPOSE.INVESTIGATION, file: prepared }) : null;
    await tx.investigationEntry.create({ data: { companyId: actor.companyId, investigationId: id, kind: input.kind as "QUESTION", text, speaker: input.speaker?.trim().slice(0, 120) || null, authorId: actor.userId, attachmentId: attachment?.id ?? null } });
  });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "INVESTIGATION_ENTRY_ADDED", entityType: "Investigation", entityId: id, afterData: { kind: input.kind } });
  if (input.kind === "QUESTION") await tellEmployee(actor.companyId, open.row.employeeId, "INVESTIGATION_QUESTION", open.row.title);
  return { ok: true };
}

/** The employee's own written answer. */
export async function answerInvestigation(input: { companyId: string; employeeId: string; userId: string; email: string; id: string; text: string }): Promise<Result> {
  const text = input.text.trim().slice(0, 4000);
  if (text.length < 2) return { ok: false, error: "TEXT_REQUIRED" };
  const row = await db.investigation.findFirst({ where: { id: input.id, companyId: input.companyId, employeeId: input.employeeId }, select: { id: true, status: true, openedById: true, title: true } });
  if (!row) return { ok: false, error: "NOT_FOUND" };
  if (row.status !== "OPEN") return { ok: false, error: "CLOSED" };
  await db.investigationEntry.create({ data: { companyId: input.companyId, investigationId: row.id, kind: "ANSWER", text, authorId: input.userId } });
  await logTenantEvent({ companyId: input.companyId, actorId: input.userId, actorEmail: input.email, action: "INVESTIGATION_ANSWERED", entityType: "Investigation", entityId: row.id });
  const [employee, users] = await Promise.all([
    db.employee.findFirst({ where: { id: input.employeeId, companyId: input.companyId }, select: { fullName: true, arabicName: true } }),
    db.user.findMany({ where: { companyId: input.companyId, status: "ACTIVE", deletedAt: null, role: { in: ["COMPANY_OWNER", "HR_ADMIN"] } }, select: { id: true } }),
  ]);
  await notifyUsers(users.filter((u) => u.id !== input.userId).map((u) => ({ companyId: input.companyId, userId: u.id, eventType: "INVESTIGATION_ANSWERED", title: employee?.arabicName || employee?.fullName || "", body: JSON.stringify({ title: row.title }), link: `/hr/investigations/${row.id}` }))).catch(() => undefined);
  return { ok: true };
}

/** Suspension with full pay while the investigation runs; empty dates end it today. */
export async function setSuspension(actor: InvestigationActor, id: string, from: string, until: string): Promise<Result> {
  const open = await openRow(actor, id);
  if (!open.ok) return open;
  // The sixty days count from the first day, however often the end is moved.
  const start = open.row.suspendedFrom ? ymdFromDayKey(open.row.suspendedFrom) : from;
  if (!isYmd(start) || !isYmd(until) || until < start || until > addDaysYmd(start, MAX_SUSPENSION_DAYS - 1)) return { ok: false, error: "SUSPENSION_INVALID" };
  await db.investigation.update({ where: { id }, data: { suspendedFrom: dayKeyFromYmd(start), suspendedUntil: dayKeyFromYmd(until) } });
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "EMPLOYEE_SUSPENDED", entityType: "Investigation", entityId: id, afterData: { employeeId: open.row.employeeId, from: start, until } });
  await tellEmployee(actor.companyId, open.row.employeeId, "EMPLOYEE_SUSPENDED", open.row.title, { date: start, endDate: until });
  return { ok: true };
}

export async function closeInvestigation(actor: InvestigationActor, id: string, input: { outcome: string; notes: string; policyItemId?: string | null }): Promise<Result> {
  const open = await openRow(actor, id);
  if (!open.ok) return open;
  if (!["NO_ACTION", "PENALTY", "TERMINATION_REFERRAL"].includes(input.outcome)) return { ok: false, error: "NOT_FOUND" };
  // The law asks for a reasoned decision, after hearing the employee.
  const notes = input.notes.trim().slice(0, 4000);
  if (notes.length < 3) return { ok: false, error: "OUTCOME_NOTES_REQUIRED" };
  if (input.outcome !== "NO_ACTION" && !open.row.entries.some((e) => e.kind === "ANSWER")) return { ok: false, error: "NO_ANSWER" };
  const today = tenantToday(await getCompanyTimeZone(actor.companyId));
  let penaltyCaseId: string | null = null;
  if (input.outcome === "PENALTY") {
    // An ordinary penalty case: the policy sets the days and HR decides it there.
    const created = await createPenaltyCase(actor, { employeeId: open.row.employeeId, policyItemId: input.policyItemId, details: `${open.row.title} — ${notes}`, ymd: ymdFromDayKey(open.row.occurredOn), fromInvestigation: true });
    if (!created.ok) return { ok: false, error: "PENALTY_FAILED" };
    penaltyCaseId = created.id;
    const answers = await db.investigationEntry.findMany({ where: { investigationId: id, kind: "ANSWER" }, orderBy: { createdAt: "asc" }, select: { text: true } });
    await db.penaltyCase.update({ where: { id: created.id }, data: { employeeStatement: answers.map((a) => a.text).join("\n\n").slice(0, 2000), statementAt: new Date() } });
  }
  const closed = await db.investigation.updateMany({
    where: { id, status: "OPEN" },
    data: {
      status: "CLOSED", outcome: input.outcome as "NO_ACTION", outcomeNotes: notes, penaltyCaseId, closedById: actor.userId, closedAt: new Date(),
      // Back to work when the investigation ends, except while dismissal is before the court.
      ...(input.outcome !== "TERMINATION_REFERRAL" && open.row.suspendedUntil && open.row.suspendedUntil > today.key ? { suspendedUntil: today.key < open.row.suspendedFrom! ? open.row.suspendedFrom : today.key } : {}),
    },
  });
  if (closed.count !== 1) return { ok: false, error: "CLOSED" };
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "INVESTIGATION_CLOSED", entityType: "Investigation", entityId: id, reason: notes, afterData: { outcome: input.outcome, penaltyCaseId } });
  await tellEmployee(actor.companyId, open.row.employeeId, "INVESTIGATION_CLOSED", open.row.title, { outcome: input.outcome });
  return { ok: true };
}

/** Suspension covering this day, if any. */
export async function suspensionOn(companyId: string, employeeId: string, key: Date) {
  return db.investigation.findFirst({ where: { companyId, employeeId, suspendedFrom: { lte: key }, suspendedUntil: { gte: key } }, select: { id: true, suspendedUntil: true } });
}

/** What the employee sees: their questions and answers, never witnesses or notes. */
export async function myInvestigations(companyId: string, employeeId: string) {
  return db.investigation.findMany({
    where: { companyId, employeeId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true, number: true, title: true, occurredOn: true, status: true, outcome: true, suspendedFrom: true, suspendedUntil: true, createdAt: true,
      entries: { where: { kind: { in: ["QUESTION", "ANSWER"] } }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, text: true, createdAt: true } },
    },
  });
}
