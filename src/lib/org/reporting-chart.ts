/**
 * Who reports to whom. One chart answers "whose team is this person in" for
 * permissions, request notifications and the company-structure page.
 *
 * A person's manager is the one chosen on their file. Without one it is worked
 * out from where they are:
 *   1. whoever runs their branch (the one with the fewest branches first, so a
 *      branch manager comes before an area manager who covers several);
 *   2. whoever runs their department;
 *   3. the manager of their directorate.
 * Someone who runs a branch or department themselves is only placed under a
 * manager whose own scope is wider than theirs, never under a peer.
 */

export type ChartPerson = { id: string; managerId: string | null; branchId: string | null; departmentId: string | null; divisionId: string | null };
export type Lead = { employeeId: string; branchIds: Set<string>; departmentIds: Set<string>; divisionIds: Set<string> };

export type Chart = {
  bossOf: Map<string, string>;
  /** The manager was chosen by hand, not worked out. */
  chosen: Set<string>;
  reportsOf: Map<string, string[]>;
  leads: Map<string, Lead>;
};

/** Everyone who runs the place a person is in, nearest first; equal ones share a rank. */
function placeManagers(person: ChartPerson, leads: Lead[], own: Lead | undefined, divisionOfDepartment: Map<string, string | null>): Lead[][] {
  const wider = (lead: Lead) => {
    if (!own) return true;
    if (own.divisionIds.size) return false;
    const covers = [...own.branchIds].every((b) => lead.branchIds.has(b))
      && [...own.departmentIds].every((d) => lead.departmentIds.has(d));
    return covers && lead.branchIds.size + lead.departmentIds.size > own.branchIds.size + own.departmentIds.size;
  };
  const others = leads.filter((lead) => lead.employeeId !== person.id);
  const ranks: Lead[][] = [];
  const byBranch = person.branchId ? others.filter((l) => l.branchIds.has(person.branchId!) && wider(l)) : [];
  for (const size of [...new Set(byBranch.map((l) => l.branchIds.size))].sort((a, b) => a - b)) ranks.push(byBranch.filter((l) => l.branchIds.size === size));
  const byDepartment = person.departmentId ? others.filter((l) => l.departmentIds.has(person.departmentId!) && wider(l)) : [];
  for (const size of [...new Set(byDepartment.map((l) => l.departmentIds.size))].sort((a, b) => a - b)) ranks.push(byDepartment.filter((l) => l.departmentIds.size === size));
  const divisions = new Set([person.divisionId, ...[...(own?.departmentIds ?? [])].map((d) => divisionOfDepartment.get(d) ?? null)].filter((d): d is string => Boolean(d)));
  const byDivision = others.filter((l) => [...divisions].some((d) => l.divisionIds.has(d) && !own?.divisionIds.has(d)));
  if (byDivision.length) ranks.push(byDivision);
  return ranks;
}

export function buildChart(people: ChartPerson[], leadList: Lead[], divisionOfDepartment: Map<string, string | null> = new Map()): Chart {
  const known = new Map(people.map((p) => [p.id, p]));
  const active = leadList.filter((l) => known.has(l.employeeId)).sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  const leads = new Map(active.map((l) => [l.employeeId, l]));
  const bossOf = new Map<string, string>();
  const chosen = new Set<string>();
  const loops = (from: string, target: string) => {
    for (let at: string | undefined = from, steps = 0; at && steps <= people.length; at = bossOf.get(at), steps++) if (at === target) return true;
    return false;
  };
  for (const p of people) {
    if (!p.managerId || !known.has(p.managerId) || loops(p.managerId, p.id)) continue;
    bossOf.set(p.id, p.managerId);
    chosen.add(p.id);
  }
  const groups = new Map<string, Lead[]>();
  for (const p of people) {
    if (bossOf.has(p.id)) continue;
    const own = leads.get(p.id);
    const place = `${p.branchId}|${p.departmentId}|${p.divisionId}`;
    let managers: Lead[];
    if (own) managers = placeManagers(p, active, own, divisionOfDepartment).flat();
    else {
      // Colleagues in the same place share the answer.
      managers = groups.get(place) ?? placeManagers({ ...p, id: "" }, active, undefined, divisionOfDepartment).flat();
      groups.set(place, managers);
    }
    const boss = managers.find((l) => l.employeeId !== p.id && !loops(l.employeeId, p.id));
    if (boss) bossOf.set(p.id, boss.employeeId);
  }
  const reportsOf = new Map<string, string[]>();
  for (const [id, boss] of bossOf) reportsOf.set(boss, [...(reportsOf.get(boss) ?? []), id]);
  return { bossOf, chosen, reportsOf, leads };
}

/** Everyone under a person, at any depth. */
export function peopleUnder(chart: Chart, employeeId: string): string[] {
  const seen = new Set<string>([employeeId]);
  const queue = [employeeId];
  for (let at = queue.shift(); at; at = queue.shift()) {
    for (const id of chart.reportsOf.get(at) ?? []) if (!seen.has(id)) { seen.add(id); queue.push(id); }
  }
  seen.delete(employeeId);
  return [...seen];
}

/** A person's managers, nearest first. */
export function managersAbove(chart: Chart, employeeId: string): string[] {
  const out: string[] = [];
  for (let at = chart.bossOf.get(employeeId); at && !out.includes(at) && at !== employeeId; at = chart.bossOf.get(at)) out.push(at);
  return out;
}
