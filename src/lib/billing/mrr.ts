/**
 * Monthly recurring revenue, one definition for every admin figure.
 *
 * A subscription counts toward MRR only while it is ACTIVE (paid and inside
 * its period). Trials, pending payments, past-due, suspended and cancelled
 * subscriptions do not. Annual plans count as a twelfth of the annual price.
 */
type MrrSubscription = {
  status: string;
  billingCycle: string;
  monthlyAmount: number;
  annualAmount: number;
};

export const MRR_SUBSCRIPTION_STATUSES = ["ACTIVE"] as const;

/** Monthly amount the subscription bills, whatever its status. */
export function monthlyRecurringAmount(sub: MrrSubscription): number {
  return sub.billingCycle === "ANNUAL" ? Math.floor(sub.annualAmount / 12) : sub.monthlyAmount;
}

export function countsTowardMrr(sub: { status: string } | null | undefined): boolean {
  return !!sub && (MRR_SUBSCRIPTION_STATUSES as readonly string[]).includes(sub.status);
}

/** The subscription's contribution to MRR: 0 unless it counts. */
export function subscriptionMrr(sub: MrrSubscription | null | undefined): number {
  return sub && countsTowardMrr(sub) ? monthlyRecurringAmount(sub) : 0;
}

export function totalMrr(subs: ReadonlyArray<MrrSubscription | null | undefined>): number {
  return subs.reduce((sum, sub) => sum + subscriptionMrr(sub), 0);
}
