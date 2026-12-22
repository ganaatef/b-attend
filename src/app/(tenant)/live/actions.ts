"use server";

/**
 * A manager records an employee's clock-in or clock-out at a chosen branch,
 * e.g. when the employee was suddenly needed at another branch. Needs
 * attendance.approve in the employee's scope; never for oneself. The punch is
 * ACCEPTED with source MANAGER and is audit-logged with actor, reason and branch.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { recordManagerPunch } from "@/lib/attendance/manager-punch";

export type ManagerPunchState = { ok: boolean; error?: string; errorCode?: string; type?: "CLOCK_IN" | "CLOCK_OUT" };

const Schema = z.object({
  employeeId: z.string().min(1),
  branchId: z.string().min(1),
  type: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  /** Empty = now; else "YYYY-MM-DDTHH:mm" on the company's clock. */
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function recordEmployeePunchAction(_prev: ManagerPunchState, formData: FormData): Promise<ManagerPunchState> {
  try {
    const s = await getSession();
    if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, errorCode: "UNAUTHENTICATED", error: "Not authenticated" };
    const tid = s.tenantId;
    const parsed = Schema.safeParse({
      employeeId: formData.get("employeeId"),
      branchId: formData.get("branchId"),
      type: formData.get("type"),
      at: (formData.get("at") as string | null) || undefined,
      reason: (formData.get("reason") as string | null) || undefined,
    });
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: parsed.error.issues[0]?.message };
    const d = parsed.data;

    const result = await recordManagerPunch({ companyId: tid, userId: s.sub, role: s.role, email: s.email }, d);
    if (!result.ok) return result;
    revalidatePath("/live");
    revalidatePath("/dashboard");
    revalidatePath(`/employees/${d.employeeId}`);
    return { ok: true, type: d.type };
  } catch (e) {
    console.error("[live] recordEmployeePunchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}
