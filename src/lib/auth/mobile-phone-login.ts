import "server-only";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { checkStrictRateLimit, reserveStrictCooldown } from "@/lib/rate-limit";
import { requireActiveSubscription } from "./tenant";
import { createMobileSessionToken } from "./session";
import { confirmEmployeeCode, sendEmployeeCode, SmsProviderUnavailable } from "./mobile-sms-provider";

export const RETRY_SECONDS = 45;
const VERIFICATION_MS = 5 * 60_000;
const SELECTION_MS = 2 * 60_000;
const MAX_CHECKS = 5;

export class PhoneLoginError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
const unavailable = () => new PhoneLoginError("PHONE_UNAVAILABLE", 503);
const invalid = () => new PhoneLoginError("PHONE_CODE_INVALID", 400);
const expired = () => new PhoneLoginError("PHONE_EXPIRED", 410);
const wait = () => new PhoneLoginError("PHONE_WAIT", 429);
const selectionDigest = (token: string) => createHash("sha256").update(token).digest("hex");

function limiterKey(subject: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw unavailable();
  return createHmac("sha256", secret).update(subject).digest("hex");
}

async function limit(subject: string, category: string, n: number, duration: number) {
  const key = limiterKey(subject);
  const result = await checkStrictRateLimit(key, category, n, duration);
  if (!result) throw unavailable();
  if (!result.allowed) throw wait();
}

const userShape = {
  id: true, companyId: true, name: true, email: true, mobilePhoneBoundAt: true,
  tenant: { select: { slug: true, name: true, nameAr: true } },
  employee: { select: { id: true, companyId: true, fullName: true, arabicName: true } },
} satisfies Prisma.UserSelect;
type Candidate = Prisma.UserGetPayload<{ select: typeof userShape }>;

async function candidates(phone: string, before: Date, userIds?: string[]) {
  const eligible = await db.user.findMany({
    where: {
      role: "EMPLOYEE", status: "ACTIVE", deletedAt: null, forcePasswordChange: false,
      mobileLoginPhone: phone, mobilePhoneBoundAt: { lte: before },
      tenant: { deletedAt: null },
      employee: { status: "ACTIVE", deletedAt: null },
      ...(userIds ? { id: { in: userIds } } : {}),
    },
    select: userShape,
    take: 25,
  });
  // Also enforce link consistency if an inconsistent or imported row exists.
  return eligible.filter((u) => u.employee?.companyId === u.companyId && u.mobilePhoneBoundAt);
}

async function issue(candidate: Candidate) {
  if (!candidate.mobilePhoneBoundAt || !candidate.employee) throw expired();
  if (!(await requireActiveSubscription(candidate.companyId))) {
    throw new PhoneLoginError("SUBSCRIPTION_INACTIVE", 403);
  }
  const token = await createMobileSessionToken({
    sub: candidate.id, kind: "tenant", role: "EMPLOYEE", name: candidate.name,
    email: candidate.email, tenantId: candidate.companyId,
    phoneBindingVersion: candidate.mobilePhoneBoundAt.toISOString(),
  });
  await db.$transaction([
    db.user.update({ where: { id: candidate.id }, data: { lastLoginAt: new Date() } }),
    db.auditLog.create({ data: {
      companyId: candidate.companyId, actorId: candidate.id, actorEmail: candidate.email,
      action: "MOBILE_PHONE_LOGIN", entityType: "User", entityId: candidate.id,
    } }),
  ]);
  return {
    token, expiresInSeconds: 60 * 60 * 24 * 7, workspace: candidate.tenant.slug,
    employee: { id: candidate.employee.id, name: candidate.employee.fullName, arabicName: candidate.employee.arabicName },
  };
}

export async function startMobilePhoneLogin(phone: string, clientKey: string) {
  await limit(clientKey, "employee-sms-start-address", 18, 60 * 60_000);
  await limit(phone, "employee-sms-start-phone", 4, 30 * 60_000);
  const now = new Date();
  // Avoid duplicate messages. For unknown/unavailable numbers, the response is
  // intentionally the same shape and does not disclose any tenant membership.
  const cooldown = await reserveStrictCooldown(`employee-sms-start:${limiterKey(phone)}`, RETRY_SECONDS);
  if (cooldown === null) throw unavailable();
  if (!cooldown) throw wait();
  const requestId = randomUUID();
  const result = { requestId, retryAfterSeconds: RETRY_SECONDS };
  const possible = await candidates(phone, now);
  if (possible.length === 0) return result;
  // Cross-instance SMS launch cap. Increase only after reviewing delivery and costs.
  await limit("all", "employee-sms-start-budget", 120, 60 * 60_000);
  let providerSid: string | null;
  try { providerSid = await sendEmployeeCode(phone); }
  catch (e) { if (e instanceof SmsProviderUnavailable) throw unavailable(); else throw e; }
  if (providerSid) {
    await db.mobilePhoneChallenge.create({ data: {
      id: requestId, phone, providerSid, candidateUserIds: possible.map(u => u.id),
      createdAt: now, expiresAt: new Date(now.getTime() + VERIFICATION_MS),
    } });
  }
  await db.mobilePhoneChallenge.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - SELECTION_MS) } } });
  return result;
}

export async function verifyMobilePhoneLogin(requestId: string, code: string, clientKey: string, arabic: boolean) {
  await limit(clientKey, "employee-sms-check-address", 100, 60 * 60_000);
  const now = new Date();
  const challenge = await db.mobilePhoneChallenge.findUnique({ where: { id: requestId } });
  if (!challenge) throw invalid();
  if (challenge.expiresAt <= now || challenge.consumedAt || challenge.verifiedAt) throw expired();
  if (challenge.attempts >= MAX_CHECKS) throw expired();
  const claimed = await db.mobilePhoneChallenge.updateMany({
    where: {
      id: requestId, expiresAt: { gt: now }, verifiedAt: null, consumedAt: null,
      attempts: challenge.attempts,
      OR: [{ checkingUntil: null }, { checkingUntil: { lte: now } }],
    },
    data: { attempts: { increment: 1 }, checkingUntil: new Date(now.getTime() + 12_000) },
  });
  if (claimed.count !== 1) throw wait();
  const attemptWhere = { id: requestId, attempts: challenge.attempts + 1, verifiedAt: null, consumedAt: null };
  try {
    if (!(await confirmEmployeeCode(challenge.providerSid, challenge.phone, code))) throw invalid();
    const eligible = await candidates(challenge.phone, challenge.createdAt, challenge.candidateUserIds);
    if (!eligible.length) throw expired();
    const approvedAt = new Date();
    if (eligible.length === 1) {
      const used = await db.mobilePhoneChallenge.updateMany({
        where: { ...attemptWhere, expiresAt: { gt: approvedAt } },
        data: { verifiedAt: approvedAt, consumedAt: approvedAt, checkingUntil: null },
      });
      if (!used.count) throw expired();
      return issue(eligible[0]);
    }
    const choice = randomBytes(32).toString("base64url");
    const approved = await db.mobilePhoneChallenge.updateMany({
      where: { ...attemptWhere, expiresAt: { gt: approvedAt } },
      data: {
        verifiedAt: approvedAt, checkingUntil: null,
        selectionDigest: selectionDigest(choice),
        selectionExpiresAt: new Date(Math.min(challenge.expiresAt.getTime(), approvedAt.getTime() + SELECTION_MS)),
      },
    });
    if (!approved.count) throw expired();
    return {
      selectionToken: choice,
      workspaces: eligible.map(u => ({ id: u.companyId, name: arabic ? u.tenant.nameAr || u.tenant.name : u.tenant.name })),
    };
  } catch (e) {
    await db.mobilePhoneChallenge.updateMany({ where: attemptWhere, data: { checkingUntil: null } });
    if (e instanceof SmsProviderUnavailable) throw unavailable();
    throw e;
  }
}

export async function selectMobilePhoneWorkspace(selectionToken: string, workspaceId: string, clientKey: string) {
  await limit(clientKey, "employee-sms-select-address", 100, 60 * 60_000);
  const now = new Date();
  const digest = selectionDigest(selectionToken);
  const challenge = await db.mobilePhoneChallenge.findUnique({ where: { selectionDigest: digest } });
  if (!challenge || challenge.consumedAt || !challenge.verifiedAt || !challenge.selectionExpiresAt || challenge.selectionExpiresAt <= now) throw expired();
  const selected = (await candidates(challenge.phone, challenge.createdAt, challenge.candidateUserIds))
    .find(u => u.companyId === workspaceId);
  if (!selected) throw expired();
  if (!(await requireActiveSubscription(selected.companyId))) {
    throw new PhoneLoginError("SUBSCRIPTION_INACTIVE", 403);
  }
  const used = await db.mobilePhoneChallenge.updateMany({
    where: { id: challenge.id, selectionDigest: digest, consumedAt: null, selectionExpiresAt: { gt: now } },
    data: { consumedAt: now, selectionDigest: null },
  });
  if (!used.count) throw expired();
  return issue(selected);
}
