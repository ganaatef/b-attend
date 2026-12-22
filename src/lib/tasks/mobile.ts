/** Shared by the staff app's manager task routes: who is asking, and dates as the phone sends them. */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isYmd, zonedDateTime } from "@/lib/time/tenant-time";
import type { TaskActor } from "./access";

export async function mobileTaskActor(request: NextRequest): Promise<TaskActor | null> {
  const context = await requireMobileEmployee(request);
  return context ? { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email } : null;
}

export const unauthorized = () => NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

const STATUS: Record<string, number> = { NOT_FOUND: 404, FORBIDDEN: 403, OUT_OF_SCOPE: 403, INVALID_TRANSITION: 409, CONFLICT: 409, TASK_CLOSED: 409 };
export const taskFailure = (error: string) => NextResponse.json({ error }, { status: STATUS[error] ?? 422 });

/** A day and time on the company's clock; no day means no due time. */
export async function companyInstant(companyId: string, ymd: unknown, time: unknown): Promise<Date | null | "not-a-date"> {
  if (!ymd) return null;
  const at = typeof time === "string" && time ? time : "17:00";
  if (!isYmd(ymd) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) return "not-a-date";
  return zonedDateTime(ymd, at, await getCompanyTimeZone(companyId));
}

/** JSON, or a form with the same JSON under "payload" and files under "documents". */
export async function readTaskBody(request: NextRequest): Promise<{ body: Record<string, unknown>; files: unknown[] } | null> {
  try {
    if (!(request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const body = await request.json();
      return body && typeof body === "object" && !Array.isArray(body) ? { body, files: [] } : null;
    }
    const form = await request.formData();
    const body = JSON.parse(String(form.get("payload") ?? ""));
    return body && typeof body === "object" && !Array.isArray(body) ? { body, files: form.getAll("documents") } : null;
  } catch {
    return null;
  }
}
