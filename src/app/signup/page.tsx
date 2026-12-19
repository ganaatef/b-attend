/**
 * /signup — public request form (sales-led onboarding).
 * Submitting records a lead only; the team creates the company afterwards.
 */
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignupClient } from "./SignupClient";
import { PublicLayout } from "@/components/layout/PublicLayout";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signup");
  return { title: t("metaTitle") };
}

export const dynamic = "force-dynamic";

export default function SignupPage() {
  return (
    <PublicLayout>
      <SignupClient />
    </PublicLayout>
  );
}
