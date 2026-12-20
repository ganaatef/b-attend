import type { NextRequest } from "next/server";
import { z } from "zod";
import { PhoneLoginError, selectMobilePhoneWorkspace } from "@/lib/auth/mobile-phone-login";
import { phoneEndpoint } from "../shared";

const input = z.object({ selectionToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/), workspaceId: z.string().min(1).max(128) });

export function POST(request: NextRequest) {
  return phoneEndpoint(request, (body, clientKey) => {
    const result = input.safeParse(body);
    if (!result.success) throw new PhoneLoginError("PHONE_EXPIRED", 410);
    return selectMobilePhoneWorkspace(result.data.selectionToken, result.data.workspaceId, clientKey);
  });
}
