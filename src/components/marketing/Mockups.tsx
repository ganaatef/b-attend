/**
 * App mockups built from plain HTML and CSS (no images): a phone showing the
 * clock-in screen and a live-attendance dashboard card. Server components;
 * every bit of motion is CSS and stops for reduced-motion visitors.
 * The people and numbers are illustrative and the scene says so.
 */
import { getTranslations } from "next-intl/server";
import { BadgeCheck, CheckCircle2, Fingerprint, MapPin, ShieldX, Sparkles } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Tilt } from "@/components/motion/Tilt";
import { cn } from "@/lib/utils";

type Css = React.CSSProperties;

export async function PhoneMock({ className }: { className?: string }) {
  const t = await getTranslations("landing");
  return (
    <div className={cn("ba-phone relative h-[476px] w-[232px] rounded-[2.75rem] p-[9px]", className)}>
      {/* side buttons */}
      <span className="absolute -start-[3px] top-24 h-10 w-[3px] rounded-s bg-slate-500" />
      <span className="absolute -start-[3px] top-36 h-14 w-[3px] rounded-s bg-slate-500" />
      <span className="absolute -end-[3px] top-28 h-16 w-[3px] rounded-e bg-slate-500" />

      <div className="relative h-full w-full overflow-hidden rounded-[2.2rem] bg-[#f5f8fd] text-[#0b2545]">
        <span className="absolute left-1/2 top-2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
        <div dir="ltr" className="flex items-center justify-between px-6 pt-2.5 text-[10px] font-semibold">
          <span>9:41</span>
          <span className="flex items-end gap-[2px]">
            <span className="h-1.5 w-[3px] rounded-sm bg-[#0b2545]" />
            <span className="h-2 w-[3px] rounded-sm bg-[#0b2545]" />
            <span className="h-2.5 w-[3px] rounded-sm bg-[#0b2545]" />
            <span className="ms-1 h-2.5 w-5 rounded-[3px] border border-[#0b2545] p-[1px]"><span className="block h-full w-3/4 rounded-[1px] bg-[#0b2545]" /></span>
          </span>
        </div>

        <div className="px-4 pt-5">
          <p className="text-[13px] font-bold leading-tight">{t("mockGreeting")}</p>
          <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#0b2545]/5 px-2 py-0.5 text-[10px] font-semibold text-[#0b2545]/80">
            <MapPin className="h-3 w-3" />
            {t("mockBranch")}
          </span>

          {/* map with the branch geofence */}
          <div className="ba-map relative mt-3 h-[148px] overflow-hidden rounded-2xl border border-[#0b2545]/10">
            <span className="absolute -left-6 top-12 h-3 w-[140%] -rotate-12 bg-white/90" />
            <span className="absolute -top-4 left-24 h-[140%] w-3 rotate-[20deg] bg-white/90" />
            <span className="absolute bottom-6 -left-4 h-2 w-[120%] rotate-6 bg-white/70" />
            <span className="absolute left-4 top-3 h-8 w-12 rounded-md bg-emerald-200/70" />
            <span className="absolute bottom-3 right-5 h-6 w-10 rounded-md bg-sky-200/80" />
            <div className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2">
              <span className="ba-pulse-ring absolute inset-0 rounded-full border-2 border-[#1e88e5]/50" />
              <span className="ba-pulse-ring absolute inset-0 rounded-full border-2 border-[#1e88e5]/40" style={{ "--d": "1.2s" } as Css} />
              <span className="absolute inset-3 rounded-full border-2 border-dashed border-[#1e88e5]/70 bg-[#1e88e5]/10" />
            </div>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[95%]">
              <div className="ba-bounce-pin flex flex-col items-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0b2545] text-white shadow-lg shadow-[#0b2545]/40">
                  <MapPin className="h-4 w-4" />
                </span>
                <span className="-mt-1 h-2 w-2 rotate-45 bg-[#0b2545]" />
              </div>
            </div>
            <span className="absolute left-[58%] top-[60%] h-3 w-3 rounded-full border-2 border-white bg-[#1e88e5] shadow" />
          </div>

          <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("mockInside")}
          </div>

          <div className="mt-3 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-medium text-[#0b2545]/60">{t("mockNow")}</p>
              <p dir="ltr" className="text-[30px] font-bold leading-none tracking-tight">8:57</p>
            </div>
            <span className="ba-blink mb-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <p className="mt-1 text-[10px] text-[#0b2545]/60">{t("mockShift")}</p>

          <div className="ba-btn-glow mt-3 flex h-11 items-center justify-center gap-2 rounded-2xl text-[13px] font-bold">
            <Fingerprint className="h-4 w-4" />
            {t("mockClockIn")}
          </div>
        </div>
        <span className="absolute bottom-1.5 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-[#0b2545]/80" />
      </div>
    </div>
  );
}

const BARS = [46, 62, 54, 78, 70, 88, 64];

export async function DashboardMock({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const t = await getTranslations("landing");
  const dark = tone === "dark";
  const people = [
    { name: t("mockEmployee1"), role: t("mockRole1"), time: "8:57", state: "ok" as const },
    { name: t("mockEmployee2"), role: t("mockRole2"), time: "9:12", state: "late" as const },
    { name: t("mockEmployee3"), role: t("mockRole3"), time: "8:49", state: "ok" as const },
  ];
  return (
    <div
      className={cn(
        "w-[300px] rounded-2xl p-4",
        dark ? "ba-glass-dark text-white" : "ba-surface text-foreground",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <Logo className="h-6 w-6" />
        <span className="text-[13px] font-bold">{t("liveAttendance")}</span>
        <span className={cn("ms-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold", dark ? "bg-emerald-400/15 text-emerald-300" : "bg-emerald-50 text-emerald-700")}>
          <span className="ba-blink h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {t("mockNow")}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: t("mockOnTime"), value: 42, color: dark ? "text-emerald-300" : "text-emerald-700" },
          { label: t("mockLate"), value: 3, color: dark ? "text-amber-300" : "text-amber-700" },
          { label: t("mockAbsent"), value: 1, color: dark ? "text-rose-300" : "text-rose-700" },
        ].map((s) => (
          <div key={s.label} className={cn("rounded-xl px-2 py-2", dark ? "bg-white/5 ring-1 ring-white/10" : "bg-muted/60")}>
            <p className={cn("text-[10px] font-medium", dark ? "text-slate-300" : "text-muted-foreground")}>{s.label}</p>
            <p className={cn("text-lg font-bold leading-tight", s.color)}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className={cn("mt-3 rounded-xl p-3", dark ? "bg-white/5 ring-1 ring-white/10" : "bg-muted/60")}>
        <p className={cn("text-[10px] font-medium", dark ? "text-slate-300" : "text-muted-foreground")}>{t("mockWeek")}</p>
        <div className="mt-2 flex h-16 items-end gap-1.5">
          {BARS.map((h, i) => (
            <span
              key={i}
              className="ba-grow-y flex-1 rounded-t-md bg-gradient-to-t from-[#1e88e5] to-[#22d3ee]"
              style={{ height: `${h}%`, "--d": `${300 + i * 70}ms` } as Css}
            />
          ))}
        </div>
      </div>

      <ul className="mt-3 space-y-1.5">
        {people.map((p) => (
          <li key={p.name} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5", dark ? "bg-white/[0.03]" : "bg-muted/40")}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1e88e5] to-[#2dd4bf] text-[10px] font-bold text-white">
              {p.name.charAt(0)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-semibold">{p.name}</span>
              <span className={cn("block text-[9.5px]", dark ? "text-slate-400" : "text-muted-foreground")}>{p.role}</span>
            </span>
            <span
              dir="ltr"
              className={cn(
                "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                p.state === "ok"
                  ? dark ? "bg-emerald-400/15 text-emerald-300" : "bg-emerald-50 text-emerald-700"
                  : dark ? "bg-amber-400/15 text-amber-300" : "bg-amber-50 text-amber-800",
              )}
            >
              {p.time}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chip({ icon: Icon, children, tone }: { icon: typeof MapPin; children: React.ReactNode; tone: "green" | "blue" | "rose" }) {
  const toneClass = {
    green: "bg-emerald-400/20 text-emerald-300",
    blue: "bg-sky-400/20 text-sky-300",
    rose: "bg-rose-400/20 text-rose-300",
  }[tone];
  return (
    <div className="ba-glass-dark flex items-center gap-2 whitespace-nowrap rounded-2xl py-2 pe-3.5 ps-2 text-[12px] font-semibold text-white">
      <span className={cn("flex h-7 w-7 items-center justify-center rounded-xl", toneClass)}>
        <Icon className="h-4 w-4" />
      </span>
      {children}
    </div>
  );
}

/**
 * The hero's 3D scene: a floating phone in front of a dashboard card, with
 * notification chips at different depths. Tilts with the mouse.
 */
export async function HeroScene() {
  const t = await getTranslations("landing");
  const layer = (z: number, extra?: Css): Css => ({ transform: `translateZ(${z}px)`, ...extra });
  return (
    <div className="relative mx-auto h-[330px] w-full max-w-[560px] sm:h-[450px] lg:h-[470px] xl:h-[560px]">
      <div className="absolute left-1/2 top-0 h-[560px] w-[540px] origin-top -translate-x-1/2 scale-[0.58] sm:scale-[0.8] lg:scale-[0.84] xl:scale-100">
        <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(30,136,229,0.55),rgba(34,211,238,0.18)_45%,transparent_70%)] blur-2xl" />
        <Tilt max={9} className="h-full w-full" innerClassName="h-full w-full">
          <div aria-hidden="true" className="ba-scene-rest relative h-full w-full">
            <div className="ba-preserve absolute start-0 top-[13%]" style={layer(-70)}>
              <div className="ba-float" style={{ "--float-dur": "9s", "--float-delay": "-2s" } as Css}>
                <DashboardMock />
              </div>
            </div>
            <div className="ba-preserve absolute end-[4%] top-[2%]" style={layer(40)}>
              <div className="ba-float" style={{ "--float-dur": "7s" } as Css}>
                <PhoneMock />
              </div>
            </div>
            <div className="absolute start-[16%] top-[2%]" style={layer(120)}>
              <div className="ba-float" style={{ "--float-dur": "6s", "--float-delay": "-1s" } as Css}>
                <Chip icon={ShieldX} tone="rose">{t("mockChipBlocked")}</Chip>
              </div>
            </div>
            <div className="absolute bottom-[14%] start-[2%]" style={layer(110)}>
              <div className="ba-float" style={{ "--float-dur": "8s", "--float-delay": "-3s" } as Css}>
                <Chip icon={BadgeCheck} tone="green">{t("mockChipIn")}</Chip>
              </div>
            </div>
            <div className="absolute bottom-[3%] end-0" style={layer(140)}>
              <div className="ba-float" style={{ "--float-dur": "7.5s", "--float-delay": "-4s" } as Css}>
                <Chip icon={Sparkles} tone="blue">{t("mockChipApproved")}</Chip>
              </div>
            </div>
          </div>
        </Tilt>
      </div>
    </div>
  );
}
