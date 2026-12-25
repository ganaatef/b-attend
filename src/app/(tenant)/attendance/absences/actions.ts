"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { settleAbsences, type AbsenceError } from "@/lib/mobile/closing";
import { managerScopes } from "@/lib/mobile/manager";

const Dates = z.array(z.string()).min(1).max(62);
const Input = z.discriminatedUnion("mode", [
  z.object({ mode: z.enum(["DAY_OFF", "EXCUSED", "UNEXCUSED", "UNDO_DAY_OFF"]) }),
  z.object({ mode: z.literal("LEAVE"), leaveTypeId: z.string().min(1) }),
  z.object({ mode: z.literal("CLOCK_OUT"), clockOut: z.string(), reason: z.string().trim().min(3).max(300) }),
  z.object({ mode: z.literal("PRESENT"), clockIn: z.string(), clockOut: z.string(), reason: z.string().trim().min(3).max(300), mission: z.boolean() }),
]);
export type AbsenceInput = z.infer<typeof Input>;

/** Same function, scope and limits as the staff app's closing screen. */
export async function settleAbsencesAction(employeeId: string, dates: string[], input: AbsenceInput): Promise<{ ok: true; done: number; failed: AbsenceError[]; results: Array<{date: string; ok: boolean; error?: AbsenceError}> } | { ok: false }> {
  const session = await getSession();
  const how = Input.safeParse(input), days = Dates.safeParse(dates);
  if (!session?.tenantId || session.kind !== "tenant" || !how.success || !days.success) return { ok: false };
  const companyId = session.tenantId;
  const self = await db.employee.findFirst({ where: { companyId, userId: session.sub, deletedAt: null }, select: { id: true } });
  const actor = { companyId, userId: session.sub, role: session.role, email: session.email, employeeId: self?.id ?? "" };
  const result = await settleAbsences(actor, await managerScopes(actor), String(employeeId), days.data, how.data);
  if (!result.ok) return { ok: false };
  revalidatePath("/attendance/absences");
  revalidatePath("/attendance/team-month");
  return { ok: true, done: result.results.filter((r) => r.ok).length, failed: [...new Set(result.results.flatMap((r) => r.error ?? []))], results: result.results };
}
