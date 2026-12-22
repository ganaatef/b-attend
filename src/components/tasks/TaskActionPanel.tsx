"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, MessageSquare, Play, RotateCcw, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MultiFileField } from "@/components/forms/MultiFileField";
import { taskCommentAction, taskTransitionAction, type TaskFormState } from "@/app/(tenant)/tasks/actions";
import type { TaskAction } from "@/lib/tasks/workflow";

function ErrorLine({ state }: { state: TaskFormState }) {
  const t = useTranslations("tasks");
  if (!state || state.ok || !state.error) return null;
  const key = `error_${state.error}`;
  return <p role="alert" className="text-sm text-destructive">{t.has(key as never) ? t(key as never) : t("error_GENERIC")}</p>;
}

/** The buttons and forms for what this person may do on the task now. */
export function TaskActionPanel({ taskId, actions, canComment, requiresPhoto, checklistOpen, lastOutcome }: { taskId: string; actions: TaskAction[]; canComment: boolean; requiresPhoto?: boolean; checklistOpen?: number; lastOutcome?: string | null }) {
  const t = useTranslations("tasks");
  const [state, act, pending] = useActionState<TaskFormState, FormData>(taskTransitionAction, null);
  const [commentState, comment, commenting] = useActionState<TaskFormState, FormData>(taskCommentAction, null);
  const has = (action: TaskAction) => actions.includes(action);
  const reviewer = has("approve") || has("request_changes");

  return (
    <div className="space-y-4">
      {has("start") && (
        <form action={act}>
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="action" value="start" />
          <Button type="submit" disabled={pending} className="w-full sm:w-auto"><Play className="me-1.5 h-4 w-4" />{t("action_start")}</Button>
        </form>
      )}

      {has("submit") && (
        <form action={act} className="space-y-3 rounded-xl border border-border p-3">
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="action" value="submit" />
          <p className="text-sm font-semibold text-foreground">{t("reportTitle")}</p>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">{t("outcome")}</legend>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50/60 px-3 py-2.5 text-sm font-semibold text-emerald-900 has-[:checked]:ring-2 has-[:checked]:ring-emerald-500">
              <input type="radio" name="outcome" value="DONE" defaultChecked className="accent-emerald-600" />{t("outcome_DONE")}
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-orange-300 bg-orange-50/60 px-3 py-2.5 text-sm font-semibold text-orange-900 has-[:checked]:ring-2 has-[:checked]:ring-orange-500">
              <input type="radio" name="outcome" value="NOT_DONE" className="accent-orange-600" />{t("outcome_NOT_DONE")}
            </label>
          </fieldset>
          <div>
            <Label htmlFor={`note-${taskId}`}>{t("completionNote")}</Label>
            <Textarea id={`note-${taskId}`} name="comment" required maxLength={2000} rows={3} placeholder={t("completionNoteHint")} />
          </div>
          <MultiFileField id={`proof-${taskId}`} label={requiresPhoto ? t("proofRequiredLabel") : t("proofLabel")} hint={t("proofHint")} />
          {(checklistOpen ?? 0) > 0 && <p className="text-xs text-amber-700">{t("checklistOpenHint", { count: checklistOpen ?? 0 })}</p>}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto"><Send className="me-1.5 h-4 w-4" />{pending ? t("sending") : t("action_submit")}</Button>
        </form>
      )}

      {reviewer && (
        <form action={act} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
          <input type="hidden" name="taskId" value={taskId} />
          <p className="text-sm font-semibold text-foreground">{t("reviewTitle")}</p>
          {lastOutcome === "NOT_DONE" && <p className="rounded-md bg-orange-50 p-2 text-xs text-orange-900">{t("reviewNotDoneHint")}</p>}
          <div>
            <Label htmlFor={`review-${taskId}`}>{t("reviewComment")}</Label>
            <Textarea id={`review-${taskId}`} name="comment" maxLength={2000} rows={3} placeholder={t("reviewCommentHint")} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="action" value="approve" disabled={pending}><CheckCircle2 className="me-1.5 h-4 w-4" />{lastOutcome === "NOT_DONE" ? t("action_close_not_done") : t("action_approve")}</Button>
            <Button type="submit" name="action" value="request_changes" variant="outline" disabled={pending}><RotateCcw className="me-1.5 h-4 w-4" />{t("action_request_changes")}</Button>
          </div>
        </form>
      )}

      {has("cancel") && (
        <form action={act} onSubmit={(event) => { if (!confirm(t("cancelConfirm"))) event.preventDefault(); }}>
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="action" value="cancel" />
          <Button type="submit" variant="ghost" size="sm" disabled={pending} className="text-destructive"><XCircle className="me-1.5 h-4 w-4" />{t("action_cancel")}</Button>
        </form>
      )}
      <ErrorLine state={state} />

      {canComment && (
        <form action={comment} className="space-y-2" key={commentState?.ok ? Date.now() : "comment"}>
          <input type="hidden" name="taskId" value={taskId} />
          <Label htmlFor={`comment-${taskId}`}>{t("addComment")}</Label>
          <Textarea id={`comment-${taskId}`} name="comment" required maxLength={2000} rows={2} />
          <Button type="submit" variant="outline" size="sm" disabled={commenting}><MessageSquare className="me-1.5 h-4 w-4" />{t("postComment")}</Button>
          <ErrorLine state={commentState} />
        </form>
      )}
    </div>
  );
}
