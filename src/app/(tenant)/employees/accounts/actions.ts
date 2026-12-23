"use server";

import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { logTenantEvent } from "@/lib/auth/audit";
import { isMobilePasswordPilotEnabled } from "@/lib/auth/mobile-password-pilot";
import { ACCOUNT_BATCH, openStaffAccounts, type AccountResult } from "@/lib/employees/accounts";

const Ids = z.array(z.string().min(1).max(128)).min(1).max(ACCOUNT_BATCH);

/** One round of accounts. The passwords exist only in this answer. The company owner only, as for a single account. */
export async function openAccountsAction(ids: string[]): Promise<{ ok: true; results: AccountResult[] } | { ok: false }> {
  const session = await getSession();
  const parsed = Ids.safeParse(ids);
  if (!session?.tenantId || session.kind !== "tenant" || session.role !== "COMPANY_OWNER" || !parsed.success || !isMobilePasswordPilotEnabled()) return { ok: false };
  const results = await openStaffAccounts(session.tenantId, parsed.data, { userId: session.sub, email: session.email });
  const opened = results.filter((r) => r.ok).map((r) => r.id);
  if (opened.length) {
    await logTenantEvent({
      companyId: session.tenantId, actorId: session.sub, actorEmail: session.email, action: "EMPLOYEE_PHONE_ACCOUNT_CREATED",
      entityType: "Employee", entityId: opened[0], reason: `${opened.length} staff app accounts`, afterData: { employeeIds: opened },
    });
  }
  return { ok: true, results };
}
