import { NextResponse, type NextRequest } from "next/server";
import { isMobilePhoneLoginEnabled } from "@/lib/auth/mobile-sms-provider";
import { PhoneLoginError, RETRY_SECONDS } from "@/lib/auth/mobile-phone-login";

export async function phoneEndpoint(request: NextRequest, callback: (body: unknown, clientKey: string) => Promise<unknown>) {
  const headers = { "Cache-Control": "no-store" };
  if (!isMobilePhoneLoginEnabled()) return NextResponse.json({ error: "PHONE_UNAVAILABLE" }, { status: 503, headers });
  try {
    // Use the platform-controlled forwarding header. Never trust an arbitrary
    // client-supplied X-Forwarded-For; other hosts share a conservative default.
    const key = (process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "") || "unidentified";
    const body = await request.json().catch(() => null);
    return NextResponse.json(await callback(body, key), { headers });
  } catch (error) {
    if (error instanceof PhoneLoginError) {
      return NextResponse.json({ error: error.code }, {
        status: error.status,
        headers: error.status === 429 ? { ...headers, "Retry-After": String(RETRY_SECONDS) } : headers,
      });
    }
    // Do not log the request body, phone, codes, credentials, or provider replies.
    console.error("[staff-phone-login] request failed");
    return NextResponse.json({ error: "PHONE_UNAVAILABLE" }, { status: 503, headers });
  }
}
