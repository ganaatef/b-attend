"use server";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { pushNotificationRows } from "@/lib/notifications/push";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { ANNOUNCEMENT_EVENTS, ANNOUNCEMENT_LIMIT, announcementAudience, announcementFingerprint, announcementManagerSelect, canManageAnnouncements, type AnnouncementKind, type AnnouncementRecipient } from "@/lib/notifications/announcements";

const audienceSchema = z.object({
  target: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100),
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(1500),
});
const previewSchema = z.object({
  id: z.string().uuid(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/), expiresAt: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{64}$/), confirmed: z.literal(true),
});
function previewSignature(kind: AnnouncementKind, actorId: string, proof: Omit<PreviewProof, "signature">) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Announcement confirmation requires SESSION_SECRET");
  return createHmac("sha256", secret).update(JSON.stringify([
    "b-attend:announcement-preview:v1", kind, actorId, proof.id, proof.fingerprint, proof.expiresAt,
  ])).digest("hex");
}
type Code = "forbidden" | "invalid" | "empty" | "changed" | "failed";
type PreviewProof = { id: string; fingerprint: string; expiresAt: number; signature: string };
type Result = ({ ok: true; count: number } & PreviewProof) | { ok: false; code: Code };
const fail = (code: Code): Result => ({ ok: false, code });

async function actorFor(kind: AnnouncementKind) {
  const session = await getSession();
  if (!session) return null;
  if (kind === "platform") return session.kind === "platform" && session.role === "SUPER_ADMIN" ? session : null;
  if (kind !== "tenant" || session.kind !== "tenant" || !session.tenantId) return null;
  if (session.role === "COMPANY_OWNER") return session;
  if (session.role !== "HR_ADMIN") return null;
  const { allowed } = await evaluatePermission({
    companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "company.settings.manage",
  });
  return allowed ? session : null;
}

export async function previewAnnouncement(kind: AnnouncementKind, data: unknown): Promise<Result> {
  try {
    const actor = await actorFor(kind);
    if (!actor) return fail("forbidden");
    const parsed = audienceSchema.safeParse(data);
    if (!parsed.success) return fail("invalid");
    const { target, title, body } = parsed.data;
    const users = await announcementAudience(db, kind, actor.tenantId, target, new Date());
    if (!users?.length || users.length > ANNOUNCEMENT_LIMIT) return fail("empty");
    const proof = {
      id: randomUUID(), expiresAt: Date.now() + 10 * 60_000,
      fingerprint: announcementFingerprint(kind, actor.sub, target, title, body, users),
    };
    return { ok: true, count: users.length, ...proof, signature: previewSignature(kind, actor.sub, proof) };
  } catch {
    return fail("failed");
  }
}

export async function sendAnnouncement(kind: AnnouncementKind, data: unknown, confirmation: unknown): Promise<Result> {
  try {
    const actor = await actorFor(kind);
    if (!actor) return fail("forbidden");
    const parsed = audienceSchema.safeParse(data);
    const checked = previewSchema.safeParse(confirmation);
    if (!parsed.success || !checked.success) return fail("invalid");
    const { target, title, body } = parsed.data;
    const proof = checked.data;
    const { id, fingerprint } = proof;
    if (!timingSafeEqual(Buffer.from(proof.signature, "hex"), Buffer.from(previewSignature(kind, actor.sub, proof), "hex"))) return fail("changed");
    const eventType = kind === "tenant" ? ANNOUNCEMENT_EVENTS[0] : ANNOUNCEMENT_EVENTS[1];
    const logId = `announcement_${id}`;
    const committed = await db.$transaction(async (tx): Promise<Result & { newRecipients?: AnnouncementRecipient[] }> => {
      const now = new Date();
      const payloadHash = announcementFingerprint(kind, actor.sub, target, title, body, []);
      if (kind === "tenant") {
        const current = await tx.user.findFirst({
          where: { id: actor.sub, companyId: actor.tenantId!, status: "ACTIVE", deletedAt: null, role: actor.role === "COMPANY_OWNER" ? "COMPANY_OWNER" : "HR_ADMIN" },
          select: announcementManagerSelect,
        });
        if (!current || !canManageAnnouncements(current, now)) return fail("forbidden");
      } else {
        const current = await tx.platformUser.findFirst({
          where: { id: actor.sub, status: "ACTIVE", deletedAt: null, role: "SUPER_ADMIN" }, select: { id: true },
        });
        if (!current) return fail("forbidden");
      }
      const previous = kind === "tenant"
        ? await tx.auditLog.findFirst({ where: { id: logId, companyId: actor.tenantId!, actorId: actor.sub, action: eventType } })
        : await tx.platformAuditLog.findFirst({ where: { id: logId, actorId: actor.sub, action: eventType } });
      if (previous) {
        const saved = JSON.parse(previous.afterData ?? "{}");
        // A retried request must be the identical preview and payload.
        if (saved.fingerprint !== fingerprint || saved.payloadHash !== payloadHash) return fail("changed");
        return { ok: true, count: saved.count, id, fingerprint, expiresAt: proof.expiresAt, signature: proof.signature };
      }
      if (proof.expiresAt <= now.getTime()) return fail("changed");
      const users = await announcementAudience(tx, kind, actor.tenantId, target, now);
      if (!users?.length || users.length > ANNOUNCEMENT_LIMIT) return fail("empty");
      if (announcementFingerprint(kind, actor.sub, target, title, body, users) !== fingerprint) return fail("changed");
      const audit = {
        id: logId, action: eventType, entityType: "Announcement", entityId: id,
        actorId: actor.sub, actorEmail: actor.email, reason: "Confirmed in-app announcement",
        afterData: JSON.stringify({ target, count: users.length, fingerprint, payloadHash }),
      };
      if (kind === "tenant") await tx.auditLog.create({ data: { ...audit, companyId: actor.tenantId! } });
      else await tx.platformAuditLog.create({ data: audit });
      await tx.notification.createMany({
        data: users.map(({ id: userId, companyId }) => ({
          companyId, userId, title, body, eventType, channel: "IN_APP", link: null,
        })),
      });
      return { ok: true, count: users.length, id, fingerprint, expiresAt: proof.expiresAt, signature: proof.signature, newRecipients: users };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const { newRecipients, ...result } = committed;
    // Push is best effort and happens only after commit. In-app rows remain
    // authoritative. Keep announcement content out of the lock-screen payload.
    if (newRecipients?.length) {
      const byCompany = new Map<string, AnnouncementRecipient[]>();
      for (const recipient of newRecipients) {
        const group = byCompany.get(recipient.companyId) ?? [];
        group.push(recipient);
        byCompany.set(recipient.companyId, group);
      }
      for (const [companyId, recipients] of byCompany) {
        try {
          pushNotificationRows(companyId, recipients.map(({ id: userId }) => ({ userId, eventType: "GENERIC", link: "/updates" })));
        } catch {
          // A blocked or misconfigured push worker must not turn a committed
          // announcement into a reported failure or cause the batch to retry.
        }
      }
    }
    if (result.ok) revalidatePath("/notifications");
    return result;
  } catch {
    // A duplicate/concurrent commit cannot create a second batch: the audit ID
    // is unique and notifications are in the same transaction. Retry the preview
    // confirmation to read the original success after an ambiguous error.
    return fail("failed");
  }
}
