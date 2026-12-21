"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { activateKioskDevice, revokeKioskDevice, rotateKioskDeviceSecret } from "@/lib/kiosk/kiosk-auth";

export type DeviceSetup = { deviceIdentifier: string; deviceSecret: string; name: string };
type Result = { ok: true; setup?: DeviceSetup } | { ok: false; error: string };

async function managerFor(branchId?: string) {
  const { session } = await requirePermission("kiosk.manage", branchId ? { branchId } : {});
  return session;
}

async function ownDevice(companyId: string, deviceId: string) {
  return db.kioskDevice.findFirst({ where: { id: deviceId, companyId }, select: { id: true, name: true, branchId: true, deviceIdentifier: true, status: true } });
}

/** Registers a tablet for a branch. The secret is returned once, for the setup link. */
export async function registerKioskDeviceAction(_prev: Result | null, formData: FormData): Promise<Result> {
  const parsed = z.object({ branchId: z.string().min(1), name: z.string().trim().min(2).max(60) }).safeParse({
    branchId: formData.get("branchId"),
    name: formData.get("name"),
  });
  if (!parsed.success) return { ok: false, error: "INVALID" };
  try {
    const s = await managerFor(parsed.data.branchId);
    const branch = await db.branch.findFirst({ where: { id: parsed.data.branchId, companyId: s.tenantId!, deletedAt: null }, select: { id: true } });
    if (!branch) return { ok: false, error: "BRANCH_NOT_FOUND" };
    const device = await activateKioskDevice({ tenantId: s.tenantId!, branchId: branch.id, name: parsed.data.name, createdById: s.sub });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "KIOSK_DEVICE_REGISTERED", entityType: "KioskDevice", entityId: device.deviceId, afterData: { name: parsed.data.name, branchId: branch.id } });
    revalidatePath("/kiosk/devices");
    return { ok: true, setup: { deviceIdentifier: device.deviceIdentifier, deviceSecret: device.deviceSecret, name: parsed.data.name } };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "FORBIDDEN" };
    console.error("[kiosk] register failed:", e);
    return { ok: false, error: "FAILED" };
  }
}

/** Turns a device off (it stops accepting punches) or back on. */
export async function setKioskDeviceEnabledAction(deviceId: string, enabled: boolean): Promise<Result> {
  try {
    const s = await managerFor();
    const device = await ownDevice(s.tenantId!, deviceId);
    if (!device || device.status !== "ACTIVE") return { ok: false, error: "NOT_FOUND" };
    await managerFor(device.branchId);
    await db.kioskDevice.update({ where: { id: device.id }, data: { enabled } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: enabled ? "KIOSK_DEVICE_ENABLED" : "KIOSK_DEVICE_DISABLED", entityType: "KioskDevice", entityId: device.id });
    revalidatePath("/kiosk/devices");
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "FORBIDDEN" };
    return { ok: false, error: "FAILED" };
  }
}

/** New secret (e.g. the tablet was reset or lost its setup); the old one stops working. */
export async function newKioskSetupLinkAction(deviceId: string): Promise<Result> {
  try {
    const s = await managerFor();
    const device = await ownDevice(s.tenantId!, deviceId);
    if (!device || device.status !== "ACTIVE") return { ok: false, error: "NOT_FOUND" };
    await managerFor(device.branchId);
    const rotated = await rotateKioskDeviceSecret({ tenantId: s.tenantId!, deviceId: device.id });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "KIOSK_DEVICE_ROTATED", entityType: "KioskDevice", entityId: device.id });
    revalidatePath("/kiosk/devices");
    return { ok: true, setup: { ...rotated, name: device.name } };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "FORBIDDEN" };
    return { ok: false, error: "FAILED" };
  }
}

/** Removes a device for good (lost or replaced tablet). */
export async function removeKioskDeviceAction(deviceId: string): Promise<Result> {
  try {
    const s = await managerFor();
    const device = await ownDevice(s.tenantId!, deviceId);
    if (!device) return { ok: false, error: "NOT_FOUND" };
    await managerFor(device.branchId);
    await revokeKioskDevice({ tenantId: s.tenantId!, deviceId: device.id });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "KIOSK_DEVICE_REVOKED", entityType: "KioskDevice", entityId: device.id });
    revalidatePath("/kiosk/devices");
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "FORBIDDEN" };
    return { ok: false, error: "FAILED" };
  }
}
