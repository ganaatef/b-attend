import { after } from "next/server";
import { db } from "@/lib/db";
import { forgetMobilePushDevice, mobilePushEnabled, mobileUpdateTokens } from "./mobile-devices";
import { sendMobileUpdate } from "./firebase-transport";

type UpdateRecipient = { companyId: string; employeeId: string };

async function deliverEmployeeUpdate(recipient: UpdateRecipient) {
  const { companyId, employeeId } = recipient;
  // Resolve the bound mobile identity from stored policy-scoped IDs, not an
  // address, device token, or mutable employee contact field from the caller.
  const user = await db.user.findFirst({
    where: { companyId, employeeId, role: "EMPLOYEE", status: "ACTIVE", deletedAt: null },
    select: { id: true },
  });
  if (!user) return;
  const owner = { companyId, userId: user.id };
  const [tokens, settings] = await Promise.all([
    mobileUpdateTokens(owner, employeeId),
    db.companySettings.findUnique({ where: { companyId }, select: { defaultLanguage: true } }),
  ]);
  await Promise.allSettled(tokens.map(async (token) => {
    const outcome = await sendMobileUpdate({ token, language: settings?.defaultLanguage === "ar" ? "ar" : "en" });
    if (outcome === "unregistered") await forgetMobilePushDevice(owner, token);
  }));
}

/** Call only for a successful, committed mutation visible in the employee Updates feed. */
export function queueEmployeeMobileUpdate(recipient: UpdateRecipient): void {
  if (!mobilePushEnabled() || !process.env.MOBILE_PUSH_FIREBASE_PROJECT_ID?.trim()) return;
  try {
    after(async () => {
      try {
        await deliverEmployeeUpdate(recipient);
      } catch {
        // Best effort: do not surface raw tokens, payloads, or credentials, and
        // never invalidate the existing update or a successful business action.
      }
    });
  } catch {
    // No active request context, e.g. certain local transports. The feed remains authoritative.
  }
}
