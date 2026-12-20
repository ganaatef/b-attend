import type { NextRequest } from "next/server";
import { z } from "zod";
import { normalizeEgyptianMobile } from "@/lib/auth/egypt-mobile-number";
import { PhoneLoginError, startMobilePhoneLogin } from "@/lib/auth/mobile-phone-login";
import { phoneEndpoint } from "../shared";

const input = z.object({ phone: z.string().min(9).max(40) });

export function POST(request: NextRequest) {
  return phoneEndpoint(request, (body, clientKey) => {
    const result = input.safeParse(body);
    const phone = result.success ? normalizeEgyptianMobile(result.data.phone) : null;
    if (!phone) throw new PhoneLoginError("PHONE_INVALID", 400);
    return startMobilePhoneLogin(phone, clientKey);
  });
}
