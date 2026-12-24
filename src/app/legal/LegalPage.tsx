import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { dayKeyFromYmd, formatDayKey } from "@/lib/time/tenant-time";
import { LEGAL_UPDATED, type LegalDocument } from "./content";

export async function legalLocale() {
  return (await getLocale()) === "en" ? "en" : "ar";
}

export async function LegalPage({ document }: { document: LegalDocument }) {
  const t = await getTranslations("legalPages");
  const date = formatDayKey(dayKeyFromYmd(LEGAL_UPDATED), (await legalLocale()) === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <PublicLayout>
      <article className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{document.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{t("updated", { date })} {t("draft")}</p>
        <p className="mt-6 text-base text-slate-700">{document.intro}</p>
        {document.sections.map((section) => (
          <section key={section.title} className="mt-9">
            <h2 className="text-lg font-bold text-foreground">{section.title}</h2>
            {section.text ? <p className="mt-2 text-base text-slate-700">{section.text}</p> : null}
            {section.points ? (
              <ul className="mt-2 list-disc space-y-1.5 ps-5 text-base text-slate-700">
                {section.points.map((point) => <li key={point}>{point}</li>)}
              </ul>
            ) : null}
            {section.link ? <Link href={section.link.href} className="mt-2 inline-block font-semibold text-[#0b5cab] underline underline-offset-4">{section.link.label}</Link> : null}
          </section>
        ))}
      </article>
    </PublicLayout>
  );
}
