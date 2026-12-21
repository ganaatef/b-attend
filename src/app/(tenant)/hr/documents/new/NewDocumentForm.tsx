"use client";
/** Form for /hr/documents/new: pick the employee, the type, and attach the scan. */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createDocumentAction } from "../../actions";
import { PageHeader } from "@/components/app/PageHeader";
import { ClipboardList as PageIcon } from "lucide-react";
import { DocumentField } from "@/components/forms/DocumentField";
import { ServerError } from "@/components/forms/ServerError";

type EmployeeOption = { id: string; label: string };

export default function NewDocumentForm({ employees, defaultEmployeeId }: { employees: EmployeeOption[]; defaultEmployeeId?: string }) {
  const router = useRouter();
  const t = useTranslations("hrDocuments");
  const tc = useTranslations("common");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const formData = new FormData(e.currentTarget);
    const result = await createDocumentAction({}, formData);
    setPending(false);
    if (result?.error) {
      setError(result.error);
    } else {
      router.push(result?.id ? `/hr/documents/${result.id}` : "/hr/documents");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("addDocument")}
        icon={PageIcon}
        back={{ href: "/hr/documents", label: t("backToDocuments") }}
      />

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("documentDetails")}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-xs text-destructive"><ServerError message={error} /></p>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="employeeId">{t("employeeIdLabel")}</Label>
                <select id="employeeId" name="employeeId" required defaultValue={defaultEmployeeId ?? ""} className="flex h-9 w-full rounded-lg border border-input bg-card px-3 text-sm">
                  <option value="" disabled>{t("chooseEmployee")}</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="documentType">{t("documentTypeLabel")}</Label>
                <select id="documentType" name="documentType" className="flex h-9 w-full rounded-lg border border-input bg-card px-3 text-sm" required>
                  <option value="NATIONAL_ID">{t("nationalId")}</option>
                  <option value="PASSPORT">{t("passport")}</option>
                  <option value="WORK_PERMIT">{t("workPermit")}</option>
                  <option value="HEALTH_CERTIFICATE">{t("healthCertificate")}</option>
                  <option value="FOOD_SAFETY_CERTIFICATE">{t("foodSafetyCertificate")}</option>
                  <option value="CONTRACT">{t("contract")}</option>
                  <option value="INSURANCE_FORM">{t("insuranceForm")}</option>
                  <option value="MEDICAL_CERTIFICATE">{t("medicalCertificate")}</option>
                  <option value="OTHER">{t("other")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="documentNumber">{t("docNumberLabel")}</Label>
              <Input id="documentNumber" name="documentNumber" placeholder={t("optionalPlaceholder")} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="issueDate">{t("issueDate")}</Label>
                <Input id="issueDate" name="issueDate" type="date" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expiryDate">{t("expiryDate")}</Label>
                <Input id="expiryDate" name="expiryDate" type="date" />
              </div>
            </div>

            <DocumentField required={false} />

            <div className="space-y-1.5">
              <Label htmlFor="notes">{t("notesLabel")}</Label>
              <textarea id="notes" name="notes" rows={3} className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm" placeholder={t("optionalNotes")} />
            </div>

            <div className="flex justify-end gap-2">
              <Link href="/hr/documents"><Button type="button" variant="outline" size="sm">{tc("cancel")}</Button></Link>
              <Button type="submit" size="sm" disabled={pending}>{pending ? t("adding") : t("addDocumentBtn")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
