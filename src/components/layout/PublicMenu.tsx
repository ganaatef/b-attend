"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** The public site's links on phones, behind one button. */
export function PublicMenu({ label, links }: { label: string; links: { href: string; label: string }[] }) {
  const pathname = usePathname();
  // Remembering where it was opened closes it by itself on the next page.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const Icon = open ? X : Menu;
  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls="public-menu"
        onClick={() => setOpenOn(open ? null : pathname)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10"
      >
        <Icon className="h-6 w-6" />
      </button>
      {open ? (
        <nav id="public-menu" aria-label={label} className="absolute inset-x-0 top-full border-b border-white/10 bg-[#050d20] px-4 pb-5 pt-2 shadow-2xl">
          <ul className="divide-y divide-white/10">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} onClick={() => setOpenOn(null)} aria-current={pathname === link.href ? "page" : undefined} className="flex min-h-12 items-center text-base font-semibold text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4"><LanguageSwitcher tone="dark" /></div>
        </nav>
      ) : null}
    </div>
  );
}
