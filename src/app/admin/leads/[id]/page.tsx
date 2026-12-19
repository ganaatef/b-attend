/** /admin/leads/[id] — one lead's full request, history and next steps. */
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LeadBadge } from "@/components/badges/StatusBadges";
import { displayAuditAction, displayBusinessType, displayLeadSource } from "@/lib/locale-display";
import { getPublicTrialDays } from "@/lib/public-plans";
import { DEFAULT_TIME_ZONE, formatDateTime } from "@/lib/utils";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { LeadRowActions } from "../LeadRowActions";
import { CreateCompanyDialog } from "../CreateCompanyDialog";

export async function generateMetadata() {
  return adminPageMetadata("adminLeads");
}

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations("adminLeads");
  const locale = await getLocale();
  const session = await getSession();
  const canCreateCompany = session?.kind === "platform" && (session.role === "SUPER_ADMIN" || session.role === "SALES_ADMIN");

  const lead = await db.lead.findUnique({ where: { id }, include: { assignedTo: true, tenant: true } });
  if (!lead) notFound();

  const [platformUsers, trialDays, history] = await Promise.all([
    db.platformUser.findMany({ where: { status: "ACTIVE", role: { in: ["SUPER_ADMIN", "SALES_ADMIN"] } } }),
    getPublicTrialDays(),
    db.platformAuditLog.findMany({ where: { entityType: "Lead", entityId: lead.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  const when = (date: Date) => formatDateTime(date, "en-US", DEFAULT_TIME_ZONE);
  const details: Array<{ label: string; value: React.ReactNode }> = [
    { label: t("email"), value: lead.email ? <a href={`mailto:${lead.email}`} className="text-brand-accent hover:underline" dir="ltr">{lead.email}</a> : "—" },
    { label: t("phone"), value: lead.phone ? <a href={`tel:${lead.phone}`} className="text-brand-accent hover:underline" dir="ltr">{lead.phone}</a> : "—" },
    { label: t("city"), value: lead.city ?? "—" },
    { label: t("businessType"), value: lead.businessType ? displayBusinessType(lead.businessType, locale) : "—" },
    { label: t("employeesLabel"), value: lead.employeesCount ?? "—" },
    { label: t("branchesLabel"), value: lead.branchesCount ?? "—" },
    { label: t("source"), value: displayLeadSource(lead.sourcePage, locale) },
    { label: t("assignedTo"), value: lead.assignedTo?.name ?? t("unassigned") },
    { label: t("createdAt"), value: when(lead.createdAt) },
    { label: t("updatedAt"), value: when(lead.updatedAt) },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <Link href="/admin/leads" className="text-xs text-muted-foreground hover:text-foreground">
          <span className="rtl:hidden">←</span><span className="ltr:hidden">→</span> {t("title")}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-bold text-foreground">{lead.company || lead.name}</h1>
          <LeadBadge status={lead.status} />
        </div>
        {lead.company ? <p className="text-sm text-muted-foreground">{lead.name}</p> : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("detailsTitle")}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-2">
              {details.map((item) => (
                <div key={item.label}>
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="text-sm text-foreground">{item.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4">
              <p className="text-xs text-muted-foreground">{t("messageLabel")}</p>
              <p className="mt-1 whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 text-sm text-foreground">{lead.message || t("noMessage")}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("nextStepsTitle")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <LeadRowActions leadId={lead.id} status={lead.status} platformUsers={platformUsers} />
            {lead.tenant ? (
              <Link href={`/admin/tenants/${lead.tenant.id}`} className="inline-flex text-sm font-medium text-brand-accent hover:underline">
                {t("openCompanyNamed", { name: lead.tenant.name })}
              </Link>
            ) : canCreateCompany ? (
              <CreateCompanyDialog
                lead={{ id: lead.id, name: lead.name, company: lead.company, email: lead.email, phone: lead.phone, businessType: lead.businessType, employeesCount: lead.employeesCount, branchesCount: lead.branchesCount, city: lead.city }}
                converted={false}
                trialDays={trialDays}
              />
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("historyTitle")}</CardTitle></CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noHistory")}</p>
          ) : (
            <ul className="space-y-2">
              {history.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <span className="text-foreground">{displayAuditAction(entry.action, locale)}</span>
                  <span className="text-xs text-muted-foreground">{entry.actorEmail} · {when(entry.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
