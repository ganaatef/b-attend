"use server";

/** HR's steps in an investigation; every rule is in src/lib/hr/investigations.ts. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { addInvestigationEntry, closeInvestigation, openInvestigation, setSuspension } from "@/lib/hr/investigations";

export type InvestigationState = { ok: boolean; code: string } | null;

async function actor() {
  const s = await getSession();
  return s?.kind === "tenant" && s.tenantId ? { companyId: s.tenantId, userId: s.sub, role: s.role, email: s.email } : null;
}
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function openInvestigationAction(_prev: InvestigationState, formData: FormData): Promise<InvestigationState> {
  const who = await actor();
  if (!who) return { ok: false, code: "OUT_OF_SCOPE" };
  const result = await openInvestigation(who, { employeeId: text(formData, "employeeId"), title: text(formData, "title"), details: text(formData, "details"), occurredOn: text(formData, "occurredOn"), discoveredOn: text(formData, "discoveredOn"), question: text(formData, "question") });
  if (!result.ok) return { ok: false, code: result.error };
  revalidatePath("/hr/investigations");
  redirect(`/hr/investigations/${result.id}`);
}

async function step(formData: FormData, run: (who: NonNullable<Awaited<ReturnType<typeof actor>>>, id: string) => Promise<{ ok: true } | { ok: false; error: string }>): Promise<InvestigationState> {
  const who = await actor();
  if (!who) return { ok: false, code: "OUT_OF_SCOPE" };
  const id = text(formData, "id");
  const result = await run(who, id);
  if (!result.ok) return { ok: false, code: result.error };
  revalidatePath(`/hr/investigations/${id}`);
  revalidatePath("/hr/investigations");
  return { ok: true, code: "SAVED" };
}

export async function addEntryAction(_prev: InvestigationState, formData: FormData) {
  return step(formData, (who, id) => addInvestigationEntry(who, id, { kind: text(formData, "kind"), text: text(formData, "text"), speaker: text(formData, "speaker"), file: formData.get("file") }));
}
export async function suspendAction(_prev: InvestigationState, formData: FormData) {
  return step(formData, (who, id) => setSuspension(who, id, text(formData, "from"), text(formData, "until")));
}
export async function closeAction(_prev: InvestigationState, formData: FormData) {
  return step(formData, (who, id) => closeInvestigation(who, id, { outcome: text(formData, "outcome"), notes: text(formData, "notes"), policyItemId: text(formData, "policyItemId") || null }));
}
