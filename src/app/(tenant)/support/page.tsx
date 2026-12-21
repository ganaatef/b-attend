/** /support — customer support tickets list + new ticket form */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { TicketForm } from "./TicketForm";
import { LifeBuoy } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { displayTicketStatus, dateLocale } from "@/lib/locale-display";
import { getLocaleCode } from "@/lib/locale";
import { PageHeader } from "@/components/app/PageHeader";
import { LifeBuoy as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const session = await getSessionAllowInactive();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("support");
  const locale = await getLocaleCode();
  const tickets = await db.supportTicket.findMany({
    where: { companyId: session.tenantId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { messages: true } } },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("newTicketCard")}</CardTitle></CardHeader>
        <CardContent><TicketForm /></CardContent>
      </Card>
      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("yourTickets", { count: tickets.length })}</CardTitle></CardHeader>
        <CardContent>
          {tickets.length === 0 ? <EmptyState title={t("noTicketsYet")} icon={LifeBuoy} /> : (
            <div className="divide-y divide-border/60">
              {tickets.map((ticket) => (
                <Link key={ticket.id} href={`/support/${ticket.id}`} className="flex items-center justify-between py-3 hover:bg-muted/30">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{ticket.subject}</p>
                    <p className="text-xs text-muted-foreground">{ticket.category ?? t("uncategorized")} · {ticket._count.messages} {t("messagesCount")} · {new Date(ticket.createdAt).toLocaleDateString(dateLocale(locale))}</p>
                  </div>
                  <Badge variant="outline" className="text-xs">{displayTicketStatus(ticket.status, locale)}</Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
