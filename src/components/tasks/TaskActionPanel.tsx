"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, MessageSquare, Play, RotateCcw, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DocumentField } from "@/components/forms/DocumentField";
import { taskCommentAction, taskTransitionAction, type TaskFormState } from "@/app/(tenant)/tasks/actions";
import type { TaskAction } from "@/lib/tasks/workflow";

function ErrorLine({ state }: { state: TaskFormState }) {
  const t = useTranslations("tasks");
  if (!state || state.ok || !state.error) return null;
  const key = `error_${state.error}`;
  return <p role="alert" className="text-sm text-destructive">{t.has(key as never) ? t(key as never) : t("error_GENERIC")}</p>;
}

/** The buttons and forms for what this person may do on the task now. */
export function TaskActionPanel({ taskId, actions, canComment }: { taskId: string; actions: TaskAction[]; canComment: boolean }) {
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
          <div>
            <Label htmlFor={`note-${taskId}`}>{t("completionNote")}</Label>
            <Textarea id={`note-${taskId}`} name="comment" required maxLength={2000} rows={3} placeholder={t("completionNoteHint")} />
          </div>
          <DocumentField required={false} id={`proof-${taskId}`} hint={t("proofHint")} />
          <Button type="submit" disabled={pending} className="w-full sm:w-auto"><Send className="me-1.5 h-4 w-4" />{pending ? t("sending") : t("action_submit")}</Button>
        </form>
      )}

      {reviewer && (
        <form action={act} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
          <input type="hidden" name="taskId" value={taskId} />
          <p className="text-sm font-semibold text-foreground">{t("reviewTitle")}</p>
          <div>
            <Label htmlFor={`review-${taskId}`}>{t("reviewComment")}</Label>
            <Textarea id={`review-${taskId}`} name="comment" maxLength={2000} rows={3} placeholder={t("reviewCommentHint")} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="action" value="approve" disabled={pending}><CheckCircle2 className="me-1.5 h-4 w-4" />{t("action_approve")}</Button>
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
