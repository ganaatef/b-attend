"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { decideShiftSwap } from "@/lib/schedules/shift-swaps";

export type SwapDecisionState = { ok: boolean; errorCode?: string };

export async function decideShiftSwapAction(_prev: SwapDecisionState, formData: FormData): Promise<SwapDecisionState> {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, errorCode: "UNAUTHENTICATED" };
  const swapId = String(formData.get("swapId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!swapId || (decision !== "APPROVE" && decision !== "REJECT")) return { ok: false, errorCode: "INVALID" };
  try {
    const result = await decideShiftSwap({
      companyId: s.tenantId,
      swapId,
      actor: { userId: s.sub, role: s.role, email: s.email },
      approve: decision === "APPROVE",
      notes: String(formData.get("notes") ?? ""),
    });
    revalidatePath("/schedules/swaps");
    revalidatePath("/schedules");
    return result.ok ? { ok: true } : { ok: false, errorCode: result.error };
  } catch (error) {
    console.error("[shift-swaps] decide failed:", error);
    return { ok: false, errorCode: "UNEXPECTED" };
  }
}
