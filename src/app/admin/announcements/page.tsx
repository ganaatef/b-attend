import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { Megaphone } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AnnouncementComposer } from "@/components/notifications/AnnouncementComposer";
import { PageHeader } from "@/components/app/PageHeader";
import { paidAnnouncementTenant } from "@/lib/notifications/announcements";

export const dynamic = "force-dynamic";

export default async function PlatformAnnouncementsPage() {
  const session = await getSession();
  if (session?.kind !== "platform") redirect("/login?next=/admin/announcements");
  if (session.role !== "SUPER_ADMIN") redirect("/admin");
  const locale = (await getLocale()) === "ar" ? "ar" : "en";
  const tenants = await db.tenant.findMany({
    where: { ...paidAnnouncementTenant, AND: [{ OR: [
      { subscription: { is: { currentPeriodEnd: null } } },
      { subscription: { is: { currentPeriodEnd: { gt: new Date() } } } },
    ] }] },
    select: { id: true, name: true, nameAr: true }, orderBy: { name: "asc" },
  });
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={locale === "ar" ? "إعلانات المنصة" : "Platform announcements"}
        description={locale === "ar" ? "ابعث إعلانًا لمُلّاك الشركات المشتركة ومسؤولي الموارد البشرية المخوّلين." : "Send an announcement to subscribed company owners and authorized HR administrators."}
        icon={Megaphone} />
      <AnnouncementComposer kind="platform" locale={locale} options={tenants.map(({ id, name, nameAr }) => ({ id, name: locale === "ar" ? nameAr ?? name : name }))} />
    </div>
  );
}
