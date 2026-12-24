import type { Metadata } from "next";
import { TERMS } from "../content";
import { LegalPage, legalLocale } from "../LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: TERMS[await legalLocale()].title };
}

export default async function TermsPage() {
  return <LegalPage document={TERMS[await legalLocale()]} />;
}
