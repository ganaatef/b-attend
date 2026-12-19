/**
 * /pricing — resilient public pricing page (per-employee pricing).
 */
import { PricingClient } from "./PricingClient";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { getPublicPlans, getPublicTrialDays } from "@/lib/public-plans";

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [plans, trialDays] = await Promise.all([getPublicPlans(), getPublicTrialDays()]);
  return (
    <PublicLayout>
      <PricingClient plans={plans} trialDays={trialDays} />
    </PublicLayout>
  );
}
