import { NextResponse } from "next/server";
import { canUseHrFeature, type HrFeatureKey } from "@/lib/hr/feature-gates";

/**
 * The staff app's HR pages follow the same plan gates as the web: when the
 * company's plan lacks the feature the app shows "not in your company's plan".
 */
export async function hrFeatureBlocked(companyId: string, feature: HrFeatureKey) {
  const check = await canUseHrFeature(companyId, feature);
  return check.allowed ? null : NextResponse.json({ error: "FEATURE_NOT_IN_PLAN" }, { status: 403 });
}
