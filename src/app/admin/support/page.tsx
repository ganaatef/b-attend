/** /admin/support */
import Link from "next/link";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { LifeBuoy } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { displayTicketStatus } from "@/lib/locale-display";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { PageHeader } from "@/components/app/PageHeader";
import { LifeBuoy as PageIcon } from "lucide-react";

export async function generateMetadata() {
  return adminPageMetadata("adminSupport");
}

export const dynamic = "force-dynamic";

export default async function AdminSupportPage() {
  const t = await getTranslations("adminSupport");
  const locale = await getLocale();

  const tickets = await db.supportTicket.findMany({ include: { tenant: true, _count: { select: { messages: true } } }, orderBy: { createdAt: "desc" } });
  const statusFilters = ["ALL", "OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"];

  const statusLabels: Record<string, string> = {
    ALL: "ALL",
    OPEN: displayTicketStatus("OPEN", locale),
    IN_PROGRESS: displayTicketStatus("IN_PROGRESS", locale),
    WAITING_CUSTOMER: displayTicketStatus("WAITING_CUSTOMER", locale),
    RESOLVED: displayTicketStatus("RESOLVED", locale),
    CLOSED: displayTicketStatus("CLOSED", locale),
  };

  const statusBadgeLabels: Record<string, string> = { ...statusLabels };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("supportTickets")}
        description={t("ticketCount", { count: tickets.length })}
        icon={PageIcon}
      />
      <div className="flex flex-wrap gap-1.5">
        {statusFilters.map((s) => (
          <Link key={s} href={s === "ALL" ? "/admin/support" : `/admin/support?status=${s}`} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted">{statusLabels[s]}</Link>
        ))}
      </div>
      <Card className="border-border">
        {tickets.length === 0 ? <EmptyState title={t("noTickets")} icon={LifeBuoy} /> : (
          <div className="divide-y divide-border/60">
            {tickets.map((ticket) => (
              <Link key={ticket.id} href={`/admin/support/${ticket.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/30">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{ticket.subject}</p>
                  <p className="text-xs text-muted-foreground">{ticket.tenant?.name ?? ticket.createdByEmail} · {ticket._count.messages} {t("messages")}</p>
                </div>
                <Badge variant="outline" className="text-xs">{statusBadgeLabels[ticket.status]}</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
