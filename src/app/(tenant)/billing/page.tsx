import { dateLocale } from "@/lib/locale-display";
/** /billing — customer-facing billing page */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SubscriptionBadge, PlanBadge, InvoiceBadge } from "@/components/badges/StatusBadges";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CreditCard, FileBarChart } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/money";
import { formatInvoiceDate } from "@/lib/billing/invoice-view";
import { effectiveInvoiceStatus } from "@/lib/billing/invoice-status";
import { SEAT_PLAN_SLUG, employeeCap } from "@/lib/billing/seat-pricing";
import { findOpenSeatInvoice } from "@/lib/billing/seat-subscription";
import { SeatPanel } from "./SeatPanel";
import { ReceiptForm } from "./ReceiptForm";
import { PAYABLE_INVOICE_STATUSES } from "@/lib/billing/transfer-receipts";
import { PageHeader } from "@/components/app/PageHeader";
import { CreditCard as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const session = await getSessionAllowInactive();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role !== "COMPANY_OWNER") return <NoAccess />;
  const t = await getTranslations("billing");
  const locale = await getLocale();
  const money = (amount: number, currency?: string) => formatMoney(amount, currency, locale);
  const now = new Date();
  const [tenant, subscription, invoices, planUsage, openSeatInvoice] = await Promise.all([
    db.tenant.findUnique({ where: { id: session.tenantId } }),
    db.subscription.findUnique({ where: { tenantId: session.tenantId }, include: { plan: { include: { features: true } } } }),
    db.invoice.findMany({ where: { tenantId: session.tenantId }, include: { plan: true }, orderBy: { createdAt: "desc" } }),
    Promise.all([
      db.branch.count({ where: { companyId: session.tenantId, deletedAt: null } }),
      db.employee.count({ where: { companyId: session.tenantId, deletedAt: null, status: { not: "LEFT" } } }),
      db.user.count({ where: { companyId: session.tenantId } }),
      db.kioskDevice.count({ where: { companyId: session.tenantId, status: "ACTIVE" } }),
    ]).then(([b, e, m, k]) => ({ branches: b, employees: e, managers: m, kiosks: k })),
    findOpenSeatInvoice(db, session.tenantId),
  ]);
  const [systemSetting, receipts] = await Promise.all([
    db.systemSetting.findFirst({ where: { isMain: true }, select: { paymentInstructions: true } }),
    db.payment.findMany({
      where: { tenantId: session.tenantId, attachmentId: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { id: true, invoiceId: true, status: true, reference: true, reviewNote: true, attachmentId: true, createdAt: true },
    }),
  ]);
  const latestReceipt = (invoiceId: string) => receipts.find((r) => r.invoiceId === invoiceId);
  const payable = invoices.filter((inv) => (PAYABLE_INVOICE_STATUSES as readonly string[]).includes(inv.status));

  const plan = subscription?.plan;
  const isSeatPlan = plan?.slug === SEAT_PLAN_SLUG;
  const inactive = tenant && !new Set(["ACTIVE", "TRIAL_ACTIVE"]).has(tenant.status);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />

      {inactive ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50/50 p-4 text-sm text-amber-900">
          {t("inactiveNotice")}
        </div>
      ) : null}

      <Card className="ba-gradient-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("currentSubscription")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {subscription && plan ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <PlanBadge name={plan.name} isTrial={plan.isTrial} isCustom={plan.isCustom} />
                <SubscriptionBadge status={subscription.status} />
                <Badge variant="outline" className="text-xs">{t.has(`cycle${subscription.billingCycle}` as never) ? t(`cycle${subscription.billingCycle}` as never) : subscription.billingCycle}</Badge>
              </div>
              <div className="text-3xl font-bold tracking-tight text-foreground">
                {plan.isTrial ? t("freeTrial") : plan.isCustom ? t("customPlan") : money(subscription.billingCycle === "MONTHLY" ? subscription.monthlyAmount : subscription.annualAmount, subscription.currency)}
                {!plan.isTrial && !plan.isCustom && (
                  <span className="text-sm font-normal text-muted-foreground"> /{subscription.billingCycle === "MONTHLY" ? t("perMonth") : t("perYear")}</span>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                {t("periodLabel")}: {subscription.currentPeriodStart ? new Date(subscription.currentPeriodStart).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB") : "—"} → {subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB") : "—"}
              </div>
              {subscription.trialEndsAt && (
                <div className="rounded-md border border-amber-300 bg-amber-50/40 p-2 text-xs text-amber-800">
                  {t("trialEndsOn", { date: new Date(subscription.trialEndsAt).toLocaleDateString(dateLocale(locale)) })}
                </div>
              )}
            </>
          ) : <p className="text-sm text-muted-foreground">{t("noActiveSubscription")}</p>}
        </CardContent>
      </Card>

      {tenant ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("seatTitle")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("seatSubtitle")}</p>
          </CardHeader>
          <CardContent>
            <SeatPanel
              tenantStatus={tenant.deletedAt ? "CANCELLED" : tenant.status}
              subscription={subscription && plan ? {
                status: subscription.status,
                seats: subscription.seats,
                pendingSeats: subscription.pendingSeats,
                currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
                currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
                isSeatPlan,
                isTrialPlan: plan.isTrial,
                monthlyAmount: subscription.monthlyAmount,
                currency: subscription.currency,
              } : null}
              activeEmployees={planUsage.employees}
              openInvoice={openSeatInvoice ? {
                number: openSeatInvoice.number,
                total: openSeatInvoice.total,
                currency: openSeatInvoice.currency,
                seats: openSeatInvoice.seats,
              } : null}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("planUsage")}</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-4">
            <Usage label={t("branchesLabel")} used={planUsage.branches} limit={plan?.maxBranches} />
            <Usage label={t("employeesLabel")} used={planUsage.employees} limit={plan ? employeeCap(subscription, plan) : undefined} />
            <Usage label={t("managersLabel")} used={planUsage.managers} limit={plan?.maxManagers} />
            <Usage label={t("kiosksLabel")} used={planUsage.kiosks} limit={plan?.maxKiosks} />
          </div>
          {plan?.features && (
            <div className="mt-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t("featuresLabel")}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {plan.features.filter((f) => f.enabled).map((f) => <Badge key={f.key} variant="outline" className="text-xs bg-brand-success/10 text-brand-success border-transparent">{f.label}</Badge>)}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {payable.length > 0 && (
        <Card className="border-brand-accent/40">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("payByTransferTitle")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("payByTransferSubtitle")}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {systemSetting?.paymentInstructions ? (
              <pre className="whitespace-pre-wrap rounded-lg bg-muted/60 p-3 font-sans text-sm text-foreground">{systemSetting.paymentInstructions}</pre>
            ) : (
              <p className="text-sm text-muted-foreground">{t("payByTransferNoDetails")}</p>
            )}
            {payable.map((inv) => {
              const receipt = latestReceipt(inv.id);
              if (receipt?.status === "PENDING") {
                return (
                  <p key={inv.id} className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                    {t("receiptPending", { number: inv.number, reference: receipt.reference ?? "" })}
                    {receipt.attachmentId && <> · <a href={`/api/attachments/${receipt.attachmentId}`} target="_blank" rel="noopener" className="underline">{t("receiptView")}</a></>}
                  </p>
                );
              }
              return (
                <div key={inv.id} className="space-y-2">
                  {receipt?.status === "FAILED" && (
                    <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{t("receiptRejected", { number: inv.number, note: receipt.reviewNote ?? "—" })}</p>
                  )}
                  <ReceiptForm invoiceId={inv.id} invoiceNumber={inv.number} amount={money(inv.total, inv.currency)} />
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-foreground">{t("invoices")}</CardTitle>
            <Link href="/support" className="text-xs text-brand-accent hover:underline">{t("contactBillingLink")}</Link>
          </div>
        </CardHeader>
        <CardContent>
          {invoices.length === 0 ? <EmptyState title={t("noInvoices")} icon={CreditCard} /> : (
            <div className="ba-table-wrap">
              <table className="ba-table">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">{t("invoiceNumber")}</th>
                    <th className="px-3 py-2 text-start font-medium">{t("total")}</th>
                    <th className="hidden px-3 py-2 text-start font-medium sm:table-cell">{t("dueDate")}</th>
                    <th className="px-3 py-2 text-start font-medium">{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-3 py-2 font-medium text-foreground"><Link href={`/billing/invoices/${inv.id}`} className="hover:text-brand-accent hover:underline" dir="ltr">{inv.number}</Link></td>
                      <td className="px-3 py-2 text-muted-foreground">{money(inv.total, inv.currency)}</td>
                      <td className="hidden px-3 py-2 text-xs text-muted-foreground sm:table-cell">{formatInvoiceDate(inv.dueDate, locale)}</td>
                      <td className="px-3 py-2"><InvoiceBadge status={effectiveInvoiceStatus(inv, now)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("needToUpgrade")}</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">{t("upgradeDesc")}</p>
          <Link href="/support" className="ba-action">
            <FileBarChart className="h-3.5 w-3.5" /> {t("contactBillingBtn")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit?: number }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const danger = pct >= 90;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-sm font-semibold ${danger ? "text-destructive" : "text-foreground"}`}>{used}{limit ? ` / ${limit}` : ""}</p>
      </div>
      {limit && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={`h-full ${danger ? "bg-destructive" : "bg-brand-success"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}
