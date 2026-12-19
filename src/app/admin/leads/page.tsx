/** /admin/leads */
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { LeadBadge } from "@/components/badges/StatusBadges";
import { displayLeadSource } from "@/lib/locale-display";
import { LeadRowActions } from "./LeadRowActions";
import { CreateCompanyDialog } from "./CreateCompanyDialog";
import { getSession } from "@/lib/auth/session";
import { getPublicTrialDays } from "@/lib/public-plans";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Users } from "lucide-react";
import { adminPageMetadata } from "@/lib/admin-metadata";

export async function generateMetadata() {
  return adminPageMetadata("adminLeads");
}

export const dynamic = "force-dynamic";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const t = await getTranslations("adminLeads");
  const locale = await getLocale();
  const params = await searchParams;
  const session = await getSession();
  // Creating a company from a lead is a sales action.
  const canCreateCompany = session?.kind === "platform" && (session.role === "SUPER_ADMIN" || session.role === "SALES_ADMIN");
  const statusFilters = ["ALL", "NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"];
  const where = params.status && statusFilters.includes(params.status) && params.status !== "ALL"
    ? { status: params.status as "NEW" | "CONTACTED" | "QUALIFIED" | "WON" | "LOST" }
    : {};
  const [leads, platformUsers, trialDays] = await Promise.all([
    db.lead.findMany({ where, include: { assignedTo: true, tenant: true }, orderBy: { createdAt: "desc" } }),
    db.platformUser.findMany({ where: { status: "ACTIVE", role: { in: ["SUPER_ADMIN", "SALES_ADMIN"] } } }),
    getPublicTrialDays(),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("leadCount", { count: leads.length })}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {statusFilters.map((s) => {
          const active = (params.status ?? "ALL") === s || (s === "ALL" && !params.status);
          const label = s === "ALL" ? t("all") : s === "NEW" ? t("new") : s === "CONTACTED" ? t("contacted") : s === "QUALIFIED" ? t("qualified") : s === "WON" ? t("won") : t("lost");
          return (
            <Link key={s} href={s === "ALL" ? "/admin/leads" : `/admin/leads?status=${s}`} className={`rounded-md px-3 py-1.5 text-xs font-medium ${active ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted"}`}>
              {label}
            </Link>
          );
        })}
      </div>
      <Card className="border-border">
        {leads.length === 0 ? <EmptyState title={t("noLeads")} description={t("noLeadsDesc")} icon={Users} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("name")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("company")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("source")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("size")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("actions")}</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link href={`/admin/leads/${l.id}`} className="font-medium text-foreground hover:text-brand-accent hover:underline">{l.name}</Link>
                      <p className="text-xs text-muted-foreground">{l.email ?? "—"} · <bdi dir="ltr">{l.phone ?? "—"}</bdi></p>
                      {l.city ? <p className="text-xs text-muted-foreground">{l.city}</p> : null}
                      {l.tenant && <Link href={`/admin/tenants/${l.tenantId}`} className="text-xs text-brand-accent hover:underline">{t("toTenant")}</Link>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{l.company ?? "—"}</td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell">{displayLeadSource(l.sourcePage, locale)}</td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell">{l.employeesCount == null && l.branchesCount == null ? "—" : t("sizeLine", { employees: l.employeesCount ?? 0, branches: l.branchesCount ?? 0 })}</td>
                    <td className="px-4 py-3"><LeadBadge status={l.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <LeadRowActions leadId={l.id} status={l.status} platformUsers={platformUsers} />
                        {canCreateCompany ? (
                          <CreateCompanyDialog
                            lead={{ id: l.id, name: l.name, company: l.company, email: l.email, phone: l.phone, businessType: l.businessType, employeesCount: l.employeesCount, branchesCount: l.branchesCount, city: l.city }}
                            converted={Boolean(l.tenantId)}
                            trialDays={trialDays}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
