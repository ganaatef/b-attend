/**
 * "A branch morning at a glance": animated example counters plus a marquee of
 * the industries TeamLano is made for. The numbers are an illustration and
 * are labelled as such.
 */
import { getTranslations } from "next-intl/server";
import { AlertTriangle, ShieldCheck, Timer, UserCheck } from "lucide-react";
import { CountUp } from "@/components/motion/CountUp";

export async function LiveStrip() {
  const t = await getTranslations("landing");
  const stats = [
    { icon: UserCheck, label: t("stripClockedIn"), value: 46, suffix: "", tone: "text-emerald-300 bg-emerald-400/15" },
    { icon: Timer, label: t("stripOnTime"), value: 94, suffix: "%", tone: "text-sky-300 bg-sky-400/15" },
    { icon: AlertTriangle, label: t("stripLate"), value: 3, suffix: "", tone: "text-amber-300 bg-amber-400/15" },
    { icon: ShieldCheck, label: t("stripBlocked"), value: 2, suffix: "", tone: "text-rose-300 bg-rose-400/15" },
  ];
  const industries = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => t(`industry${n}` as "industry1"));

  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
      <div className="ba-glass-dark ba-enter rounded-3xl p-4 sm:p-6" style={{ "--d": "500ms" } as React.CSSProperties}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="relative flex h-2.5 w-2.5">
              <span className="ba-pulse-ring absolute inset-0 rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            {t("stripTitle")}
          </p>
          <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs font-medium text-slate-300">
            {t("mockExample")}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/10 sm:p-4">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-none text-white sm:text-3xl">
                    <CountUp value={s.value} suffix={s.suffix} />
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-300">{s.label}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center gap-4">
        <p className="text-xs font-semibold text-slate-400">{t("madeFor")}</p>
        <div className="ba-marquee w-full">
          <div className="ba-marquee__track">
            {[0, 1].map((copy) => (
              <ul key={copy} className="ba-marquee__group" aria-hidden={copy === 1 ? "true" : undefined}>
                {industries.map((name) => (
                  <li
                    key={name}
                    className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-sm font-medium text-slate-200"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
