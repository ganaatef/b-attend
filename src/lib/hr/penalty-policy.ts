/**
 * The company's penalty policy (لائحة الجزاءات) for conduct and performance:
 * a list of violations and the penalty each time one is repeated. Lateness and
 * absence are counted by attendance-rules.ts instead.
 *
 * Limits from the Egyptian Labour Law 14/2025: at most five days of basic pay
 * for one violation and five days in one month (art. 143), one penalty per
 * violation (art. 140), a harsher penalty only when the same kind is repeated
 * within a year (art. 144), and never before hearing the employee (art. 141).
 */
import ExcelJS from "exceljs";

export const MAX_PENALTY_DAYS = 5;
export const REPEAT_WINDOW_DAYS = 365;
export const MAX_POLICY_ITEMS = 200;

export type PolicyItemInput = { category: string; title: string; steps: number[] };

/**
 * A suggested starting policy, inside the limits above. It is not an official
 * text: each company edits it, and one with ten workers or more files its own
 * with the labour office.
 */
export const SUGGESTED_POLICY: PolicyItemInput[] = [
  { category: "نظام العمل", title: "ترك مكان العمل أثناء الوردية بدون إذن", steps: [0, 0.25, 0.5, 1] },
  { category: "نظام العمل", title: "تسجيل حضور أو انصراف بدل زميل", steps: [1, 2, 3, 5] },
  { category: "نظام العمل", title: "النوم أثناء العمل", steps: [0, 0.5, 1, 2] },
  { category: "نظام العمل", title: "استخدام الموبايل أثناء العمل بشكل يعطّل الشغل", steps: [0, 0.25, 0.5, 1] },
  { category: "نظام العمل", title: "استقبال زوار شخصيين في مكان العمل بدون إذن", steps: [0, 0.25, 0.5, 1] },
  { category: "المظهر والنظافة", title: "عدم الالتزام بالزي أو المظهر المطلوب", steps: [0, 0.25, 0.5, 1] },
  { category: "المظهر والنظافة", title: "إهمال نظافة مكان العمل", steps: [0, 0.25, 0.5, 1] },
  { category: "أداء العمل", title: "عدم تنفيذ تعليمات العمل", steps: [0, 0.5, 1, 2] },
  { category: "أداء العمل", title: "إهمال أدى لتلف خامات أو معدات", steps: [0.5, 1, 2, 3] },
  { category: "أداء العمل", title: "سوء معاملة العملاء", steps: [0, 1, 2, 3] },
  { category: "السلامة", title: "مخالفة تعليمات السلامة أو عدم لبس أدوات الوقاية", steps: [0, 0.5, 1, 2] },
  { category: "السلامة", title: "التدخين في الأماكن الممنوعة", steps: [0.5, 1, 2, 3] },
  { category: "السلوك", title: "مشاجرة أو ألفاظ غير لائقة في مكان العمل", steps: [1, 2, 3, 5] },
  { category: "السلوك", title: "رفض التفتيش عند الخروج في الأماكن اللي بتطبّقه", steps: [0, 0.5, 1, 2] },
  { category: "الأمانة", title: "بيانات غير صحيحة في سجلات العمل", steps: [1, 2, 3, 5] },
];

const LABELS: Array<[number, string]> = [[0, "إنذار كتابي"], [0.25, "ربع يوم"], [0.5, "نصف يوم"], [1, "يوم"], [2, "يومين"], [3, "3 أيام"], [4, "4 أيام"], [5, "5 أيام"]];

export function penaltyLabel(days: number, arabic = true): string {
  if (arabic) return LABELS.find(([value]) => value === days)?.[1] ?? `${days} يوم`;
  if (days === 0) return "Written warning";
  return days === 0.25 ? "Quarter day" : days === 0.5 ? "Half day" : `${days} day${days === 1 ? "" : "s"}`;
}

/** Penalty for the Nth time: the last step repeats when the list runs out. */
export function stepFor(steps: number[], occurrence: number): number {
  if (steps.length === 0) return 0;
  return steps[Math.min(Math.max(1, occurrence), steps.length) - 1];
}

/** "نصف يوم", "0.5", "٣ أيام", "إنذار" → days; null when unreadable. */
export function parsePenaltyCell(raw: unknown): number | null | "empty" {
  if (raw === null || raw === undefined) return "empty";
  const text = String(raw).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace("٫", ".").trim();
  if (!text) return "empty";
  if (/إنذار|انذار|warning|لفت نظر/i.test(text)) return 0;
  if (/ربع|quarter/i.test(text)) return 0.25;
  if (/نصف|نص|half/i.test(text)) return 0.5;
  if (/يومين|يومان/.test(text)) return 2;
  const number = text.match(/\d+(\.\d+)?/);
  if (number) return Number(number[0]);
  return /^(يوم|day|one day)/i.test(text) ? 1 : null;
}

export type PolicyRowError = { row: number; code: "TITLE_MISSING" | "STEP_UNREADABLE" | "STEP_TOO_HIGH" | "STEPS_MISSING" | "DUPLICATE" };

export function validatePolicyItem(item: PolicyItemInput): PolicyRowError["code"] | null {
  if (!item.title.trim()) return "TITLE_MISSING";
  if (item.steps.length === 0) return "STEPS_MISSING";
  if (item.steps.some((s) => !Number.isFinite(s) || s < 0)) return "STEP_UNREADABLE";
  if (item.steps.some((s) => s > MAX_PENALTY_DAYS)) return "STEP_TOO_HIGH";
  return null;
}

const HEADERS = ["التصنيف", "المخالفة", "أول مرة", "تاني مرة", "تالت مرة", "رابع مرة"];

/** The policy as an Excel file to edit and upload again. */
export async function policyWorkbook(items: PolicyItemInput[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("لائحة الجزاءات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.addRow(HEADERS);
  for (const item of items) ws.addRow([item.category, item.title, ...[0, 1, 2, 3].map((i) => (item.steps[i] === undefined ? "" : penaltyLabel(item.steps[i])))]);
  ws.getColumn(1).width = 20;
  ws.getColumn(2).width = 52;
  for (const c of [3, 4, 5, 6]) ws.getColumn(c).width = 14;
  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  });
  const choices = `"${LABELS.map(([, label]) => label).join(",")}"`;
  for (let r = 2; r <= MAX_POLICY_ITEMS + 1; r++) for (const c of [3, 4, 5, 6]) ws.getCell(r, c).dataValidation = { type: "list", allowBlank: true, formulae: [choices] };
  const help = wb.addWorksheet("تعليمات", { views: [{ rightToLeft: true }] });
  help.getColumn(1).width = 100;
  for (const line of [
    "عدّل المخالفات والجزاءات في الصفحة الأولى، واحفظ الملف، وارفعه من صفحة لائحة الجزاءات.",
    "يُحتسب الجزاء بأيام من الأجر الأساسي. اختر من القائمة أو اكتب رقمًا.",
    "الحد الأقصى 5 أيام للمخالفة الواحدة، و5 أيام في الشهر (المادة 143 من قانون العمل 14 لسنة 2025).",
    "يُشدد الجزاء إذا تكرر نوع المخالفة نفسه خلال سنة (المادة 144).",
    "للتأخير والغياب صفحة مستقلة: الجزاءات والحوافز، ويُحتسبان من الحضور.",
    "هذه لائحة مقترحة للبداية وليست نصًا رسميًا. راجعها مع المحاسب أو المستشار القانوني، واعتمد لائحة شركتك من مكتب العمل.",
  ]) help.addRow([line]).getCell(1).alignment = { wrapText: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function parsePolicyWorkbook(bytes: ArrayBuffer): Promise<{ items: PolicyItemInput[]; errors: PolicyRowError[] } | null> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(bytes);
  } catch {
    return null;
  }
  const ws = wb.worksheets[0];
  if (!ws) return null;
  const items: PolicyItemInput[] = [];
  const errors: PolicyRowError[] = [];
  const seen = new Set<string>();
  for (let row = 2; row <= Math.min(ws.rowCount, MAX_POLICY_ITEMS + 1); row++) {
    const cells = [1, 2, 3, 4, 5, 6].map((c) => ws.getCell(row, c).text?.trim() ?? "");
    if (cells.every((c) => !c)) continue;
    const parsed = cells.slice(2).map(parsePenaltyCell);
    if (parsed.includes(null)) { errors.push({ row, code: "STEP_UNREADABLE" }); continue; }
    const item = { category: cells[0].slice(0, 60) || "عام", title: cells[1].slice(0, 160), steps: parsed.filter((s): s is number => typeof s === "number") };
    const code = validatePolicyItem(item) ?? (seen.has(item.title) ? "DUPLICATE" : null);
    if (code) { errors.push({ row, code }); continue; }
    seen.add(item.title);
    items.push(item);
  }
  return { items, errors };
}

/** Automatic penalties of a month, kept within five days' pay together with approved cases. */
export function capRulePenalties(amount: number, dayPay: number, caseDays: number): number {
  if (dayPay <= 0) return amount;
  return Math.min(amount, Math.round(Math.max(0, MAX_PENALTY_DAYS - caseDays) * dayPay));
}
