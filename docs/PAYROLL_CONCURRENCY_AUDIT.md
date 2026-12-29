# Payroll concurrency audit — limited cooperative barrier

## Verified improvements
The approval and lock actions previously read blockers in one context and changed
the run in another context. A correction could commit in between, leaving stale
approved payroll. Leave create/decision and mobile closing also checked closed
ranges before their write; overtime approval did not check them.

The company-keyed transaction advisory lock now separates approval, lock,
reopen and cancel (exclusive) from cooperating mutations (shared). The guard
is acquired before protected reads and uses actual PostgreSQL transaction
locking, not an in-memory flag. A busy guard returns a retryable, localized
error rather than waiting; company A does not block company B. No schema
migration or production configuration is required. Closed periods are based on
the stored payroll run date range, not an assumed calendar month. Overtime
rejections remain possible to clear outstanding requests. Mobile month closing
holds the barrier through punch and attendance recomputation, except postcommit
automatic overtime synchronization. Payroll approval/lock re-read blockers and
use conditional status writes; line replacement checks run status in its write
transaction.

## Deliberately outside the guarantee
This is NOT a universal accounting lock. Existing Serializable clock-fix and
linked-trust decision transactions, live/kiosk/offline punch recording, imports,
cron recomputations and schedule changes still need coordination. A Serializable
snapshot taken before a blocking advisory lock may be stale after acquisition;
adding that lock alone does not fix the race. Overtime submission/automatic
synchronization, independent salary advances, penalty-case decisions that affect
rule caps, salary profile changes, and other inputs still require a complete
writer inventory and consistent guard order. Absence recording from payroll
run creation/recalculation is not covered throughout.
Independent automatic OT synchronization after month closing is likewise not
held atomically with payroll transition.

## Next design
Inventory every payroll-affecting mutation and its real transaction isolation.
Introduce a consistent company mutation epoch or comparable database-backed
versioning protocol for writers, with a fixed lock-order rule and explicit
transactional handling of any Serializable readers/writers. Persist or compare
the complete payroll calculation input version before approval, not attendance
timestamps alone. Keep after-commit notifications and synchronization idempotent.
Run real PostgreSQL concurrency tests for all transitions, off-month cutoffs,
simultaneous operations, tenant isolation, offline retries, and pending decisions.
Do not claim a final immutable payroll snapshot until those paths participate.


## Financial adjustment follow-up — isolated change

Adjustment create/approve/reject/cancel and approved penalty deduction now take
the existing non-blocking company-exclusive transaction barrier before reading
run state. Approval changes the adjustment and recalculates its payroll line
in one transaction; a failed recalculation rolls back the decision. A genuine
empty DRAFT can still accept adjustments to include during line generation;
a partially generated run cannot approve a financial item without its employee
line. Penalty claim and deduction use the same boundary. Generation and
ordinary line recalculation hold the shared barrier before reading financial
inputs and through their writes. Single-line calculation uses the run's
stored period and no rules cache shared between different transaction snapshots.

Before approval or lock, two batched group-by queries compare the persisted
line additions/deductions to approved run-linked adjustments and DEDUCTED
run-linked advances. Stale amounts, duplicate lines and amounts lacking a line
are blocked, including legacy rows. The browser shows the blocking financial
reason and explicit action results in Arabic and English. No new schema or
dependencies are needed.

This is still not a full input snapshot: independently approved but unclaimed
advances, salary profile/settings/rules changes, penalty case decisions and
noncooperating attendance writers are outside this guarantee. The financial
freshness check compares integer totals, not a versioned breakdown of all
inputs. Recalculation may query company rules once per employee transaction
instead of sharing a cross-transaction cache; benchmark large payroll runs
in future, without weakening the transactional boundary.

## Independent salary-advance decisions — bounded follow-up

Normal staff/HR advance creation now reads the employee, salary allowance and
outstanding advances inside a single Read Committed transaction after acquiring
the existing non-blocking company-exclusive payroll barrier. Two concurrent
requests cannot both consume the same available allowance; payroll generation
and transition cannot interleave with guarded create/approve/reject/cancel.
On contention the web shows the existing localized retry message, staff POST
returns HTTP 409 with PAYROLL_BUSY, and the manager API returns PAYROLL_BUSY.
Notifications remain outside the transaction and are attempted only after commit.

The runtime regression uses separate PostgreSQL transactions and synthetic
staff, confirms one of two 4,000 requests succeeds against a 6,000 salary,
then confirms the retry sees a 2,000 allowance. An overlapping payroll lock
rejects staff submission, web approval and cancellation without mutation;
unrelated companies remain independent.

Still open: approvals made after a run was generated can be due but unclaimed;
recalculation currently does not claim these, and the original financial
freshness check compares only advances already attached to the run. This
requires explicit payroll-month reconciliation, including approved/locked
period policy, before broad consistency can be claimed. Opening-balances
imports and other nonparticipating writers remain outside the guarantee.

## Due advance reconciliation and closed-month decisions

An advance approved after draft generation is an explicit financial approval
blocker, not a silent omission. Single-line recalculation claims eligible
advances and calculates the persisted line in the same Read Committed
transaction, with the existing company payroll barrier and a conditional
claim. Retry does not deduct an advance twice. Generation takes the exclusive
barrier, preventing two months from concurrently choosing the same debt or
interleaving with recalculation.

An earlier DRAFT/REVIEW run containing the employee (or still awaiting lines)
takes priority for advances due by that month; a later run does not consume
those advances. The existing carry-forward policy remains for older months with
no eligible open run, including cancelled periods and legacy overdue balances.
If an advance was already claimed by a later unlocked run, generating or
recalculating the earlier eligible run is blocked with an explicit instruction
to cancel the later run and recalculate the intended month. The approval and
lock UI also displays that conflict. Already LOCKED figures are never rewritten
or automatically reallocated. New approvals and direct recorded advances cannot
target an APPROVED/LOCKED month: HR must select an open month or deliberately
reopen an approved run. A locked run is not reopenable.

Tests use a real isolated PostgreSQL fixture to check late approvals, two
simultaneous recalculations, prior-month priority, repeated recalculation,
explicit cancellation and regeneration, legacy late approval before lock,
and a closed selected month. Existing signatures, old data, the default
next-month selection, and the existing tenant/currency and period conventions
are preserved. The app receives a stable 409 code, and localized web and
updated Flutter messages explain the blocked action. Native rebuild and
device testing are separate. No schema migration is needed.

Scope limit: only employees covered by the run's lines can be reconciled
during ordinary recalculation. Unclaimed advances not attached to any
payable employee remain outstanding for manual review/future payroll. This
does not close the broader nonparticipating attendance and profile writers,
statutory correctness or universal immutable payroll input snapshot gaps.

## Profile and statutory settings follow-up (separate candidate)

Profile create/update/deactivate and the statutory setup/enroll-all actions
now acquire the company-exclusive transaction lock before reading protected
state. Saving statutory settings and enrolling staff is atomic. The current
payroll month and insurance rule are read through the same transaction.

Approval and locking additionally compare the expected payable roster and
active profiles, and recalculate each line in read-only mode using the same
calculator, company rules cache, and stored date range. Any changed amount or
accountant flag blocks the transition; the existing attendance and direct
adjustment checks keep their specific reasons. Recalculate (reopen first if
approved) for changed amounts; fix profiles and regenerate if the roster has
changed. The existing approved/locked lines are never rewritten by this check.
Profile deactivation now displays failed action feedback instead of discarding
it. The added Arabic/English errors distinguish payroll busy, calculation
changes and roster changes. No migration or new dependency is required.

This is not a versioned snapshot, and it cannot prevent other writers that
bypass the cooperative barrier from changing input mid-calculation. Imports,
other settings, penalty and schedule/attendance changes and concurrent global
rule edits remain outside the write-side guarantee. The extra full calculation
may increase approval runtime; benchmark large real-world-sized synthetic
runs before release, and do not claim physical-device or production role QA.

## Penalty case decision follow-up

HR decisions now acquire the same company-exclusive, non-blocking payroll
barrier before reading the case and approved days in its calendar month.
That aggregate and the conditional status change and written warning share
a Read Committed transaction. In a simultaneous approval of two three-day
cases only one can be approved; retry observes the cap. An employee statement
written concurrently cannot be replaced by HR's stale draft: the decision
returns an explicit refresh/read-again message instead. Existing own-request
and tenant checks, rejection reason, and notifications after commit remain.
This does not change historical case occurrence/month semantics or move a
deduction into a closed run. Existing full-calculation freshness checks still
require recalculation if approved penalties change the automatic rule cap.
Other policy configuration, occurrence-at-creation, import, investigation
and attendance writers are not comprehensively serialized by this change.
