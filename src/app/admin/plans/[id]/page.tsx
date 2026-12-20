/** /admin/plans/[id] */
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlanEditor } from "./PlanEditor";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { PageHeader } from "@/components/app/PageHeader";
import { Layers as PageIcon } from "lucide-react";

export async function generateMetadata() {
  return adminPageMetadata("adminPlans");
}

export const dynamic = "force-dynamic";

export default async function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plan = await db.plan.findUnique({ where: { id }, include: { features: true } });
  if (!plan) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={plan.name}
        description={"Edit plan limits and feature flags."}
        icon={PageIcon}
        back={{ href: "/admin/plans", label: "Plans" }}
      />
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">Plan details</CardTitle></CardHeader>
        <CardContent>
          <PlanEditor plan={plan} />
        </CardContent>
      </Card>
    </div>
  );
}
