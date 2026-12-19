/**
 * Page titles for the platform admin console, in the admin's language.
 * The root layout's template turns "Invoices" into "Invoices · B-Attend".
 */
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function adminPageMetadata(namespace: string, key = "title"): Promise<Metadata> {
  const t = await getTranslations(namespace);
  const tAdmin = await getTranslations("admin");
  return { title: `${t(key)} · ${tAdmin("consoleName")}` };
}
