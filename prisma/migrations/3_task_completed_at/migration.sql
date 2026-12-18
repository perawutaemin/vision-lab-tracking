-- When a card entered Done; used by the dashboard charts.
ALTER TABLE "Task" ADD COLUMN "completedAt" TIMESTAMP(3);

-- Existing done cards: best guess is their last update.
UPDATE "Task" SET "completedAt" = "updatedAt" WHERE "status" = 'DONE';

CREATE INDEX "Task_completedAt_idx" ON "Task"("completedAt");
