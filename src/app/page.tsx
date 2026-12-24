/**
 * TeamLano landing page — /
 *
 * Shows the product with real screens and claims only what it does today:
 * no customer names, numbers or features that do not exist yet.
 */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SeatPricingTiers } from "@/components/billing/SeatPricing";
import { Aurora } from "@/components/marketing/Aurora";
import { DesktopScreen, PhoneScreen } from "@/components/marketing/Screens";
import { WhatsAppButton } from "@/components/marketing/WhatsAppButton";

const heading = "text-balance text-3xl font-bold leading-snug tracking-tight sm:text-4xl sm:leading-snug";
const primary = "ba-btn-glow ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold";
const secondary = "ba-on-dark inline-flex items-center justify-center rounded-xl border border-white/20 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10";

export default async function HomePage() {
  const t = await getTranslations("landing");
  const tPricing = await getTranslations("pricing");
  const locale = (await getLocale()) === "ar" ? "ar" : "en";

  const leaks = ([1, 2, 3, 4, 5] as const).map((n) => ({ title: t(`leak${n}Title`), now: t(`leak${n}Now`), fix: t(`leak${n}With`) }));
  const phones = [
    { src: "/screens/phone-home.webp", alt: t("altHome"), title: t("phone1Title"), body: t("phone1Body") },
    { src: "/screens/phone-requests.webp", alt: t("altRequests"), title: t("phone2Title"), body: t("phone2Body") },
    { src: "/screens/phone-checklist.webp", alt: t("altChecklist"), title: t("phone3Title"), body: t("phone3Body") },
  ];
  const steps = ([1, 2, 3] as const).map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Desc`) }));
  const faqs = ([1, 2, 3, 4, 5] as const).map((n) => ({ q: t(`faq${n}Q`), a: t(`faq${n}A`) }));

  const actions = (
    <>
      <Link href="/signup" className={primary}>
        {t("ctaRequest")}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" />
      </Link>
      <WhatsAppButton />
      <Link href="/request-demo" className={secondary}>{t("bookDemo")}</Link>
    </>
  );

  return (
    <PublicLayout>
      <section className="ba-ink relative isolate overflow-hidden">
        <Aurora still grid={false} />
        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-20 lg:pt-20">
          <div className="max-w-3xl">
            <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl sm:leading-tight lg:text-6xl lg:leading-tight">{t("heroTitle")}</h1>
            <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-slate-200 sm:text-lg sm:leading-relaxed">{t("heroSubtitle")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
            <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-200">
              {[t("heroPoint1"), t("heroPoint2"), t("heroPoint3")].map((point) => (
                <li key={point} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-cyan-300" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-12 lg:mt-14">
            <DesktopScreen priority src={`/screens/live-${locale}.webp`} alt={t("altLive")} className="sm:me-[13%]" />
            <PhoneScreen priority src="/screens/phone-home.webp" alt={t("altHome")} className="absolute -bottom-6 end-0 hidden w-[23%] max-w-[270px] sm:block" />
          </div>
          <p className="mt-5 text-sm text-slate-300 sm:mt-10">{t("screensNote")} {t("openFullSize")}</p>
        </div>
      </section>

      <section className="border-b border-border bg-card">
        <p className="mx-auto max-w-7xl px-4 py-6 text-pretty text-base font-medium text-foreground/80 sm:px-6 lg:px-8">{t("madeFor")}</p>
      </section>

      <section className="bg-background">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <h2 className={`${heading} text-foreground`}>{t("leaksTitle")}</h2>
          <p className="mt-3 max-w-2xl text-pretty text-base text-slate-600 sm:text-lg">{t("leaksDesc")}</p>
          <div className="mt-10 divide-y divide-border border-y border-border">
            <div aria-hidden="true" className="hidden grid-cols-[1fr_1.3fr_1.3fr] gap-8 py-3 text-sm font-semibold text-slate-600 md:grid">
              <span />
              <span>{t("leaksToday")}</span>
              <span>{t("leaksWith")}</span>
            </div>
            {leaks.map((leak) => (
              <div key={leak.title} className="grid gap-3 py-6 md:grid-cols-[1fr_1.3fr_1.3fr] md:gap-8">
                <h3 className="text-lg font-bold text-foreground">{leak.title}</h3>
                <p className="flex items-start gap-2.5 text-base text-slate-600">
                  <X className="mt-1 h-4 w-4 shrink-0 text-rose-600" />
                  <span><span className="sr-only">{t("leaksToday")}: </span>{leak.now}</span>
                </p>
                <p className="flex items-start gap-2.5 text-base font-medium text-foreground">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-700" />
                  <span><span className="sr-only">{t("leaksWith")}: </span>{leak.fix}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#e9f0f9]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.7fr] lg:gap-14 lg:px-8 lg:py-24">
          <div>
            <h2 className={`${heading} text-foreground`}>{t("payrollTitle")}</h2>
            <p className="mt-4 text-pretty text-base text-slate-700 sm:text-lg">{t("payrollBody")}</p>
            <ul className="mt-6 space-y-3">
              {[t("payrollPoint1"), t("payrollPoint2"), t("payrollPoint3")].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-base font-medium text-foreground">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#0b5cab]" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <DesktopScreen src={`/screens/payroll-${locale}.webp`} alt={t("altPayroll")} />
        </div>
      </section>

      <section className="bg-background">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <h2 className={`${heading} text-foreground`}>{t("phonesTitle")}</h2>
          <ul className="mt-10 grid gap-12 sm:grid-cols-3 sm:gap-8 lg:gap-14">
            {phones.map((phone) => (
              <li key={phone.src}>
                <PhoneScreen src={phone.src} alt={phone.alt} className="mx-auto max-w-[270px] sm:mx-0" />
                <h3 className="mt-6 text-lg font-bold text-foreground">{phone.title}</h3>
                <p className="mt-1.5 text-base text-slate-600">{phone.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-border bg-card">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <h2 className={`${heading} text-foreground`}>{t("stepsTitle")}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0b2545] text-base font-bold text-white">{index + 1}</span>
                <div>
                  <h3 className="text-lg font-bold text-foreground">{step.title}</h3>
                  <p className="mt-1.5 text-base text-slate-600">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-[#e9f0f9]">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="text-center">
            <h2 className={`${heading} text-foreground`}>{t("pricingTitle")}</h2>
            <p className="mt-3 text-base text-slate-700 sm:text-lg">{t("pricingDesc")}</p>
          </div>
          <div className="mt-10"><SeatPricingTiers /></div>
          <p className="mt-8 text-center">
            <Link href="/pricing" className="inline-flex rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#0b5cab] ring-1 ring-[#0b2545]/15 transition-shadow hover:shadow-[var(--shadow-lift)]">{tPricing("seePricingCalculator")}</Link>
          </p>
        </div>
      </section>

      <section className="bg-background">
        <div className="mx-auto grid max-w-7xl gap-8 border-b border-border px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:px-8 lg:py-20">
          <div>
            <h2 className={`${heading} text-foreground`}>{t("aboutTitle")}</h2>
            <p className="mt-4 text-pretty text-base text-slate-700 sm:text-lg">{t("aboutBody")}</p>
            <WhatsAppButton className="mt-6" />
          </div>
          <dl className="space-y-6">
            {([1, 2, 3] as const).map((n) => (
              <div key={n}>
                <dt className="text-lg font-bold text-foreground">{t(`aboutPoint${n}Title`)}</dt>
                <dd className="mt-1 text-base text-slate-600">{t(`aboutPoint${n}`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-background">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <h2 className={`${heading} text-foreground`}>{t("faqTitle")}</h2>
          <div className="mt-8 divide-y divide-border border-y border-border">
            {faqs.map((faq) => (
              <details key={faq.q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-5 text-base text-slate-600">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="ba-ink relative isolate overflow-hidden">
        <Aurora still grid={false} />
        <div className="relative z-10 mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 lg:py-24">
          <h2 className={`${heading} text-white`}>{t("ctaTitle")}</h2>
          <p className="mt-3 text-base text-slate-200 sm:text-lg">{t("ctaSubtitle")}</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
        </div>
      </section>
    </PublicLayout>
  );
}
