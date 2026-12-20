import { NextResponse } from "next/server";
import { isMobilePhoneLoginEnabled } from "@/lib/auth/mobile-sms-provider";

import { isMobilePasswordPilotEnabled } from "@/lib/auth/mobile-password-pilot";
export function GET() {
  return NextResponse.json({ enabled: isMobilePhoneLoginEnabled(), ...(isMobilePasswordPilotEnabled() ? { passwordPilot: true } : {}) }, { headers: { "Cache-Control": "no-store" } });
}
