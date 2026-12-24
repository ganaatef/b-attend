/**
 * Public site top navigation — shown on marketing pages.
 * On phones the links sit behind one menu button.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { getTranslations } from "next-intl/server";
import { PublicMenu } from "./PublicMenu";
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
    <header className="ba-ink sticky top-0 z-40 w-full border-b border-white/10 bg-[#050d20] [background-image:none]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2 rounded-lg" aria-label="TeamLano">
          <span className="relative">
            <span aria-hidden="true" className="absolute -inset-1 rounded-xl bg-[#1e88e5]/40 opacity-0 blur-md transition-opacity group-hover:opacity-100" />
            <Logo className="relative h-8 w-8 rounded-lg ring-1 ring-white/15" />
          </span>
          <span className="text-lg font-bold tracking-tight text-white">TeamLano</span>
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
          <div className="hidden md:block"><LanguageSwitcher tone="dark" /></div>
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 md:inline-flex"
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
          <PublicMenu label={t("menuLabel")} links={[...links, { href: "/login", label: t("login") }]} />
        </div>
      </div>

    </header>
  );
}
