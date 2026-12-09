BEGIN;

ALTER TABLE "webhook_events"
  ADD COLUMN "dispatch_available_at" TIMESTAMP(3),
  ADD COLUMN "processed_at" TIMESTAMP(3),
  ADD COLUMN "failed_at" TIMESTAMP(3),
  ADD COLUMN "failure_code" TEXT;

-- Milestone 4 wrote canonical string IDs, while older fixture rows may be arbitrary JSON.
UPDATE "webhook_events"
SET "dispatch_available_at" = "received_at"
WHERE "event_type" = 'workflow_run' AND "dispatched_at" IS NULL
  AND jsonb_typeof("payload" #> '{workflow_run,id}') = 'string'
  AND jsonb_typeof("payload" #> '{repository,id}') = 'string';

CREATE INDEX "webhook_events_dispatch_available_at_received_at_idx"
  ON "webhook_events"("dispatch_available_at", "received_at");

COMMIT;
