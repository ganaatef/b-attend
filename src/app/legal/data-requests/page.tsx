/**
 * /legal/data-requests — how to ask for a copy, a correction or the deletion of
 * personal data. Public; the request form itself (/privacy) needs a sign-in.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicLayout } from "@/components/layout/PublicLayout";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dataRequests");
  return { title: t("title") };
}

const action = "mt-4 inline-flex rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted";

export default async function DataRequestsPage() {
  const t = await getTranslations("dataRequests");
  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("title")}</h1>
        <p className="mt-4 text-base text-slate-600">{t("intro")}</p>

        <h2 className="mt-10 text-lg font-bold text-foreground">{t("employeeTitle")}</h2>
        <p className="mt-2 text-base text-slate-600">{t("employeeBody")}</p>
        <Link href="/login?next=%2Fprivacy" className={action}>{t("employeeAction")}</Link>

        <h2 className="mt-10 text-lg font-bold text-foreground">{t("visitorTitle")}</h2>
        <p className="mt-2 text-base text-slate-600">{t("visitorBody")}</p>
        <Link href="/contact" className={action}>{t("visitorAction")}</Link>
      </div>
    </PublicLayout>
  );
}
