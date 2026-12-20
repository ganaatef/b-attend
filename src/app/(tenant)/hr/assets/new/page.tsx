"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createAssetAction } from "../../actions";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ServerError } from "@/components/forms/ServerError";
import { PageHeader } from "@/components/app/PageHeader";
import { Package as PageIcon } from "lucide-react";

export default function NewAssetPage() {
  const t = useTranslations("hrAssets");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [state, formAction] = useActionState(createAssetAction, { ok: false, error: "" });

  if (state.ok) {
    router.push("/hr/assets");
    return null;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("addAsset")}
        icon={PageIcon}
        back={{ href: "/hr/assets", label: "Assets" }}
      />

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("assetDetails")}</CardTitle></CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">{t("nameRequired")}</Label>
                <Input id="name" name="name" required placeholder={t("namePlaceholder")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="type">{t("typeRequired")}</Label>
                <select id="type" name="type" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" required>
                  <option value="UNIFORM">{t("uniform")}</option>
                  <option value="DEVICE">{t("device")}</option>
                  <option value="CARD">{t("card")}</option>
                  <option value="KEY">{t("key")}</option>
                  <option value="TOOLS">{t("tools")}</option>
                  <option value="OTHER">{t("other")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="code">{t("codeLabel")}</Label>
              <Input id="code" name="code" placeholder={t("codePlaceholder")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">{t("notesCard")}</Label>
              <textarea id="notes" name="notes" rows={3} className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" placeholder={t("optionalNotes")} />
            </div>

            <div className="flex justify-end gap-2">
              <Link href="/hr/assets"><Button type="button" variant="outline" size="sm">{tCommon("cancel")}</Button></Link>
              <SubmitButton />
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function SubmitButton() {
  const t = useTranslations("hrAssets");
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("adding")}</> : t("addAsset")}
    </Button>
  );
}
