import type { PermissionKey } from "./permission-catalog";

type Bilingual = { en: string; ar: string };

/**
 * Human-readable names for every permission key, so screens never show raw
 * codes like `leave.approve` to a company owner.
 */
export const PERMISSION_LABELS: Record<PermissionKey, Bilingual> = {
  "company.view": { en: "View company", ar: "عرض بيانات الشركة" },
  "company.settings.manage": { en: "Manage company settings", ar: "إدارة إعدادات الشركة" },
  "billing.view": { en: "View billing", ar: "عرض الفواتير والاشتراك" },
  "billing.manage": { en: "Manage billing", ar: "إدارة الفواتير والاشتراك" },
  "users.view": { en: "View users", ar: "عرض المستخدمين" },
  "users.invite": { en: "Invite users", ar: "دعوة مستخدمين" },
  "users.manage": { en: "Manage users", ar: "إدارة المستخدمين" },
  "users.roles.manage": { en: "Manage roles", ar: "إدارة الأدوار" },
  "employees.view": { en: "View employees", ar: "عرض الموظفين" },
  "employees.create": { en: "Add employees", ar: "إضافة موظفين" },
  "employees.edit": { en: "Edit employees", ar: "تعديل بيانات الموظفين" },
  "employees.deactivate": { en: "Deactivate employees", ar: "إيقاف الموظفين" },
  "employees.sensitive.view": { en: "View sensitive employee data", ar: "عرض البيانات الحساسة للموظفين" },
  "branches.view": { en: "View branches", ar: "عرض الفروع" },
  "branches.manage": { en: "Manage branches", ar: "إدارة الفروع" },
  "departments.view": { en: "View departments", ar: "عرض الأقسام" },
  "departments.manage": { en: "Manage departments", ar: "إدارة الأقسام" },
  "hr.dashboard.view": { en: "View HR dashboard", ar: "عرض لوحة الموارد البشرية" },
  "job_titles.manage": { en: "Manage job titles", ar: "إدارة المسميات الوظيفية" },
  "contracts.manage": { en: "Manage contracts", ar: "إدارة العقود" },
  "warnings.manage": { en: "Manage warnings", ar: "إدارة الإنذارات" },
  "onboarding.manage": { en: "Manage onboarding", ar: "إدارة تهيئة الموظفين الجدد" },
  "offboarding.manage": { en: "Manage offboarding", ar: "إدارة إنهاء الخدمة" },
  "hr.export": { en: "Export HR data", ar: "تصدير بيانات الموارد البشرية" },
  "attendance.self.view": { en: "View own attendance", ar: "عرض حضوره الشخصي" },
  "attendance.self.clock": { en: "Clock in and out", ar: "تسجيل الحضور والانصراف" },
  "attendance.self.request": { en: "Submit attendance requests", ar: "تقديم طلبات تعديل الحضور" },
  "attendance.team.view": { en: "View team attendance", ar: "عرض حضور الفريق" },
  "attendance.manage": { en: "Manage attendance", ar: "إدارة الحضور" },
  "attendance.approve": { en: "Approve attendance requests", ar: "اعتماد طلبات الحضور" },
  "attendance.export": { en: "Export attendance", ar: "تصدير الحضور" },
  "biometrics.manage": { en: "Manage biometrics", ar: "إدارة البصمة والتحقق بالوجه" },
  "schedules.self.view": { en: "View own schedule", ar: "عرض جدوله الشخصي" },
  "schedules.team.view": { en: "View team schedules", ar: "عرض جداول الفريق" },
  "schedules.manage": { en: "Manage schedules", ar: "إدارة الجداول" },
  "shift_policies.view": { en: "View shift policies", ar: "عرض سياسات الورديات" },
  "shift_policies.manage": { en: "Manage shift policies", ar: "إدارة سياسات الورديات" },
  "leave.self.view": { en: "View own leave", ar: "عرض إجازاته" },
  "leave.self.request": { en: "Request leave", ar: "طلب إجازة" },
  "leave.team.view": { en: "View team leave", ar: "عرض إجازات الفريق" },
  "leave.manage": { en: "Manage leave", ar: "إدارة الإجازات" },
  "leave.approve": { en: "Approve leave", ar: "اعتماد الإجازات" },
  "tasks.view": { en: "View team tasks", ar: "عرض مهام الفريق" },
  "tasks.manage": { en: "Assign and review tasks", ar: "إسناد المهام ومراجعتها" },
  "leave.types.manage": { en: "Manage leave types", ar: "إدارة أنواع الإجازات" },
  "leave.balances.manage": { en: "Manage leave balances", ar: "إدارة أرصدة الإجازات" },
  "payroll.view": { en: "View payroll", ar: "عرض الرواتب" },
  "payroll.manage": { en: "Manage payroll", ar: "إدارة الرواتب" },
  "payroll.export": { en: "Export payroll", ar: "تصدير الرواتب" },
  "documents.self.view": { en: "View own documents", ar: "عرض مستنداته" },
  "documents.manage": { en: "Manage documents", ar: "إدارة المستندات" },
  "training.self.view": { en: "View own training", ar: "عرض تدريباته" },
  "training.manage": { en: "Manage training", ar: "إدارة التدريب" },
  "assets.self.view": { en: "View own assets", ar: "عرض عُهده" },
  "assets.manage": { en: "Manage assets", ar: "إدارة الأصول والعُهد" },
  "reports.view": { en: "View reports", ar: "عرض التقارير" },
  "reports.export": { en: "Export reports", ar: "تصدير التقارير" },
  "audit.view": { en: "View audit log", ar: "عرض سجل التدقيق" },
  "kiosk.manage": { en: "Manage kiosks", ar: "إدارة أجهزة الحضور" },
  "integrations.manage": { en: "Manage integrations", ar: "إدارة الربط مع الأنظمة" },
  "ai.use": { en: "Use AI coach", ar: "استخدام المدرب الذكي" },
  "support.use": { en: "Contact support", ar: "التواصل مع الدعم الفني" },
};

export const PERMISSION_GROUP_LABELS: Record<string, Bilingual> = {
  company: { en: "Company & billing", ar: "الشركة والفواتير" },
  access: { en: "Users & access", ar: "المستخدمون والصلاحيات" },
  workforce: { en: "Employees, branches & departments", ar: "الموظفون والفروع والأقسام" },
  attendance: { en: "Attendance, biometrics, schedules & shift policies", ar: "الحضور والبصمة والجداول وسياسات الورديات" },
  hr: { en: "HR operations", ar: "عمليات الموارد البشرية" },
  tasks: { en: "Tasks", ar: "المهام" },
  platform: { en: "Reporting & platform tools", ar: "التقارير وأدوات المنصة" },
};

export const SYSTEM_ROLE_LABELS: Record<string, Bilingual> = {
  OWNER: { en: "Company Owner", ar: "مالك الشركة" },
  HR_ADMIN: { en: "HR Admin", ar: "مسؤول الموارد البشرية" },
  ACCOUNTANT: { en: "Accountant", ar: "محاسب" },
  BRANCH_MANAGER: { en: "Branch Manager", ar: "مدير فرع" },
  EMPLOYEE: { en: "Employee", ar: "موظف" },
};

/** Legacy `User.role` values, used where a user has no explicit role assignment. */
const LEGACY_ROLE_TO_SYSTEM_CODE: Record<string, string> = {
  COMPANY_OWNER: "OWNER",
  HR_ADMIN: "HR_ADMIN",
  BRANCH_MANAGER: "BRANCH_MANAGER",
  EMPLOYEE: "EMPLOYEE",
};

function pick(label: Bilingual, isArabic: boolean) {
  return isArabic ? label.ar : label.en;
}

/** Readable permission name; unknown keys fall back to the key itself. */
export function permissionLabel(key: string, isArabic: boolean): string {
  const label = (PERMISSION_LABELS as Record<string, Bilingual | undefined>)[key];
  return label ? pick(label, isArabic) : key;
}

export function permissionGroupLabel(groupKey: string, fallback: string, isArabic: boolean): string {
  const label = PERMISSION_GROUP_LABELS[groupKey];
  return label ? pick(label, isArabic) : fallback;
}

/** Built-in roles in the reader's language; custom roles keep the name the company gave them. */
export function roleDisplayName(role: { name: string; code: string; isSystem: boolean }, isArabic: boolean): string {
  const label = role.isSystem ? SYSTEM_ROLE_LABELS[role.code] : undefined;
  return label ? pick(label, isArabic) : role.name;
}

/** Name for a legacy `User.role` value (COMPANY_OWNER, HR_ADMIN, ...). */
export function legacyRoleDisplayName(legacyRole: string, isArabic: boolean): string {
  const code = LEGACY_ROLE_TO_SYSTEM_CODE[legacyRole];
  const label = code ? SYSTEM_ROLE_LABELS[code] : undefined;
  return label ? pick(label, isArabic) : legacyRole.replaceAll("_", " ");
}

