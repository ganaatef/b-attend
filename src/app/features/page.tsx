import Link from "next/link";
import { getMessages, getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { Aurora } from "@/components/marketing/Aurora";
import { PageHero } from "@/components/marketing/PageHero";
import { WhatsAppButton } from "@/components/marketing/WhatsAppButton";

type Group = { title: string; items: Record<string, { title: string; body: string }> };

export default async function FeaturesPage() {
  const t = await getTranslations("features");
  const { groups } = (await getMessages()).features as unknown as { groups: Record<string, Group> };

  return (
    <PublicLayout>
      <PageHero title={t("title")} subtitle={t("subtitle")} />

      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="divide-y divide-border border-y border-border">
            {Object.entries(groups).map(([key, group]) => (
              <div key={key} className="grid gap-6 py-10 lg:grid-cols-[1fr_3fr] lg:gap-10">
                <h2 className="text-xl font-bold text-foreground sm:text-2xl">{group.title}</h2>
                <dl className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
                  {Object.entries(group.items).map(([itemKey, item]) => (
                    <div key={itemKey}>
                      <dt className="text-base font-bold text-foreground">{item.title}</dt>
                      <dd className="mt-1 text-base text-slate-600">{item.body}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>

          <div className="ba-reveal ba-ink relative isolate mt-20 overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12">
            <Aurora />
            <div className="relative z-10">
              <h2 className="text-balance text-2xl font-bold text-white sm:text-3xl">
                <span className="ba-gradient-text">{t("readyToStart")}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
                {t("readyToStartDesc")}
              </p>
              <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="ba-btn-glow ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold"
                >
                  {t("startTrial")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
                <WhatsAppButton />
                <Link
                  href="/request-demo"
                  className="ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  {t("bookDemo")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
