/** One investigation with names, for HR's page and the printed record. */
import { db } from "@/lib/db";
import { canRunInvestigations, type InvestigationActor } from "./investigations";

export async function investigationForHr(actor: InvestigationActor, id: string) {
  if (!(await canRunInvestigations(actor))) return null;
  const row = await db.investigation.findFirst({
    where: { id, companyId: actor.companyId },
    include: { employee: { select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, nationalId: true, startDate: true, branch: { select: { name: true } }, department: { select: { name: true } } } }, entries: { orderBy: { createdAt: "asc" } } },
  });
  if (!row) return null;
  const [users, penalty] = await Promise.all([
    db.user.findMany({ where: { companyId: actor.companyId, id: { in: [row.openedById, row.closedById ?? "", ...row.entries.map((e) => e.authorId)] } }, select: { id: true, name: true } }),
    row.penaltyCaseId ? db.penaltyCase.findFirst({ where: { id: row.penaltyCaseId, companyId: actor.companyId }, select: { title: true, days: true, status: true } }) : null,
  ]);
  return { row, penalty, name: (userId: string | null) => users.find((u) => u.id === userId)?.name ?? "—" };
}
