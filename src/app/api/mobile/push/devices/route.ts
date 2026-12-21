import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { forgetMobilePushDevice, mobilePushEnabled, registerMobilePushDevice } from "@/lib/push/mobile-devices";

const input = z.strictObject({ token: z.string().min(16).max(512).regex(/^[!-~]+$/) });

async function deviceRequest(request: NextRequest, operation: "register" | "forget") {
  if (operation === "register" && !mobilePushEnabled()) {
    return NextResponse.json({ error: "MOBILE_PUSH_DISABLED" }, { status: 404 });
  }
  const context = await requireMobileEmployee(request);
  if (!context || context.employee.companyId !== context.user.companyId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 400 });
  const owner = { companyId: context.user.companyId, userId: context.user.id };
  if (operation === "forget") {
    await forgetMobilePushDevice(owner, body.data.token);
  } else if (!(await registerMobilePushDevice(owner, body.data.token))) {
    return NextResponse.json({ error: "TOKEN_IN_USE" }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

export async function PUT(request: NextRequest) {
  return deviceRequest(request, "register");
}

export async function DELETE(request: NextRequest) {
  return deviceRequest(request, "forget");
}
