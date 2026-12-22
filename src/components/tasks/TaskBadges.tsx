import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const STATUS_CLASS: Record<string, string> = {
  ASSIGNED: "border-slate-300 bg-slate-50 text-slate-700",
  IN_PROGRESS: "border-sky-200 bg-sky-50 text-sky-800",
  SUBMITTED: "border-amber-200 bg-amber-50 text-amber-800",
  CHANGES_REQUESTED: "border-orange-200 bg-orange-50 text-orange-800",
  COMPLETED: "border-emerald-600/20 bg-emerald-50 text-emerald-800",
  NOT_COMPLETED: "border-orange-300 bg-orange-50 text-orange-900",
  CANCELLED: "border-border bg-muted text-muted-foreground",
};

const PRIORITY_CLASS: Record<string, string> = {
  LOW: "border-border bg-muted/50 text-muted-foreground",
  MEDIUM: "border-sky-200 bg-sky-50 text-sky-800",
  HIGH: "border-amber-300 bg-amber-50 text-amber-900",
  URGENT: "border-destructive/30 bg-destructive/10 text-destructive",
};

export function TaskStatusBadge({ status }: { status: string }) {
  const t = useTranslations("tasks");
  return <Badge variant="outline" className={`text-xs ${STATUS_CLASS[status] ?? ""}`}>{t(`status_${status}` as never)}</Badge>;
}

export function TaskPriorityBadge({ priority }: { priority: string }) {
  const t = useTranslations("tasks");
  return <Badge variant="outline" className={`text-xs ${PRIORITY_CLASS[priority] ?? ""}`}>{t(`priority_${priority}` as never)}</Badge>;
}

export function OverdueBadge() {
  const t = useTranslations("tasks");
  return <Badge variant="outline" className="border-destructive/30 bg-destructive/10 text-xs text-destructive">{t("overdue")}</Badge>;
}

export function OutcomeBadge({ outcome }: { outcome: string }) {
  const t = useTranslations("tasks");
  const done = outcome === "DONE";
  return <Badge variant="outline" className={`text-xs ${done ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "border-orange-200 bg-orange-50 text-orange-800"}`}>{t(`outcome_${done ? "DONE" : "NOT_DONE"}`)}</Badge>;
}
