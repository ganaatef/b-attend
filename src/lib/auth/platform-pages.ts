/**
 * Platform roles allowed on the restricted admin pages. Used both by the
 * admin sidebar (what is shown) and by the pages themselves (what is allowed),
 * so the menu and the access rule cannot drift apart. Pure module.
 */
export const PLATFORM_PAGE_ROLES = {
  /** Money received: billing and the super admin. */
  payments: ["SUPER_ADMIN", "BILLING_ADMIN"],
  /** Subscription usage and MRR per company. */
  reports: ["SUPER_ADMIN", "BILLING_ADMIN", "SALES_ADMIN"],
  /** Lists every platform and tenant user with emails and last sign-in. */
  users: ["SUPER_ADMIN"],
  /** Server, database and migration health. */
  system: ["SUPER_ADMIN"],
} as const satisfies Record<string, readonly string[]>;

export type PlatformPage = keyof typeof PLATFORM_PAGE_ROLES;

export function canViewPlatformPage(page: PlatformPage, role: string | null | undefined): boolean {
  return !!role && (PLATFORM_PAGE_ROLES[page] as readonly string[]).includes(role);
}
