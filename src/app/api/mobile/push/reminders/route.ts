/**
 * TeamLano for iPhone: POST { token, at: [epoch ms] } — when this phone wants
 * to be reminded. Times only; the texts stay on the phone.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { MAX_REMINDERS, setReminders } from "@/lib/notifications/phone-reminders";

const Body = z.object({ token: z.string().min(20).max(4096), at: z.array(z.number().int().positive().max(4_102_444_800_000)).max(MAX_REMINDERS) }).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  try {
    const known = await setReminders({ token: parsed.data.token, userId: context.user.id, companyId: context.employee.companyId, times: parsed.data.at.map((t) => new Date(t)) });
    return known ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_REGISTERED" }, { status: 404 });
  } catch (error) {
    console.error("[reminders] queue:", (error as Error).message);
    return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503 });
  }
}
