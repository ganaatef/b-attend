/**
 * /signup — public request form (sales-led onboarding).
 * Submitting records a lead only; the team creates the company afterwards.
 */
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { SignupClient } from "./SignupClient";
import { selfSignupOpen } from "@/lib/onboarding/self-signup";
import { PublicLayout } from "@/components/layout/PublicLayout";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signup");
  return { title: t("metaTitle") };
}

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const selfSignup = await selfSignupOpen().catch(() => false);
  const trialDays = selfSignup ? (await db.systemSetting.findUnique({ where: { isMain: true }, select: { defaultTrialDays: true } }))?.defaultTrialDays ?? 14 : 14;
  return (
    <PublicLayout>
      <SignupClient selfSignup={selfSignup} trialDays={trialDays} />
    </PublicLayout>
  );
}
