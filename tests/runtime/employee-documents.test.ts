/**
 * Employees upload their own documents (health certificate, ID…) from the
 * staff app; HR sees them for review. Files stay private to the employee and
 * the people who manage documents.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { GET as listDocs, POST as uploadDoc } from "@/app/api/mobile/documents/route";
import { serveAttachment } from "@/lib/files/serve-attachment";
import { createMobileSessionToken } from "@/lib/auth/session";

const db = new PrismaClient();
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId = "";
let createdTrialPlanId: string | null = null;
const tokens: Record<string, string> = {};
const users: Record<string, string> = {};
let missingDocId = "";

const auth = (who: string) => ({ authorization: `Bearer ${tokens[who]}` });
const pdf = () => new File([new TextEncoder().encode("%PDF-1.4\n%%EOF\n")], "health.pdf", { type: "application/pdf" });
const upload = (who: string, fields: Record<string, string>, file: File | null = pdf()) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (file) f.set("document", file);
  return uploadDoc(new NextRequest("http://localhost/api/mobile/documents", { method: "POST", headers: auth(who), body: f }));
};
const list = async (who: string) => (await listDocs(new NextRequest("http://localhost/api/mobile/documents", { headers: auth(who) }))).json();
const view = (who: string, role: string, id: string) =>
  serveAttachment(new NextRequest(`http://localhost/api/attachments/${id}`), { companyId, userId: users[who], role }, id);

async function person(key: string, role: string, branchId: string) {
  const employeeId = (await db.employee.create({ data: { companyId, employeeCode: `${key}-${suffix}`, fullName: key, branchId, status: "ACTIVE" } })).id;
  const user = await db.user.create({ data: { companyId, name: key, email: `${key}-${suffix}@ed.test`, passwordHash: HASH, role: role as "EMPLOYEE", status: "ACTIVE", employeeId } });
  await db.employee.update({ where: { id: employeeId }, data: { userId: user.id } });
  users[key] = user.id;
  tokens[key] = await createMobileSessionToken({ sub: user.id, kind: "tenant", role, tenantId: companyId, name: key, email: `${key}-${suffix}@ed.test` });
  return employeeId;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "battend-test-secret-1234567890-abcdefgh");
  let plan = await db.plan.findUnique({ where: { slug: "trial" } });
  if (!plan) {
    plan = await db.plan.create({ data: { slug: "trial", name: "Trial", priceMonthly: 0, maxBranches: 5, maxEmployees: 50, isTrial: true, isActive: true } });
    createdTrialPlanId = plan.id;
  }
  companyId = (await db.tenant.create({ data: { name: "ed", slug: `ed-${suffix}`, ownerEmail: `o-${suffix}@ed.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", currentPeriodStart: new Date("2026-01-01"), currentPeriodEnd: new Date("2030-01-01") } });
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  const a = await db.branch.create({ data: { companyId, name: "A", code: `EA-${suffix}`, status: "ACTIVE" } });
  const cook = await person("cook", "EMPLOYEE", a.id);
  await person("waiter", "EMPLOYEE", a.id);
  users.owner = (await db.user.create({ data: { companyId, name: "Owner", email: `owner-${suffix}@ed.test`, passwordHash: HASH, role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  missingDocId = (await db.employeeDocument.create({ data: { companyId, employeeId: cook, documentType: "NATIONAL_ID", status: "MISSING" } })).id;
});

afterAll(async () => {
  if (companyId) {
    await db.employeeDocument.deleteMany({ where: { companyId } });
    await db.fileAttachment.deleteMany({ where: { companyId } });
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
    await db.subscription.deleteMany({ where: { tenantId: companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  if (createdTrialPlanId) await db.plan.delete({ where: { id: createdTrialPlanId } });
  await db.$disconnect();
});

describe("employee documents from the staff app", () => {
  let healthFileId = "";

  it("an employee uploads a new health certificate; it waits for HR review", async () => {
    const res = await upload("cook", { documentType: "HEALTH_CERTIFICATE", expiryDate: "2027-06-30" });
    expect(res.status).toBe(201);
    const mine = await list("cook");
    const health = mine.documents.find((d: { type: string }) => d.type === "HEALTH_CERTIFICATE");
    expect(health).toMatchObject({ status: "PENDING_REVIEW", expiryDate: "2027-06-30", canUpload: true, file: { mimeType: "application/pdf" } });
    healthFileId = health.file.id;
  });

  it("uploads onto a document HR marked missing, replacing nothing else", async () => {
    const res = await upload("cook", { documentId: missingDocId, documentNumber: "29901011234567" });
    expect(res.status).toBe(200);
    const doc = await db.employeeDocument.findUniqueOrThrow({ where: { id: missingDocId } });
    expect(doc).toMatchObject({ status: "PENDING_REVIEW", documentNumber: "29901011234567" });
    expect(doc.attachmentId).not.toBeNull();
  });

  it("refuses another employee's document, an accepted one, and a missing file", async () => {
    expect((await upload("waiter", { documentId: missingDocId })).status).toBe(404);
    await db.employeeDocument.update({ where: { id: missingDocId }, data: { status: "VALID" } });
    expect((await upload("cook", { documentId: missingDocId })).status).toBe(409);
    expect((await upload("cook", { documentType: "PASSPORT" }, null)).status).toBe(400);
  });

  it("the employee and the owner can open the file; a colleague cannot", async () => {
    expect((await view("cook", "EMPLOYEE", healthFileId)).status).toBe(200);
    expect((await view("owner", "COMPANY_OWNER", healthFileId)).status).toBe(200);
    expect((await view("waiter", "EMPLOYEE", healthFileId)).status).toBe(404);
  });
});
