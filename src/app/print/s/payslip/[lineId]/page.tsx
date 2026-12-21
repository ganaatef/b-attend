/**
 * /print/s/payslip/[lineId]?t=… — the employee's own payslip opened from the
 * staff app in the phone's browser (no web session). The link is signed and
 * valid for 10 minutes.
 */
import { getTranslations } from "next-intl/server";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { loadPayslip, releasedToEmployee } from "@/lib/print/payslip";
import { verifyPrintToken } from "@/lib/print/signed-link";
import { PayslipDocument } from "@/components/print/PayslipDocument";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("print");
  return { title: t("payslipTitle"), robots: { index: false } };
}

export default async function SignedPayslipPage({ params, searchParams }: { params: Promise<{ lineId: string }>; searchParams: Promise<{ t?: string; lang?: string }> }) {
  const { lineId } = await params;
  const { t, lang } = await searchParams;
  if (!verifyPrintToken("payslip", lineId, t)) return <NoAccess />;
  const slip = await loadPayslip(lineId);
  if (!slip || !releasedToEmployee(slip)) return <NoAccess />;
  return <PayslipDocument slip={slip} locale={lang === "en" ? "en" : "ar"} />;
}
