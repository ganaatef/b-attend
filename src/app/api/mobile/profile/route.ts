import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileStaff } from "@/lib/auth/mobile";

/** The signed-in employee's own work profile (read-only) for the staff app. */
export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  if (!context.employee.id) {
    const company = await db.tenant.findUnique({ where: { id: context.user.companyId }, select: { name: true, nameAr: true } });
    return NextResponse.json({ profile: { name: context.user.name, email: context.user.email, passwordMin: 12, company: company?.name ?? null, companyArabic: company?.nameAr ?? null } });
  }

  const employee = await db.employee.findFirst({
    where: { id: context.employee.id, companyId: context.employee.companyId },
    select: {
      employeeCode: true,
      fullName: true,
      arabicName: true,
      jobTitle: true,
      phone: true,
      email: true,
      startDate: true,
      managerId: true,
      employmentType: true,
      department: { select: { name: true } },
      branch: { select: { name: true } },
      user: { select: { email: true, mobileLoginPhone: true, mobilePhoneOnly: true, lastPasswordChangeAt: true } },
      tenant: { select: { name: true, nameAr: true } },
    },
  });
  if (!employee) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const manager = employee.managerId
    ? await db.employee.findFirst({
        where: { id: employee.managerId, companyId: context.employee.companyId, deletedAt: null },
        select: { fullName: true, arabicName: true },
      })
    : null;

  return NextResponse.json({
    profile: {
      employeeCode: employee.employeeCode,
      name: employee.fullName,
      arabicName: employee.arabicName,
      jobTitle: employee.jobTitle,
      department: employee.department?.name ?? null,
      branch: employee.branch?.name ?? null,
      manager: manager ? { name: manager.fullName, arabicName: manager.arabicName } : null,
      company: employee.tenant?.name ?? null,
      companyArabic: employee.tenant?.nameAr ?? null,
      employmentType: employee.employmentType,
      startDate: employee.startDate,
      phone: employee.phone,
      email: employee.email,
      passwordMin: employee.user?.mobilePhoneOnly ? 6 : 12,
      loginPhone: employee.user?.mobileLoginPhone ?? null,
      lastPasswordChangeAt: employee.user?.lastPasswordChangeAt ?? null,
    },
  });
}
