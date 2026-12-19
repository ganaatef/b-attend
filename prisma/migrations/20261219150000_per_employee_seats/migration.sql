-- Per-employee (seat) billing. Additive only: nullable columns and new rows.

-- Paid employee count on the subscription; when set it replaces plan.maxEmployees as the cap.
ALTER TABLE "Subscription" ADD COLUMN "seats" INTEGER;
-- A seat decrease scheduled for the next billing period.
ALTER TABLE "Subscription" ADD COLUMN "pendingSeats" INTEGER;

-- Seat count an invoice pays for, and what paying it does ('START' or 'INCREASE').
ALTER TABLE "Invoice" ADD COLUMN "seats" INTEGER;
ALTER TABLE "Invoice" ADD COLUMN "seatAction" TEXT;

-- The per-employee plan. Its price is computed per seat in code
-- (src/lib/billing/seat-pricing.ts), so priceMonthly stays 0 here.
-- Existing plans and subscriptions are not changed.
INSERT INTO "Plan" (
  "id", "slug", "name", "nameAr", "description",
  "priceMonthly", "priceAnnual", "currency",
  "maxBranches", "maxEmployees", "maxManagers", "maxKiosks",
  "reportsLevel", "auditRetentionDays", "supportLevel",
  "isCustom", "isTrial", "sortOrder", "isActive", "createdAt", "updatedAt"
) VALUES (
  'plan_per_employee', 'per-employee', 'Per employee', 'بالموظف',
  'Pay per active employee per month. All attendance and HR features included.',
  0, 0, 'EGP',
  100, 10000, 500, 200,
  'ADVANCED', 365, 'STANDARD',
  false, false, 2, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "PlanFeature" ("id", "planId", "key", "label", "enabled", "createdAt")
SELECT p."id" || '_' || f."key", p."id", f."key", f."label", true, CURRENT_TIMESTAMP
FROM "Plan" p
CROSS JOIN (VALUES
  ('mobile_clock', 'Mobile clock-in/out'),
  ('kiosk', 'Branch kiosk mode'),
  ('csv_export', 'CSV export (UTF-8 BOM)'),
  ('approvals', 'Approval workflows'),
  ('audit_log', 'Audit log'),
  ('notifications', 'In-app notifications'),
  ('support_tickets', 'Support tickets'),
  ('leave_requests', 'Leave management'),
  ('permission_requests', 'Permission requests'),
  ('bulk_schedules', 'Bulk schedule generation'),
  ('multi_branch', 'Multi-branch management'),
  ('advanced_reports', 'Advanced reports'),
  ('advanced_geofence', 'Advanced geofence'),
  ('api_access', 'API access (placeholder)')
) AS f("key", "label")
WHERE p."slug" = 'per-employee'
ON CONFLICT ("planId", "key") DO NOTHING;
