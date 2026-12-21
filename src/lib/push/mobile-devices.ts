import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireActiveSubscription } from "@/lib/auth/tenant";

export type DeviceOwner = { companyId: string; userId: string };

export function mobilePushEnabled(): boolean {
  return process.env.MOBILE_PUSH_ENABLED === "true";
}

export async function registerMobilePushDevice(owner: DeviceOwner, token: string): Promise<boolean> {
  const where = { ...owner, token };
  const data = { refreshedAt: new Date() };
  if ((await db.mobilePushDevice.updateMany({ where, data })).count === 1) return true;

  try {
    await db.mobilePushDevice.create({ data: where });
    return true;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    // A concurrent registration might already have won. Never transfer a token
    // between accounts: on a shared phone the app rotates the Firebase token.
    return (await db.mobilePushDevice.updateMany({ where, data })).count === 1;
  }
}

export async function forgetMobilePushDevice(owner: DeviceOwner, token: string): Promise<void> {
  await db.mobilePushDevice.deleteMany({ where: { ...owner, token } });
}

/** Only use this for the explicit recipient of an already-authorized in-app update. */
export async function mobileUpdateTokens(owner: DeviceOwner, employeeId?: string): Promise<string[]> {
  if (!mobilePushEnabled() || !(await requireActiveSubscription(owner.companyId))) return [];
  const maxAge = 30 * 24 * 60 * 60 * 1000;
  const devices = await db.mobilePushDevice.findMany({
    where: {
      ...owner,
      refreshedAt: { gte: new Date(Date.now() - maxAge) },
      user: {
        companyId: owner.companyId,
        role: "EMPLOYEE",
        status: "ACTIVE",
        forcePasswordChange: false,
        deletedAt: null,
        employee: { id: employeeId, companyId: owner.companyId, status: "ACTIVE", deletedAt: null },
      },
    },
    take: 5,
    orderBy: [{ refreshedAt: "desc" }, { token: "asc" }],
    select: { token: true },
  });
  return devices.map(({ token }) => token);
}
