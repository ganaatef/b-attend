/**
 * B-Attend status badges — locale-aware.
 */
import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getStatusLabel } from "@/lib/status-labels";

type Variant = "success" | "warning" | "danger" | "info" | "brand" | "neutral" | "outline";

function variantFor(status: string): { variant: Variant; className?: string } {
  switch (status) {
    case "ACTIVE":
    case "PAID":
    case "CONFIRMED":
    case "ON_TIME":
    case "APPROVED":
      return { variant: "success" };
    case "TRIALING":
    case "TRIAL_ACTIVE":
    case "ISSUED":
      return { variant: "info" };
    case "PENDING_ACTIVATION":
    case "PENDING_PAYMENT":
    case "PENDING":
    case "DRAFT":
    case "NEW":
    case "OPEN":
      return { variant: "warning" };
    case "SUSPENDED":
    case "OVERDUE":
    case "PAST_DUE":
    case "REJECTED":
    case "FAILED":
    case "VOID":
    case "CANCELLED":
    case "EXPIRED":
      return { variant: "danger" };
    case "CONTACTED":
    case "IN_PROGRESS":
    case "WAITING_CUSTOMER":
    case "GRACE_PERIOD":
    case "MANUAL_REVIEW":
      return { variant: "warning", className: "border-orange-600/25 bg-orange-50 text-orange-900" };
    case "QUALIFIED":
      return { variant: "brand" };
    case "WON":
      return { variant: "success" };
    case "LOST":
    case "CLOSED":
    case "RESOLVED":
      return { variant: "neutral" };
    default:
      return { variant: "outline" };
  }
}

export async function TenantStatusBadge({ status }: { status: string }) {
  const locale = await getLocale();
  const v = variantFor(status);
  return (
    <Badge variant={v.variant} className={cn(v.className)}>
      {getStatusLabel(status, locale)}
    </Badge>
  );
}

export async function SubscriptionBadge({ status }: { status: string }) {
  const locale = await getLocale();
  const v = variantFor(status);
  return (
    <Badge variant={v.variant} className={cn(v.className)}>
      {getStatusLabel(status, locale)}
    </Badge>
  );
}

export async function PlanBadge({ name, isTrial, isCustom }: { name: string; isTrial?: boolean; isCustom?: boolean }) {
  const locale = await getLocale();
  if (isTrial) {
    const label = locale === "ar" ? "تجربة" : "Trial";
    return <Badge variant="warning">{label}</Badge>;
  }
  if (isCustom) {
    const label = locale === "ar" ? "مخصص" : "Enterprise";
    return <Badge variant="brand">{label}</Badge>;
  }
  return <Badge variant="info">{name}</Badge>;
}

export async function InvoiceBadge({ status }: { status: string }) {
  const locale = await getLocale();
  const v = variantFor(status);
  return (
    <Badge variant={v.variant} className={cn(v.className)}>
      {getStatusLabel(status, locale)}
    </Badge>
  );
}

export async function LeadBadge({ status }: { status: string }) {
  const locale = await getLocale();
  const v = variantFor(status);
  return (
    <Badge variant={v.variant} className={cn(v.className)}>
      {getStatusLabel(status, locale)}
    </Badge>
  );
}
