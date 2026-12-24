-- Daily work checklists: a schedule (and the tasks it gives) the employee only
-- ticks off, with no start, report or review. Existing tasks stay as they are.
ALTER TABLE "TaskRecurrence" ADD COLUMN "isChecklist" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "isChecklist" BOOLEAN NOT NULL DEFAULT false;
