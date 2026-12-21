/**
 * Sick leave needs a medical certificate: the staff app must attach one, the
 * file is cleaned (photo re-encoded, metadata dropped) and only the employee
 * and the managers who approve their leave can open it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { GET as getRequests, POST as postRequest } from "@/app/api/mobile/requests/route";
import { GET as getAttachment } from "@/app/api/mobile/attachments/[id]/route";
import { GET as getInbox } from "@/app/api/mobile/manager/inbox/route";
import { createMobileSessionToken } from "@/lib/auth/session";

const db = new PrismaClient();
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId: string;
let createdTrialPlanId: string | null = null;
const tokens: Record<string, string> = {};
let sickId = "";
let annualId = "";

const auth = (who: string) => ({ authorization: `Bearer ${tokens[who]}` });
const form = (fields: Record<string, string>, file?: File) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (file) f.set("document", file);
  return f;
};
const post = (who: string, body: FormData | object) =>
  postRequest(new NextRequest("http://localhost/api/mobile/requests", {
    method: "POST",
    headers: body instanceof FormData ? auth(who) : { ...auth(who), "content-type": "application/json" },
    body: body instanceof FormData ? body : JSON.stringify(body),
  }));
const open = (who: string, id: string) =>
  getAttachment(new NextRequest(`http://localhost/api/mobile/attachments/${id}`, { headers: auth(who) }), { params: Promise.resolve({ id }) });

async function person(key: string, role: string, branchId: string) {
  const employeeId = (await db.employee.create({ data: { companyId, employeeCode: `${key}-${suffix}`, fullName: key, branchId, status: "ACTIVE" } })).id;
  const user = await db.user.create({ data: { companyId, name: key, email: `${key}-${suffix}@doc.test`, passwordHash: HASH, role: role as "EMPLOYEE", status: "ACTIVE", employeeId } });
  await db.employee.update({ where: { id: employeeId }, data: { userId: user.id } });
  tokens[key] = await createMobileSessionToken({ sub: user.id, kind: "tenant", role, tenantId: companyId, name: key, email: `${key}-${suffix}@doc.test` });
  return user.id;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "battend-test-secret-1234567890-abcdefgh");
  let plan = await db.plan.findUnique({ where: { slug: "trial" } });
  if (!plan) {
    plan = await db.plan.create({ data: { slug: "trial", name: "Trial", priceMonthly: 0, maxBranches: 5, maxEmployees: 50, isTrial: true, isActive: true } });
    createdTrialPlanId = plan.id;
  }
  companyId = (await db.tenant.create({ data: { name: "docs", slug: `docs-${suffix}`, ownerEmail: `o-${suffix}@doc.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", currentPeriodStart: new Date("2026-01-01"), currentPeriodEnd: new Date("2030-01-01") } });
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  const a = await db.branch.create({ data: { companyId, name: "A", code: `DA-${suffix}`, status: "ACTIVE" } });
  const b = await db.branch.create({ data: { companyId, name: "B", code: `DB-${suffix}`, status: "ACTIVE" } });
  await person("cook", "EMPLOYEE", a.id);
  await person("waiter", "EMPLOYEE", a.id);
  const managerA = await person("mgrA", "BRANCH_MANAGER", a.id);
  const managerB = await person("mgrB", "BRANCH_MANAGER", b.id);
  await db.branch.update({ where: { id: a.id }, data: { managerId: managerA } });
  await db.branch.update({ where: { id: b.id }, data: { managerId: managerB } });
  // Creates the default leave types for the company.
  const overview = await (await getRequests(new NextRequest("http://localhost/api/mobile/requests", { headers: auth("cook") }))).json();
  sickId = overview.leaveTypes.find((t: { code: string }) => t.code === "SICK").id;
  annualId = overview.leaveTypes.find((t: { code: string }) => t.code === "ANNUAL").id;
  expect(overview.leaveTypes.find((t: { code: string }) => t.code === "SICK").requiresDocument).toBe(true);
  expect(overview.leaveTypes.find((t: { code: string }) => t.code === "ANNUAL").requiresDocument).toBe(false);
});

afterAll(async () => {
  if (companyId) {
    await db.leaveRequest.deleteMany({ where: { companyId } });
    await db.fileAttachment.deleteMany({ where: { companyId } });
    for (const model of ["leaveBalance", "leaveType", "auditLog", "branch"] as const) {
      await (db[model] as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { companyId } });
    }
    await db.branch.updateMany({ where: { companyId }, data: { managerId: null } });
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

describe("sick leave medical certificate", () => {
  let photoAttachmentId = "";

  it("refuses sick leave without a document", async () => {
    const res = await post("cook", { leaveTypeId: sickId, startDate: "2027-02-01", endDate: "2027-02-02" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("DOCUMENT_REQUIRED");
    expect(await db.leaveRequest.count({ where: { companyId } })).toBe(0);
  });

  it("refuses a file that is not a photo or PDF", async () => {
    const fake = new File([new TextEncoder().encode("<script>alert(1)</script>")], "cert.jpg", { type: "image/jpeg" });
    const res = await post("cook", form({ leaveTypeId: sickId, startDate: "2027-02-01", endDate: "2027-02-02" }, fake));
    expect(res.status).toBe(415);
    expect((await res.json()).error).toBe("FILE_TYPE_NOT_ALLOWED");
  });

  it("accepts a photo, re-encodes it and drops its location metadata", async () => {
    const png = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#ffffff" } })
      .withMetadata({ exif: { IFD0: { Make: "PhoneCo" }, IFD3: { GPSLatitudeRef: "N" } } })
      .png().toBuffer();
    const res = await post("cook", form({ leaveTypeId: sickId, startDate: "2027-02-01", endDate: "2027-02-02" }, new File([new Uint8Array(png)], "شهادة.png", { type: "image/png" })));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.hasDocument).toBe(true);
    const lr = await db.leaveRequest.findUniqueOrThrow({ where: { id: body.id }, include: { attachment: true } });
    photoAttachmentId = lr.attachmentId!;
    expect(lr.attachment).toMatchObject({ mimeType: "image/jpeg", purpose: "LEAVE_EVIDENCE", fileName: "شهادة.jpg" });
    const meta = await sharp(Buffer.from(lr.attachment!.data)).metadata();
    expect(meta.width).toBe(2000);
    expect(meta.exif).toBeUndefined();
  });

  it("the employee and their branch manager can open it; colleagues and other managers cannot", async () => {
    const own = await open("cook", photoAttachmentId);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("image/jpeg");
    expect(own.headers.get("cache-control")).toContain("no-store");
    expect((await open("mgrA", photoAttachmentId)).status).toBe(200);
    expect((await open("waiter", photoAttachmentId)).status).toBe(404);
    expect((await open("mgrB", photoAttachmentId)).status).toBe(404);
  });

  it("shows the certificate in the branch manager's inbox", async () => {
    const inbox = await (await getInbox(new NextRequest("http://localhost/api/mobile/manager/inbox", { headers: auth("mgrA") }))).json();
    const leave = inbox.items.find((i: { kind: string }) => i.kind === "LEAVE");
    expect(leave.document).toEqual({ id: photoAttachmentId, mimeType: "image/jpeg" });
    expect(leave.leaveTypeAr).toBe("إجازة مرضية");
  });

  it("accepts a PDF, and a leave type without the rule still works without a file", async () => {
    const pdf = new File([new TextEncoder().encode("%PDF-1.4\n%%EOF\n")], "cert.pdf", { type: "application/pdf" });
    expect((await post("waiter", form({ leaveTypeId: sickId, startDate: "2027-03-01", endDate: "2027-03-01" }, pdf))).status).toBe(201);
    expect((await post("waiter", { leaveTypeId: annualId, startDate: "2027-04-01", endDate: "2027-04-01" })).status).toBe(201);
  });
});
