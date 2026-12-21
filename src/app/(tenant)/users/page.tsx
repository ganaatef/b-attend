import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/authorization";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

/** Legacy route retained for bookmarks; user management now lives in /access. */
export default async function UsersPage() {
  try {
    await requirePermission("users.view");
  } catch {
    return <NoAccess />;
  }
  redirect("/access");
}
