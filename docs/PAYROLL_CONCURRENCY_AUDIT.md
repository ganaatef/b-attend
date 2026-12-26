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
synchronization, payroll adjustments, penalties, advances, salary profile
changes, and other inputs also require a complete writer inventory and consistent
guard order. Absence recording from payroll run creation/recalculation and
payroll calculation reads before line replacement are not covered throughout.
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
