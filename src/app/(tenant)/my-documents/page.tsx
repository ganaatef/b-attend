/** /my-documents — the employee's own documents: status, files, uploads. */
import { getTranslations, getLocale } from "next-intl/server";
import { FolderOpen } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { DocumentLink } from "@/components/forms/DocumentLink";
import { getStatusLabel } from "@/lib/status-labels";
import { displayDocumentType, dateLocale } from "@/lib/locale-display";
import { documentChoices } from "@/lib/hr/employee-documents";
import { UploadForm } from "./UploadForm";

export const dynamic = "force-dynamic";

const STATUS_CLASS: Record<string, string> = {
  VALID: "border-emerald-600/20 bg-emerald-50 text-emerald-800",
  PENDING_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  EXPIRED: "bg-destructive/10 text-destructive border-destructive/20",
  MISSING: "bg-destructive/10 text-destructive border-destructive/20",
  REJECTED: "bg-destructive/10 text-destructive border-destructive/20",
};

export default async function MyDocumentsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("myDocuments");
  const td = await getTranslations("documents");
  const locale = await getLocale();
  const user = await db.user.findFirst({ where: { id: session.sub, companyId: session.tenantId }, select: { employeeId: true } });
  if (!user?.employeeId) {
    return <div className="mx-auto max-w-3xl"><EmptyState title={t("noEmployee")} icon={FolderOpen} /></div>;
  }
  const documents = await db.employeeDocument.findMany({
    where: { companyId: session.tenantId, employeeId: user.employeeId },
    orderBy: { createdAt: "desc" },
  });
  const types = (await documentChoices(session.tenantId)).map((x) => ({ value: x.value, label: locale === "ar" ? x.ar : x.en }));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={FolderOpen} />

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("uploadNew")}</CardTitle></CardHeader>
        <CardContent><UploadForm types={types} /></CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-4">
          {documents.length === 0 ? (
            <EmptyState title={t("empty")} icon={FolderOpen} />
          ) : (
            <div className="divide-y divide-border/60">
              {documents.map((d) => (
                <div key={d.id} className="space-y-2 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{displayDocumentType(d.documentType, locale, d.customName)}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.documentNumber ?? "—"}
                        {d.expiryDate ? ` · ${new Date(d.expiryDate).toLocaleDateString(dateLocale(locale))}` : ""}
                      </p>
                      {d.attachmentId && <DocumentLink id={d.attachmentId} label={td("view")} />}
                    </div>
                    <Badge variant="outline" className={`text-xs ${STATUS_CLASS[d.status] ?? ""}`}>{getStatusLabel(d.status, locale)}</Badge>
                  </div>
                  {d.status !== "VALID" && (
                    <details className="rounded-lg border border-border/70 p-3">
                      <summary className="cursor-pointer text-xs font-medium text-primary">{d.attachmentId ? t("reupload") : t("uploadForThis")}</summary>
                      <div className="mt-3"><UploadForm types={types} documentId={d.id} compact /></div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
