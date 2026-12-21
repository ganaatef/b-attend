/**
 * B-Attend Staff (managers): one employee's file.
 * GET — data (basic, contact, employment; personal details only with
 * employees.sensitive.view), roles and permissions of their login, company
 * documents (numbers only with sensitive view), and salary advances
 * (with payroll.manage). Out of scope → 404, so ids cannot be probed.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hasTeam, inScope, managerActor, managerScopes } from "@/lib/mobile/manager";
import { ymdFromDayKey } from "@/lib/time/tenant-time";
import { permissionLabel } from "@/lib/auth/permission-labels";

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scopes = await managerScopes(actor);
  const { id } = await params;
  const arabic = (request.nextUrl.searchParams.get("lang") ?? "ar") !== "en";
  const employee = await db.employee.findFirst({
    where: { id, companyId: actor.companyId, deletedAt: null },
    include: { branch: { select: { name: true } }, department: { select: { name: true } } },
  });
  if (!employee || !hasTeam(scopes.employees) || !inScope(scopes.employees, employee)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const sensitive = inScope(scopes.sensitive, employee) && hasTeam(scopes.sensitive);
  const payroll = inScope(scopes.advances, employee) && hasTeam(scopes.advances);

  const loginIds = [...new Set([employee.userId, ...(await db.user.findMany({ where: { companyId: actor.companyId, employeeId: employee.id }, select: { id: true } })).map((u) => u.id)].filter(Boolean) as string[])];
  const [manager, logins, assignments, documents, advances] = await Promise.all([
    employee.managerId ? db.employee.findFirst({ where: { id: employee.managerId, companyId: actor.companyId }, select: { fullName: true } }) : null,
    db.user.findMany({ where: { companyId: actor.companyId, id: { in: loginIds } }, select: { role: true } }),
    db.userRoleAssignment.findMany({
      where: { companyId: actor.companyId, userId: { in: loginIds }, revokedAt: null },
      include: { role: { select: { name: true, permissions: { select: { permissionKey: true } } } } },
    }),
    db.employeeDocument.findMany({ where: { companyId: actor.companyId, employeeId: employee.id }, include: { attachment: { select: { id: true, mimeType: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
    payroll ? db.salaryAdvance.findMany({ where: { companyId: actor.companyId, employeeId: employee.id }, orderBy: { createdAt: "desc" }, take: 50 }) : Promise.resolve([]),
  ]);
  const age = employee.dateOfBirth ? Math.floor((Date.now() - employee.dateOfBirth.getTime()) / (365.25 * 24 * 3600 * 1000)) : null;

  return NextResponse.json({
    basic: {
      id: employee.id, name: employee.fullName, arabicName: employee.arabicName, code: employee.employeeCode,
      jobTitle: employee.jobTitle, branch: employee.branch?.name ?? null, department: employee.department?.name ?? null, status: employee.status,
    },
    personal: sensitive ? { nationalId: employee.nationalId, dateOfBirth: day(employee.dateOfBirth), age, gender: employee.gender, maritalStatus: employee.maritalStatus, address: employee.address } : null,
    contact: { phone: employee.phone, email: employee.email, emergencyName: sensitive ? employee.emergencyContactName : null, emergencyPhone: sensitive ? employee.emergencyContactPhone : null },
    employment: {
      startDate: day(employee.startDate), endDate: day(employee.endDate), probationEndDate: day(employee.probationEndDate),
      employmentType: employee.employmentType, contractType: employee.contractType, manager: manager?.fullName ?? null,
    },
    roles: {
      legacyRoles: [...new Set(logins.map((l) => l.role))],
      assigned: assignments.map((a) => ({ name: a.role.name, scopeType: a.scopeType, permissions: a.role.permissions.map((p) => permissionLabel(p.permissionKey, arabic)).sort() })),
    },
    documents: documents.map((d) => ({ id: d.id, type: d.documentType, number: sensitive ? d.documentNumber : null, issueDate: day(d.issueDate), expiryDate: day(d.expiryDate), status: d.status, file: sensitive ? d.attachment : null })),
    advances: payroll
      ? advances.map((a) => ({ id: a.id, amount: a.amount, currency: a.currency, status: a.status, reason: a.reason, createdAt: a.createdAt.toISOString(), deductMonth: a.deductMonth ? ymdFromDayKey(a.deductMonth).slice(0, 7) : null }))
      : null,
  });
}
