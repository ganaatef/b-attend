/**
 * Navigation items shared by the desktop sidebar and the phone menu.
 */
import { FileUp, UserX } from "lucide-react";
import {
  GitFork,
  Network,
  ListChecks,
  ListTodo,
  FolderOpen,
  Landmark,
  CalendarHeart,
  LayoutDashboard,
  Megaphone,
  Building2,
  Users,
  CalendarClock,
  Clock,
  TabletSmartphone,
  CheckSquare,
  FileBarChart,
  ScrollText,
  Settings,
  CreditCard,
  LifeBuoy,
  ShieldCheck,
  User as UserIcon,
  CalendarDays,
  ClipboardList,
  Sparkles,
  Brain,
  BookOpen,
  Sunrise,
  Briefcase,
  FileText,
  GraduationCap,
  Package,
  Wallet,
  UserPlus,
  UserMinus,
  AlertTriangle,
  FolderTree,
  Award,
  PieChart,
  Server,
  UserCog,
  Shield,
  HandCoins,
  Gavel,
  FileSearch,
  Timer,
  Scale,
  Plane,
} from "lucide-react";
import { PLATFORM_PAGE_ROLES } from "@/lib/auth/platform-pages";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  /** Platform items: roles that see the item (all platform roles when omitted). */
  roles?: readonly string[];
  /** Tenant items: legacy roles the page itself still refuses, so the link stays hidden for them. */
  hiddenForRoles?: readonly string[];
  badge?: string;
  /** Collapsible section the item sits in; ungrouped items stay at the top. */
  group?: NavGroupKey;
}

export type NavGroupKey = "company" | "attendance" | "hr" | "payroll" | "insights" | "account";

export const NAV_GROUP_ORDER: NavGroupKey[] = ["company", "attendance", "hr", "payroll", "insights", "account"];

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * The longest matching href wins, so /hr/leaves highlights "Leave management"
 * and not the HR dashboard (/hr) as well.
 */
export function activeHref(pathname: string, items: NavItem[]) {
  let best: string | null = null;
  for (const item of items) {
    if (isActivePath(pathname, item.href) && (!best || item.href.length > best.length)) best = item.href;
  }
  return best;
}

export const platformNavKeys: NavItem[] = [
  { href: "/admin", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/admin/tenants", labelKey: "tenants", icon: Building2 },
  { href: "/admin/announcements", labelKey: "platformAnnouncements", icon: Megaphone, roles: ["SUPER_ADMIN"] },
  { href: "/admin/holidays", labelKey: "officialHolidays", icon: CalendarHeart, roles: PLATFORM_PAGE_ROLES.holidays },
  { href: "/admin/subscriptions", labelKey: "subscriptions", icon: CreditCard },
  { href: "/admin/plans", labelKey: "plans", icon: ShieldCheck },
  { href: "/admin/invoices", labelKey: "invoices", icon: FileBarChart },
  { href: "/admin/payments", labelKey: "payments", icon: Wallet, roles: PLATFORM_PAGE_ROLES.payments },
  { href: "/admin/reports", labelKey: "usageReport", icon: PieChart, roles: PLATFORM_PAGE_ROLES.reports },
  { href: "/admin/leads", labelKey: "leads", icon: Users },
  { href: "/admin/support", labelKey: "support", icon: LifeBuoy },
  { href: "/admin/users", labelKey: "platformUsers", icon: UserCog, roles: PLATFORM_PAGE_ROLES.users },
  { href: "/admin/audit", labelKey: "platformAudit", icon: ScrollText },
  { href: "/admin/ai", labelKey: "aiControls", icon: Brain },
  { href: "/admin/coach-library", labelKey: "coachTips", icon: BookOpen },
  { href: "/admin/system", labelKey: "system", icon: Server, roles: PLATFORM_PAGE_ROLES.system },
  { href: "/admin/settings", labelKey: "adminSettings", icon: Settings },
];

/**
 * Tenant navigation is permission-driven. The legacy role is retained only as a
 * compatibility identity claim; it no longer decides which management screens
 * a custom role can discover.
 */
export const tenantManagementNavKeys: NavItem[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard, permission: "company.view" },
  { href: "/live", labelKey: "liveAttendance", icon: TabletSmartphone, permission: "attendance.team.view" },
  { href: "/clock", labelKey: "clockInOut", icon: Clock, permission: "attendance.self.clock", group: "attendance" },
  { href: "/branches", labelKey: "branches", icon: Building2, permission: "branches.view", group: "company" },
  { href: "/employees", labelKey: "employees", icon: Users, permission: "employees.view", group: "company" },
  { href: "/hr/org", hiddenForRoles: ["EMPLOYEE"], labelKey: "orgStructure", icon: GitFork, permission: "departments.manage", group: "company" },
  { href: "/hr/divisions", hiddenForRoles: ["EMPLOYEE"], labelKey: "divisions", icon: Network, permission: "departments.manage", group: "company" },
  { href: "/hr/departments", hiddenForRoles: ["EMPLOYEE"], labelKey: "departments", icon: FolderTree, permission: "employees.view", group: "company" },
  { href: "/hr/job-titles", hiddenForRoles: ["EMPLOYEE"], labelKey: "jobTitles", icon: Award, permission: "employees.view", group: "company" },
  { href: "/access", labelKey: "users", icon: ShieldCheck, permission: "users.view", group: "company" },
  { href: "/policies", hiddenForRoles: ["EMPLOYEE"], labelKey: "shiftPolicies", icon: Clock, permission: "schedules.manage", group: "attendance" },
  { href: "/schedules", labelKey: "schedules", icon: CalendarDays, permission: "schedules.team.view", group: "attendance" },
  { href: "/approvals", labelKey: "approvals", icon: CheckSquare, permission: "attendance.approve", group: "attendance" },
  { href: "/attendance/absences", labelKey: "absences", icon: UserX, permission: "attendance.approve", group: "attendance" },
  { href: "/missions", labelKey: "missions", icon: Plane, permission: "attendance.approve", group: "attendance" },
  { href: "/overtime", labelKey: "overtimeLog", icon: Timer, permission: "attendance.team.view", group: "attendance" },
  { href: "/settings/work-rules", labelKey: "workRules", icon: CalendarHeart, permission: "company.settings.manage", group: "attendance" },
  { href: "/settings/attendance-rules", labelKey: "attendanceRules", icon: Scale, permission: "company.settings.manage", group: "attendance" },
  { href: "/kiosk", labelKey: "kiosk", icon: TabletSmartphone, permission: "kiosk.manage", group: "attendance" },
  { href: "/tasks", labelKey: "tasks", icon: ListChecks, permission: "tasks.view", group: "hr" },
  { href: "/hr", hiddenForRoles: ["EMPLOYEE"], labelKey: "hrDashboard", icon: Briefcase, permission: "employees.view", group: "hr" },
  { href: "/hr/leaves", labelKey: "leaveManagement", icon: CalendarDays, permission: "leave.team.view", group: "hr" },
  { href: "/hr/contracts", labelKey: "contracts", icon: FileText, permission: "documents.manage", group: "hr" },
  { href: "/hr/documents", labelKey: "documents", icon: ClipboardList, permission: "documents.manage", group: "hr" },
  { href: "/hr/penalties", hiddenForRoles: ["EMPLOYEE", "BRANCH_MANAGER"], labelKey: "penalties", icon: Gavel, permission: "payroll.manage", group: "hr" },
  { href: "/hr/investigations", hiddenForRoles: ["EMPLOYEE", "BRANCH_MANAGER"], labelKey: "investigations", icon: FileSearch, permission: "payroll.manage", group: "hr" },
  { href: "/hr/warnings", hiddenForRoles: ["EMPLOYEE", "BRANCH_MANAGER"], labelKey: "warnings", icon: AlertTriangle, permission: "employees.edit", group: "hr" },
  { href: "/hr/training", labelKey: "training", icon: GraduationCap, permission: "training.manage", group: "hr" },
  { href: "/hr/assets", labelKey: "assets", icon: Package, permission: "assets.manage", group: "hr" },
  { href: "/hr/onboarding", labelKey: "onboarding", icon: UserPlus, permission: "employees.create", group: "hr" },
  { href: "/hr/offboarding", labelKey: "offboarding", icon: UserMinus, permission: "employees.deactivate", group: "hr" },
  { href: "/hr/advances", labelKey: "salaryAdvances", icon: HandCoins, permission: "payroll.view", group: "hr" },
  { href: "/hr/import", labelKey: "dataImport", icon: FileUp, permission: "attendance.manage", group: "hr" },
  { href: "/hr/payroll-profiles", labelKey: "payrollProfiles", icon: Wallet, permission: "payroll.view", group: "payroll" },
  { href: "/hr/payroll-runs", labelKey: "payrollRuns", icon: CreditCard, permission: "payroll.view", group: "payroll" },
  { href: "/settings/payroll-statutory", labelKey: "payrollStatutory", icon: Landmark, permission: "payroll.manage", group: "payroll" },
  { href: "/reports", labelKey: "reports", icon: FileBarChart, permission: "reports.view", group: "insights" },
  { href: "/hr/reports", labelKey: "hrReports", icon: FileBarChart, permission: "hr.export", group: "insights" },
  { href: "/daily-briefing", labelKey: "dailyBriefing", icon: Sunrise, permission: "reports.view", group: "insights" },
  { href: "/team-coach", labelKey: "teamCoachAI", icon: Brain, permission: "ai.use", group: "insights" },
  { href: "/coach-library", labelKey: "coachLibrary", icon: BookOpen, permission: "ai.use", group: "insights" },
  { href: "/my-tasks", labelKey: "myTasks", icon: ListTodo, permission: "company.view", group: "account" },
  { href: "/billing", hiddenForRoles: ["HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"], labelKey: "billing", icon: CreditCard, permission: "billing.view", group: "account" },
  { href: "/settings", labelKey: "settings", icon: Settings, permission: "company.settings.manage", group: "account" },
  { href: "/audit", labelKey: "auditLog", icon: ScrollText, permission: "audit.view", group: "account" },
  { href: "/support", labelKey: "support", icon: LifeBuoy, permission: "support.use", group: "account" },
];

export const tenantEmployeeNavKeys: NavItem[] = [
  { href: "/today", labelKey: "today", icon: CalendarClock, permission: "attendance.self.view" },
  { href: "/clock", labelKey: "clockInOut", icon: Clock, permission: "attendance.self.clock" },
  { href: "/my-schedule", labelKey: "mySchedule", icon: CalendarDays, permission: "schedules.self.view" },
  { href: "/attendance", labelKey: "myAttendance", icon: ClipboardList, permission: "attendance.self.view" },
  { href: "/my-leave", labelKey: "myLeave", icon: CalendarDays, permission: "leave.self.view" },
  { href: "/requests", labelKey: "myRequests", icon: CheckSquare, permission: "leave.self.request" },
  { href: "/missions", labelKey: "myMissions", icon: Plane, permission: "attendance.self.request" },
  { href: "/my-training", labelKey: "myTraining", icon: GraduationCap, permission: "training.self.view" },
  { href: "/my-assets", labelKey: "myAssets", icon: Package, permission: "assets.self.view" },
  { href: "/my-tasks", labelKey: "myTasks", icon: ListTodo, permission: "company.view" },
  { href: "/my-documents", labelKey: "myDocuments", icon: FolderOpen, permission: "documents.self.view" },
  { href: "/my-warnings", labelKey: "myWarnings", icon: AlertTriangle, permission: "attendance.self.view" },
  { href: "/coach", labelKey: "myCoachAI", icon: Sparkles, permission: "ai.use" },
  { href: "/privacy", labelKey: "privacy", icon: Shield, permission: "company.view" },
  { href: "/profile", labelKey: "myProfile", icon: UserIcon, permission: "company.view" },
];

const MANAGEMENT_PERMISSIONS = new Set([
  "tasks.view",
  "users.view",
  "employees.view",
  "branches.view",
  "attendance.team.view",
  "schedules.team.view",
  "reports.view",
  "payroll.view",
  "company.settings.manage",
]);

export function filterByPermission(items: NavItem[], permissions?: string[]) {
  if (!permissions) return items;
  const allowed = new Set(permissions);
  return items.filter((item) => !item.permission || allowed.has(item.permission));
}

export interface NavUser {
  role: string;
  kind: "platform" | "tenant";
  permissions?: string[];
}

/** True when the user manages people (sees the management navigation). */
export function isManagementUser(user: NavUser) {
  if (user.kind === "platform") return true;
  const permissions = user.permissions ?? [];
  return permissions.some((permission) => MANAGEMENT_PERMISSIONS.has(permission)) || user.role !== "EMPLOYEE";
}

/** Every navigation item this user may open, in sidebar order. */
export function navItemsFor(user: NavUser): NavItem[] {
  if (user.kind === "platform") {
    return platformNavKeys.filter((item) => !item.roles || item.roles.includes(user.role));
  }
  const items = isManagementUser(user)
    ? filterByPermission(tenantManagementNavKeys, user.permissions)
    : filterByPermission(tenantEmployeeNavKeys, user.permissions);
  // An employee given a management role (a shift lead, say) still clocks in,
  // requests leave and sees their own schedule, so keep those links too.
  if (user.role === "EMPLOYEE" && isManagementUser(user)) {
    const have = new Set(items.map((item) => item.href));
    for (const item of tenantEmployeeNavKeys) {
      if (!have.has(item.href)) items.push({ ...item, group: "account" });
    }
  }
  return items.filter((item) => !item.hiddenForRoles?.includes(user.role));
}

const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  COMPANY_OWNER: { ar: "مالك الشركة", en: "Company Owner" },
  HR_ADMIN: { ar: "مسؤول الموارد البشرية", en: "HR Admin" },
  BRANCH_MANAGER: { ar: "مدير فرع", en: "Branch Manager" },
  EMPLOYEE: { ar: "موظف", en: "Employee" },
  SUPER_ADMIN: { ar: "مدير المنصة", en: "Super Admin" },
  SALES_ADMIN: { ar: "مدير المبيعات", en: "Sales Admin" },
  BILLING_ADMIN: { ar: "مسؤول الفوترة", en: "Billing Admin" },
  SUPPORT_AGENT: { ar: "موظف الدعم", en: "Support Agent" },
};

export function roleLabel(role: string, locale: string) {
  const label = ROLE_LABELS[role];
  if (!label) return role.replace(/_/g, " ");
  return locale === "ar" ? label.ar : label.en;
}
