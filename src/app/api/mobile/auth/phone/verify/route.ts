import type { NextRequest } from "next/server";
import { z } from "zod";
import { asciiDigits } from "@/lib/auth/egypt-mobile-number";
import { PhoneLoginError, verifyMobilePhoneLogin } from "@/lib/auth/mobile-phone-login";
import { phoneEndpoint } from "../shared";

const input = z.object({ requestId: z.string().uuid(), code: z.string().max(12).transform(x => asciiDigits(x).trim()).pipe(z.string().regex(/^\d{6}$/)) });

export function POST(request: NextRequest) {
  return phoneEndpoint(request, (body, clientKey) => {
    const result = input.safeParse(body);
    if (!result.success) throw new PhoneLoginError("PHONE_CODE_INVALID", 400);
    return verifyMobilePhoneLogin(result.data.requestId, result.data.code, clientKey, (request.headers.get("accept-language") || "").toLowerCase().startsWith("ar"));
  });
}
