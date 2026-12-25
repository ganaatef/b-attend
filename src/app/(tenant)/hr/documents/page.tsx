/** /hr/documents — Employee Documents list with CRUD + Excel export */
import { addDocumentTypeAction, removeDocumentTypeAction } from "../actions";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { hasHrPermission } from "@/lib/hr/permissions";
import { FileText, Download, Lock, Plus, AlertTriangle, Eye, Paperclip } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayDocumentType, dateLocale } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { ClipboardList as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { CalendarX as CalendarXIcon, FileText as FileTextIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function HrDocumentsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE" || session.role === "BRANCH_MANAGER") return <NoAccess />;
  const tid = session.tenantId;

  const t = await getTranslations("hrDocuments");
  const td = await getTranslations("documents");
  const locale = await getLocale();

  const featureCheck = await canUseHrFeature(tid, "hr_documents");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{t("featureGateTitle")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t("upgradeMessage")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const canManage = await hasHrPermission("MANAGE_DOCUMENTS");
  const canExport = await hasHrPermission("EXPORT_HR_EXCEL");

  const thirtyDays = new Date();
  thirtyDays.setDate(thirtyDays.getDate() + 30);

  const documents = await db.employeeDocument.findMany({
    where: { companyId: tid },
    include: { employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } } },
    orderBy: { createdAt: "desc" },
  });

  const expiringDocs = documents.filter((d) => d.status === "VALID" && d.expiryDate && new Date(d.expiryDate) <= thirtyDays);
  const ownTypes = await db.companyDocumentType.findMany({ where: { companyId: session.tenantId! }, orderBy: { createdAt: "asc" } });
  const expiredDocs = documents.filter((d) => d.status === "EXPIRED");
  const missingDocs = documents.filter((d) => d.status === "MISSING");

  const statusColor = (status: string) => {
    switch (status) {
      case "VALID": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "EXPIRED": return "bg-destructive/10 text-destructive border-destructive/20";
      case "MISSING": return "bg-destructive/10 text-destructive border-destructive/20";
      case "PENDING_REVIEW": return "bg-amber-50 text-amber-700 border-amber-200";
      case "REJECTED": return "bg-destructive/10 text-destructive border-destructive/20";
      default: return "";
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("summary", { total: documents.length, expiring: expiringDocs.length, missing: missingDocs.length })}
        icon={PageIcon}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <Link href="/api/tenant/hr/documents/excel" className="ba-action ba-action--ghost">
                  <Download className="h-3.5 w-3.5" /> {t("exportExcel")}
                </Link>
              )}
              {canManage && (
                <Link href="/hr/documents/new" className="ba-action">
                  <Plus className="h-3.5 w-3.5" /> {t("addDocument")}
                </Link>
              )}
            </div>
          </>
        }
      />

      <StatGrid columns={3}>
        <StatCard label={t("validDocuments")} value={documents.filter((d) => d.status === "VALID").length} icon={FileTextIcon} />
        <StatCard label={t("expiringIn30")} value={expiringDocs.length} icon={CalendarXIcon} highlight={expiringDocs.length > 0} />
        <StatCard label={t("missingDocuments")} value={missingDocs.length} icon={FileTextIcon} />
      </StatGrid>

      {canManage && (
        <Card className="border-border">
          <CardContent className="space-y-3 p-4">
            <div>
              <p className="text-sm font-bold text-foreground">{t("ownTypesTitle")}</p>
              <p className="text-xs text-muted-foreground">{t("ownTypesHint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {ownTypes.map((x) => (
                <form key={x.id} action={removeDocumentTypeAction} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 ps-3 text-sm">
                  <input type="hidden" name="id" value={x.id} />{x.name}
                  <button type="submit" aria-label={`${t("ownTypesRemove")} ${x.name}`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-destructive">×</button>
                </form>
              ))}
            </div>
            <form action={addDocumentTypeAction} className="flex max-w-md gap-2">
              <input name="name" required minLength={2} maxLength={80} placeholder={t("ownTypesPlaceholder")} aria-label={t("ownTypesPlaceholder")} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm" />
              <button type="submit" className="ba-action">{t("ownTypesAdd")}</button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="border-border">
        {documents.length === 0 ? (
          <EmptyState title={t("noDocuments")} description={t("emptyDescription")} icon={FileText} />
        ) : (
          <div className="divide-y divide-border/60">
            {documents.map((d) => {
              const isExpiring = d.status === "VALID" && d.expiryDate && new Date(d.expiryDate) <= thirtyDays;
              return (
                <Link key={d.id} href={`/hr/documents/${d.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${isExpiring ? "bg-amber-100" : "bg-muted"}`}>
                      <FileText className={`h-4 w-4 ${isExpiring ? "text-amber-700" : "text-muted-foreground"}`} />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{displayDocumentType(d.documentType, locale, d.customName)}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.employee.fullName} ({d.employee.employeeCode}) · {d.documentNumber ?? "—"}
                        {d.employee.branch ? ` · ${d.employee.branch.name}` : ""}
                      </p>
                      {d.attachmentId && <p className="flex items-center gap-1 text-xs text-primary"><Paperclip className="h-3 w-3" /> {td("hasFile")}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-end text-xs text-muted-foreground">
                      {d.expiryDate && <p>{t("expiresLabel", { date: new Date(d.expiryDate).toLocaleDateString(dateLocale(locale)) })}</p>}
                      {isExpiring && <p className="flex items-center gap-1 text-amber-700 font-medium"><AlertTriangle className="h-3 w-3" /> {t("expiringSoon")}</p>}
                    </div>
                    <Badge variant={d.status === "VALID" ? "default" : "outline"} className={`text-xs ${statusColor(d.status)}`}>{getStatusLabel(d.status, locale)}</Badge>
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
