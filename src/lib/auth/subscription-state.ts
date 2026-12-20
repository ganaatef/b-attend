export type SubscriptionStateInput = {
  status: string;
  trialEndsAt: Date | null;
  graceEndsAt: Date | null;
  currentPeriodEnd: Date | null;
};

export type TenantStateInput = {
  deletedAt: Date | null;
  status: string;
  subscription: SubscriptionStateInput | null;
};

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["TRIALING", "ACTIVE", "GRACE_PERIOD"]);
const BLOCKED_TENANT_STATUSES = new Set([
  "PENDING_ACTIVATION",
  "PAST_DUE",
  "SUSPENDED",
  "CANCELLED",
  "REJECTED",
]);

function subscriptionPeriodEnded(subscription: SubscriptionStateInput, now: Date): boolean {
  const end = subscription.status === "TRIALING" ? subscription.trialEndsAt
    : subscription.status === "GRACE_PERIOD" ? subscription.graceEndsAt
    : subscription.status === "ACTIVE" ? subscription.currentPeriodEnd
    : null;
  return end !== null && end.getTime() <= now.getTime();
}

/** The UI must agree with the operational gate even before a scheduled job updates status. */
export function getSubscriptionBannerStatus(tenant: TenantStateInput, now = new Date()): string | undefined {
  if (BLOCKED_TENANT_STATUSES.has(tenant.status)) return tenant.status;
  const subscription = tenant.subscription;
  if (!subscription) return undefined;
  return subscriptionPeriodEnded(subscription, now) ? "EXPIRED" : subscription.status;
}

export function isTenantOperationalState(tenant: TenantStateInput, now = new Date()): boolean {
  const subscription = tenant.subscription;
  if (tenant.deletedAt || BLOCKED_TENANT_STATUSES.has(tenant.status) || !subscription) return false;
  return ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status) && !subscriptionPeriodEnded(subscription, now);
}
