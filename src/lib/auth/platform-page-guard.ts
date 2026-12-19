import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { canViewPlatformPage, type PlatformPage } from "@/lib/auth/platform-pages";

/** Server-side guard for a restricted admin page: other platform roles go back to /admin. */
export async function requirePlatformPage(page: PlatformPage) {
  const session = await getSession();
  if (!session || session.kind !== "platform") redirect("/login?next=/admin");
  if (!canViewPlatformPage(page, session.role)) redirect("/admin");
  return session;
}
