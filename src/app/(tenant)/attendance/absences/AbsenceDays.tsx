"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { settleAbsencesAction, type AbsenceInput } from "./actions";

type Day = { date: string; label: string };
type Choice = "DAY_OFF" | "LEAVE" | "EXCUSED" | "UNEXCUSED" | "PRESENT" | "MISSION";

/** Pick the days, then say what they were. */
export function AbsenceDays({ employeeId, days, restDays, openDays, rest, leaveTypes }: {
  employeeId: string;
  days: Array<Day & { kind: string | null }>;
  restDays: Day[];
  /** Clocked in, never out. */
  openDays: Array<Day & { clockIn: string | null; waiting: boolean }>;
  rest: { limit: number; used: number; left: number; fixed: boolean };
  leaveTypes: Array<{ id: string; name: string }>;
}) {
  const t = useTranslations("absences");
  const [picked, setPicked] = useState<string[]>([]);
  const [choice, setChoice] = useState<Choice | "">("");
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [clockIn, setClockIn] = useState("09:00");
  const [clockOut, setClockOut] = useState("17:00");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const selected = picked.filter((d) => days.some((x) => x.date === d));
  const present = choice === "PRESENT" || choice === "MISSION";
  const choices: Choice[] = ["DAY_OFF", ...(leaveTypes.length ? ["LEAVE" as const] : []), "EXCUSED", "UNEXCUSED", "PRESENT", "MISSION"];

  function send(dates: string[], input: AbsenceInput) {
    setMessage(null);
    start(async () => {
      const result = await settleAbsencesAction(employeeId, dates, input).catch(() => ({ ok: false as const }));
      if (!result.ok) return setMessage({ ok: false, text: t("failed") });
      setPicked([]);
      setMessage({ ok: result.failed.length === 0, text: [result.done ? t("done", { count: result.done }) : "", ...result.failed.map((e) => t(`error_${e}`))].filter(Boolean).join(" ") });
    });
  }
  function apply() {
    if (!choice) return;
    if (choice === "LEAVE") return send(selected, { mode: "LEAVE", leaveTypeId });
    if (present) return reason.trim().length < 3 ? setMessage({ ok: false, text: t("reasonRequired") }) : send(selected, { mode: "PRESENT", clockIn, clockOut, reason, mission: choice === "MISSION" });
    send(selected, { mode: choice as "DAY_OFF" | "EXCUSED" | "UNEXCUSED" });
  }

  return (
    <div className="mt-1 space-y-4">
      <p className="text-sm text-muted-foreground">{t(rest.fixed ? "restFixed" : "restLeft", { used: rest.used, limit: rest.limit, left: rest.left })}</p>
      {days.length === 0 ? <p className="text-sm text-foreground">{t("allSettled")}</p> : (
        <fieldset disabled={pending} className="space-y-1">
          <label className="flex items-center gap-2 pb-1 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={selected.length === days.length} onChange={(e) => setPicked(e.target.checked ? days.map((d) => d.date) : [])} /> {t("selectAll")}</label>
          {days.map((d) => (
            <label key={d.date} className="flex items-center gap-2 border-t border-border/60 py-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={selected.includes(d.date)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.date] : p.filter((x) => x !== d.date)))} />
              <span className="flex-1 text-foreground">{d.label}</span>
              <span className="text-xs text-muted-foreground">{t(d.kind === "EXCUSED" ? "kind_EXCUSED" : d.kind === "UNEXCUSED" ? "kind_UNEXCUSED" : "kind_none")}</span>
            </label>
          ))}
        </fieldset>
      )}
      {selected.length > 0 && (
        <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
          <div>
            <Label htmlFor="absence-choice">{t("whatWas", { count: selected.length })}</Label>
            <select id="absence-choice" value={choice} onChange={(e) => setChoice(e.target.value as Choice)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="" disabled>{t("choose")}</option>
              {choices.map((c) => <option key={c} value={c} disabled={c === "DAY_OFF" && rest.left === 0}>{t(`choice_${c}`, { left: rest.left })}</option>)}
            </select>
          </div>
          {choice && <p className="text-xs text-muted-foreground">{t(`hint_${choice}`)}</p>}
          {choice === "LEAVE" && (
            <select aria-label={t("leaveType")} value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              {leaveTypes.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
          {present && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="absence-in">{t("clockIn")}</Label><Input id="absence-in" type="time" value={clockIn} onChange={(e) => setClockIn(e.target.value)} className="mt-1" /></div>
              <div><Label htmlFor="absence-out">{t("clockOut")}</Label><Input id="absence-out" type="time" value={clockOut} onChange={(e) => setClockOut(e.target.value)} className="mt-1" /></div>
              <div className="col-span-2"><Label htmlFor="absence-reason">{t(choice === "MISSION" ? "missionReason" : "reason")}</Label><Input id="absence-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="mt-1" /></div>
            </div>
          )}
          <Button onClick={apply} disabled={pending || !choice}>{pending ? t("saving") : t("save")}</Button>
        </div>
      )}
      {openDays.length > 0 && (
        <div className="border-t border-border pt-3">
          <h3 className="text-sm font-semibold text-foreground">{t("openTitle")}</h3>
          <p className="text-xs text-muted-foreground">{t("openHint")}</p>
          <ul className="divide-y divide-border/60">{openDays.map((d) => <OpenDay key={d.date} day={d} pending={pending} onSave={(out, why) => send([d.date], { mode: "CLOCK_OUT", clockOut: out, reason: why })} />)}</ul>
        </div>
      )}
      {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm font-medium text-brand-success" : "text-sm font-medium text-destructive"}>{message.text}</p>}
      {restDays.length > 0 && (
        <div className="border-t border-border pt-3">
          <h3 className="text-sm font-semibold text-foreground">{t("restGiven")}</h3>
          <ul>
            {restDays.map((d) => (
              <li key={d.date} className="flex items-center justify-between gap-3 py-1.5 text-sm"><span>{d.label}</span><Button variant="ghost" size="sm" disabled={pending} onClick={() => send([d.date], { mode: "UNDO_DAY_OFF" })}>{t("undo")}</Button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function OpenDay({ day, pending, onSave }: { day: Day & { clockIn: string | null; waiting: boolean }; pending: boolean; onSave: (clockOut: string, reason: string) => void }) {
  const t = useTranslations("absences");
  const [out, setOut] = useState("");
  const [why, setWhy] = useState("");
  return (
    <li className="space-y-2 py-3 text-sm">
      <p className="text-foreground">{day.label}{day.clockIn && <span className="text-muted-foreground"> ({t("cameAt", { time: day.clockIn })})</span>}</p>
      {day.waiting ? <Link href="/approvals" className="font-semibold text-[#1565c0] hover:underline">{t("openWaiting")}</Link> : (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); onSave(out, why); }}>
          <div><Label htmlFor={`out-${day.date}`}>{t("clockOut")}</Label><Input id={`out-${day.date}`} type="time" required value={out} onChange={(e) => setOut(e.target.value)} className="mt-1 w-32" /></div>
          <div className="min-w-40 flex-1"><Label htmlFor={`why-${day.date}`}>{t("reason")}</Label><Input id={`why-${day.date}`} required minLength={3} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} className="mt-1" /></div>
          <Button type="submit" disabled={pending}>{t("save")}</Button>
        </form>
      )}
    </li>
  );
}
