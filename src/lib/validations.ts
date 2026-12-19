// ===================================================================
// Shared Zod validation schemas for Phase 1.
// ===================================================================

import { z } from "zod";

export const businessTypeEnum = z.enum([
  "RESTAURANT",
  "CAFE",
  "CLOUD_KITCHEN",
  "CENTRAL_KITCHEN",
  "RETAIL_CHAIN",
  "GYM",
  "CLINIC",
  "WAREHOUSE",
  "SECURITY_COMPANY",
  "CLEANING_COMPANY",
  "MULTI_BRANCH_OPS",
  "OTHER",
]);

export const billingCycleEnum = z.enum(["MONTHLY", "ANNUAL"]);

// ---- Login -------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---- Lead (contact + request-demo) -------------------------------

export const leadSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  company: z.string().optional(),
  phone: z
    .string()
    .min(6, "Enter a valid phone number.")
    .max(24, "Phone number is too long."),
  email: z.string().email("Enter a valid email address."),
  businessType: businessTypeEnum.optional(),
  employeesCount: z.coerce.number().int().min(0).max(100000).optional(),
  branchesCount: z.coerce.number().int().min(0).max(10000).optional(),
  message: z.string().max(2000, "Message is too long.").optional(),
  sourcePage: z.string().default("contact"),
});
export type LeadInput = z.infer<typeof leadSchema>;

