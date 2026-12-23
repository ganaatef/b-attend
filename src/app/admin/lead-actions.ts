"use server";

/**
 * Sales-led onboarding: create a company from a lead (platform admins).
 *
 * The result carries the owner's invitation link exactly once, for the admin
 * to copy and send. It is not logged, stored or revalidated into any page.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { MAX_SEATS, MIN_SEATS } from "@/lib/billing/seat-pricing";
import { sendTransactionalEmail } from "@/lib/email/transactional";
import { invitationEmail } from "@/lib/email/templates";
import { OWNER_INVITATION_TTL_HOURS, provisionCompanyFromLead, type ProvisionErrorCode } from "@/lib/onboarding/provision-company";

const CREATE_COMPANY_ROLES = new Set(["SUPER_ADMIN", "SALES_ADMIN"]);

async function requireSalesAdmin() {
  const session = await getSession();
  if (!session || session.kind !== "platform") throw new Error("FORBIDDEN");
  if (!CREATE_COMPANY_ROLES.has(session.role)) throw new Error("FORBIDDEN");
  return session;
}

const BusinessTypeSchema = z.enum([
  "RESTAURANT", "CAFE", "CLOUD_KITCHEN", "CENTRAL_KITCHEN", "RETAIL_CHAIN", "GYM",
  "CLINIC", "WAREHOUSE", "SECURITY_COMPANY", "CLEANING_COMPANY", "MULTI_BRANCH_OPS", "OTHER",
]);

const CreateCompanySchema = z.object({
  leadId: z.string().min(1),
  companyName: z.string().trim().min(2, "companyName").max(120, "companyName"),
  ownerName: z.string().trim().min(2, "ownerName").max(120, "ownerName"),
  ownerEmail: z.string().trim().email("ownerEmail").max(254, "ownerEmail"),
  ownerPhone: z.string().trim().min(6, "ownerPhone").max(32, "ownerPhone"),
  businessType: BusinessTypeSchema.catch("OTHER"),
  city: z.string().trim().max(80).optional(),
  employeesCount: z.coerce.number().int().min(0, "employeesCount").max(100_000, "employeesCount"),
  branchesCount: z.coerce.number().int().min(0, "branchesCount").max(10_000, "branchesCount"),
  billingMode: z.enum(["TRIAL", "SEATS"]),
  seats: z.coerce.number().int().min(MIN_SEATS, "seats").max(MAX_SEATS, "seats").optional(),
});

export type CreateCompanyField = "companyName" | "ownerName" | "ownerEmail" | "ownerPhone" | "employeesCount" | "branchesCount" | "seats";

export type CreateCompanyState =
  | { ok: false; errorCode?: ProvisionErrorCode | "INVALID_INPUT"; field?: CreateCompanyField }
  | { ok: true; emailSent: boolean; tenantId: string; invitationUrl: string; expiresAt: string; invoiceNumber: string | null };

const FIELDS = new Set<string>(["companyName", "ownerName", "ownerEmail", "ownerPhone", "employeesCount", "branchesCount", "seats"]);

export async function createCompanyFromLeadAction(_prev: CreateCompanyState, formData: FormData): Promise<CreateCompanyState> {
  const session = await requireSalesAdmin();
  const billingMode = formData.get("billingMode");
  const parsed = CreateCompanySchema.safeParse({
    leadId: formData.get("leadId"),
    companyName: formData.get("companyName"),
    ownerName: formData.get("ownerName"),
    ownerEmail: formData.get("ownerEmail"),
    ownerPhone: formData.get("ownerPhone"),
    businessType: formData.get("businessType") || "OTHER",
    city: formData.get("city") || undefined,
    employeesCount: formData.get("employeesCount") || 0,
    branchesCount: formData.get("branchesCount") || 0,
    billingMode,
    seats: billingMode === "SEATS" ? formData.get("seats") : undefined,
  });
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message;
    return { ok: false, errorCode: "INVALID_INPUT", field: message && FIELDS.has(message) ? (message as CreateCompanyField) : undefined };
  }
  const input = parsed.data;
  if (input.billingMode === "SEATS" && input.seats === undefined) {
    return { ok: false, errorCode: "INVALID_SEATS", field: "seats" };
  }

  const result = await provisionCompanyFromLead({
    leadId: input.leadId,
    companyName: input.companyName,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    ownerPhone: input.ownerPhone,
    businessType: input.businessType,
    city: input.city ?? null,
    employeesCount: input.employeesCount,
    branchesCount: input.branchesCount,
    billing: input.billingMode === "SEATS" ? { mode: "SEATS", seats: input.seats! } : { mode: "TRIAL" },
    actor: { id: session.sub, email: session.email },
  });
  if (!result.ok) return { ok: false, errorCode: result.code };

  const delivery = await sendTransactionalEmail(invitationEmail({
    to: input.ownerEmail, name: input.ownerName, company: input.companyName, role: { ar: "مالك الشركة", en: "Company Owner" }, url: result.invitationUrl, hours: OWNER_INVITATION_TTL_HOURS,
  }));

  revalidatePath("/admin/leads");
  revalidatePath("/admin/tenants");
  revalidatePath("/admin");
  return {
    ok: true,
    emailSent: delivery.sent,
    tenantId: result.tenantId,
    invitationUrl: result.invitationUrl,
    expiresAt: result.expiresAt.toISOString(),
    invoiceNumber: result.invoiceNumber,
  };
}
