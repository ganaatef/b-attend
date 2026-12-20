import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, ScanFace } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { configuredBiometricProviderKey } from "@/lib/attendance/biometric-identity";
import { BiometricEnrollmentControls } from "./BiometricEnrollmentControls";

export const dynamic = "force-dynamic";

export default async function EmployeeBiometricsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return null;
  const { id } = await params;

  const employee = await db.employee.findFirst({
    where: { id, companyId: session.tenantId, deletedAt: null },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      branchId: true,
      departmentId: true,
      user: { select: { id: true, status: true, deletedAt: true } },
      biometricEnrollment: true,
      biometricVerificationSessions: {
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          purpose: true,
          status: true,
          livenessConfidence: true,
          faceMatchScore: true,
          createdAt: true,
        },
      },
    },
  });
  if (!employee) notFound();

  const access = await evaluatePermission({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission: "biometrics.manage",
    scope: {
      branchId: employee.branchId,
      departmentId: employee.departmentId,
      targetUserId: employee.user?.id ?? null,
    },
  });
  if (!access.allowed) notFound();

  const provider = configuredBiometricProviderKey();
  const providerAvailable = provider === "aws_rekognition";
  const enrollment = employee.biometricEnrollment;
  const status = enrollment?.status ?? "NONE";
  const hasActiveUser = Boolean(employee.user && employee.user.status === "ACTIVE" && !employee.user.deletedAt);

  const [t, locale] = await Promise.all([getTranslations("employeeFaceVerification"), getLocale()]);
  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  });
  const scoreFormat = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const date = (value?: Date | null) => value ? dateFormat.format(value) : "—";
  const score = (value: number | null) => value == null ? "—" : scoreFormat.format(value / 100);
  const details = [
    [t("account"), hasActiveUser ? t("linked") : t("unlinked")],
    [t("provider"), providerAvailable ? t("enabled") : t("disabled")],
    [t("consent"), enrollment?.consentedAt ? t("recorded", { date: date(enrollment.consentedAt) }) : t("notRecorded")],
    [t("enrolled"), date(enrollment?.enrolledAt)],
    [t("lastVerified"), date(enrollment?.lastVerifiedAt)],
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href={`/employees/${employee.id}`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
        {t("back")}
      </Link>
      <header className="rounded-xl border bg-card p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-lg bg-muted p-2.5"><ScanFace aria-hidden="true" className="size-5" /></div>
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-bold sm:text-2xl">{t("title")}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("intro")}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-sm">
          <bdi className="break-words font-semibold">{employee.fullName}</bdi>
          <span className="text-muted-foreground">{t("employeeCode", { code: employee.employeeCode })}</span>
        </div>
      </header>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">{t("setup")}</CardTitle>
            <Badge variant={status === "ACTIVE" ? "default" : "outline"}>{t(`status.${status}`)}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t("setupIntro")}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <BiometricEnrollmentControls employeeId={employee.id} status={status} hasActiveUser={hasActiveUser} providerAvailable={providerAvailable} />
          <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("privacy")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">{t("recent")}</CardTitle></CardHeader>
        <CardContent>
          {employee.biometricVerificationSessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="space-y-2">
              {employee.biometricVerificationSessions.map((item) => (
                <li key={item.id} className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{t(`purpose.${item.purpose}`)}</span>
                    <Badge variant="outline">{t(`attemptStatus.${item.status}`)}</Badge>
                  </div>
                  <time dateTime={item.createdAt.toISOString()} className="text-xs text-muted-foreground sm:text-end">{date(item.createdAt)}</time>
                  <span className="text-xs text-muted-foreground">{t("liveness", { score: score(item.livenessConfidence) })}</span>
                  <span className="text-xs text-muted-foreground">{t("face", { score: score(item.faceMatchScore) })}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
