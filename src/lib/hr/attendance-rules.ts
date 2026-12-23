/**
 * Company penalty and incentive rules (لائحة الجزاءات والحوافز) that payroll
 * applies by itself from attendance.
 *
 * Each rule watches one thing (late, early leave, absence, missing clock-out,
 * or a month with perfect attendance) and, for penalties, applies from the
 * Nth time it happens in the month (e.g. late 15–30 min: 1st time a warning,
 * 2nd a quarter day, 3rd+ half a day). An amount is a fraction of the
 * employee's day pay or a fixed amount; zero means a recorded warning only.
 *
 * Nothing is retroactive: a rule only counts days on or after its
 * effectiveFrom (the moment it was turned on), and a perfect-attendance
 * incentive only for a month that starts after that moment. Companies with no
 * active rules keep today's payroll exactly.
 */

export type AttendanceRuleKind = "PENALTY" | "INCENTIVE";
export type AttendanceRuleTrigger = "LATE" | "EARLY_LEAVE" | "ABSENT" | "MISSING_CLOCK_OUT" | "PERFECT_ATTENDANCE";
export type AttendanceRuleAmountType = "DAY_FRACTION" | "FIXED";

export interface AttendanceRuleDef {
  id: string;
  kind: AttendanceRuleKind;
  trigger: AttendanceRuleTrigger;
  /** LATE / EARLY_LEAVE: minutes band [minMinutes, maxMinutes]. PERFECT_ATTENDANCE: late grace. */
  minMinutes: number;
  maxMinutes: number | null;
  /** Applies from the Nth matching day of the month up to toOccurrence (inclusive, null = no end). */
  fromOccurrence: number;
  toOccurrence: number | null;
  amountType: AttendanceRuleAmountType;
  /** DAY_FRACTION: e.g. 0.25 = quarter day. FIXED: currency amount. 0 = warning only. */
  value: number;
  /** Day key (UTC midnight of the tenant date) of the first day the rule counts. */
  effectiveFrom: Date;
  active: boolean;
}

export interface RuleDay {
  date: Date;
  status: string;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  actualClockIn: Date | null;
  actualClockOut: Date | null;
  absenceKind?: string | null;
}

export interface RuleHit {
  ruleId: string;
  kind: AttendanceRuleKind;
  trigger: AttendanceRuleTrigger;
  date: Date | null;
  occurrence: number;
  amount: number;
  warningOnly: boolean;
  minutes: number;
}

export interface RuleOutcome {
  hits: RuleHit[];
  deductions: number;
  incentives: number;
  warnings: number;
}

const ABSENT = new Set(["ABSENT"]);
const WORKED_OFF = new Set(["OFF", "LEAVE", "HOLIDAY"]);

function dayMatches(rule: AttendanceRuleDef, day: RuleDay): { match: boolean; minutes: number } {
  const inBand = (minutes: number) => minutes > 0 && minutes >= rule.minMinutes && (rule.maxMinutes === null || minutes <= rule.maxMinutes);
  switch (rule.trigger) {
    case "LATE":
      return { match: inBand(day.lateMinutes), minutes: day.lateMinutes };
    case "EARLY_LEAVE":
      return { match: inBand(day.earlyLeaveMinutes), minutes: day.earlyLeaveMinutes };
    case "ABSENT":
      // With permission: the day itself is deducted, the penalty is not.
      return { match: ABSENT.has(day.status) && day.absenceKind !== "EXCUSED", minutes: 0 };
    case "MISSING_CLOCK_OUT":
      return { match: day.status === "MISSING_CLOCK_OUT" || (Boolean(day.actualClockIn) && !day.actualClockOut && !WORKED_OFF.has(day.status)), minutes: 0 };
    default:
      return { match: false, minutes: 0 };
  }
}

export function ruleAmount(rule: Pick<AttendanceRuleDef, "amountType" | "value">, dayPay: number): number {
  if (rule.value <= 0) return 0;
  return Math.round(rule.amountType === "DAY_FRACTION" ? rule.value * dayPay : rule.value);
}

/**
 * Applies the rules to one employee's month. `days` are that month's
 * attendance days; `monthStart` is the first day key of the month.
 */
export function evaluateAttendanceRules(params: {
  rules: AttendanceRuleDef[];
  days: RuleDay[];
  dayPay: number;
  monthStart: Date;
}): RuleOutcome {
  const days = [...params.days].sort((a, b) => a.date.getTime() - b.date.getTime());
  const hits: RuleHit[] = [];
  for (const rule of params.rules) {
    if (!rule.active) continue;
    if (rule.trigger === "PERFECT_ATTENDANCE") {
      // Whole month under the rule, at least one worked day, no absence or
      // lateness past the grace, no missing clock-out.
      if (rule.effectiveFrom.getTime() > params.monthStart.getTime()) continue;
      const worked = days.some((d) => d.actualClockIn && !WORKED_OFF.has(d.status));
      const spoiled = days.some(
        (d) => ABSENT.has(d.status) || d.lateMinutes > rule.minMinutes || d.status === "MISSING_CLOCK_OUT",
      );
      if (worked && !spoiled) {
        hits.push({ ruleId: rule.id, kind: rule.kind, trigger: rule.trigger, date: null, occurrence: 1, amount: ruleAmount(rule, params.dayPay), warningOnly: rule.value <= 0, minutes: 0 });
      }
      continue;
    }
    let occurrence = 0;
    for (const day of days) {
      if (day.date.getTime() < rule.effectiveFrom.getTime()) continue;
      const { match, minutes } = dayMatches(rule, day);
      if (!match) continue;
      occurrence++;
      if (occurrence < rule.fromOccurrence) continue;
      if (rule.toOccurrence !== null && occurrence > rule.toOccurrence) continue;
      hits.push({
        ruleId: rule.id,
        kind: rule.kind,
        trigger: rule.trigger,
        date: day.date,
        occurrence,
        amount: ruleAmount(rule, params.dayPay),
        warningOnly: rule.value <= 0,
        minutes,
      });
    }
  }
  let deductions = 0;
  let incentives = 0;
  let warnings = 0;
  for (const hit of hits) {
    if (hit.kind === "PENALTY") {
      deductions += hit.amount;
      if (hit.warningOnly) warnings++;
    } else {
      incentives += hit.amount;
    }
  }
  return { hits, deductions, incentives, warnings };
}

/** Day pay the fractions use: monthly ÷ 30, the daily rate, or 8 hours. */
export function dayPayFor(profile: { salaryType: string; baseSalary: number; dailyRate?: number | null; hourlyRate?: number | null }): number {
  switch (profile.salaryType) {
    case "DAILY":
      return profile.dailyRate ?? profile.baseSalary / 30;
    case "HOURLY":
      return (profile.hourlyRate ?? profile.baseSalary / 30 / 8) * 8;
    default:
      return profile.baseSalary / 30;
  }
}

/**
 * A common starting set for Egyptian companies, created switched OFF so HR
 * reviews it against the company's approved regulations before turning it on.
 */
export const EGYPT_TEMPLATE: Array<Omit<AttendanceRuleDef, "id" | "effectiveFrom" | "active">> = [
  { kind: "PENALTY", trigger: "LATE", minMinutes: 15, maxMinutes: 30, fromOccurrence: 1, toOccurrence: 1, amountType: "DAY_FRACTION", value: 0 },
  { kind: "PENALTY", trigger: "LATE", minMinutes: 15, maxMinutes: 30, fromOccurrence: 2, toOccurrence: 2, amountType: "DAY_FRACTION", value: 0.25 },
  { kind: "PENALTY", trigger: "LATE", minMinutes: 15, maxMinutes: 30, fromOccurrence: 3, toOccurrence: null, amountType: "DAY_FRACTION", value: 0.5 },
  { kind: "PENALTY", trigger: "LATE", minMinutes: 31, maxMinutes: 60, fromOccurrence: 1, toOccurrence: 1, amountType: "DAY_FRACTION", value: 0.25 },
  { kind: "PENALTY", trigger: "LATE", minMinutes: 31, maxMinutes: 60, fromOccurrence: 2, toOccurrence: null, amountType: "DAY_FRACTION", value: 0.5 },
  { kind: "PENALTY", trigger: "LATE", minMinutes: 61, maxMinutes: null, fromOccurrence: 1, toOccurrence: null, amountType: "DAY_FRACTION", value: 1 },
  { kind: "PENALTY", trigger: "ABSENT", minMinutes: 0, maxMinutes: null, fromOccurrence: 1, toOccurrence: null, amountType: "DAY_FRACTION", value: 1 },
  { kind: "PENALTY", trigger: "MISSING_CLOCK_OUT", minMinutes: 0, maxMinutes: null, fromOccurrence: 2, toOccurrence: null, amountType: "DAY_FRACTION", value: 0.25 },
  { kind: "INCENTIVE", trigger: "PERFECT_ATTENDANCE", minMinutes: 5, maxMinutes: null, fromOccurrence: 1, toOccurrence: 1, amountType: "DAY_FRACTION", value: 1 },
];
