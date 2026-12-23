/**
 * The salary payment file for a payroll run: who gets paid how much, grouped
 * by payment method (bank transfer by bank, mobile wallet, cash), ready to
 * hand to the bank or the accountant. Bank accounts are sensitive: callers
 * must check payroll permission before building it.
 */
import ExcelJS from "exceljs";

export interface PaymentRow {
  code: string;
  name: string;
  branch: string | null;
  method: string; // BANK_TRANSFER | WALLET | CASH | CHEQUE
  bankName: string | null;
  bankAccount: string | null;
  walletNumber: string | null;
  net: number;
}

type L = "ar" | "en";
const T = {
  ar: { bank: "تحويل بنكي", wallet: "محافظ إلكترونية", cash: "نقدًا وشيكات", missing: "بيانات ناقصة", summary: "الملخص", n: "م", code: "الكود", name: "الاسم", branch: "الفرع", bankName: "البنك", account: "رقم الحساب / IBAN", walletNo: "رقم المحفظة", method: "طريقة الدفع", net: "صافي الراتب", total: "الإجمالي", totalFor: "إجمالي", noBank: "بنك غير محدد", what: "الناقص", missingAccount: "لا يوجد رقم حساب", missingWallet: "لا يوجد رقم محفظة", count: "عدد الموظفين", amount: "المبلغ", CASH: "كاش", CHEQUE: "شيك", title: "ملف صرف الرواتب", company: "الشركة", period: "الشهر", status: "حالة المسير", generated: "تاريخ الإنشاء" },
  en: { bank: "Bank transfer", wallet: "Mobile wallets", cash: "Cash and cheques", missing: "Missing details", summary: "Summary", n: "#", code: "Code", name: "Name", branch: "Branch", bankName: "Bank", account: "Account no. / IBAN", walletNo: "Wallet number", method: "Method", net: "Net pay", total: "Total", totalFor: "Total", noBank: "Bank not set", what: "Missing", missingAccount: "No account number", missingWallet: "No wallet number", count: "Employees", amount: "Amount", CASH: "Cash", CHEQUE: "Cheque", title: "Salary payment file", company: "Company", period: "Month", status: "Run status", generated: "Generated" },
} as const;

function sheet(wb: ExcelJS.Workbook, name: string, locale: L, columns: Array<{ header: string; key: string; width: number; money?: boolean; text?: boolean }>) {
  const ws = wb.addWorksheet(name, { views: [{ rightToLeft: locale === "ar", state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  head.alignment = { vertical: "middle", horizontal: "center" };
  head.height = 24;
  columns.forEach((c, i) => {
    if (c.money) ws.getColumn(i + 1).numFmt = "#,##0";
    if (c.text) ws.getColumn(i + 1).numFmt = "@";
  });
  return ws;
}

function totalRow(ws: ExcelJS.Worksheet, labelCol: string, label: string, valueCol: string, value: number, fill = "FFE8EEF7") {
  const row = ws.addRow({ [labelCol]: label, [valueCol]: value });
  row.font = { bold: true };
  row.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } }; });
  return row;
}

export async function buildBankTransferFile(input: {
  locale: L;
  companyName: string;
  period: string;
  status: string;
  generatedAt: string;
  rows: PaymentRow[];
}): Promise<Buffer> {
  const t = T[input.locale];
  const wb = new ExcelJS.Workbook();
  wb.creator = "B-Attend";
  const paid = input.rows.filter((r) => r.net > 0);

  const missing: Array<PaymentRow & { what: string }> = [];
  const bank = paid.filter((r) => r.method === "BANK_TRANSFER" || (!["WALLET", "CASH", "CHEQUE"].includes(r.method)));
  const wallet = paid.filter((r) => r.method === "WALLET");
  const cash = paid.filter((r) => r.method === "CASH" || r.method === "CHEQUE");

  // Summary first, so the file opens on the totals.
  const sum = sheet(wb, t.summary, input.locale, [
    { header: t.method, key: "label", width: 30 },
    { header: t.count, key: "count", width: 14 },
    { header: t.amount, key: "amount", width: 18, money: true },
  ]);

  const bankOk = bank.filter((r) => r.bankAccount?.trim());
  for (const r of bank) if (!r.bankAccount?.trim()) missing.push({ ...r, what: t.missingAccount });
  const walletOk = wallet.filter((r) => r.walletNumber?.trim());
  for (const r of wallet) if (!r.walletNumber?.trim()) missing.push({ ...r, what: t.missingWallet });

  // Bank transfers, grouped by bank with a subtotal each.
  const wsBank = sheet(wb, t.bank, input.locale, [
    { header: t.n, key: "n", width: 6 },
    { header: t.code, key: "code", width: 14, text: true },
    { header: t.name, key: "name", width: 30 },
    { header: t.bankName, key: "bankName", width: 24 },
    { header: t.account, key: "account", width: 32, text: true },
    { header: t.net, key: "net", width: 16, money: true },
  ]);
  const byBank = new Map<string, PaymentRow[]>();
  for (const r of bankOk) {
    const key = r.bankName?.trim() || t.noBank;
    byBank.set(key, [...(byBank.get(key) ?? []), r]);
  }
  let n = 0;
  for (const [bankName, list] of [...byBank.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (const r of list.sort((a, b) => a.name.localeCompare(b.name))) {
      wsBank.addRow({ n: ++n, code: r.code, name: r.name, bankName, account: r.bankAccount!.replace(/\s+/g, ""), net: r.net });
    }
    totalRow(wsBank, "account", `${t.totalFor} ${bankName}`, "net", list.reduce((s, r) => s + r.net, 0), "FFF3F6FA");
  }
  const bankTotal = bankOk.reduce((s, r) => s + r.net, 0);
  totalRow(wsBank, "account", t.total, "net", bankTotal);

  const wsWallet = sheet(wb, t.wallet, input.locale, [
    { header: t.n, key: "n", width: 6 },
    { header: t.code, key: "code", width: 14, text: true },
    { header: t.name, key: "name", width: 30 },
    { header: t.walletNo, key: "wallet", width: 20, text: true },
    { header: t.net, key: "net", width: 16, money: true },
  ]);
  walletOk.forEach((r, i) => wsWallet.addRow({ n: i + 1, code: r.code, name: r.name, wallet: r.walletNumber, net: r.net }));
  const walletTotal = walletOk.reduce((s, r) => s + r.net, 0);
  totalRow(wsWallet, "wallet", t.total, "net", walletTotal);

  const wsCash = sheet(wb, t.cash, input.locale, [
    { header: t.n, key: "n", width: 6 },
    { header: t.code, key: "code", width: 14, text: true },
    { header: t.name, key: "name", width: 30 },
    { header: t.branch, key: "branch", width: 22 },
    { header: t.method, key: "method", width: 12 },
    { header: t.net, key: "net", width: 16, money: true },
  ]);
  cash.forEach((r, i) => wsCash.addRow({ n: i + 1, code: r.code, name: r.name, branch: r.branch ?? "", method: t[r.method as "CASH" | "CHEQUE"] ?? r.method, net: r.net }));
  const cashTotal = cash.reduce((s, r) => s + r.net, 0);
  totalRow(wsCash, "method", t.total, "net", cashTotal);

  if (missing.length) {
    const wsMissing = sheet(wb, t.missing, input.locale, [
      { header: t.code, key: "code", width: 14, text: true },
      { header: t.name, key: "name", width: 30 },
      { header: t.what, key: "what", width: 24 },
      { header: t.net, key: "net", width: 16, money: true },
    ]);
    missing.forEach((r) => wsMissing.addRow({ code: r.code, name: r.name, what: r.what, net: r.net }));
    wsMissing.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB45309" } };
  }

  // Header block on the summary sheet.
  sum.spliceRows(1, 0, [t.title], [t.company, input.companyName], [t.period, input.period], [t.status, input.status], [t.generated, input.generatedAt], []);
  sum.getRow(1).font = { bold: true, size: 14 };
  sum.getRow(7).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sum.getRow(7).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  sum.addRow({ label: t.bank, count: bankOk.length, amount: bankTotal });
  sum.addRow({ label: t.wallet, count: walletOk.length, amount: walletTotal });
  sum.addRow({ label: t.cash, count: cash.length, amount: cashTotal });
  if (missing.length) sum.addRow({ label: t.missing, count: missing.length, amount: missing.reduce((s, r) => s + r.net, 0) }).font = { bold: true, color: { argb: "FFB45309" } };
  totalRow(sum, "label", t.total, "amount", paid.reduce((s, r) => s + r.net, 0));
  sum.getColumn(3).numFmt = "#,##0";

  return Buffer.from(await wb.xlsx.writeBuffer());
}
