-- Additive only: ready defaults for companies that have none, all editable.
-- Settings row (older companies were created without one).
INSERT INTO "CompanySettings" ("id","companyId","defaultLanguage","updatedAt")
SELECT gen_random_uuid()::text, t."id", 'ar', CURRENT_TIMESTAMP FROM "Tenant" t
WHERE NOT EXISTS (SELECT 1 FROM "CompanySettings" s WHERE s."companyId" = t."id");

-- Suggested penalty policy (src/lib/hr/penalty-policy.ts). A penalty is only applied after a person records and approves it.
INSERT INTO "PenaltyPolicyItem" ("id","companyId","category","title","steps","sortOrder","updatedAt")
SELECT gen_random_uuid()::text, t."id", v.category, v.title, v.steps, v.pos, CURRENT_TIMESTAMP FROM "Tenant" t
CROSS JOIN (VALUES
  ('نظام العمل', 'ترك مكان العمل أثناء الوردية بدون إذن', ARRAY[0, 0.25, 0.5, 1]::double precision[], 0),
  ('نظام العمل', 'تسجيل حضور أو انصراف بدل زميل', ARRAY[1, 2, 3, 5]::double precision[], 1),
  ('نظام العمل', 'النوم أثناء العمل', ARRAY[0, 0.5, 1, 2]::double precision[], 2),
  ('نظام العمل', 'استخدام الموبايل أثناء العمل بشكل يعطّل الشغل', ARRAY[0, 0.25, 0.5, 1]::double precision[], 3),
  ('نظام العمل', 'استقبال زوار شخصيين في مكان العمل بدون إذن', ARRAY[0, 0.25, 0.5, 1]::double precision[], 4),
  ('المظهر والنظافة', 'عدم الالتزام بالزي أو المظهر المطلوب', ARRAY[0, 0.25, 0.5, 1]::double precision[], 5),
  ('المظهر والنظافة', 'إهمال نظافة مكان العمل', ARRAY[0, 0.25, 0.5, 1]::double precision[], 6),
  ('أداء العمل', 'عدم تنفيذ تعليمات العمل', ARRAY[0, 0.5, 1, 2]::double precision[], 7),
  ('أداء العمل', 'إهمال أدى لتلف خامات أو معدات', ARRAY[0.5, 1, 2, 3]::double precision[], 8),
  ('أداء العمل', 'سوء معاملة العملاء', ARRAY[0, 1, 2, 3]::double precision[], 9),
  ('السلامة', 'مخالفة تعليمات السلامة أو عدم لبس أدوات الوقاية', ARRAY[0, 0.5, 1, 2]::double precision[], 10),
  ('السلامة', 'التدخين في الأماكن الممنوعة', ARRAY[0.5, 1, 2, 3]::double precision[], 11),
  ('السلوك', 'مشاجرة أو ألفاظ غير لائقة في مكان العمل', ARRAY[1, 2, 3, 5]::double precision[], 12),
  ('السلوك', 'رفض التفتيش عند الخروج في الأماكن اللي بتطبّقه', ARRAY[0, 0.5, 1, 2]::double precision[], 13),
  ('الأمانة', 'بيانات غير صحيحة في سجلات العمل', ARRAY[1, 2, 3, 5]::double precision[], 14)
) AS v(category, title, steps, pos)
WHERE NOT EXISTS (SELECT 1 FROM "PenaltyPolicyItem" p WHERE p."companyId" = t."id");

-- Lateness and absence rules (src/lib/hr/attendance-rules.ts), all switched off: no salary changes.
INSERT INTO "AttendanceRule" ("id","companyId","kind","trigger","minMinutes","maxMinutes","fromOccurrence","toOccurrence","amountType","value","active","updatedAt")
SELECT gen_random_uuid()::text, t."id", v.kind::"AttendanceRuleKind", v.trig::"AttendanceRuleTrigger", v.min, v.max, v.occ_from, v.occ_to, v.amount::"AttendanceRuleAmountType", v.val, false, CURRENT_TIMESTAMP FROM "Tenant" t
CROSS JOIN (VALUES
  ('PENALTY', 'LATE', 15, 30, 1, 1, 'DAY_FRACTION', 0::double precision),
  ('PENALTY', 'LATE', 15, 30, 2, 2, 'DAY_FRACTION', 0.25::double precision),
  ('PENALTY', 'LATE', 15, 30, 3, NULL::int, 'DAY_FRACTION', 0.5::double precision),
  ('PENALTY', 'LATE', 31, 60, 1, 1, 'DAY_FRACTION', 0.25::double precision),
  ('PENALTY', 'LATE', 31, 60, 2, NULL::int, 'DAY_FRACTION', 0.5::double precision),
  ('PENALTY', 'LATE', 61, NULL::int, 1, NULL::int, 'DAY_FRACTION', 1::double precision),
  ('PENALTY', 'ABSENT', 0, NULL::int, 1, NULL::int, 'DAY_FRACTION', 1::double precision),
  ('PENALTY', 'MISSING_CLOCK_OUT', 0, NULL::int, 2, NULL::int, 'DAY_FRACTION', 0.25::double precision),
  ('INCENTIVE', 'PERFECT_ATTENDANCE', 5, NULL::int, 1, 1, 'DAY_FRACTION', 1::double precision)
) AS v(kind, trig, min, max, occ_from, occ_to, amount, val)
WHERE NOT EXISTS (SELECT 1 FROM "AttendanceRule" r WHERE r."companyId" = t."id");
