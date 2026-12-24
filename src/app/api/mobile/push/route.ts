/**
 * TeamLano: phones that receive push notifications.
 * GET    — { enabled } whether the server sends push at all, and webKey for the iPhone version to subscribe with.
 * POST   — register this phone: { token, platform?: "android" | "ios" | "web", locale?: "ar" | "en" }.
 *          A token moves to the signed-in user if another user had it.
 * DELETE — unregister: { token } (on sign-out).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { pushEnabled } from "@/lib/notifications/push";
import { parseWebSubscription, webPushPublicKey } from "@/lib/notifications/web-push";

const Register = z.object({
  token: z.string().min(20).max(4096),
  platform: z.enum(["android", "ios", "web"]).optional(),
  locale: z.enum(["ar", "en"]).optional(),
}).strict();
const Unregister = z.object({ token: z.string().min(20).max(4096) }).strict();

export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ enabled: pushEnabled(), webKey: webPushPublicKey() });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Register.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  if (parsed.data.platform === "web" && !parseWebSubscription(parsed.data.token)) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const data = {
    companyId: context.employee.companyId,
    userId: context.user.id,
    platform: parsed.data.platform ?? "android",
    locale: parsed.data.locale ?? "ar",
    lastSeenAt: new Date(),
  };
  await db.pushDevice.upsert({ where: { token: parsed.data.token }, update: data, create: { ...data, token: parsed.data.token } });
  return NextResponse.json({ ok: true, enabled: pushEnabled() });
}

export async function DELETE(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Unregister.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  await db.pushDevice.deleteMany({ where: { token: parsed.data.token, userId: context.user.id } });
  return NextResponse.json({ ok: true });
}
