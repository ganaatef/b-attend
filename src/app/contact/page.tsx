import { getTranslations } from "next-intl/server";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ContactForm } from "./ContactForm";
import { Mail } from "lucide-react";
import { PageHero } from "@/components/marketing/PageHero";

export default async function ContactPage() {
  const t = await getTranslations("contact");
  return (
    <PublicLayout>
      <PageHero title={t("title")} subtitle={t("subtitle")} overlap />
      <section className="relative z-10 -mt-20 pb-20 sm:-mt-24">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
          <div className="ba-glass-card ba-enter-scale rounded-3xl p-6 sm:p-8" style={{ "--d": "200ms" } as React.CSSProperties}>
            <ContactForm />
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              { label: t("supportLabel"), value: "support@b-attend.app" },
              { label: t("billingLabel"), value: "billing@b-attend.app" },
            ].map((item) => (
              <div key={item.value} className="ba-surface ba-hover-lift flex items-center gap-3 rounded-2xl p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b2545] to-[#1e88e5] text-white">
                  <Mail className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-foreground" dir="ltr">{item.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
