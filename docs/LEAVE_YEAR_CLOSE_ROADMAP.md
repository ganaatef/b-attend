# Leave year close and Egyptian payroll localization

## Current, bounded year-end workflow

The leave-opening-balance spreadsheet is an explicit HR-reviewed current-year
adjustment, not automated carryover. A request spanning two calendar years is
currently charged wholly to its start year (including later-day attendance;
public holidays excluded). Annual fixed grants are initialized lazily. The
existing carryForwardAllowed policy flag alone does not grant days. No automatic
carryover or prorated service accrual is claimed or enabled in this change.

Before entering the new year's numbers: HR resolves previous-year pending
requests, reviews outstanding balances, makes its documented carryover
decision according to its applicable policy, and enters the total current-year
remaining entitlement (not an increment). The preview shows the current year and
warns about older pending requests. On save, a new server preview must equal the
one the HR user reviewed; the transaction then confirms the same year, active
employee/type and balance snapshot after acquiring the company payroll gate
before sorted per-employee leave locks. An affected balance changing, or
insufficient remaining days for pending requests, rejects the entire file.
The transaction records an audit event with old/new remaining, used and
pending counts; old-year balances are not rewritten. No new statutory default.

## Next independent release (requires design and real DB tests)

- Tenant-wide leave.balances.manage permission; explicit closed-year preview,
  old pending-request resolution and an entitlement policy/version with
  configurable caps/expiry. Never automatically re-grant on lazy reads.
- Store immutable per employee/type/from-year/to-year transfer events with unique
  identity, quantity, actor, effective date and source balance snapshot. Record
  manual opening entitlement separately. Reject concurrent/duplicate transfer;
  deliberate corrections are compensating events. Prior-year corrections after
  close need an explicit correction/reopen workflow, not silent mutation.
- Separate monthly accrual event ledger keyed by employee/type/period and rule
  effective date, with an accountant/HR-approved join/exit/proration rule.
  Existing grants remain untouched without explicit conversion.
- Define migration for start-year accounting vs split-year requests, holiday
  treatment, pending reservations, payroll periods and correction histories.
  Never backfill historical balances or approved payroll silently.
- Test stale preview, duplicate/different batch, concurrent old-year decisions,
  concurrent payroll locking, pending reservations, employee/type access,
  repeated future job, leap year, cross-year requests and correction on
  isolated PostgreSQL and AR/EN web/mobile workflow.

## Wider Egyptian payroll review (not implemented by this change)

The accountant should confirm exact effective-date rule versions, contribution
components, tax taper/gross-up and Martyrs' Fund base/order. Current code
explicitly marks defaults unverified: src/lib/hr/payroll-rules.ts and
payroll-statutory.ts. Company-borne contribution add-back is not target-net
gross-up. Do not silently apply new figures to prior periods.

References for separate accountant review (supplied during product audit):
- NOSI Dec 22 announcement: https://www.nosi.gov.eg/ar/News/Pages/2026-12-22.aspx
  Jan 1 2027 insurable wage min 3200/max 19300; old-age/disability/death
  component 22% (12.5 employer/9.5 employee), not all contributions combined.
- ETA Law 7/2024: https://www.eta.gov.eg/sites/default/files/2024-03/law_no.7-2024.pdf
- ETA payroll calculation form guide:
  https://portal.eta.gov.eg/sites/default/files/2026-01/uptcp_submitting_payroll_claculation_form_guide_v_1.7_highlights.pdf
  Verify Arabic numeric tables from the official source rather than OCR.

Formal performance reviews, target-net gross-up, direct ZKTeco/QR integration
are separate roadmap items; existing attendance imports, kiosk, employee
onboarding, role-scope and task approval workflows are already implemented.
