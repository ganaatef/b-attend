/**
 * Payroll runs for whoever may see payroll on the website (owner, HR, accountant). Read only.
 * GET — the last 24 runs with totals; ?id= — one run with a line per employee.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { canSeePayroll, managerActor } from "@/lib/mobile/manager";

export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  const actor = context && (await managerActor(context));
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!(await canSeePayroll(actor))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { companyId } = actor;
  const id = request.nextUrl.searchParams.get("id");

  const runs = await db.payrollRun.findMany({
    where: { companyId, ...(id ? { id } : { status: { not: "CANCELLED" } }) },
    select: { id: true, year: true, month: true, status: true },
    orderBy: [{ year: "desc" }, { month: "desc" }, { createdAt: "desc" }],
    take: 24,
  });
  if (id && runs.length === 0) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const totals = await db.payrollRunLine.groupBy({
    by: ["payrollRunId"],
    where: { companyId, payrollRunId: { in: runs.map((r) => r.id) } },
    _sum: { netAmount: true },
    _count: true,
  });
  const list = runs.map((run) => {
    const total = totals.find((t) => t.payrollRunId === run.id);
    return { id: run.id, month: `${run.year}-${String(run.month).padStart(2, "0")}`, status: run.status, employees: total?._count ?? 0, net: total?._sum.netAmount ?? 0 };
  });
  if (!id) return NextResponse.json({ runs: list });

  const lines = await db.payrollRunLine.findMany({
    where: { companyId, payrollRunId: id },
    select: { id: true, baseSalary: true, grossAdditions: true, grossDeductions: true, netAmount: true, employee: { select: { fullName: true, arabicName: true, employeeCode: true } } },
    orderBy: { employee: { employeeCode: "asc" } },
  });
  return NextResponse.json({
    run: list[0],
    lines: lines.map((l) => ({ id: l.id, name: l.employee.fullName, arabicName: l.employee.arabicName, code: l.employee.employeeCode, base: l.baseSalary, additions: l.grossAdditions, deductions: l.grossDeductions, net: l.netAmount })),
  });
}
