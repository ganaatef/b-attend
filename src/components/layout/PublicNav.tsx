/**
 * Public site top navigation — shown on marketing pages.
 * A dark glass bar that sits well on the dark hero and on light sections.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "./LanguageSwitcher";

export async function PublicNav() {
  const t = await getTranslations("public");
  const links = [
    { href: "/features", label: t("features") },
    { href: "/pricing", label: t("pricing") },
    { href: "/contact", label: t("contact") },
    { href: "/request-demo", label: t("requestDemo") },
  ];

  return (
    <header className="ba-ink sticky top-0 z-40 w-full border-b border-white/10 bg-[#050d20]/80 [background-image:none] backdrop-blur-xl supports-[backdrop-filter]:bg-[#050d20]/65">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2 rounded-lg" aria-label="TeamLano">
          <span className="relative">
            <span aria-hidden="true" className="absolute -inset-1 rounded-xl bg-[#1e88e5]/40 opacity-0 blur-md transition-opacity group-hover:opacity-100" />
            <Logo className="relative h-8 w-8 rounded-lg ring-1 ring-white/15" />
          </span>
          <span className="text-lg font-bold tracking-tight text-white max-[379px]:hidden">TeamLano</span>
        </Link>

        <nav aria-label={t("menuLabel")} className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher tone="dark" />
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 sm:inline-flex"
          >
            {t("login")}
          </Link>
          <Link
            href="/signup"
            className="ba-btn-glow inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold"
          >
            {t("getStarted")}
            <ArrowRight className="hidden h-4 w-4 rtl:rotate-180 sm:block" />
          </Link>
        </div>
      </div>

      {/* Mobile nav row */}
      <nav aria-label={t("menuLabel")} className="flex items-center gap-1 overflow-x-auto border-t border-white/10 px-4 py-2 md:hidden">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
          >
            {l.label}
          </Link>
        ))}
        <Link
          href="/login"
          className="ms-auto whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
        >
          {t("login")}
        </Link>
      </nav>
    </header>
  );
}
