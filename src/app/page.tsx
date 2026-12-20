/**
 * B-Attend landing page — /
 *
 * Server component. Motion is layered on with CSS (entrances, scroll reveals,
 * aurora) and two small client pieces (3D tilt, count-up numbers). All text
 * is in the server HTML and readable before any JavaScript runs.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  FileWarning,
  MapPin,
  PlayCircle,
  Send,
  Settings2,
  Smartphone,
  Sparkles,
  Store,
  UserX,
} from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { SeatPricingTiers } from "@/components/billing/SeatPricing";
import { Aurora, Eyebrow } from "@/components/marketing/Aurora";
import { DashboardMock, HeroScene } from "@/components/marketing/Mockups";
import { LiveStrip } from "@/components/marketing/LiveStrip";
import { Tilt } from "@/components/motion/Tilt";

export const dynamic = "force-dynamic";

type Css = React.CSSProperties;

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="ba-reveal mx-auto max-w-2xl text-center">
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl" style={{ lineHeight: 1.25 }}>
        {title}
      </h2>
      {description ? (
        <p className="mt-4 text-pretty text-base text-muted-foreground sm:text-lg">{description}</p>
      ) : null}
    </div>
  );
}

export default async function HomePage() {
  const t = await getTranslations("landing");
  const tPricing = await getTranslations("pricing");

  const pains = [
    { icon: UserX, title: t("pain1Title"), body: t("pain1Desc") },
    { icon: FileWarning, title: t("pain2Title"), body: t("pain2Desc") },
    { icon: Store, title: t("pain3Title"), body: t("pain3Desc") },
  ];

  const features = [
    { icon: MapPin, title: t("feature1Title"), body: t("feature1Desc") },
    { icon: CalendarClock, title: t("feature2Title"), body: t("feature2Desc") },
    { icon: CheckSquare, title: t("feature3Title"), body: t("feature3Desc") },
    { icon: Briefcase, title: t("feature4Title"), body: t("feature4Desc") },
    { icon: Sparkles, title: t("feature5Title"), body: t("feature5Desc") },
    { icon: Building2, title: t("feature6Title"), body: t("feature6Desc") },
  ];

  const steps = [
    { icon: Send, title: t("step1Title"), body: t("step1Desc") },
    { icon: Settings2, title: t("step2Title"), body: t("step2Desc") },
    { icon: Smartphone, title: t("step3Title"), body: t("step3Desc") },
  ];

  const faqs = [
    { q: t("faq1Q"), a: t("faq1A") },
    { q: t("faq2Q"), a: t("faq2A") },
    { q: t("faq3Q"), a: t("faq3A") },
    { q: t("faq4Q"), a: t("faq4A") },
  ];

  return (
    <PublicLayout>
      {/* ───────────── HERO ───────────── */}
      <section className="ba-ink relative isolate overflow-hidden">
        <Aurora />
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-y-10 px-4 pb-12 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-x-8 lg:px-8 lg:pb-16 lg:pt-24">
          <div className="text-center lg:text-start">
            <div className="ba-enter">
              <Eyebrow tone="dark">{t("heroEyebrow")}</Eyebrow>
            </div>
            <h1
              className="ba-enter mt-6 text-balance text-4xl font-bold tracking-tight text-white sm:text-5xl xl:text-6xl"
              style={{ "--d": "90ms", lineHeight: 1.18 } as Css}
            >
              <span className="ba-gradient-text">{t("heroTitle")}</span>
            </h1>
            <p
              className="ba-enter mx-auto mt-5 max-w-xl text-pretty text-base text-slate-300 sm:text-lg lg:mx-0"
              style={{ "--d": "180ms" } as Css}
            >
              {t("heroSubtitle")}
            </p>
            <div
              className="ba-enter mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center lg:justify-start"
              style={{ "--d": "270ms" } as Css}
            >
              <Link
                href="/signup"
                className="ba-btn-glow ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold"
              >
                {t("ctaRequest")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
              <Link
                href="/request-demo"
                className="ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <PlayCircle className="h-4 w-4" />
                {t("bookDemo")}
              </Link>
            </div>
            <ul
              className="ba-enter mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-slate-300 lg:justify-start"
              style={{ "--d": "360ms" } as Css}
            >
              {[t("heroPoint1"), t("heroPoint2"), t("heroPoint3")].map((point) => (
                <li key={point} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-cyan-300" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="ba-enter-scale" style={{ "--d": "180ms" } as Css}>
            <HeroScene />
            <p className="mt-1 text-center text-xs font-medium text-slate-400">{t("mockExample")}</p>
          </div>
        </div>

        <LiveStrip />
        <div className="ba-horizon bottom-0" />
      </section>

      {/* ───────────── PROBLEM ───────────── */}
      <section className="relative isolate overflow-hidden bg-background">
        <div aria-hidden="true" className="ba-grid ba-grid--light -z-10" />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <SectionHeading eyebrow={t("painEyebrow")} title={t("costTitle")} description={t("costDesc1")} />
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {pains.map((p, i) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="ba-reveal" style={{ "--i": i } as Css}>
                  <div className="ba-surface ba-hover-lift relative h-full rounded-2xl p-6">
                    <span aria-hidden="true" className="absolute end-5 top-4 text-5xl font-bold text-foreground/[0.06]">
                      0{i + 1}
                    </span>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow-lg shadow-rose-500/25">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-foreground">{p.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{p.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────────── SOLUTION / SHOWCASE ───────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-background via-[#eef4fb] to-background">
        <div className="mx-auto grid max-w-7xl items-center gap-y-14 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-x-16 lg:px-8 lg:py-28">
          <div className="ba-reveal text-center lg:text-start">
            <Eyebrow>{t("solutionEyebrow")}</Eyebrow>
            <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl" style={{ lineHeight: 1.25 }}>
              {t("oneDashboard")}
            </h2>
            <p className="mt-4 text-pretty text-base text-muted-foreground sm:text-lg">{t("costDesc2")}</p>
            <ul className="mx-auto mt-8 max-w-md space-y-3 text-start lg:mx-0">
              {[t("solutionPoint1"), t("solutionPoint2"), t("solutionPoint3")].map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#2dd4bf] text-white shadow-md shadow-sky-500/30">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-medium text-foreground">{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="ba-reveal" style={{ "--i": 1 } as Css}>
            <Tilt max={7} glare className="mx-auto w-full max-w-[520px]" innerClassName="rounded-[2rem]">
              <div className="ba-ink relative isolate flex justify-center overflow-hidden rounded-[2rem] px-4 py-10 shadow-[0_40px_80px_-30px_rgba(11,37,69,0.6)] sm:px-10 sm:py-14">
                <Aurora grid={false} />
                <div aria-hidden="true" className="relative z-10">
                  <DashboardMock />
                </div>
              </div>
            </Tilt>
            <p className="mt-3 text-center text-xs font-medium text-muted-foreground">{t("mockExample")}</p>
          </div>
        </div>
      </section>

      {/* ───────────── FEATURES ───────────── */}
      <section className="relative bg-background">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <SectionHeading eyebrow={t("featuresEyebrow")} title={t("featuresTitle")} />
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="ba-reveal" style={{ "--i": i % 3 } as Css}>
                  <Tilt max={8} glare lift={12} className="h-full" innerClassName="ba-surface h-full rounded-2xl p-6">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(120%_80%_at_100%_0%,rgba(30,136,229,0.09),transparent_55%)] rtl:bg-[radial-gradient(120%_80%_at_0%_0%,rgba(30,136,229,0.09),transparent_55%)]"
                    />
                    <div
                      className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0b2545] to-[#1e88e5] text-white shadow-lg shadow-sky-700/30"
                      style={{ transform: "translateZ(40px)" }}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="relative mt-5 text-lg font-bold text-foreground" style={{ transform: "translateZ(24px)" }}>
                      {f.title}
                    </h3>
                    <p className="relative mt-2 text-sm text-muted-foreground" style={{ transform: "translateZ(12px)" }}>
                      {f.body}
                    </p>
                  </Tilt>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────────── HOW IT WORKS ───────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-background to-[#eef4fb]">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading eyebrow={t("stepsEyebrow")} title={t("stepsTitle")} />
          <div className="relative mt-14">
            <span aria-hidden="true" className="absolute inset-x-[16%] top-7 hidden h-px bg-gradient-to-r from-transparent via-[#1e88e5]/50 to-transparent md:block" />
            <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((s, i) => {
                const Icon = s.icon;
                return (
                  <li key={s.title} className="ba-reveal relative text-center" style={{ "--i": i } as Css}>
                    <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e88e5] to-[#0b2545] text-white shadow-xl shadow-sky-600/30">
                      <Icon className="h-6 w-6" />
                      <span className="absolute -end-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0b2545] shadow ring-1 ring-[#0b2545]/10">
                        {i + 1}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-foreground">{s.title}</h3>
                    <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{s.body}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* ───────────── PRICING ───────────── */}
      <section className="relative isolate overflow-hidden bg-[#eef4fb]">
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/3 -z-10 h-[520px] w-[min(900px,140vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(30,136,229,0.18),transparent)]"
        />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <SectionHeading eyebrow={t("pricingEyebrow")} title={t("pricingTitle")} description={t("pricingDesc")} />
          <div className="ba-reveal mx-auto mt-14 max-w-5xl" style={{ "--i": 1 } as Css}>
            <SeatPricingTiers />
            <div className="mt-8 text-center">
              <Link
                href="/pricing"
                className="group inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0b5cab] shadow-[var(--shadow-card)] ring-1 ring-[#0b2545]/10 transition-shadow hover:shadow-[var(--shadow-lift)]"
              >
                {tPricing("seePricingCalculator")}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────── FAQ ───────────── */}
      <section className="bg-background">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading eyebrow={t("faqEyebrow")} title={t("faqTitle")} />
          <div className="mt-12 space-y-3">
            {faqs.map((f, i) => (
              <details
                key={f.q}
                className="ba-reveal ba-surface group rounded-2xl px-5 py-4 transition-shadow open:shadow-[var(--shadow-lift)]"
                style={{ "--i": i } as Css}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-transform duration-300 group-open:rotate-180">
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── CTA ───────────── */}
      <section className="ba-ink relative isolate overflow-hidden">
        <Aurora />
        <div className="relative z-10 mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="ba-reveal relative overflow-hidden rounded-[2rem] p-px">
            <div
              aria-hidden="true"
              className="ba-spin-slow absolute left-1/2 top-1/2 h-[200%] w-[200%] -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_0deg,#22d3ee_60deg,transparent_120deg,transparent_180deg,#1e88e5_240deg,transparent_300deg)] opacity-70"
            />
            <div className="relative rounded-[calc(2rem-1px)] bg-[#081a38] px-6 py-14 text-center sm:px-12">
              <h2 className="text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl" style={{ lineHeight: 1.25 }}>
                <span className="ba-gradient-text">{t("ctaTitle")}</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-pretty text-base text-slate-300">{t("ctaSubtitle")}</p>
              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="ba-btn-glow ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-sm font-bold"
                >
                  {t("ctaRequest")}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
                <Link
                  href="/request-demo"
                  className="ba-on-dark inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-7 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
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
