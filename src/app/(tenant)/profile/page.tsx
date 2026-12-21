/** /profile — current user profile + linked employee info */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { User as UserIcon } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayEmploymentType } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { UserRound as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const t = await getTranslations("profile");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const timeZone = await getTenantTimeZone(session.tenantId);
  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: { include: { branch: true, department: true } } } });
  if (!user) return <NoAccess />;
  const tenant = await db.tenant.findUnique({ where: { id: session.tenantId } });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("account")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div><span className="text-muted-foreground">{t("name")}:</span> <span className="font-medium text-foreground">{user.name}</span></div>
          <div><span className="text-muted-foreground">{t("email")}:</span> <span className="font-medium text-foreground">{user.email}</span></div>
          <div><span className="text-muted-foreground">{t("role")}:</span> <Badge variant="outline" className="text-xs">{getStatusLabel(user.role, locale)}</Badge></div>
          <div><span className="text-muted-foreground">{t("status")}:</span> <Badge variant={user.status === "ACTIVE" ? "success" : "danger"}>{getStatusLabel(user.status, locale)}</Badge></div>
          <div><span className="text-muted-foreground">{t("company")}:</span> <span className="font-medium text-foreground">{locale === "ar" ? (tenant?.nameAr || tenant?.name) : tenant?.name}</span></div>
          <div><span className="text-muted-foreground">{t("lastLogin")}:</span> <span className="text-foreground">{user.lastLoginAt ? formatDateTime(user.lastLoginAt, "en-US", timeZone) : "—"}</span></div>
        </CardContent>
      </Card>
      {user.employee && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("employeeRecord")}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div><span className="text-muted-foreground">{t("code")}:</span> <span className="font-medium text-foreground">{user.employee.employeeCode}</span></div>
            <div><span className="text-muted-foreground">{t("jobTitle")}:</span> <span className="font-medium text-foreground">{user.employee.jobTitle ?? "—"}</span></div>
            <div><span className="text-muted-foreground">{t("branch")}:</span> <span className="font-medium text-foreground">{user.employee.branch?.name ?? "—"}</span></div>
            <div><span className="text-muted-foreground">{t("department")}:</span> <span className="font-medium text-foreground">{user.employee.department?.name ?? "—"}</span></div>
            <div><span className="text-muted-foreground">{t("phone")}:</span> <span className="font-medium text-foreground">{user.employee.phone ?? "—"}</span></div>
            <div><span className="text-muted-foreground">{t("employmentType")}:</span> <span className="font-medium text-foreground">{displayEmploymentType(user.employee.employmentType, locale)}</span></div>
            <div><span className="text-muted-foreground">{t("startDate")}:</span> <span className="font-medium text-foreground">{user.employee.startDate ? <bdi dir="ltr">{new Date(user.employee.startDate).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")}</bdi> : "—"}</span></div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
