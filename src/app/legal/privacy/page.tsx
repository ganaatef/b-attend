import type { Metadata } from "next";
import { PRIVACY } from "../content";
import { LegalPage, legalLocale } from "../LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PRIVACY[await legalLocale()].title };
}

export default async function PrivacyPage() {
  return <LegalPage document={PRIVACY[await legalLocale()]} />;
}
