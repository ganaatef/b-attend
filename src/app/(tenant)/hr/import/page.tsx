/** /hr/import — past attendance (sheet or fingerprint device), leave balances and advances from files. */
import { getTranslations } from "next-intl/server";
import { FileUp } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { allowedImports } from "@/lib/imports/access";
import { DataImport } from "./DataImport";

export const dynamic = "force-dynamic";
/** A month of a large company takes a while to work out. */
export const maxDuration = 300;

export default async function DataImportPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const kinds = await allowedImports(await getSession());
  if (kinds.length === 0) return <NoAccess />;
  const t = await getTranslations("dataImport");
  const wanted = (await searchParams).kind;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={FileUp} />
      <DataImport kinds={kinds} start={kinds.find((k) => k === wanted) ?? kinds[0]} />
    </div>
  );
}
