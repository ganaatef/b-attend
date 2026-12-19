/**
 * Server-rendered bits for department numbering: the one-line range summary
 * shown under a department, the collapsible editor wrapper and the intro.
 */
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { formatEmployeeCode } from "@/lib/employee-codes";

export async function DepartmentNumberingSummary({
  department,
  nextCode,
}: {
  department: { code: string | null; employeeCodeStart: number | null; employeeCodeEnd: number | null };
  /** From suggestEmployeeCodes: a code, null when the range is full, undefined when there is no range. */
  nextCode: string | null | undefined;
}) {
  const t = await getTranslations("departmentCodes");
  if (department.employeeCodeStart === null) {
    return <p className="text-xs text-muted-foreground">{t("noRange")}</p>;
  }
  const from = formatEmployeeCode(department.code, department.employeeCodeStart);
  const range = department.employeeCodeEnd !== null
    ? t("rangeClosed", { from, to: formatEmployeeCode(department.code, department.employeeCodeEnd) })
    : t("rangeOpen", { from });
  return (
    <p className="text-xs text-muted-foreground">
      <bdi>{range}</bdi>
      {" · "}
      {nextCode ? <bdi>{t("nextCode", { code: nextCode })}</bdi> : <span className="text-destructive">{t("rangeFull")}</span>}
    </p>
  );
}

export async function DepartmentNumberingEditor({ children }: { children: ReactNode }) {
  const t = await getTranslations("departmentCodes");
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-medium text-primary">{t("editNumbering")}</summary>
      <div className="mt-2 rounded-md border border-border/60 p-3">{children}</div>
    </details>
  );
}

export async function DepartmentNumberingIntro() {
  const t = await getTranslations("departmentCodes");
  return (
    <div className="mb-3">
      <p className="text-xs font-semibold text-foreground">{t("sectionTitle")}</p>
      <p className="text-xs text-muted-foreground">{t("intro")}</p>
    </div>
  );
}
