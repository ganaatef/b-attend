/** /print/payslip/[lineId] — printable payslip (web session). */
import { getLocale } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { canSeePayslip, loadPayslip } from "@/lib/print/payslip";
import { PayslipDocument } from "@/components/print/PayslipDocument";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("print");
  return { title: t("payslipTitle"), robots: { index: false } };
}

export default async function PrintPayslipPage({ params }: { params: Promise<{ lineId: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const slip = await loadPayslip((await params).lineId);
  if (!slip || !(await canSeePayslip(slip, { companyId: session.tenantId, userId: session.sub, role: session.role }))) return <NoAccess />;
  return <PayslipDocument slip={slip} locale={await getLocale()} />;
}
