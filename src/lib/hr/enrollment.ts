import { db } from "@/lib/db";
import { statutoryConfigFrom } from "@/lib/hr/statutory-config";

/** New companies start with insurance on, so their staff are enrolled from the first payroll profile. */
export async function enrollsNewEmployees(companyId: string): Promise<boolean> {
  const settings = await db.companySettings.findUnique({ where: { companyId }, select: { statutoryConfig: true } });
  const config = statutoryConfigFrom(settings?.statutoryConfig);
  return config.insurance.enabled && config.enrollNewEmployees === true;
}
