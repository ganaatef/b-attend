"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { settleAbsencesAction, type AbsenceInput } from "./actions";

type Day = { date: string; label: string };
type Choice = "LEAVE" | "DAY_OFF" | "UNEXCUSED" | "EXCUSED" | "MISSION" | "PRESENT";
const CHOICES: Choice[] = ["DAY_OFF", "LEAVE", "UNEXCUSED", "EXCUSED", "MISSION", "PRESENT"];

/** Pick the days, then say what they were. */
export function AbsenceDays({ employeeId, days, restDays, openDays, rest, initialDate, canConvertToLeave, leaveTypes }: {
  employeeId: string;
  days: Array<Day & { kind: string | null }>;
  restDays: Day[];
  /** Clocked in, never out. */
  openDays: Array<Day & { clockIn: string | null; waiting: boolean }>;
  initialDate?: string;
  canConvertToLeave: boolean;
  leaveTypes: Array<{id: string; name: string}>;
  rest: { limit: number; used: number; left: number; fixed: boolean };
}) {
  const t = useTranslations("absences");
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(initialDate && days.some(d=>d.date===initialDate) ? [initialDate] : []);
  const [leaveTypeId,setLeaveTypeId] = useState("");
  const [choice, setChoice] = useState<Choice | "">("");
  const [clockIn, setClockIn] = useState("09:00");
  const [clockOut, setClockOut] = useState("17:00");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const selected = picked.filter((d) => days.some((x) => x.date === d));
  const present = choice === "PRESENT" || choice === "MISSION";

  function send(dates: string[], input: AbsenceInput) {
    setMessage(null);
    start(async () => {
      try {
        const result = await settleAbsencesAction(employeeId, dates, input);
        if (!result.ok) { setMessage({ ok: false, text: t("notAllowedOrInvalid") }); return; }
        setPicked(result.results.filter(r=>!r.ok).map(r=>r.date));
        setMessage({ ok: result.failed.length === 0, text: [result.done ? t("done", { count: result.done }) : "", ...result.results.filter(r=>!r.ok).map(r=>`${r.date}: ${r.error ? t(`error_${r.error}`) : t("notAllowedOrInvalid")}`)].filter(Boolean).join("\n") });
      } catch {
        setMessage({ ok: false, text: t("decisionUnconfirmed") });
      } finally { router.refresh(); }
    });
  }
  function apply() {
    if (!choice) return;
    if (present) return reason.trim().length < 3 ? setMessage({ ok: false, text: t("reasonRequired") }) : send(selected, { mode: "PRESENT", clockIn, clockOut, reason, mission: choice === "MISSION" });
    if (choice === "LEAVE") return leaveTypeId ? send(selected, {mode:"LEAVE",leaveTypeId}) : setMessage({ok:false,text:t("chooseLeaveType")});
    send(selected, { mode: choice as "DAY_OFF" | "EXCUSED" | "UNEXCUSED" });
  }

  return (
    <div className="mt-1 space-y-4">
      <p className="text-sm text-muted-foreground">{t(rest.fixed ? "restFixed" : "restLeft", { used: rest.used, limit: rest.limit, left: rest.left })}</p>
      {days.length === 0 ? <p className="text-sm text-foreground">{t("allSettled")}</p> : (
        <fieldset disabled={pending} className="space-y-1">
          <label className="flex items-center gap-2 pb-1 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={selected.length === days.length} onChange={(e) => setPicked(e.target.checked ? days.map((d) => d.date) : [])} /> {t("selectAll")}</label>
          {days.map((d) => (
            <label id={`day-${d.date}`} key={d.date} className="scroll-mt-20 flex items-center gap-2 border-t border-border/60 py-2 text-sm">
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
              {CHOICES.map((c) => <option key={c} value={c} disabled={(c === "DAY_OFF" && rest.left === 0) || (c === "LEAVE" && (!canConvertToLeave || leaveTypes.length===0))}>{t(`choice_${c}`, { left: rest.left })}</option>)}
            </select>
          </div>
          {!canConvertToLeave ? <p className="text-xs text-muted-foreground">{t("noLeavePermission")}</p> : leaveTypes.length===0 ? <p className="text-xs text-muted-foreground">{t("noEligibleLeave")}</p> : null}
          {choice==="LEAVE" && <label className="block space-y-1 text-sm"><span>{t("chooseLeaveType")}</span><select value={leaveTypeId} onChange={e=>setLeaveTypeId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background"><option value="">{t("choose")}</option>{leaveTypes.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select></label>}
          {choice && <p className="text-xs text-muted-foreground">{t(`hint_${choice}`)}</p>}
          {present && (
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="absence-in">{t("clockIn")}</Label><Input id="absence-in" type="time" value={clockIn} onChange={(e) => setClockIn(e.target.value)} className="mt-1" /></div>
              <div><Label htmlFor="absence-out">{t("clockOut")}</Label><Input id="absence-out" type="time" value={clockOut} onChange={(e) => setClockOut(e.target.value)} className="mt-1" /></div>
              <div className="col-span-2"><Label htmlFor="absence-reason">{t(choice === "MISSION" ? "missionReason" : "reason")}</Label><Input id="absence-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="mt-1" /></div>
            </div>
          )}
          <Button onClick={apply} disabled={pending || !choice || (choice==="LEAVE" && !leaveTypeId)}>{pending ? t("saving") : t("save")}</Button>
        </div>
      )}
      {openDays.length > 0 && (
        <div className="border-t border-border pt-3">
          <h3 className="text-sm font-semibold text-foreground">{t("openTitle")}</h3>
          <p className="text-xs text-muted-foreground">{t("openHint")}</p>
          <ul className="divide-y divide-border/60">{openDays.map((d) => <OpenDay key={d.date} day={d} pending={pending} onSave={(out, why) => send([d.date], { mode: "CLOCK_OUT", clockOut: out, reason: why })} />)}</ul>
        </div>
      )}
      {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "whitespace-pre-line text-sm font-medium text-brand-success" : "whitespace-pre-line text-sm font-medium text-destructive"}>{message.text}</p>}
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
    <li id={`day-${day.date}`} className="scroll-mt-20 space-y-2 py-3 text-sm">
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
