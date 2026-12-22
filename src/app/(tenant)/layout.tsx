/**
 * (tenant)/layout — wraps all customer pages with AppShell.
 *
 * The layout verifies the signed tenant identity even when billing is inactive so
 * recovery surfaces such as /billing and /support can still render. Normal
 * operational pages/actions call getSession(), which applies the live
 * subscription gate centrally.
 */
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { managesDivision } from "@/lib/org/divisions";
import { getSubscriptionBannerStatus } from "@/lib/auth/subscription-state";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { getEffectivePermissions } from "@/lib/auth/authorization";
import { AppShell, type AppShellSession } from "@/components/layout/AppShell";
import { Suspense } from "react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";

export const dynamic = "force-dynamic";

export default async function TenantLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionAllowInactive();
  if (!session || session.kind !== "tenant" || !session.tenantId) {
    redirect("/login?next=/dashboard");
  }

  const t = await getTranslations("tenant");
  const locale = await getLocale();

  const tenant = await db.tenant.findUnique({
    where: { id: session.tenantId },
    include: { subscription: true },
  });
  if (!tenant) redirect("/login?next=/dashboard");

  const [currentUser, basePermissions, unreadNotifications, isDivisionManager] = await Promise.all([
    db.user.findUnique({ where: { id: session.sub } }),
    getEffectivePermissions({
      companyId: session.tenantId,
      userId: session.sub,
      legacyRole: session.role,
    }),
    db.notification.count({ where: { companyId: session.tenantId, userId: session.sub, isRead: false, channel: "IN_APP" } }),
    managesDivision(session.tenantId, session.sub),
  ]);
  // A directorate manager gives and reviews tasks for their directorate (checked
  // on the server in src/lib/tasks/access.ts); here it only shows the menu.
  const permissions = isDivisionManager ? [...new Set([...basePermissions, "tasks.view", "tasks.manage"] as typeof basePermissions)] : basePermissions;

  if (tenant.status === "REJECTED") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-foreground">{t("accountReview")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("accountReviewDesc", { email: tenant.ownerEmail })}
          </p>
          <p className="mt-4 text-xs text-muted-foreground">{t("status")}: {getStatusLabel(tenant.status, locale)}</p>
          <form action="/api/auth/logout" method="post" className="mt-4">
            <button type="submit" className="rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted">{t("signOut")}</button>
          </form>
        </div>
      </div>
    );
  }

  const appShellSession: AppShellSession = {
    name: currentUser?.name || session.name,
    email: session.email,
    role: session.role,
    kind: "tenant",
    permissions,
    subscriptionStatus: getSubscriptionBannerStatus(tenant),
    trialEndsAt: tenant.subscription?.trialEndsAt?.toISOString() ?? null,
    unreadNotifications,
  };

  return (
    <AppShell session={appShellSession}>
      <Suspense fallback={<div className="p-4 text-sm text-muted-foreground">{t("loading")}</div>}>{children}</Suspense>
    </AppShell>
  );
}
