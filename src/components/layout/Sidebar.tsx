"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import {
  LayoutDashboard,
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
  ChevronDown,
  HandCoins,
  CalendarHeart,
  Plane,
} from "lucide-react";
import { motion } from "framer-motion";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";
import { PLATFORM_PAGE_ROLES } from "@/lib/auth/platform-pages";

export interface SidebarUser {
  name: string;
  email: string;
  role: string;
  kind: "platform" | "tenant";
  permissions?: string[];
}

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  /** Platform items: roles that see the item (all platform roles when omitted). */
  roles?: readonly string[];
  badge?: string;
  /** Collapsible section the item sits in; ungrouped items stay at the top. */
  group?: NavGroupKey;
}

type NavGroupKey = "company" | "attendance" | "hr" | "payroll" | "insights" | "account";

const NAV_GROUP_ORDER: NavGroupKey[] = ["company", "attendance", "hr", "payroll", "insights", "account"];

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * The longest matching href wins, so /hr/leaves highlights "Leave management"
 * and not the HR dashboard (/hr) as well.
 */
function activeHref(pathname: string, items: NavItem[]) {
  let best: string | null = null;
  for (const item of items) {
    if (isActivePath(pathname, item.href) && (!best || item.href.length > best.length)) best = item.href;
  }
  return best;
}

const platformNavKeys: NavItem[] = [
  { href: "/admin", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/admin/tenants", labelKey: "tenants", icon: Building2 },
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
const tenantManagementNavKeys: NavItem[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard, permission: "company.view" },
  { href: "/live", labelKey: "liveAttendance", icon: TabletSmartphone, permission: "attendance.team.view" },
  { href: "/clock", labelKey: "clockInOut", icon: Clock, permission: "attendance.self.clock", group: "attendance" },
  { href: "/branches", labelKey: "branches", icon: Building2, permission: "branches.view", group: "company" },
  { href: "/employees", labelKey: "employees", icon: Users, permission: "employees.view", group: "company" },
  { href: "/hr/departments", labelKey: "departments", icon: FolderTree, permission: "employees.view", group: "company" },
  { href: "/hr/job-titles", labelKey: "jobTitles", icon: Award, permission: "employees.view", group: "company" },
  { href: "/access", labelKey: "users", icon: ShieldCheck, permission: "users.view", group: "company" },
  { href: "/policies", labelKey: "shiftPolicies", icon: Clock, permission: "schedules.manage", group: "attendance" },
  { href: "/schedules", labelKey: "schedules", icon: CalendarDays, permission: "schedules.team.view", group: "attendance" },
  { href: "/approvals", labelKey: "approvals", icon: CheckSquare, permission: "attendance.approve", group: "attendance" },
  { href: "/missions", labelKey: "missions", icon: Plane, permission: "attendance.approve", group: "attendance" },
  { href: "/settings/work-rules", labelKey: "workRules", icon: CalendarHeart, permission: "company.settings.manage", group: "attendance" },
  { href: "/kiosk", labelKey: "kiosk", icon: TabletSmartphone, permission: "kiosk.manage", group: "attendance" },
  { href: "/hr", labelKey: "hrDashboard", icon: Briefcase, permission: "employees.view", group: "hr" },
  { href: "/hr/leaves", labelKey: "leaveManagement", icon: CalendarDays, permission: "leave.team.view", group: "hr" },
  { href: "/hr/contracts", labelKey: "contracts", icon: FileText, permission: "documents.manage", group: "hr" },
  { href: "/hr/documents", labelKey: "documents", icon: ClipboardList, permission: "documents.manage", group: "hr" },
  { href: "/hr/warnings", labelKey: "warnings", icon: AlertTriangle, permission: "employees.edit", group: "hr" },
  { href: "/hr/training", labelKey: "training", icon: GraduationCap, permission: "training.manage", group: "hr" },
  { href: "/hr/assets", labelKey: "assets", icon: Package, permission: "assets.manage", group: "hr" },
  { href: "/hr/onboarding", labelKey: "onboarding", icon: UserPlus, permission: "employees.create", group: "hr" },
  { href: "/hr/offboarding", labelKey: "offboarding", icon: UserMinus, permission: "employees.deactivate", group: "hr" },
  { href: "/hr/advances", labelKey: "salaryAdvances", icon: HandCoins, permission: "payroll.view", group: "hr" },
  { href: "/hr/payroll-profiles", labelKey: "payrollProfiles", icon: Wallet, permission: "payroll.view", group: "payroll" },
  { href: "/hr/payroll-runs", labelKey: "payrollRuns", icon: CreditCard, permission: "payroll.view", group: "payroll" },
  { href: "/reports", labelKey: "reports", icon: FileBarChart, permission: "reports.view", group: "insights" },
  { href: "/hr/reports", labelKey: "hrReports", icon: FileBarChart, permission: "reports.view", group: "insights" },
  { href: "/daily-briefing", labelKey: "dailyBriefing", icon: Sunrise, permission: "reports.view", group: "insights" },
  { href: "/team-coach", labelKey: "teamCoachAI", icon: Brain, permission: "ai.use", group: "insights" },
  { href: "/coach-library", labelKey: "coachLibrary", icon: BookOpen, permission: "ai.use", group: "insights" },
  { href: "/billing", labelKey: "billing", icon: CreditCard, permission: "billing.view", group: "account" },
  { href: "/settings", labelKey: "settings", icon: Settings, permission: "company.settings.manage", group: "account" },
  { href: "/audit", labelKey: "auditLog", icon: ScrollText, permission: "audit.view", group: "account" },
  { href: "/support", labelKey: "support", icon: LifeBuoy, permission: "support.use", group: "account" },
];

const tenantEmployeeNavKeys: NavItem[] = [
  { href: "/today", labelKey: "today", icon: CalendarClock, permission: "attendance.self.view" },
  { href: "/clock", labelKey: "clockInOut", icon: Clock, permission: "attendance.self.clock" },
  { href: "/my-schedule", labelKey: "mySchedule", icon: CalendarDays, permission: "schedules.self.view" },
  { href: "/attendance", labelKey: "myAttendance", icon: ClipboardList, permission: "attendance.self.view" },
  { href: "/my-leave", labelKey: "myLeave", icon: CalendarDays, permission: "leave.self.view" },
  { href: "/requests", labelKey: "myRequests", icon: CheckSquare, permission: "leave.self.request" },
  { href: "/missions", labelKey: "myMissions", icon: Plane, permission: "attendance.self.request" },
  { href: "/my-training", labelKey: "myTraining", icon: GraduationCap, permission: "training.self.view" },
  { href: "/my-assets", labelKey: "myAssets", icon: Package, permission: "assets.self.view" },
  { href: "/my-warnings", labelKey: "myWarnings", icon: AlertTriangle, permission: "attendance.self.view" },
  { href: "/coach", labelKey: "myCoachAI", icon: Sparkles, permission: "ai.use" },
  { href: "/privacy", labelKey: "privacy", icon: Shield, permission: "company.view" },
  { href: "/profile", labelKey: "myProfile", icon: UserIcon, permission: "company.view" },
];

const MANAGEMENT_PERMISSIONS = new Set([
  "users.view",
  "employees.view",
  "branches.view",
  "attendance.team.view",
  "schedules.team.view",
  "reports.view",
  "payroll.view",
  "company.settings.manage",
]);

function filterByPermission(items: NavItem[], permissions?: string[]) {
  if (!permissions) return items;
  const allowed = new Set(permissions);
  return items.filter((item) => !item.permission || allowed.has(item.permission));
}

export function Sidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tGroups = useTranslations("navGroups");
  const locale = useLocale();
  const roleLabels: Record<string, string> = {
    COMPANY_OWNER: locale === "ar" ? "مالك الشركة" : "Company Owner",
    HR_ADMIN: locale === "ar" ? "مسؤول الموارد البشرية" : "HR Admin",
    BRANCH_MANAGER: locale === "ar" ? "مدير فرع" : "Branch Manager",
    EMPLOYEE: locale === "ar" ? "موظف" : "Employee",
    SUPER_ADMIN: locale === "ar" ? "مدير المنصة" : "Super Admin",
    SALES_ADMIN: locale === "ar" ? "مدير المبيعات" : "Sales Admin",
    BILLING_ADMIN: locale === "ar" ? "مسؤول الفوترة" : "Billing Admin",
    SUPPORT_AGENT: locale === "ar" ? "موظف الدعم" : "Support Agent",
  };

  const permissions = user.permissions ?? [];
  const hasManagementAccess = permissions.some((permission) => MANAGEMENT_PERMISSIONS.has(permission));
  const items = user.kind === "platform"
    ? platformNavKeys.filter((item) => !item.roles || item.roles.includes(user.role))
    : hasManagementAccess || user.role !== "EMPLOYEE"
      ? filterByPermission(tenantManagementNavKeys, user.permissions)
      : filterByPermission(tenantEmployeeNavKeys, user.permissions);
  const currentHref = activeHref(pathname, items);
  const ungrouped = items.filter((item) => !item.group);
  const groups = NAV_GROUP_ORDER
    .map((key) => ({ key, items: items.filter((item) => item.group === key) }))
    .filter((group) => group.items.length > 0);
  // Explicit open/closed choices; a section without one is open only while it holds the current page.
  const [openGroups, setOpenGroups] = useState<Partial<Record<NavGroupKey, boolean>>>({});

  function renderLink(item: NavItem) {
    const Icon = item.icon;
    const active = item.href === currentHref;
    return (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sky-400/80",
          active
            ? "text-white"
            : "text-sidebar-foreground/75 hover:bg-white/[0.06] hover:text-white",
        )}
      >
        {active ? (
          // Shared layoutId: the highlight glides from the old item to the new one.
          <motion.span
            layoutId="sidebar-active-item"
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#1e88e5]/35 via-[#1e88e5]/15 to-white/[0.04] ring-1 ring-inset ring-white/10 rtl:bg-gradient-to-l"
            style={{ borderRadius: 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
          >
            <span className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-sky-300 shadow-[0_0_12px_2px_rgba(56,189,248,0.7)]" />
          </motion.span>
        ) : null}
        <Icon
          className={cn(
            "relative h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            active ? "text-sky-300" : "group-hover:scale-110",
          )}
        />
        <span className="relative flex-1">{t(item.labelKey as any)}</span>
        {item.badge ? (
          <span className="relative rounded bg-sidebar-foreground/10 px-1.5 py-0.5 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/60">
            {item.badge}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e border-sidebar-border bg-sidebar bg-[linear-gradient(180deg,#0b2545_0%,#081d3b_45%,#06122a_100%)] text-sidebar-foreground md:flex">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(80%_100%_at_50%_0%,rgba(30,136,229,0.28),transparent)]"
      />
      <div className="relative flex h-16 items-center gap-2.5 border-b border-sidebar-border px-5">
        <span className="relative">
          <span aria-hidden="true" className="absolute -inset-1.5 rounded-xl bg-[#1e88e5]/35 blur-md" />
          <Logo className="relative h-8 w-8 rounded-lg ring-1 ring-white/15" />
        </span>
        <span className="text-base font-bold tracking-tight text-white">B-Attend</span>
      </div>
      <nav className="battend-scroll relative flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {ungrouped.map((item) => (
            <li key={item.href}>{renderLink(item)}</li>
          ))}
        </ul>
        {groups.map(({ key, items: groupItems }) => {
          const open = openGroups[key] ?? groupItems.some((item) => item.href === currentHref);
          return (
            <div key={key} className="mt-4">
              <button
                type="button"
                onClick={() => setOpenGroups((current) => ({ ...current, [key]: !open }))}
                aria-expanded={open}
                className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/55 outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sky-400/80"
              >
                <span className="flex-1 text-start">{tGroups(key)}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", open ? "rotate-0" : "-rotate-90 rtl:rotate-90")} />
              </button>
              {open ? (
                <ul className="ba-fade-down mt-1 space-y-1">
                  {groupItems.map((item) => (
                    <li key={item.href}>{renderLink(item)}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>
      <div className="relative border-t border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#2dd4bf] text-xs font-bold text-white shadow-md shadow-sky-500/30">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs uppercase tracking-wider text-sidebar-foreground/60">{roleLabels[user.role] || user.role.replace(/_/g, " ")}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
