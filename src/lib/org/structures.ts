/**
 * Ready-made company structures by line of business: directorates, the
 * departments inside them, job titles, and the usual reporting line. Applying
 * one only adds what is missing by name.
 */
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";

type Name = { ar: string; en: string };
export type Structure = {
  key: string;
  name: Name;
  businessTypes: BusinessType[];
  chain: Name[];
  divisions: Array<{ name: Name; departments: Array<{ name: Name; titles: Name[] }> }>;
};

const n = (ar: string, en: string): Name => ({ ar, en });
const FINANCE = { name: n("الحسابات", "Accounting"), titles: [n("مدير حسابات", "Accounting manager"), n("محاسب", "Accountant")] };
const HR = { name: n("الموارد البشرية", "Human resources"), titles: [n("مدير موارد بشرية", "HR manager"), n("أخصائي موارد بشرية", "HR specialist")] };
const ADMIN = { name: n("الشؤون الإدارية", "Administration"), departments: [FINANCE, HR] };

export const STRUCTURES: Structure[] = [
  {
    key: "food", name: n("سلسلة مطاعم أو كافيهات", "Restaurant or café chain"), businessTypes: ["RESTAURANT", "CAFE", "CLOUD_KITCHEN", "CENTRAL_KITCHEN"],
    chain: [n("مدير تشغيل", "Operations manager"), n("مدير منطقة", "Area manager"), n("مدير فرع", "Branch manager"), n("مشرف وردية", "Shift supervisor"), n("الفريق", "Team")],
    divisions: [
      { name: n("إدارة التشغيل", "Operations"), departments: [
        { name: n("إدارة الفروع", "Branch management"), titles: [n("مدير تشغيل", "Operations manager"), n("مدير منطقة", "Area manager"), n("مدير فرع", "Branch manager"), n("مساعد مدير فرع", "Assistant branch manager"), n("مشرف وردية", "Shift supervisor")] },
        { name: n("الصالة", "Service"), titles: [n("كاشير", "Cashier"), n("ويتر", "Waiter"), n("باريستا", "Barista")] },
        { name: n("المطبخ", "Kitchen"), titles: [n("شيف", "Chef"), n("مساعد شيف", "Commis chef"), n("ستيوارد", "Steward")] },
        { name: n("التوصيل", "Delivery"), titles: [n("طيار", "Delivery rider")] },
      ] },
      { name: n("سلسلة الإمداد", "Supply chain"), departments: [{ name: n("المشتريات والمخازن", "Purchasing and stores"), titles: [n("مسؤول مشتريات", "Purchasing officer"), n("أمين مخزن", "Storekeeper")] }] },
      ADMIN,
    ],
  },
  {
    key: "retail", name: n("سلسلة محلات", "Retail chain"), businessTypes: ["RETAIL_CHAIN", "MULTI_BRANCH_OPS"],
    chain: [n("مدير مبيعات", "Sales manager"), n("مدير منطقة", "Area manager"), n("مدير فرع", "Branch manager"), n("البائعين", "Sales staff")],
    divisions: [
      { name: n("إدارة المبيعات والفروع", "Sales and branches"), departments: [
        { name: n("إدارة الفروع", "Branch management"), titles: [n("مدير مبيعات", "Sales manager"), n("مدير منطقة", "Area manager"), n("مدير فرع", "Branch manager")] },
        { name: n("المبيعات", "Sales"), titles: [n("بائع", "Sales associate"), n("كاشير", "Cashier")] },
      ] },
      { name: n("سلسلة الإمداد", "Supply chain"), departments: [{ name: n("المخازن", "Warehouses"), titles: [n("مدير مخزن", "Warehouse manager"), n("أمين مخزن", "Storekeeper"), n("سائق", "Driver")] }] },
      ADMIN,
    ],
  },
  {
    key: "factory", name: n("مصنع أو مخازن", "Factory or warehouses"), businessTypes: ["WAREHOUSE"],
    chain: [n("مدير مصنع", "Plant manager"), n("رئيس قسم", "Head of section"), n("مشرف", "Supervisor"), n("العمال", "Workers")],
    divisions: [
      { name: n("إدارة الإنتاج", "Production"), departments: [
        { name: n("خطوط الإنتاج", "Production lines"), titles: [n("مدير إنتاج", "Production manager"), n("مشرف خط", "Line supervisor"), n("عامل إنتاج", "Production worker")] },
        { name: n("الجودة", "Quality"), titles: [n("مسؤول جودة", "Quality officer")] },
        { name: n("الصيانة", "Maintenance"), titles: [n("مهندس صيانة", "Maintenance engineer"), n("فني صيانة", "Maintenance technician")] },
      ] },
      { name: n("إدارة المخازن والنقل", "Warehouses and transport"), departments: [
        { name: n("المخازن", "Warehouses"), titles: [n("مدير مخزن", "Warehouse manager"), n("أمين مخزن", "Storekeeper")] },
        { name: n("النقل", "Transport"), titles: [n("مشرف حركة", "Fleet supervisor"), n("سائق", "Driver")] },
      ] },
      ADMIN,
    ],
  },
  {
    key: "clinic", name: n("عيادات أو مراكز طبية", "Clinics or medical centres"), businessTypes: ["CLINIC"],
    chain: [n("مدير طبي", "Medical director"), n("مدير فرع", "Branch manager"), n("رئيس تمريض", "Head nurse"), n("الفريق", "Team")],
    divisions: [
      { name: n("الإدارة الطبية", "Medical"), departments: [
        { name: n("الأطباء", "Doctors"), titles: [n("مدير طبي", "Medical director"), n("طبيب", "Doctor")] },
        { name: n("التمريض", "Nursing"), titles: [n("رئيس تمريض", "Head nurse"), n("ممرض", "Nurse")] },
        { name: n("المعمل والصيدلية", "Lab and pharmacy"), titles: [n("فني معمل", "Lab technician"), n("صيدلي", "Pharmacist")] },
      ] },
      { name: n("خدمة المرضى", "Patient services"), departments: [{ name: n("الاستقبال", "Reception"), titles: [n("مدير فرع", "Branch manager"), n("موظف استقبال", "Receptionist")] }] },
      ADMIN,
    ],
  },
  {
    key: "sites", name: n("أمن أو نظافة أو مواقع عند عملاء", "Security, cleaning or client sites"), businessTypes: ["SECURITY_COMPANY", "CLEANING_COMPANY"],
    chain: [n("مدير عمليات", "Operations manager"), n("مشرف منطقة", "Area supervisor"), n("مشرف موقع", "Site supervisor"), n("الأفراد", "Staff")],
    divisions: [
      { name: n("إدارة العمليات", "Operations"), departments: [{ name: n("المواقع", "Sites"), titles: [n("مدير عمليات", "Operations manager"), n("مشرف منطقة", "Area supervisor"), n("مشرف موقع", "Site supervisor"), n("فرد أمن", "Security guard"), n("عامل نظافة", "Cleaner")] }] },
      { name: n("خدمة العملاء", "Client services"), departments: [{ name: n("التعاقدات", "Contracts"), titles: [n("مسؤول تعاقدات", "Contracts officer")] }] },
      ADMIN,
    ],
  },
  {
    key: "gym", name: n("جيم أو نادي", "Gym or club"), businessTypes: ["GYM"],
    chain: [n("مدير تشغيل", "Operations manager"), n("مدير فرع", "Branch manager"), n("رئيس مدربين", "Head coach"), n("الفريق", "Team")],
    divisions: [
      { name: n("إدارة التشغيل", "Operations"), departments: [
        { name: n("المدربين", "Coaches"), titles: [n("رئيس مدربين", "Head coach"), n("مدرب", "Coach")] },
        { name: n("الاستقبال والاشتراكات", "Reception and memberships"), titles: [n("مدير فرع", "Branch manager"), n("موظف استقبال", "Receptionist"), n("مسؤول اشتراكات", "Membership officer")] },
      ] },
      ADMIN,
    ],
  },
  {
    key: "office", name: n("شركة خدمات أو مكتب", "Services company or office"), businessTypes: ["OTHER"],
    chain: [n("المدير العام", "General manager"), n("مدير إدارة", "Directorate manager"), n("رئيس قسم", "Head of department"), n("الموظفين", "Employees")],
    divisions: [
      { name: n("الإدارة التجارية", "Commercial"), departments: [
        { name: n("المبيعات", "Sales"), titles: [n("مدير مبيعات", "Sales manager"), n("مندوب مبيعات", "Sales representative")] },
        { name: n("التسويق", "Marketing"), titles: [n("مدير تسويق", "Marketing manager"), n("أخصائي تسويق", "Marketing specialist")] },
      ] },
      { name: n("إدارة العمليات", "Operations"), departments: [
        { name: n("التنفيذ", "Delivery"), titles: [n("مدير مشروع", "Project manager"), n("منسق", "Coordinator")] },
        { name: n("تكنولوجيا المعلومات", "IT"), titles: [n("مهندس نظم", "Systems engineer")] },
      ] },
      ADMIN,
    ],
  },
];

/** Adds what is missing. Existing directorates, departments and titles, and everyone in them, stay as they are. */
export async function applyStructure(companyId: string, key: string, locale: "ar" | "en"): Promise<{ divisions: number; departments: number; titles: number } | null> {
  const structure = STRUCTURES.find((s) => s.key === key);
  if (!structure) return null;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`org:${companyId}`}))`;
    const [divisions, departments, titles] = await Promise.all([
      tx.division.findMany({ where: { companyId }, select: { id: true, name: true } }),
      tx.department.findMany({ where: { companyId }, select: { id: true, name: true } }),
      tx.jobTitle.findMany({ where: { companyId }, select: { title: true } }),
    ]);
    const has = <T,>(rows: T[], get: (row: T) => string, name: Name) => rows.find((row) => [name.ar, name.en].includes(get(row).trim()));
    const added = { divisions: 0, departments: 0, titles: 0 };
    const newTitles = new Set<string>();
    for (const d of structure.divisions) {
      let division = has(divisions, (x) => x.name, d.name);
      if (!division) {
        division = await tx.division.create({ data: { companyId, name: d.name[locale] }, select: { id: true, name: true } });
        added.divisions++;
      }
      for (const dep of d.departments) {
        let department = has(departments, (x) => x.name, dep.name);
        if (!department) {
          department = await tx.department.create({ data: { companyId, name: dep.name[locale], divisionId: division.id }, select: { id: true, name: true } });
          departments.push(department);
          added.departments++;
        }
        for (const title of dep.titles) {
          if (has(titles, (x) => x.title, title) || newTitles.has(title[locale])) continue;
          newTitles.add(title[locale]);
          await tx.jobTitle.create({ data: { companyId, title: title[locale], departmentId: department.id } });
          added.titles++;
        }
      }
    }
    return added;
  }, { timeout: 20_000 });
}
