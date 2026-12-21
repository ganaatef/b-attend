/**
 * B-Attend Staff: answer or cancel a shift swap.
 * POST { action: "ACCEPT" | "DECLINE" } — the asked colleague;
 * POST { action: "CANCEL" } — the employee who asked.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { cancelShiftSwap, respondToShiftSwap } from "@/lib/schedules/shift-swaps";

const Body = z.object({ action: z.enum(["ACCEPT", "DECLINE", "CANCEL"]) }).strict();

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { id } = await params;
  const base = { companyId: context.employee.companyId, swapId: id, employeeId: context.employee.id, userId: context.user.id };
  const result = parsed.data.action === "CANCEL"
    ? await cancelShiftSwap(base)
    : await respondToShiftSwap({ ...base, accept: parsed.data.action === "ACCEPT" });
  if (!result.ok) {
    const status = result.error === "NOT_FOUND" ? 404 : result.error === "NOT_FOR_YOU" ? 403 : result.error === "NOT_PENDING" ? 409 : 422;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json(result);
}
