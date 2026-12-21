"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createLeaveRequestAction } from "../../actions";
import { useTranslations } from "next-intl";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ServerError } from "@/components/forms/ServerError";
import { DocumentField } from "@/components/forms/DocumentField";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarDays as PageIcon } from "lucide-react";

type Option = { id: string; label: string };
type LeaveTypeOption = Option & { requiresDocument: boolean };

export default function NewLeaveRequestClient({ employees, leaveTypes }: { employees: Option[]; leaveTypes: LeaveTypeOption[] }) {
  const t = useTranslations("hrLeaves");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const td = useTranslations("documents");
  const [typeId, setTypeId] = useState("");
  const needsDocument = leaveTypes.find((lt) => lt.id === typeId)?.requiresDocument ?? false;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const formData = new FormData(e.currentTarget);
    const result = await createLeaveRequestAction({}, formData);
    setPending(false);
    if (result?.error) {
      setError(result.error);
    } else {
      router.push("/hr/leaves");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("newLeaveRequest")}
        icon={PageIcon}
        back={{ href: "/hr/leaves", label: t("backToLeave") }}
      />

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("leaveDetails")}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-xs text-destructive"><ServerError message={error} /></p>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="employeeId">{t("employeeId")}</Label>
                <Select name="employeeId" required>
                  <SelectTrigger id="employeeId"><SelectValue placeholder={t("employeeIdPlaceholder")} /></SelectTrigger>
                  <SelectContent>
                    {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="leaveTypeId">{t("leaveTypeId")}</Label>
                <Select name="leaveTypeId" required value={typeId} onValueChange={setTypeId}>
                  <SelectTrigger id="leaveTypeId"><SelectValue placeholder={t("leaveTypePlaceholder")} /></SelectTrigger>
                  <SelectContent>
                    {leaveTypes.map((lt) => <SelectItem key={lt.id} value={lt.id}>{lt.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="startDate">{t("startDateLabel")}</Label>
                <Input id="startDate" name="startDate" type="date" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endDate">{t("endDateLabel")}</Label>
                <Input id="endDate" name="endDate" type="date" required />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason">{t("reasonLabel")}</Label>
              <textarea id="reason" name="reason" rows={3} className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm" placeholder={t("reasonPlaceholder")} />
            </div>

            {/* HR may hold the paper copy, so the document stays optional here. */}
            {typeId && <DocumentField key={typeId} required={false} hint={needsDocument ? td("hrOptionalHint") : undefined} />}

            <div className="flex justify-end gap-2">
              <Link href="/hr/leaves"><Button type="button" variant="outline" size="sm">{tCommon("cancel")}</Button></Link>
              <Button type="submit" size="sm" disabled={pending}>{pending ? t("creating") : t("submitRequest")}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
