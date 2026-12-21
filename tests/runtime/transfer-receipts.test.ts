/**
 * Runtime tests — subscription payment by bank transfer: the owner uploads a
 * receipt, the billing team confirms it (invoice paid, subscription renewed,
 * one payment record) or rejects it (owner can upload again).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { submitReceiptAction } from "@/app/(tenant)/billing/receipt-actions";
import { confirmReceiptAction, rejectReceiptAction } from "@/app/admin/payments/receipt-actions";

const SECRET = "battend-transfer-receipt-runtime-secret-1234567890";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const db = new PrismaClient();
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

let planId: string;
let tenantId: string;
let ownerId: string;
let hrId: string;
let adminId: string;
let invoiceId: string;

async function actAs(payload: Record<string, unknown>) {
  const value = await new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({ get: vi.fn((n: string) => (n === "battend_session" ? { name: n, value } : undefined)), set: vi.fn(), delete: vi.fn() } as any);
}
const asOwner = () => actAs({ kind: "tenant", role: "COMPANY_OWNER", tenantId, sub: ownerId, name: "O", email: `o-${unique}@rcpt.test` });
const asHr = () => actAs({ kind: "tenant", role: "HR_ADMIN", tenantId, sub: hrId, name: "H", email: `h-${unique}@rcpt.test` });
const asAdmin = () => actAs({ kind: "platform", role: "BILLING_ADMIN", sub: adminId, name: "B", email: `b-${unique}@rcpt.test` });

function receiptForm(reference = "TRX-123") {
  const fd = new FormData();
  fd.set("invoiceId", invoiceId);
  fd.set("reference", reference);
  fd.set("document", new File([PNG], "receipt.png", { type: "image/png" }));
  return fd;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  planId = (await db.plan.create({ data: { slug: `rcpt-${unique}`, name: "Receipt Plan", priceMonthly: 500, priceAnnual: 5000, maxBranches: 2, maxEmployees: 20, isActive: true } })).id;
  tenantId = (await db.tenant.create({ data: { name: "Receipt Co", slug: `rcpt-${unique}`, ownerEmail: `o-${unique}@rcpt.test`, ownerName: "O", ownerPhone: "+201000000777", status: "SUSPENDED" } })).id;
  const sub = await db.subscription.create({ data: { tenantId, planId, status: "PAST_DUE", billingCycle: "MONTHLY", monthlyAmount: 500 } });
  ownerId = (await db.user.create({ data: { companyId: tenantId, email: `o-${unique}@rcpt.test`, passwordHash: HASH, name: "O", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  hrId = (await db.user.create({ data: { companyId: tenantId, email: `h-${unique}@rcpt.test`, passwordHash: HASH, name: "H", role: "HR_ADMIN", status: "ACTIVE" } })).id;
  adminId = (await db.platformUser.create({ data: { email: `b-${unique}@rcpt.test`, passwordHash: HASH, name: "B", role: "BILLING_ADMIN", status: "ACTIVE" } })).id;
  invoiceId = (await db.invoice.create({ data: { tenantId, subscriptionId: sub.id, planId, number: `INV-RCPT-${unique}`, subtotal: 500, total: 500, status: "ISSUED" } })).id;
});

afterAll(async () => {
  if (tenantId) {
    await db.payment.deleteMany({ where: { tenantId } });
    await db.fileAttachment.deleteMany({ where: { companyId: tenantId } });
    await db.invoice.deleteMany({ where: { tenantId } });
    await db.auditLog.deleteMany({ where: { companyId: tenantId } });
    await db.user.deleteMany({ where: { companyId: tenantId } });
    await db.subscription.deleteMany({ where: { tenantId } });
    await db.tenant.delete({ where: { id: tenantId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  if (adminId) {
    await db.platformAuditLog.deleteMany({ where: { actorId: adminId } });
    await db.platformUser.delete({ where: { id: adminId } });
  }
  await db.$disconnect();
});

describe("bank transfer receipts", () => {
  it("only the owner can upload, and a second upload waits for the first review", async () => {
    await asHr();
    expect((await submitReceiptAction(null, receiptForm()))?.ok).toBe(false);
    await asOwner();
    expect(await submitReceiptAction(null, receiptForm())).toEqual({ ok: true });
    expect(await submitReceiptAction(null, receiptForm("TRX-2"))).toEqual({ ok: false, code: "ALREADY_SUBMITTED" });
  });

  it("a rejected receipt lets the owner upload again", async () => {
    const pending = await db.payment.findFirstOrThrow({ where: { tenantId, status: "PENDING" } });
    await asAdmin();
    expect((await rejectReceiptAction(pending.id, "")).ok).toBe(false);
    expect((await rejectReceiptAction(pending.id, "المبلغ ناقص")).ok).toBe(true);
    expect((await db.payment.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe("FAILED");
    await asOwner();
    expect(await submitReceiptAction(null, receiptForm("TRX-3"))).toEqual({ ok: true });
  });

  it("confirming marks the invoice paid, renews, and keeps one confirmed payment", async () => {
    const pending = await db.payment.findFirstOrThrow({ where: { tenantId, status: "PENDING" } });
    await asAdmin();
    expect((await confirmReceiptAction(pending.id)).ok).toBe(true);
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(invoice.status).toBe("PAID");
    expect(await db.payment.count({ where: { tenantId, status: "CONFIRMED" } })).toBe(1);
    expect((await db.payment.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe("CONFIRMED");
    expect((await db.subscription.findUniqueOrThrow({ where: { tenantId } })).status).toBe("ACTIVE");
    expect((await db.tenant.findUniqueOrThrow({ where: { id: tenantId } })).status).toBe("ACTIVE");
    // Confirming again does nothing.
    expect((await confirmReceiptAction(pending.id)).ok).toBe(false);
  });
});
