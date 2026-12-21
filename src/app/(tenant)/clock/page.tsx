/** /clock — server entry */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { ClockPage } from "./ClockPage";
import { resolveClockContext } from "@/lib/attendance/clock-context";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { getTranslations } from "next-intl/server";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function ClockRoute() {
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const t = await getTranslations("clock");
  // For employee self-service, link to user's employee record
  const user = await db.user.findUnique({
    where: { id: session.sub },
    include: { employee: { include: { branch: true, defaultShiftPolicy: true } } },
  });

  const employee = user?.employee ?? null;

  // The shift shown and the next action follow the shift in progress, so a
  // night-shift worker sees "Clock out" after midnight.
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const clock = employee ? await resolveClockContext({ companyId: session.tenantId, employeeId: employee.id, timeZone }) : null;
  const nextAction = clock?.onTheClock ? "CLOCK_OUT" as const : "CLOCK_IN" as const;
  const schedule = clock ? clock.forType(nextAction).schedule : null;
  const lastPunch = clock?.lastPunch ?? null;

  return <ClockPage employee={employee} schedule={schedule} lastPunch={lastPunch} nextAction={nextAction} timeZone={timeZone} />;
}
