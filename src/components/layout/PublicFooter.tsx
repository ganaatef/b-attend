/**
 * Public site footer — sticky at bottom via parent flex layout.
 * Dark ink surface with a soft glow, matching the hero.
 */
import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { getTranslations } from "next-intl/server";

const linkClass = "rounded text-slate-300 transition-colors hover:text-white";

export async function PublicFooter() {
  const t = await getTranslations("public");
  const year = new Date().getFullYear();
  return (
    <footer className="ba-ink relative isolate mt-auto overflow-hidden border-t border-white/10">
      <div
        aria-hidden="true"
        className="absolute -top-40 left-1/2 -z-10 h-80 w-[min(900px,140vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(30,136,229,0.28),transparent)]"
      />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2">
            <Logo className="h-8 w-8 rounded-lg ring-1 ring-white/15" />
            <span className="text-lg font-bold text-white">TeamLano</span>
          </div>
          <p className="mt-3 text-sm text-slate-300">{t("positioning")}</p>
          <p className="mt-2 text-sm font-semibold text-cyan-300">{t("tagline")}</p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t("product")}</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/features" className={linkClass}>{t("features")}</Link></li>
            <li><Link href="/pricing" className={linkClass}>{t("pricing")}</Link></li>
            <li><Link href="/request-demo" className={linkClass}>{t("requestDemo")}</Link></li>
            <li><Link href="/signup" className={linkClass}>{t("getStarted")}</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t("company")}</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/contact" className={linkClass}>{t("contact")}</Link></li>
            <li><Link href="/login" className={linkClass}>{t("login")}</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t("legal")}</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/legal/privacy" className={linkClass}>{t("privacyPolicy")}</Link></li>
            <li><Link href="/legal/terms" className={linkClass}>{t("termsOfService")}</Link></li>
            <li><Link href="/privacy" className={linkClass}>{t("dataRequests")}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-5 text-xs font-medium text-slate-400 sm:px-6 lg:px-8">
          {t("copyright", { year })}
        </div>
      </div>
    </footer>
  );
}
