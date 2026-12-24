import { getTranslations } from "next-intl/server";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ContactForm } from "./ContactForm";
import { WhatsAppButton } from "@/components/marketing/WhatsAppButton";
import { PageHero } from "@/components/marketing/PageHero";

export default async function ContactPage() {
  const t = await getTranslations("contact");
  return (
    <PublicLayout>
      <PageHero title={t("title")} subtitle={t("subtitle")} overlap />
      <section className="relative z-10 -mt-20 pb-20 sm:-mt-24">
        <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
          <div className="ba-glass-card ba-enter-scale rounded-3xl p-6 sm:p-8" style={{ "--d": "200ms" } as React.CSSProperties}>
            <WhatsAppButton className="mb-6 w-full" />
            <ContactForm />
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
