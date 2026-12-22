/** /my-tasks/[id] — the employee's own task. */
import { getSession } from "@/lib/auth/session";
import { getTask } from "@/lib/tasks/service";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { TaskDetailView } from "@/components/tasks/TaskDetailView";

export const dynamic = "force-dynamic";

export default async function MyTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const detail = await getTask({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email }, (await params).id);
  if (!detail || !detail.relation.assignee) return <NoAccess />;
  return <TaskDetailView detail={detail} timeZone={await getCompanyTimeZone(session.tenantId)} backHref="/my-tasks" />;
}
