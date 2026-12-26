/**
 * TeamLano: salary advances (سلفة).
 *
 * GET  — the employee's own advances, newest first, and how much they can
 *        still ask for (null when no monthly salary is on file).
 * POST — ask for an advance: { amount: whole EGP > 0, reason?: string }.
 *        Refused above the employee's monthly salary minus advances still
 *        outstanding, when the payroll profile has a salary.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { advanceAllowance, createSalaryAdvance } from "@/lib/hr/salary-advances";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

const CreateAdvanceSchema = z.object({
  amount: z.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});

function serializeAdvance(advance: {
  id: string;
  amount: number;
  currency: string;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  decidedAt: Date | null;
  deductMonth: Date | null;
  createdAt: Date;
}) {
  return {
    id: advance.id,
    amount: advance.amount,
    currency: advance.currency,
    reason: advance.reason,
    status: advance.status,
    decisionNote: advance.decisionNote,
    decidedAt: advance.decidedAt,
    /** "YYYY-MM" of the payroll month it is (or will be) deducted in. */
    deductMonth: advance.deductMonth ? ymdFromDayKey(advance.deductMonth).slice(0, 7) : null,
    createdAt: advance.createdAt,
  };
}

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const companyId = context.employee.companyId;

  const [feature, allowance, advances] = await Promise.all([
    canUseHrFeature(companyId, "hr_advances"),
    advanceAllowance(companyId, context.employee.id),
    db.salaryAdvance.findMany({
      where: { companyId, employeeId: context.employee.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({
    canRequest: feature.allowed,
    currency: allowance.currency,
    maxAmount: allowance.maxAmount,
    outstanding: allowance.outstanding,
    advances: advances.map(serializeAdvance),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const companyId = context.employee.companyId;

  const feature = await canUseHrFeature(companyId, "hr_advances");
  if (!feature.allowed) return NextResponse.json({ error: "ADVANCES_FEATURE_UNAVAILABLE" }, { status: 403 });

  const parsed = CreateAdvanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_ADVANCE_REQUEST" }, { status: 400 });

  const result = await createSalaryAdvance({
    companyId,
    employeeId: context.employee.id,
    amount: parsed.data.amount,
    reason: parsed.data.reason,
    requestedById: context.user.id,
  });
  if (!result.ok) {
    if (result.code === "PAYROLL_BUSY") return NextResponse.json({ error: "PAYROLL_BUSY" }, { status: 409 });
    if (result.code === "ADVANCE_ABOVE_LIMIT") {
      return NextResponse.json({ error: "ADVANCE_ABOVE_LIMIT", maxAmount: result.maxAmount }, { status: 422 });
    }
    return NextResponse.json({ error: "INVALID_ADVANCE_REQUEST" }, { status: 400 });
  }

  await db.auditLog.create({
    data: {
      companyId,
      actorId: context.user.id,
      actorEmail: context.user.email,
      action: "SALARY_ADVANCE_REQUESTED",
      entityType: "SalaryAdvance",
      entityId: result.advance.id,
      reason: `${result.advance.amount} ${result.advance.currency} (TeamLano)`,
    },
  });

  return NextResponse.json(serializeAdvance(result.advance), { status: 201 });
}
