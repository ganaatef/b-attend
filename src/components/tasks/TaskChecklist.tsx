"use client";

import { useOptimistic, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CheckSquare, Square } from "lucide-react";
import { taskChecklistAction } from "@/app/(tenant)/tasks/actions";

type Item = { id: string; label: string; done: boolean };

/** Steps of a task; the assignee ticks them while the work is theirs. */
export function TaskChecklist({ taskId, items, editable }: { taskId: string; items: Item[]; editable: boolean }) {
  const t = useTranslations("tasks");
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(items, (current, change: { id: string; done: boolean }) => current.map((item) => (item.id === change.id ? { ...item, done: change.done } : item)));
  const done = shown.filter((item) => item.done).length;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-foreground">{t("checklistProgress", { done, total: shown.length })}</p>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${shown.length ? (done / shown.length) * 100 : 0}%` }} /></div>
      <ul className="space-y-1.5">
        {shown.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={!editable || pending}
              onClick={() => start(async () => { setShown({ id: item.id, done: !item.done }); await taskChecklistAction(taskId, item.id, !item.done); })}
              className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-start text-sm ${editable ? "hover:bg-muted/60" : "cursor-default"}`}
            >
              {item.done ? <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Square className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
              <span className={item.done ? "text-muted-foreground line-through" : "text-foreground"}>{item.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
