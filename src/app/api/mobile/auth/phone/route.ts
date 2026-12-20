import { NextResponse } from "next/server";
import { isMobilePhoneLoginEnabled } from "@/lib/auth/mobile-sms-provider";

export function GET() {
  return NextResponse.json({ enabled: isMobilePhoneLoginEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
