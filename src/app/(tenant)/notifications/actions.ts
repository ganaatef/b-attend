"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";

/** Opens a notification: marks it read, then goes to its link (in-app paths only). */
export async function openNotificationAction(formData: FormData) {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) redirect("/login");
  const id = String(formData.get("id") ?? "");
  const notification = await db.notification.findFirst({ where: { id, companyId: s.tenantId, userId: s.sub } });
  if (!notification) redirect("/notifications");
  if (!notification.isRead) await db.notification.update({ where: { id: notification.id }, data: { isRead: true } });
  revalidatePath("/", "layout");
  const link = notification.link && notification.link.startsWith("/") && !notification.link.startsWith("//") ? notification.link : "/notifications";
  redirect(link);
}

export async function markAllNotificationsReadAction() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return;
  await db.notification.updateMany({ where: { companyId: s.tenantId, userId: s.sub, isRead: false }, data: { isRead: true } });
  revalidatePath("/", "layout");
}
