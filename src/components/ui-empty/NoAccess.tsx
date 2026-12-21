import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "./EmptyState";

/**
 * Shown instead of a blank page when someone opens a page their role can't
 * use (for example by typing its address). Holds no data from the page.
 */
export async function NoAccess() {
  const t = await getTranslations("auth");
  const tc = await getTranslations("common");
  return (
    <EmptyState
      icon={ShieldAlert}
      title={t("noPermission")}
      action={
        <Link href="/" className="text-sm font-medium text-primary hover:underline">
          {tc("back")}
        </Link>
      }
      className="mx-auto mt-8 max-w-xl"
    />
  );
}
