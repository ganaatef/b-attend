/** B-Attend Staff (managers): forget an employee's phone. POST { employeeId } */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor } from "@/lib/mobile/manager";
import { resetEmployeeDevice } from "@/lib/attendance/device-lock";

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  const actor = context && (await managerActor(context));
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({ employeeId: z.string().min(1) }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await resetEmployeeDevice(actor, parsed.data.employeeId);
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: 403 });
}
